// 拆分后验证：导入 main.js（拉起全部模块）+ 跑 SELFTEST
import assert from 'node:assert/strict';
import './main.js';
import * as model from './model-engine.js';
import * as st from './selftest.js';
import {coreReady, prepareCore} from './core-bridge.js';

// 固定随机数和日期，同时走旧规则与新核心的公开适配函数。
function paritySample() {
  const random = Math.random;
  Math.random = () => 0.25;
  try {
    const today = '2024-02-29';
    const a = {id:'x|1',word:'Alpha',meanings:['甲'],m:{A:{level:2,next:today,last:null},B:null}};
    const b = {id:'y',word:'Beta',meanings:['乙'],m:{}};
    const d = {dailyLimit:1,intervals:[0,1,2,3,5,8,14],maxLevel:6,modes:{A:true,B:false,C:true},items:[a,b]};
    const sample = [' a　lot\t', 'ALOT', 'İ', 'ΟΣ', '🙂字', '<&>'];
    const answers = sample.map(expected=>sample.map(entered=>[
      model.answerMatches(expected,entered),model.answerDiff(expected,entered)
    ]));
    d.learn={date:today,ids:['x|1'],done:1,doneIds:['x|1']};
    const tasks=model.buildRound1(['x|1','y'],['A','B'],model.indexItems(d),today);
    const failed=model.buildRoundN(['x|1','y'],['A'],{'x|1|A':1});
    const grade=model.settleMode(d,a,'A',false,today);
    return {answers,tasks,failed,grade,state:a.m,stats:model.deckStats(d,['A','C'],today),
      picked:model.pickBankIds(d,0,true,[],d.learn.doneIds),free:model.learnLeft(d,today),
      txt:model.parseTxtImport('bad\n apple ｜ 苹果 / 果实 \n pear| 梨 | 梨树 '),
      lookup:model.findByWord(d,' ALPHA ').id};
  } finally { Math.random=random; }
}
if (!process.argv.includes('--legacy')) {
  const baseline = paritySample();
  const fallback = await import('./core-bridge.js?test=startup-fallback');
  let starts=0;
  assert.equal(await fallback.prepareCore(async()=>{starts++;throw Error('offline test');}),false);
  assert.equal(await fallback.prepareCore(async()=>{starts++;}),false);
  assert.equal(starts,1);
  assert.equal(fallback.coreReady(),false);
  assert.ok(await prepareCore(), '正式验证需要编译好的 vocab-core.mjs 和 vocab-core.wasm');
  assert.ok(coreReady());
  assert.deepEqual(paritySample(),baseline);
  console.log('WASM 初始化、启动失败回退和新旧规则对照通过');
}
const r = st.SELFTEST();
console.log(r.lines.join('\n'));
console.log(`\n结果：${r.groups} 组，通过 ${r.pass}，失败 ${r.fail}；${r.checks} 项检查，失败 ${r.checksFail} 项。ok=${r.ok}`);
if (!r.ok) process.exit(1);
// 关键全局还在（window 桥逻辑等价物：main.js 的导出合集）
