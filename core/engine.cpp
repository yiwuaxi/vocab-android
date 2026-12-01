#include "vendor/json.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

#ifdef __EMSCRIPTEN__
#include <emscripten/bind.h>
#endif

namespace {
using Json = nlohmann::ordered_json;
using Text = std::string;
constexpr std::array modes{"A", "B", "C"};

// 所有规则面对的是界面传入的一份状态快照。缺少题型键表示未学，
// 显式的 null 表示毕业。用 contains 检查存在性，避免两种状态合并。
const Json missing;
const Json& get(const Json& value, const Text& key) {
    if (value.is_object() && value.contains(key)) return value.at(key);
    return missing;
}
bool truth(const Json& value) {
    if (value.is_null()) return false;
    if (value.is_boolean()) return value.get<bool>();
    if (value.is_number()) return value.get<double>() != 0;
    if (value.is_string()) return !value.get_ref<const Text&>().empty();
    return true;
}
bool has(const Json& list, const Json& value) {
    return std::find(list.begin(), list.end(), value) != list.end();
}
Text pairKey(const Text& id, const Text& mode) { return id + "|" + mode; }
bool allGraduated(const Json& states) {
    return std::all_of(modes.begin(), modes.end(), [&](const auto mode) {
        return states.contains(mode) && states.at(mode).is_null();
    });
}
bool needsLearning(const Json& states, const Json& selected) {
    return std::any_of(selected.begin(), selected.end(), [&](const auto& mode) {
        return !states.contains(mode.template get<Text>());
    });
}

// 日期采用手机所在日历的 YYYY-MM-DD。JS 只负责提供今天是哪天；
// 这里按日历加天数，不按经过的毫秒数加，以保持跨月和闰年的规则。
Text addDays(const Text& date, int days) {
    using namespace std::chrono;
    const year_month_day base{year{std::stoi(date.substr(0, 4))},
                             month{static_cast<unsigned>(std::stoi(date.substr(5, 2)))},
                             day{static_cast<unsigned>(std::stoi(date.substr(8, 2)))}};
    if (!base.month().ok() || !base.day().ok()) return "NaN-NaN-NaN";
    const year_month_day result{sys_days{base} + std::chrono::days{days}};
    char buffer[24];
    std::snprintf(buffer, sizeof buffer, "%d-%02u-%02u", int(result.year()),
                  unsigned(result.month()), unsigned(result.day()));
    return buffer;
}
Json levelState(int level, const Text& date, int days) {
    return {{"level", level}, {"next", addDays(date, days)}, {"last", date}};
}
int daysAtLevel(const Json& intervals, int level) {
    if (level < 0 || static_cast<std::size_t>(level) >= intervals.size()) return 1;
    return std::max(1, intervals.at(level).get<int>());
}
Json settle(const Json& data) {
    const auto& previous = data.at("state");
    if (previous.is_null()) return {{"status", "skip"}};
    const int level = data.at("hadError") == true ? 1 : previous.at("level").get<int>() + 2;
    if (level > data.at("limit").get<int>()) return {{"status", "graduated"}, {"state", nullptr}};
    return {{"status", "settled"},
            {"state", levelState(level, data.at("today"), daysAtLevel(data.at("intervals"), level))}};
}

// 返回对齐列的源下标，null 表示该行缺位。平手时沿用旧版优先级：
// 先走对角线，再尝试缺少输入字符，最后尝试多出输入字符。
Json align(const Json& data) {
    const auto expected = data.at("expected").get<std::vector<Text>>();
    const auto entered = data.at("entered").get<std::vector<Text>>();
    const bool sameAnswer = data.at("sameAnswer").get<bool>();
    std::vector<std::vector<std::size_t>> distance;
    if (!sameAnswer) {
        distance.assign(expected.size() + 1, std::vector<std::size_t>(entered.size() + 1));
        for (std::size_t x = 0; x <= expected.size(); ++x) {
            distance[x][0] = x;
            for (std::size_t y = 1; y <= entered.size(); ++y) {
                distance[x][y] = x == 0 ? y : std::min({
                    distance[x - 1][y] + 1, distance[x][y - 1] + 1,
                    distance[x - 1][y - 1] + (expected[x - 1] != entered[y - 1])
                });
            }
        }
    }
    Json columns = Json::array();
    auto x = expected.size(), y = entered.size();
    while (x || y) {
        const bool same = x && y && (sameAnswer || expected[x - 1] == entered[y - 1]);
        if (x && y && (sameAnswer || distance[x][y] == distance[x - 1][y - 1] + !same)) {
            columns.push_back(Json::array({--x, --y, same}));
        } else if (x && (!y || distance[x][y] == distance[x - 1][y] + 1)) {
            columns.push_back(Json::array({--x, nullptr, false}));
        } else {
            columns.push_back(Json::array({nullptr, --y, false}));
        }
    }
    std::reverse(columns.begin(), columns.end());
    return columns;
}

bool eligible(const Json& session, const Json& item, const Text& mode) {
    if (!item.is_object()) return false;
    const auto& states = item.at("m");
    const auto& state = get(states, mode);
    return get(session, "kind") == "learn" ? !states.contains(mode)
        : state.is_object() && state.at("next").get<Text>() <= session.at("date").get<Text>();
}
void resetPrompt(Json& session) {
    session["phase"] = "ask";
    session["answer"] = "";
    session["judge"] = nullptr;
    session["retrying"] = nullptr;
    session["spoken"] = nullptr;
}
Json round(const Json& data) {
    Json result = Json::array();
    for (const auto& group : data.at("groups")) {
        const Text mode = group.at("mode");
        for (const Text id : group.at("ids")) {
            if (data.contains("failed")) {
                if (!truth(get(data.at("failed"), pairKey(id, mode)))) continue;
            } else if (!eligible(data.at("session"), get(data.at("items"), id), mode)) {
                continue;
            }
            result.push_back({{"id", id}, {"m", mode}});
        }
    }
    return result;
}

// A 重测答对只放行。强制一遍过会清除当前词与题型的失败记录，
// 再按首轮答对结算。这里返回动作，不执行 Android 提示或保存。
Json verdict(const Json& data) {
    const bool force = data.at("force") == true;
    const bool judge = data.at("judge") == true;
    const bool retry = data.at("retry") == true;
    const Text first = force || !truth(get(data, "first")) ? (force || judge ? "clean" : "err")
        : data.at("first").get<Text>();
    Text action;
    if (force) action = "settle";
    else if (judge) action = retry ? "pass" : "settle";
    else action = data.at("mode") == "A" ? "retry" : "fail";
    return {{"first", first}, {"action", action}, {"clearFailed", force}};
}
Json sessionChange(const Text& op, const Json& data) {
    auto s = data.at("session");
    auto& tasks = s.at("tasks");
    if (op == "addMode") {
        const Text mode = data.at("mode");
        const auto& items = data.at("items");
        std::size_t added = 0;
        for (const Text id : s.at("wordIds")) {
            if (!eligible(s, get(items, id), mode) || truth(get(s.at("passed"), pairKey(id, mode)))) continue;
            tasks.push_back({{"id", id}, {"m", mode}});
            ++added;
        }
        if (added) {
            auto& selected = s.at("modes");
            selected.push_back(mode);
            std::sort(selected.begin(), selected.end());
        }
        return {{"session", s}, {"count", added}};
    }
    const auto idx = s.at("idx").get<std::size_t>();
    auto& failed = s.at("failed");
    Json kept = Json::array();
    if (op == "removeItem") {
        const Text id = data.at("id");
        const Text prefix = id + "|";
        std::size_t before = 0;
        const bool currentRemoved = idx < tasks.size() && tasks.at(idx).at("id") == id;
        for (std::size_t i = 0; i < tasks.size(); ++i) {
            if (tasks.at(i).at("id") != id) kept.push_back(tasks.at(i));
            else if (i < idx) ++before;
        }
        for (const auto key : {"firstTry", "failed", "passed", "settled"}) {
            auto& entries = s.at(key);
            for (auto it = entries.begin(); it != entries.end();) {
                if (it.key().starts_with(prefix)) it = entries.erase(it);
                else ++it;
            }
        }
        auto& words = s.at("wordIds");
        auto word = std::find(words.begin(), words.end(), id);
        if (word != words.end()) words.erase(word);
        tasks = std::move(kept);
        s["idx"] = idx - before;
        if (currentRemoved) resetPrompt(s);
        return {{"session", s}};
    }
    const auto& items = data.at("items");
    bool changed = false, currentRemoved = false;
    for (std::size_t i = 0; i < tasks.size(); ++i) {
        const auto& task = tasks.at(i);
        if (i < idx || eligible(s, get(items, task.at("id")), task.at("m"))) kept.push_back(task);
        else if (i == idx) currentRemoved = true;
    }
    changed = kept.size() != tasks.size();
    if (changed) tasks = std::move(kept);
    for (auto it = failed.begin(); it != failed.end();) {
        const auto key = it.key();
        const auto separator = key.rfind('|');
        if (!eligible(s, get(items, key.substr(0, separator)), key.substr(separator + 1))) {
            it = failed.erase(it);
            changed = true;
        } else ++it;
    }
    if (currentRemoved) resetPrompt(s);
    return {{"session", s}, {"changed", changed}};
}

Json completeLearn(Json data) {
    auto& learn = data.at("learn");
    auto& pending = learn.at("ids");
    auto& doneIds = learn.at("doneIds");
    const auto& id = data.at("id");
    auto it = std::find(pending.begin(), pending.end(), id);
    if (it != pending.end()) {
        pending.erase(it);
        if (!has(doneIds, id)) {
            doneIds.push_back(id);
            learn["done"] = learn.at("done").get<int>() + 1;
        }
    }
    return learn;
}

// 统计和检索只读数据，返回索引或汇总。界面自行选择样式和排序时的
// Unicode 规则；检索用已完成 JS 等价大小写折叠的 UTF-8 文本。
Json statistics(const Json& d, bool byMode) {
    int due = 0, done = 0, bank = 0;
    Json counts = {{"A", 0}, {"B", 0}, {"C", 0}};
    const auto& today = d.at("today");
    for (const auto& item : d.at("items")) {
        const auto& states = item.at("m");
        if (states.empty()) { ++bank; continue; }
        bool pending = false, passed = false;
        for (const Text mode : d.at("modes")) {
            const auto& state = get(states, mode);
            if (!state.is_object()) continue;
            const bool todayPassed = state.at("last") == today;
            if (state.at("next") <= today && !todayPassed) {
                pending = true;
                counts[mode] = counts.at(mode).get<int>() + 1;
            }
            passed |= todayPassed;
        }
        if (pending) ++due;
        else if (passed) ++done;
    }
    if (byMode) return counts;
    return {{"total", d.at("items").size()}, {"due", due}, {"done", done}, {"bank", bank}};
}

Json txtRows(const Json& lines) {
    Json rows = Json::array();
    std::size_t skipped = 0;
    for (const auto& line : lines) {
        if (line.is_null() || line.at("word") == "" || line.at("meanings").empty()) { ++skipped; continue; }
        rows.push_back(line);
    }
    return {{"rows", rows}, {"skipped", skipped}};
}

Text txtText(const Json& items) {
    Text result;
    bool first = true;
    for (const auto& item : items) {
        if (!first) result += "\n";
        first = false;
        result += item.at("word").get<Text>() + " | ";
        bool firstMeaning = true;
        for (const Text meaning : item.at("meanings")) {
            if (!firstMeaning) result += " / ";
            firstMeaning = false;
            result += meaning;
        }
    }
    return result;
}

// 复习状态可能被其他视图引用。这里只生成每项操作需要的结果，
// JS 校验整个响应后再提交，保留原对象身份和既有保存/渲染顺序。
Json run(const Text& op, const Json& d) {
    if (op == "probe") return {{"engine", "cpp"}, {"abi", 1}};
    if (op == "equal") return d.at("a") == d.at("b");
    if (op == "align") return align(d);
    if (op == "settle") return settle(d);
    if (op == "addDays") return addDays(d.at("date"), d.at("days"));
    if (op == "initial") return levelState(1, d.at("today"), d.at("days"));
    if (op == "expired") {
        Json result = Json::array();
        for (const auto& [slot, date] : d.at("dates").items()) {
            if (!date.is_null() && date != d.at("today")) result.push_back(slot);
        }
        return result;
    }
    if (op == "overdue") {
        Json result = Json::array();
        const auto& items = d.at("items");
        for (std::size_t i = 0; i < items.size(); ++i) {
            for (const auto mode : modes) {
                const auto& state = get(items.at(i), mode);
                if (state.is_object() && state.at("next") < d.at("today")) result.push_back(Json::array({i, mode}));
            }
        }
        return result;
    }
    if (op == "graduated") return allGraduated(d.at("states"));
    if (op == "needsLearning") return needsLearning(d.at("states"), d.at("modes"));
    if (op == "round") return round(d);
    if (op == "addMode" || op == "prune" || op == "removeItem") return sessionChange(op, d);
    if (op == "completeLearn") return completeLearn(d);
    if (op == "stats" || op == "dueByMode") return statistics(d, op == "dueByMode");
    if (op == "txtRows") return txtRows(d.at("lines"));
    if (op == "txtText") return txtText(d.at("items"));
    if (op == "mergeMeanings") {
        auto meanings = d.at("existing");
        for (const auto& meaning : d.at("incoming")) if (!has(meanings, meaning)) meanings.push_back(meaning);
        return meanings;
    }
    if (op == "restoreModes") {
        auto states = d.at("states");
        if (d.at("reset") == true) return Json::object();
        for (auto& state : states) {
            if (state.is_object() && state.at("next") < d.at("today")) state["next"] = d.at("today");
        }
        return states;
    }
    if (op == "judge") {
        if (d.at("judge") == true) return d.at("retry") == true ? "pass" : "settle";
        return d.at("mode") == "A" ? "retry" : "fail";
    }
    if (op == "verdict") return verdict(d);
    if (op == "learnLeft") {
        const auto& learn = d.at("learn");
        int left = d.at("limit").get<int>() - learn.at("done").get<int>();
        for (const auto& id : learn.at("ids")) if (!has(learn.at("doneIds"), id)) --left;
        return std::max(0, left);
    }
    if (op == "pickPool") {
        Json result = Json::array();
        for (const auto& item : d.at("items")) {
            if (!has(d.at("exclude"), item.at("id")) && needsLearning(item.at("m"), d.at("modes"))) {
                result.push_back(item.at("id"));
            }
        }
        return result;
    }
    if (op == "pickLimit") {
        int left = d.at("limit");
        Json result = Json::array();
        for (const auto& id : d.at("pool")) {
            if (has(d.at("doneIds"), id)) result.push_back(id);
            else if (left > 0) { result.push_back(id); --left; }
        }
        return result;
    }
    if (op == "lookup") {
        const auto& query = d.at("query");
        const auto& words = d.at("words");
        auto found = std::find(words.begin(), words.end(), query);
        return found == words.end() ? -1 : static_cast<int>(found - words.begin());
    }
    if (op == "searchRows") {
        Json indices = Json::array();
        const Text query = d.at("query");
        const auto& rows = d.at("rows");
        for (std::size_t i = 0; i < rows.size(); ++i) {
            const auto& texts = rows.at(i);
            if (std::any_of(texts.begin(), texts.end(), [&](const auto& text) {
                return text.template get<Text>().find(query) != Text::npos;
            })) indices.push_back(i);
        }
        return indices;
    }
    if (op == "importHeader") {
        const auto& input = get(d, "input");
        if (!input.is_object() || get(input, "format") != "vocab-deck" || get(input, "version") != 2) return "format";
        if (get(input, "itemsArray") != true) return "items";
        return "ok";
    }
    throw std::runtime_error("Unknown vocabulary core operation");
}

Text dispatch(const Text& request) {
    try {
        const auto input = Json::parse(request);
        if (input.at("version") != 1) throw std::runtime_error("Unsupported vocabulary core ABI");
        return Json({{"version", 1}, {"ok", true}, {"value", run(input.at("op"), input.at("args"))}}).dump();
    } catch (const std::exception&) {
        return Json({{"version", 1}, {"ok", false}}).dump();
    }
}
} // namespace

#ifdef __EMSCRIPTEN__
EMSCRIPTEN_BINDINGS(vocab_core) {
    emscripten::function("dispatch", &dispatch);
}
#else
// 同一份核心也能编译成主机测试程序。每行一份 JSON 请求。
int main() {
    Text request;
    while (std::getline(std::cin, request)) std::cout << dispatch(request) << '\n';
}
#endif
