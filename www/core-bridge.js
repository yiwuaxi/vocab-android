let dispatch;
let startup;

// 只在首次启动选择核心。加载或探针失败时，本次启动全程沿用 v2.16
// 规则。初始化早于存储读取，避免旧数据被两套规则交替修改。
export function prepareCore(load = async () => {
  const {default: createCore} = await import('./vocab-core.mjs');
  return createCore();
}) {
  startup ??= (async () => {
    try {
      const module = await load();
      const call = module.dispatch;
      const probe = request(call, 'probe', {});
      if (probe?.abi !== 1 || probe?.engine !== 'cpp') return false;
      dispatch = call;
      return true;
    } catch {
      return false;
    }
  })();
  return startup;
}

export function coreReady() { return typeof dispatch === 'function'; }

function request(call, op, args) {
  const result = JSON.parse(call(JSON.stringify({version: 1, op, args})));
  if (result?.version !== 1 || result.ok !== true || !Object.hasOwn(result, 'value')) {
    throw new Error('单词本核心未返回完整结果：' + op);
  }
  return result.value;
}

export function coreCall(op, args) {
  return request(dispatch, op, args);
}
