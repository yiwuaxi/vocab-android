// v2.16 规则作为启动回退；C++ 路径返回结果，界面适配层保留原状态对象。
import { CONFIG, MAXLEVEL_DEFAULT, MODES } from './config.js';
import { coreCall, coreReady } from './core-bridge.js';
import { ask, curDeck, toast } from './feedback.js';
import { UI } from './state.js';
import { save } from './storage.js';
import { nav, renderHome, show } from './ui-decks.js';
import { renderLib, softDelete } from './ui-lib.js';
import { addDaysFrom, clampLevel, clampMaxLevel, daysForLevel, esc, isDate, limitFor, norm, pk, sanitizeIntervals, shuffle, todayStr, uid } from './util.js';

/* ===================== 数据模型 ===================== */
export function blankMode(today){return {level:0,next:today,last:null};}
export function newItem(word,meanings,today){
  return {id:uid(),word:word,meanings:meanings.slice(),m:{}}; /* 词库态：无等级、不进复习；学习后自动产生等级 */
}
export function sanitizeItem(raw,today){
  if(!raw||typeof raw!=='object')return null;
  var word=typeof raw.word==='string'?raw.word.trim():'';
  if(!word)return null;
  var meanings=[];
  if(Array.isArray(raw.meanings)){for(var i=0;i<raw.meanings.length;i++){var s=String(raw.meanings[i]==null?'':raw.meanings[i]).trim();if(s)meanings.push(s);}}
  if(!meanings.length)meanings=[word];
  var it={id:(typeof raw.id==='string'&&raw.id)?raw.id:uid(),word:word,meanings:meanings,m:{}};
  if(isDate(raw.deletedAt))it.deletedAt=raw.deletedAt;
  var hasNull=false,stateCount=0,allFresh=true;
  for(var j=0;j<MODES.length;j++){
    var m=MODES[j];
    if(!raw.m||typeof raw.m!=='object'||!(m in raw.m))continue; /* 无记录 = 词库态 */
    if(raw.m[m]===null){it.m[m]=null;hasNull=true;continue;} /* 已毕业 */
    var src=(typeof raw.m[m]==='object'&&raw.m[m])?raw.m[m]:{};
    var st={level:clampLevel(src.level),next:isDate(src.next)?src.next:today,last:isDate(src.last)?src.last:null};
    it.m[m]=st;stateCount++;
    if(!(st.level===0&&st.last===null))allFresh=false;
  }
  /* 三态：所有现存模式都是 0 级且从未结算 → 词库词汇（无等级、不进复习） */
  if(stateCount>0&&!hasNull&&allFresh)it.m={};
  return it;
}
export function sanitizeSession(s,today){
  if(!s||typeof s!=='object')return null;
  if(s.date!==today)return null;
  var modes=[];
  if(Array.isArray(s.modes)){for(var i=0;i<MODES.length;i++){if(s.modes.indexOf(MODES[i])>=0)modes.push(MODES[i]);}}
  if(!modes.length)return null;
  var tasks=[];
  if(Array.isArray(s.tasks)){for(var j=0;j<s.tasks.length;j++){var t=s.tasks[j];if(t&&typeof t.id==='string'&&MODES.indexOf(t.m)>=0)tasks.push({id:t.id,m:t.m});}}
  var wordIds=[];
  if(Array.isArray(s.wordIds)){for(var k=0;k<s.wordIds.length;k++){if(typeof s.wordIds[k]==='string')wordIds.push(s.wordIds[k]);}}
  if(!wordIds.length){for(var q=0;q<tasks.length;q++){if(wordIds.indexOf(tasks[q].id)<0)wordIds.push(tasks[q].id);}}
  var mr={};
  if(s.modeRound&&typeof s.modeRound==='object'){for(var mi=0;mi<MODES.length;mi++){var mv=Math.round(Number(s.modeRound[MODES[mi]]));if(isFinite(mv)&&mv>0)mr[MODES[mi]]=mv;}}
  var idx=(typeof s.idx==='number'&&s.idx>=0&&s.idx<=tasks.length)?s.idx:0;
  var current=tasks[idx];
  var retryKey=current&&current.m==='A'?pk(current.id,current.m):null;
  return {
    kind:(s.kind==='learn')?'learn':'review',
    date:s.date,modes:modes,wordIds:wordIds,round:(s.round>0?s.round:1),modeRound:mr,tasks:tasks,
    idx:idx,
    firstTry:(s.firstTry&&typeof s.firstTry==='object')?s.firstTry:{},
    failed:(s.failed&&typeof s.failed==='object')?s.failed:{},
    passed:(s.passed&&typeof s.passed==='object')?s.passed:{},
    settled:(s.settled&&typeof s.settled==='object')?s.settled:{},
    phase:(s.phase==='reveal'||s.phase==='judge')?s.phase:'ask',
    judge:(typeof s.judge==='boolean')?s.judge:null,
    answer:(typeof s.answer==='string')?s.answer:'',
    spoken:null,retrying:retryKey&&s.retrying===retryKey&&s.failed&&s.failed[retryKey]?retryKey:null
  };
}
export function sanitizeLearn(raw,today){
  if(!raw||typeof raw!=='object'||raw.date!==today)return {date:today,ids:[],done:0,doneIds:[]};
  var ids=Array.isArray(raw.ids)?[...new Set(raw.ids.filter(id=>typeof id==='string'))]:[];
  var doneIds=Array.isArray(raw.doneIds)?[...new Set(raw.doneIds.filter(id=>typeof id==='string'))]:[];
  var done=Number.isSafeInteger(raw.done)?raw.done:0;
  return {date:today,ids:ids,done:Math.max(done,doneIds.length),doneIds:doneIds};
}
export function sanitizeDeck(raw,today,legacyDailyLimit=CONFIG.dailyDefault){
  raw=(raw&&typeof raw==='object')?raw:{};
  var out={};
  out.id=(typeof raw.id==='string'&&raw.id)?raw.id:uid('d');
  out.name=(typeof raw.name==='string'&&raw.name.trim())?raw.name.trim():'未命名词库';
  out.modes={A:true,B:true,C:true};
  if(raw.modes&&typeof raw.modes==='object'){for(var i=0;i<MODES.length;i++){var m=MODES[i];if(raw.modes[m]!==undefined)out.modes[m]=!!raw.modes[m];}}
  out.intervals=sanitizeIntervals(raw.intervals);
  out.maxLevel=(raw.maxLevel===undefined||raw.maxLevel===null)?MAXLEVEL_DEFAULT:clampMaxLevel(raw.maxLevel);
  out.dailyLimit=dailyLimit({dailyLimit:raw.dailyLimit??legacyDailyLimit});
  out.items=[];
  if(Array.isArray(raw.items)){for(var j=0;j<raw.items.length;j++){var it=sanitizeItem(raw.items[j],today);if(it)out.items.push(it);}}
  out.trash=[];
  if(Array.isArray(raw.trash)){for(var k=0;k<raw.trash.length;k++){var t=sanitizeItem(raw.trash[k],today);if(t){if(!isDate(t.deletedAt))t.deletedAt=today;if(allModesGone(t))t.graduated=true;out.trash.push(t);}}}
  out.session=sanitizeSession(raw.session,today);
  out.pausedSession=sanitizeSession(raw.pausedSession,today);
  if(out.session&&out.pausedSession&&out.session.kind===out.pausedSession.kind)out.pausedSession=null;
  out.learn=sanitizeLearn(raw.learn,today);
  var liveIds=new Set(out.items.map(it=>it.id));
  out.learn.ids=out.learn.ids.filter(id=>liveIds.has(id));
  out.createdAt=raw.createdAt||Date.now();
  out.updatedAt=raw.updatedAt||Date.now();
  return out;
}
export function indexItems(d){var o=Object.create(null);for(var i=0;i<d.items.length;i++)o[d.items[i].id]=d.items[i];return o;}
export function itemById(d,id){if(!d)return null;for(var i=0;i<d.items.length;i++){if(d.items[i].id===id)return d.items[i];}return null;}
export function findByWord(d,w){
  var n=norm(w);
  if(coreReady())return d.items[coreCall('lookup',{query:n,words:d.items.map(it=>norm(it.word))})]??null;
  for(var i=0;i<d.items.length;i++){if(norm(d.items[i].word)===n)return d.items[i];}
  return null;
}
export function deckSession(d,kind,today){
  return [d.session,d.pausedSession].find(s=>s&&s.kind===kind&&s.date===today);
}
export function activateSession(d,s){
  if(d.session===s)return;
  d.pausedSession=deckSession(d,s.kind==='learn'?'review':'learn',s.date)||null;
  d.session=s;
}

/* ===================== 复习引擎（纯函数） ===================== */
/* 顺延：到期没测 → 日期推到今天，level 不变；所有模式都做，与勾选无关 */
export function normalizeDeck(d,today){
  var changed=false,all=d.items.concat(d.trash||[]);
  if(coreReady()){
    const dates={session:d.session?.date??null,pausedSession:d.pausedSession?.date??null};
    const expired=coreCall('expired',{dates,today});
    const overdue=coreCall('overdue',{items:all.map(it=>it.m),today});
    for(const slot of expired)d[slot]=null;
    for(const [i,mode] of overdue)all[i].m[mode].next=today;
    return expired.length>0||overdue.length>0;
  }
  for(var key of ['session','pausedSession']){
    if(d[key]&&d[key].date!==today){d[key]=null;changed=true;}
  }
  for(var i=0;i<all.length;i++){var it=all[i];for(var j=0;j<MODES.length;j++){var st=it.m[MODES[j]];if(st&&st.next<today){st.next=today;changed=true;}}}
  return changed;
}
/* 轮1：按模式分组（A 全 → B 全 → C 全），只取「到期 且 勾选」的词×模式对；每个模式各自重新洗牌，避免靠位置记忆 */
export function buildRound1(wordIds,modes,byId,today){
  if(coreReady())return coreCall('round',{groups:shuffledGroups(wordIds,modes),items:byId,session:{kind:'review',date:today}});
  var out=[];
  for(var i=0;i<modes.length;i++){var m=modes[i];
    var ids=shuffle(wordIds.slice());
    for(var j=0;j<ids.length;j++){var it=byId[ids[j]];if(it&&it.m[m]&&it.m[m].next<=today)out.push({id:ids[j],m:m});}
  }
  return out;
}
/* 轮2+：只放上轮失败的对，仍按模式分组；每轮都重新洗牌，不沿用上一轮的顺序 */
export function buildRoundN(wordIds,modes,failed){
  if(coreReady())return coreCall('round',{groups:shuffledGroups(wordIds,modes),failed});
  var out=[];
  for(var i=0;i<modes.length;i++){var m=modes[i];
    var ids=shuffle(wordIds.slice());
    for(var j=0;j<ids.length;j++){if(failed[pk(ids[j],m)])out.push({id:ids[j],m:m});}
  }
  return out;
}
function shuffledGroups(ids,modes){return modes.map(mode=>({mode,ids:shuffle(ids.slice())}));}
/* 结算：某对通过时立刻结算它自己那个模式的 level；超过上限则该模式毕业（删记录） */
export function settleMode(d,item,m,hadError,today){
  var st=item.m[m];
  if(!st)return 'skip';
  if(coreReady()){
    var result=coreCall('settle',{state:st,hadError:!!hadError,today,limit:limitFor(d),intervals:d.intervals??INTERVALS});
    if(result.status==='settled')Object.assign(st,result.state);
    if(result.status==='graduated')item.m[m]=null;
    return result.status;
  }
  var lv=hadError?1:st.level+2;
  if(lv>limitFor(d)){item.m[m]=null;return 'graduated';}
  st.level=lv;
  st.next=addDaysFrom(today,daysForLevel(d.intervals,lv));
  st.last=today;
  return 'settled';
}
export function allModesGone(item){
  if(coreReady())return coreCall('graduated',{states:item.m});
  for(var i=0;i<MODES.length;i++){if(item.m[MODES[i]]!==null)return false;}
  return true;
}
/* 三模式全毕业 → 整词进回收站（可恢复，标记 graduated） */
export function retireWord(d,id){
  var it=softDelete(d,id);
  if(it)it.graduated=true;
  return it;
}
/* 结算一个「词×模式」对；若这一下让三个模式全毕业，就把整词送进回收站 */
export function settlePair(d,item,m,hadError,today){
  var r=settleMode(d,item,m,hadError,today);
  if(r==='graduated'&&allModesGone(item)){retireWord(d,item.id);return 'word-retired';}
  return r;
}
/* 改完间隔/上限后：保留 level 与 last，按新间隔重算 next；超过新上限的模式删记录；全毕业的整词进回收站 */
export function recomputeDeck(d,today){
  var lim=limitFor(d),stat={recalc:0,gradModes:0,retired:0},toRetire=[];
  for(var i=0;i<d.items.length;i++){
    var it=d.items[i];
    if(!it)continue;
    for(var j=0;j<MODES.length;j++){
      var m=MODES[j],st=it.m[m];
      if(!st)continue;
      if(st.level>lim){it.m[m]=null;stat.gradModes++;continue;}
      var base=isDate(st.last)?st.last:today;
      var days=daysForLevel(d.intervals,st.level);
      var nx=coreReady()?coreCall('addDays',{date:base,days}):addDaysFrom(base,days);
      if(nx<today)nx=today;
      if(nx!==st.next){st.next=nx;stat.recalc++;}
    }
    if(!isBankItem(it)&&allModesGone(it))toRetire.push(it.id); /* 词库词汇（没学过的）不是"毕业"，别扔回收站 */
  }
  for(var k=0;k<toRetire.length;k++){if(retireWord(d,toRetire[k]))stat.retired++;}
  pruneSession(d,d.session);
  pruneSession(d,d.pausedSession);
  return stat;
}
/* A 模式答错 → 立即重测同一词；其它模式答错 → 进下一轮 */
export function nextStepAfterContinue(mode,judge){
  return (mode==='A'&&judge===false)?'retry':'advance';
}
/* C 模式未显示答案时不露英文 */
export function cShowEnglish(mode,phase){
  return !(mode==='C'&&phase==='ask');
}
/* ===================== 三态与学习流 ===================== */
/* 词库态 = 三个模式一个记录都没有（连 null 毕业标记也没有）；有键就意味着它"在学"或已毕业 */
export function isBankItem(it){
  if(!it||!it.m)return true;
  for(var k in it.m){if(Object.prototype.hasOwnProperty.call(it.m,k))return false;}
  return true;
}
export function dailyLimit(d){var v=Math.round(Number(d?.dailyLimit));return (isFinite(v)&&v>=CONFIG.dailyMin&&v<=CONFIG.dailyMax)?v:CONFIG.dailyDefault;}
export function learnInfo(d,today){
  if(!d.learn||d.learn.date!==today||!d.learn.doneIds)d.learn=sanitizeLearn(d.learn,today);
  return d.learn;
}
export function learnLeft(d,today){
  var L=learnInfo(d,today);
  if(coreReady())return coreCall('learnLeft',{limit:dailyLimit(d),learn:L});
  return Math.max(0,dailyLimit(d)-L.ids.filter(id=>!L.doneIds.includes(id)).length-L.done);
}
export function needsLearning(it,modes){
  if(!it)return false;
  return coreReady()?coreCall('needsLearning',{states:it.m,modes}):modes.some(m=>it.m[m]===undefined);
}
export function bankItems(d){var a=[];for(var i=0;i<d.items.length;i++)if(isBankItem(d.items[i]))a.push(d.items[i]);return a;}
export function initModeRound(modes){var o={};for(var i=0;i<modes.length;i++)o[modes[i]]=1;return o;}
/* 补三 B 方案判定：A 错→立即重测；A 重测对→只放行不结算（仍算本轮失败，进下轮）；首答对→结算；B/C 错→进下轮 */
export function judgeOutcome(mode,judge,wasRetry){
  if(coreReady())return coreCall('judge',{mode,judge:!!judge,retry:!!wasRetry});
  if(judge)return wasRetry?'pass':'settle';
  return mode==='A'?'retry':'fail';
}
/* 学习结算：固定 level=1（按首次答错定级），next=今天+intervals[1]；不 +2、不毕业；词的全部选中模式过后离开清单并 done++ */
export function settleLearn(d,item,m,today){
  if(item.m[m]!==undefined)return 'skip';
  var days=daysForLevel(d.intervals,1);
  item.m[m]=coreReady()?coreCall('initial',{today,days}):{level:1,next:addDaysFrom(today,days),last:today};
  var s=d.session;
  if(s&&s.kind==='learn'&&!needsLearning(item,s.modes)){
    var L=learnInfo(d,today),ix=L.ids.indexOf(item.id);
    if(ix>=0){
      if(coreReady())Object.assign(L,coreCall('completeLearn',{learn:L,id:item.id}));
      else{
        L.ids.splice(ix,1);
        if(!L.doneIds.includes(item.id)){L.doneIds.push(item.id);L.done++;}
      }
    }
  }
  return 'settled';
}
export function pickBankIds(d,n,rand,excludeIds=[],doneIds=[]){
  var pool=[],modes=selModes(d);
  if(coreReady()){
    pool=coreCall('pickPool',{items:d.items,modes,exclude:excludeIds});
    if(rand)shuffle(pool);
    return coreCall('pickLimit',{pool,limit:n,doneIds});
  }
  for(var it of d.items){if(needsLearning(it,modes)&&!excludeIds.includes(it.id))pool.push(it.id);}
  if(rand)shuffle(pool);
  var picked=[];
  for(var id of pool){
    if(doneIds.includes(id)){picked.push(id);continue;}
    if(n>0){picked.push(id);n--;}
  }
  return picked;
}
export function pickBankWords(rand){
  var d=curDeck();if(!d)return;
  var today=todayStr(),L=learnInfo(d,today),left=learnLeft(d,today);
  var ids=pickBankIds(d,left,rand,L.ids,L.doneIds);
  if(!ids.length){toast(left?'所选题型没有可挑的未学词':'学习名额已用完，所选题型没有可免费补测的词');return;}
  for(var i=0;i<ids.length;i++)L.ids.push(ids[i]);
  save();renderHome();
  toast((rand?'🎲 已随机挑 ':'🔢 已按顺序挑 ')+ids.length+' 词加入今日学习');
}
export function addToLearn(id){
  var d=curDeck();if(!d)return;
  var today=todayStr(),L=learnInfo(d,today);
  if(!needsLearning(itemById(d,id),selModes(d))){toast('该词没有所选的未学题型');return;}
  if(L.ids.indexOf(id)>=0){toast('已在今日学习清单里');return;}
  if(learnLeft(d,today)<=0&&!L.doneIds.includes(id)){toast('今日学习上限已到，仍可补测当天已计过的词');return;}
  L.ids.push(id);save();toast('已加入今日学习');renderLib();
}
export function goPickManual(){UI.pickMode=true;UI.libFilter='all';nav('p-lib');}
export function exitPickMode(){UI.pickMode=false;renderHome();nav('p-home');}
export function setLibFilter(f){UI.libFilter=f;UI.selLib=0;renderLib();}
export function goLearn(){
  var d=curDeck();if(!d)return;
  var today=todayStr(),L=learnInfo(d,today);
  if(deckSession(d,'learn',today)||L.ids.some(id=>itemById(d,id)))startLearn();
  else{toast('先挑词：手动 / 随机 / 顺序');goPickManual();}
}
export function startLearn(){
  var d=curDeck();
  if(!d){show('p-decks');return;}
  var today=todayStr();
  if(normalizeDeck(d,today))save();
  var s=deckSession(d,'learn',today);
  if(s){activateSession(d,s);save();nav('p-review');return;}
  var modes=selModes(d);
  if(!modes.length){toast('先在首页勾选至少一个测试');return;}
  var L=learnInfo(d,today),byId=indexItems(d),ids=L.ids.filter(id=>needsLearning(byId[id],modes));
  if(!ids.length){toast('清单没有所选的未学题型，请调整题型或挑词');return;}
  var tasks=[];
  if(coreReady())tasks=coreCall('round',{groups:shuffledGroups(ids,modes),items:byId,session:{kind:'learn',date:today}});
  else for(var m of modes){for(var id of shuffle(ids.slice())){if(byId[id].m[m]===undefined)tasks.push({id:id,m:m});}}
  activateSession(d,{kind:'learn',date:today,modes:modes,wordIds:ids,round:1,modeRound:initModeRound(modes),idx:0,firstTry:{},failed:{},passed:{},settled:{},phase:'ask',judge:null,answer:'',spoken:null,retrying:null,tasks:tasks});
  save();
  nav('p-review');
}
/* ---- TXT 导入导出 ---- */
export function parseTxtImport(text){
  if(coreReady()){
    const lines=String(text??'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
      const fields=line.split(/[|｜]/);
      if(fields.length<2)return null;
      const word=fields.shift().trim();
      const meanings=fields.join('|').trim().split('/').map(part=>part.trim()).filter(Boolean);
      return {word,meanings};
    });
    const result=coreCall('txtRows',{lines});
    return result.rows.length?{ok:true,...result}:{ok:false,err:'没有可用行：每行要「英文 | 中文」'};
  }
  var rows=[],bad=0;
  var lines=String(text==null?'':text).split(/\r?\n/);
  for(var i=0;i<lines.length;i++){
    var line=lines[i].trim();
    if(!line)continue;
    var p=line.split(/[|｜]/);
    if(p.length<2){bad++;continue;}
    var en=p.shift().trim(),cn=p.join('|').trim();
    if(!en||!cn){bad++;continue;}
    var ms=cn.split('/').map(function(s){return s.trim();}).filter(Boolean); /* 只认 / 分含义，，、;等保留在含义文本里 */
    if(!ms.length){bad++;continue;}
    rows.push({word:en,meanings:ms});
  }
  if(!rows.length)return {ok:false,err:'没有可用行：每行要「英文 | 中文」'};
  return {ok:true,rows:rows,skipped:bad};
}
export function exportTxtText(items){
  if(coreReady())return coreCall('txtText',{items});
  var L=[];
  for(var i=0;i<items.length;i++)L.push(items[i].word+' | '+items[i].meanings.join(' / '));
  return L.join('\n');
}
export function txtFileName(d){
  var n=String((d&&d.name)||'deck').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,40);
  return 'vocab-'+n+'-'+todayStr().replace(/-/g,'')+'.txt';
}
export function deckStats(d,modes,today){
  if(coreReady())return coreCall('stats',{items:d.items,modes,today});
  var total=d.items.length,due=0,done=0,bank=0;
  for(var i=0;i<d.items.length;i++){
    var it=d.items[i];
    if(isBankItem(it)){bank++;continue;}
    var pend=false,ok=false;
    for(var j=0;j<modes.length;j++){
      var st=it.m[modes[j]];if(!st)continue;
      var todayPassed=(st.last===today);
      if(st.next<=today&&!todayPassed)pend=true;
      if(todayPassed)ok=true;
    }
    if(pend)due++;else if(ok)done++;
  }
  return {total:total,due:due,done:done,bank:bank};
}
export function dueCountByMode(d,today){
  if(coreReady())return coreCall('dueByMode',{items:d.items,modes:MODES,today});
  var o={A:0,B:0,C:0};
  for(var i=0;i<d.items.length;i++){for(var j=0;j<MODES.length;j++){var m=MODES[j],st=d.items[i].m[m];if(st&&st.next<=today&&st.last!==today)o[m]++;}}
  return o;
}
/* 该词库当前勾选的模式，按 A→B→C 顺序返回数组 */
export function selModes(d){
  var a=[];
  for(var i=0;i<MODES.length;i++){if(d.modes[MODES[i]])a.push(MODES[i]);}
  return a;
}
/* 复习中途加模式：为当天所有到期词补该模式的对，追加到当前轮尾部；这些对以「首次答题」作为它自己的第一轮 */
export function addModeToSession(d,s,m){
  if(!s||MODES.indexOf(m)<0||s.modes.indexOf(m)>=0)return 0;
  if(coreReady()){
    var result=coreCall('addMode',{session:s,items:indexItems(d),mode:m});
    if(result.count)Object.assign(s,result.session);
    return result.count;
  }
  var byId=indexItems(d),added=[];
  for(var i=0;i<s.wordIds.length;i++){
    var it=byId[s.wordIds[i]];
    if(!it)continue;
    if(taskEligible(s,it,m)&&!s.passed[pk(it.id,m)]){var t={id:it.id,m:m};s.tasks.push(t);added.push(t);}
  }
  if(added.length){s.modes.push(m);s.modes.sort(function(a,b){return MODES.indexOf(a)-MODES.indexOf(b);});}
  return added.length;
}
function taskEligible(s,it,m){
  if(!it)return false;
  var st=it.m[m];
  return s.kind==='learn'?st===undefined:!!st&&st.next<=s.date;
}
function resetPrompt(s){
  s.phase='ask';s.answer='';s.judge=null;s.retrying=null;s.spoken=null;
}
export function pruneSession(d,s){
  if(!s)return false;
  if(coreReady()){
    var result=coreCall('prune',{session:s,items:indexItems(d)});
    if(result.changed)Object.assign(s,result.session);
    return result.changed;
  }
  var byId=indexItems(d),current=s.tasks[s.idx];
  var tasks=s.tasks.filter((t,i)=>i<s.idx||taskEligible(s,byId[t.id],t.m));
  var changed=tasks.length!==s.tasks.length;
  if(changed){
    s.tasks=tasks;
    if(current!==tasks[s.idx])resetPrompt(s);
  }
  for(var key in s.failed){
    var split=key.lastIndexOf('|');
    if(!taskEligible(s,byId[key.slice(0,split)],key.slice(split+1))){delete s.failed[key];changed=true;}
  }
  return changed;
}
/* 删词：把它当天剩下的所有对清掉，并保持当前进度不错位 */
export function removeItemFromSession(s,id){
  if(!s)return;
  if(coreReady()){Object.assign(s,coreCall('removeItem',{session:s,id}).session);return;}
  if(s.tasks[s.idx]?.id===id)resetPrompt(s);
  var kept=[],removedBefore=0;
  for(var i=0;i<s.tasks.length;i++){
    if(s.tasks[i].id===id){if(i<s.idx)removedBefore++;continue;}
    kept.push(s.tasks[i]);
  }
  s.tasks=kept;
  s.idx=Math.max(0,s.idx-removedBefore);
  var pre=id+'|';
  for(var k in s.firstTry){if(k.indexOf(pre)===0)delete s.firstTry[k];}
  for(var k2 in s.failed){if(k2.indexOf(pre)===0)delete s.failed[k2];}
  for(var k3 in s.passed){if(k3.indexOf(pre)===0)delete s.passed[k3];}
  for(var k4 in s.settled){if(k4.indexOf(pre)===0)delete s.settled[k4];}
  var wi=s.wordIds.indexOf(id);if(wi>=0)s.wordIds.splice(wi,1);
}
/* 导入校验：只认 v2 标准格式 */
export function validateImport(obj){
  var status=coreReady()?coreCall('importHeader',{input:obj&&typeof obj==='object'&&!Array.isArray(obj)
      ?{format:obj.format==='vocab-deck'?'vocab-deck':null,version:obj.version===2?2:null,itemsArray:Array.isArray(obj.items)}
      :null})
    :(!obj||typeof obj!=='object'||Array.isArray(obj)||obj.format!=='vocab-deck'||obj.version!==2?'format':(Array.isArray(obj.items)?'ok':'items'));
  if(status==='format')return {ok:false,err:'不是 v2 词库文件（格式：vocab-deck v2）'};
  if(status==='items')return {ok:false,err:'文件里没有 items 数组'};
  var today=todayStr(),items=[];
  for(var i=0;i<obj.items.length;i++){var it=sanitizeItem(obj.items[i],today);if(it)items.push(it);}
  if(!items.length)return {ok:false,err:'items 里没有可用词条（每条要有 word）'};
  return {ok:true,name:(typeof obj.name==='string'&&obj.name.trim())?obj.name.trim():'导入词库',items:items,skipped:obj.items.length-items.length,
    intervals:obj.intervals,maxLevel:obj.maxLevel,dailyLimit:obj.dailyLimit};
}
function answerText(text){return String(text??'').trim().replace(/\s+/g,' ');}
export function answerMatches(correct,user){
  var a=answerText(correct).toLowerCase(),b=answerText(user).toLowerCase();
  return coreReady()?coreCall('equal',{a,b}):a===b;
}
export function answerDiff(correct,user){
  var expected=Array.from(answerText(correct)),entered=Array.from(answerText(user));
  var a=expected.map(ch=>ch.toLowerCase()),b=entered.map(ch=>ch.toLowerCase());
  var sameAnswer=answerMatches(correct,user);
  function cell(ch,same){
    if(ch===undefined)return '<span class="diff-bad" aria-label="缺位">—</span>';
    if(ch===' '&&!same)return '<span class="diff-bad" aria-label="空格">·</span>';
    return '<span class="'+(same?'diff-ok':'diff-bad')+'">'+(ch===' '?'&nbsp;':esc(ch))+'</span>';
  }
  if(coreReady()){
    var aligned=coreCall('align',{expected:a,entered:b,sameAnswer});
    return {correct:aligned.map(([x,,same])=>cell(expected[x],same)).join(''),user:aligned.map(([,y,same])=>cell(entered[y],same)).join('')};
  }
  var distances=[];
  if(!sameAnswer){
    for(var i=0;i<=a.length;i++){
      var row=new Uint32Array(b.length+1);
      row[0]=i;
      for(var j=1;j<=b.length;j++){
        row[j]=i===0?j:Math.min(distances[i-1][j]+1,row[j-1]+1,distances[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
      }
      distances.push(row);
    }
  }
  var expectedLine=[],enteredLine=[];
  var x=a.length,y=b.length;
  while(x||y){
    var same=x>0&&y>0&&(sameAnswer||a[x-1]===b[y-1]);
    if(x>0&&y>0&&(sameAnswer||distances[x][y]===distances[x-1][y-1]+(same?0:1))){
      expectedLine.push(cell(expected[--x],same));
      enteredLine.push(cell(entered[--y],same));
    }else if(x>0&&(y===0||distances[x][y]===distances[x-1][y]+1)){
      expectedLine.push(cell(expected[--x],false));
      enteredLine.push(cell(undefined,false));
    }else{
      expectedLine.push(cell(undefined,false));
      enteredLine.push(cell(entered[--y],false));
    }
  }
  return {correct:expectedLine.reverse().join(''),user:enteredLine.reverse().join('')};
}

