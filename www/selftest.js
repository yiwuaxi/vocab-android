// selftest.js —— 机械搬迁自 vocabulary.html v2.7（L1080-1400），函数体零改动
import { INTERVALS, MAXLEVEL_DEFAULT } from './config.js';
import { ask } from './feedback.js';
import { activateSession, addModeToSession, allModesGone, blankMode, buildRound1, buildRoundN, cShowEnglish, dailyLimit, deckSession, deckStats, exportTxtText, indexItems, isBankItem, judgeOutcome, learnInfo, learnLeft, needsLearning, nextStepAfterContinue, normalizeDeck, parseTxtImport, pickBankIds, recomputeDeck, removeItemFromSession, sanitizeDeck, sanitizeItem, settleLearn, settleMode, settlePair, validateImport } from './model-engine.js';
import { DB, extBootAction, extDecision, extDeckCount, extSame, localIsEmpty } from './storage.js';
import { addDaysFrom, daysForLevel, pk } from './util.js';

/* ===================== 自检（8 组断言） ===================== */
export function mkTItem(id,cn,en,today){
  return {id:id,word:en,meanings:[cn],m:{A:blankMode(today),B:blankMode(today),C:blankMode(today)}};
}
export function mkTDeck(rows,today){
  var items=[];for(var i=0;i<rows.length;i++)items.push(mkTItem(rows[i][0],rows[i][1],rows[i][2],today));
  return {id:'td',name:'test',modes:{A:true,B:true,C:true},items:items,trash:[],session:null,intervals:INTERVALS.slice(),maxLevel:MAXLEVEL_DEFAULT};
}
export function SELFTEST(){
  var L=[],groups=0,gFail=0,checks=0,cFail=0;
  var T='2026-10-07',T2='2026-10-02';
  function g(name,fn){
    groups++;var before=cFail,bad=[];
    function c(cond,msg){checks++;if(!cond){cFail++;bad.push(msg||'fail');}}
    fn(c);
    if(cFail>before)gFail++;
    L.push((cFail>before?'❌ ':'✅ ')+name+(bad.length?'  → '+bad.join(' ; '):''));
  }
  var d1=mkTDeck([['w1','苹果','apple'],['w2','香蕉','banana'],['w3','梨','pear']],T);
  var ids1=['w1','w2','w3'],ix1=indexItems(d1);

  g('① 轮次构建：轮1 按 A→B→C 分组且每个模式各自洗牌，轮2 只含失败对且重新洗牌',function(c){
    var r1=buildRound1(ids1,['A','B','C'],ix1,T);
    c(r1.length===9,'应有 9 个对，实得 '+r1.length);
    var modesOk=r1.slice(0,3).every(function(t){return t.m==='A';})&&r1.slice(3,6).every(function(t){return t.m==='B';})&&r1.slice(6,9).every(function(t){return t.m==='C';});
    c(modesOk,'应按 A→B→C 分组：'+r1.map(function(t){return t.m;}).join());
    for(var mi=0;mi<3;mi++){
      var ids=r1.slice(mi*3,mi*3+3).map(function(t){return t.id;}).sort().join();
      c(ids==='w1,w2,w3','每组都含全部 3 词，实得 '+ids);
    }
    /* 词序随机：10 个词跑一轮，三个模式的顺序不应完全相同（概率性检查，全同概率约 1/(10!)^2） */
    var rows=[];for(var bi=0;bi<10;bi++)rows.push(['b'+bi,'义'+bi,'word'+bi]);
    var dB=mkTDeck(rows,T),idsB=[];for(var bj=0;bj<10;bj++)idsB.push('b'+bj);
    var rB=buildRound1(idsB,['A','B','C'],indexItems(dB),T);
    var ordA=rB.slice(0,10).map(function(t){return t.id;}).join(),ordB=rB.slice(10,20).map(function(t){return t.id;}).join(),ordC=rB.slice(20,30).map(function(t){return t.id;}).join();
    c(!(ordA===ordB&&ordB===ordC),'同一轮不同模式的词序应不同（概率性）：'+ordA+' | '+ordB);
    var f={};f[pk('w2','A')]=1;f[pk('w1','B')]=1;f[pk('w3','B')]=1;
    var r2=buildRoundN(ids1,['A','B','C'],f);
    c(r2.length===3,'轮2 应有 3 个对，实得 '+r2.length);
    c(r2[0].m==='A'&&r2[0].id==='w2','轮2 只有 A:w2 开头，实得 '+r2[0].m+':'+r2[0].id);
    var r2s=r2.map(function(t){return t.m+':'+t.id;}).sort().join();
    c(r2s==='A:w2,B:w1,B:w3','轮2 集合应为 A:w2+B:w1+B:w3，实得 '+r2s);
    /* 轮2 顺序必须重新洗牌：连跑 20 次，B 组两词不应保持输入顺序（固定顺序概率 2^-20） */
    var sameN=0;
    for(var t2=0;t2<20;t2++){
      var rr=buildRoundN(ids1,['A','B','C'],f);
      var bord=rr.filter(function(t){return t.m==='B';}).map(function(t){return t.id;}).join();
      if(bord==='w1,w3')sameN++;
    }
    c(sameN<20,'轮2 应每次重新洗牌（20 次全保持原序才报错，实得同序 '+sameN+' 次）');
  });

  g('② 结算：首答无错 level+2、首答有错 level=1',function(c){
    var a=mkTItem('a','苹果','apple',T);a.m.A.level=3;
    settleMode(d1,a,'A',false,T);
    c(a.m.A.level===5&&a.m.A.next===addDaysFrom(T,8),'level='+a.m.A.level+' next='+a.m.A.next);
    var b=mkTItem('b','苹果','apple',T);b.m.A.level=5;
    settleMode(d1,b,'A',true,T);
    c(b.m.A.level===1&&b.m.A.next===addDaysFrom(T,1),'level='+b.m.A.level+' next='+b.m.A.next);
    c(a.m.A.last===T&&a.m.A.next!==T,'通过后立刻写 last/next');
  });

  g('③ 间隔表 0/1/2/3/5/8/14/25/45，最少推 1 天',function(c){
    c(INTERVALS.join()==='0,1,2,3,5,8,14,25,45',INTERVALS.join());
    c(daysForLevel(INTERVALS,0)===1,'level0 最少 1 天');
    c(daysForLevel(INTERVALS,8)===45,'level8=45');
    var x=mkTItem('x','苹果','apple',T);x.m.B.level=0;
    settleMode(d1,x,'B',false,T);
    c(x.m.B.level===2&&x.m.B.next===addDaysFrom(T,2),'level='+x.m.B.level+' next='+x.m.B.next);
  });

  g('④ 顺延：到期没测 → 日期推到今天，level 不变',function(c){
    var it=mkTItem('n','苹果','apple',T2);it.m.A.level=4;it.m.A.next='2026-10-01';
    var dd={items:[it],trash:[]};
    var ch=normalizeDeck(dd,T2);
    c(ch===true&&it.m.A.next===T2&&it.m.A.level===4,'next='+it.m.A.next+' level='+it.m.A.level);
    var ch2=normalizeDeck(dd,T2);
    c(ch2===false&&it.m.A.next===T2,'重复调用不改动');
  });

  g('⑤ 任务生成 + 首页数字：到期且勾选才测，数字按词算',function(c){
    var d5=mkTDeck([['v1','苹果','apple'],['v2','香蕉','banana']],T);
    d5.items[0].m.A.next='2026-10-01';
    d5.items[0].m.B.next='2026-10-20';
    d5.items[1].m.A.next='2026-10-20';d5.items[1].m.B.next='2026-10-20';
    var t5=buildRound1(['v1','v2'],['A','B'],indexItems(d5),T).map(function(t){return t.m+':'+t.id;}).join();
    c(t5==='A:v1','勾选 A+B → '+t5);
    var t6=buildRound1(['v1','v2'],['B'],indexItems(d5),T).length;
    c(t6===0,'没到期的 B 不生成任务，实得 '+t6+' 条');
    var st=deckStats(d5,['A','B'],T);
    c(st.total===2&&st.due===1&&st.done===0,'待复习应为 1 个词，实得 '+JSON.stringify(st));
    d5.items[0].m.A.last=T;
    var st2=deckStats(d5,['A','B'],T);
    c(st2.due===0&&st2.done===1,'今天已通过应为 1 个词，实得 '+JSON.stringify(st2));
    d5.items[0].m.A.last=null;
    var st3=deckStats(d5,['B'],T);
    c(st3.due===0&&st3.done===0,'没勾的模式不计入数字，实得 '+JSON.stringify(st3));
    normalizeDeck(d5,T);
    c(d5.items[0].m.A.next===T&&d5.items[0].m.A.level===0,'到期没勾也顺延且 level 不变');
  });

  g('⑥ 中途加模式：补对，并按它自己的第一轮判 +2',function(c){
    var d6=mkTDeck([['q1','苹果','apple'],['q2','香蕉','banana']],T);
    var s6={date:T,modes:['A'],wordIds:['q1','q2'],round:1,idx:0,firstTry:{},failed:{},passed:{},settled:{},phase:'ask',judge:null,answer:''};
    s6.tasks=buildRound1(['q1','q2'],['A'],indexItems(d6),T);
    var n=addModeToSession(d6,s6,'C');
    c(n===2&&s6.tasks.length===4&&s6.tasks[2].m==='C','补 '+n+' 题，任务 '+s6.tasks.length+' 条');
    c(s6.modes.join()==='A,C',s6.modes.join());
    c(s6.firstTry[pk('q1','C')]===undefined&&s6.passed[pk('q1','C')]===undefined,'新对还没答过 → 算第一轮');
  });

  g('⑦ 删词：当天剩余对移除，当前进度不错位',function(c){
    var s7={tasks:[{id:'a',m:'A'},{id:'b',m:'A'},{id:'c',m:'A'}],idx:1,wordIds:['a','b','c'],firstTry:{},failed:{},passed:{},settled:{}};
    s7.firstTry[pk('b','A')]='err';
    removeItemFromSession(s7,'b');
    c(s7.tasks.length===2&&s7.tasks[1].id==='c'&&s7.idx===1,'tasks='+s7.tasks.length+' idx='+s7.idx);
    c(s7.wordIds.indexOf('b')<0&&s7.firstTry[pk('b','A')]===undefined,'词的会话痕迹清掉');
  });

  g('⑧ 导入校验：只认 v2 标准格式',function(c){
    var good={format:'vocab-deck',version:2,name:'我的词库',items:[{word:'apple',meanings:['苹果'],m:{A:{level:3,next:'2026-10-01',last:null}}}]};
    var v=validateImport(good);
    c(v.ok===true&&v.items.length===1&&v.items[0].m.A.level===3&&v.items[0].m.B===undefined&&v.name==='我的词库',v.err||'ok');
    var v2=validateImport([{word:'a'}]);
    c(v2.ok===false,'旧裸数组被拒');
    var v3=validateImport({format:'vocab-deck',version:1,items:[{word:'a'}]});
    c(v3.ok===false,'version 1 被拒');
    var v4=validateImport({format:'x',version:2,items:[]});
    c(v4.ok===false,'其它 JSON 被拒');
  });

  g('⑨ 到上限毕业：该模式记录被删、其他模式不受影响',function(c){
    var d9=mkTDeck([['g1','苹果','apple']],T);
    var it=d9.items[0];
    it.m.A.level=7;it.m.A.next=addDaysFrom(T,25);it.m.A.last=T;
    it.m.B.level=3;it.m.B.next=addDaysFrom(T,3);it.m.B.last=T;
    var r=settleMode(d9,it,'A',false,T);
    c(r==='graduated'&&it.m.A===null,'超过上限应删 A 记录，r='+r);
    c(it.m.B&&it.m.B.level===3&&it.m.B.next===addDaysFrom(T,3),'B 不受影响');
    c(!allModesGone(it),'还有 B/C 就不算整词毕业');
    var d9b=mkTDeck([['g2','苹果','apple']],T);
    d9b.items[0].m.A.level=6;
    var r2=settleMode(d9b,d9b.items[0],'A',false,T);
    c(r2==='settled'&&d9b.items[0].m.A.level===8,'6+2=8 未超上限应正常结算，r='+r2);
  });

  g('⑩ 三个模式全毕业 → 整词进回收站',function(c){
    var d10=mkTDeck([['h1','苹果','apple']],T);
    var it=d10.items[0];
    it.m.A=null;it.m.B=null;
    it.m.C.level=7;it.m.C.next=addDaysFrom(T,25);it.m.C.last=T;
    var r=settlePair(d10,it,'C',false,T);
    c(r==='word-retired','应返回 word-retired，实得 '+r);
    c(d10.items.length===0&&d10.trash.length===1,'词应从 items 移到 trash，items='+d10.items.length);
    c(d10.trash[0].graduated===true,'回收站里应标记 graduated');
  });

  g('⑪ 改间隔后：next = last + 新间隔[level]，过期顺延到今天',function(c){
    var d11=mkTDeck([['i1','苹果','apple'],['i2','香蕉','banana']],T);
    var a=d11.items[0],b=d11.items[1];
    a.m.A.level=2;a.m.A.last=addDaysFrom(T,-1);a.m.A.next=addDaysFrom(T,2);
    b.m.A.level=2;b.m.A.last=addDaysFrom(T,-10);b.m.A.next=addDaysFrom(T,2);
    d11.intervals=[0,1,7,20,40,60];d11.maxLevel=5;
    var st=recomputeDeck(d11,T);
    c(a.m.A.next===addDaysFrom(T,6),'last 昨天 + 新间隔 7 天 = ' + a.m.A.next);
    c(b.m.A.next===T,'已过期要顺延到今天，实得 ' + b.m.A.next);
    c(a.m.A.level===2&&a.m.A.last===addDaysFrom(T,-1),'level 与 last 不变');
    c(st.recalc>=2,'重算计数 '+st.recalc);
  });

  g('⑫ 改上限（调低）后：超出新上限的模式记录被删',function(c){
    var d12=mkTDeck([['j1','苹果','apple']],T);
    var it=d12.items[0];
    it.m.A.level=5;it.m.A.next=addDaysFrom(T,8);it.m.A.last=T;
    it.m.B.level=2;it.m.B.next=addDaysFrom(T,2);it.m.B.last=T;
    it.m.C=null;
    d12.maxLevel=3;d12.intervals=[0,1,2,3,5,8,14,25,45];
    var st=recomputeDeck(d12,T);
    c(it.m.A===null,'level 5 > 上限 3 → 删记录');
    c(it.m.B&&it.m.B.level===2,'level 2 未超上限 → 保留');
    c(it.m.C===null&&st.gradModes===1,'只有 A 被毕业，gradModes='+st.gradModes);
    c(d12.items.length===1,'还有 B 在，整词不能删');
  });

  g('⑬ A 答错立即重测 / C 未显示答案不露英文',function(c){
    c(nextStepAfterContinue('A',false)==='retry','A 答错要重测');
    c(nextStepAfterContinue('A',true)==='advance','A 答对继续下一题');
    c(nextStepAfterContinue('B',false)==='advance','B 答错进下一轮');
    c(cShowEnglish('C','ask')===false,'C 未显示答案时不露英文');
    c(cShowEnglish('C','reveal')===true,'C 显示答案后露出英文');
    c(cShowEnglish('B','ask')===true&&cShowEnglish('A','ask')===true,'A/B 照常显示');
  });

  g('⑮ 三态：全 0 级未结算 → 词库态；有进度或毕业标记都不剥',function(c){
    var a=sanitizeItem({word:'a',meanings:['甲'],m:{A:{level:0,next:T,last:null},B:{level:0,next:T,last:null}}},T);
    c(a&&isBankItem(a)===true,'全 0 级且没结算过 → 词库态');
    var b=sanitizeItem({word:'b',meanings:['乙'],m:{A:{level:1,next:T,last:T}}},T);
    c(b&&isBankItem(b)===false&&b.m.A.level===1,'有等级 → 保留在学');
    var e=sanitizeItem({word:'e',meanings:['戊'],m:{A:{level:0,next:T,last:T}}},T);
    c(e&&isBankItem(e)===false,'0 级但结算过（last 有值）→ 不剥');
    var h=sanitizeItem({word:'h',meanings:['己'],m:{A:null,B:{level:0,next:T,last:null}}},T);
    c(h&&h.m.A===null&&isBankItem(h)===false,'含毕业(null)标记 → 不剥');
    var n=sanitizeItem({word:'n',meanings:['辛']},T);
    c(n&&isBankItem(n)===true,'完全没有 m → 词库态');
  });

  g('⑯ 学习结算：level=1、next=+intervals[1]；全模式过完才离清单',function(c){
    var dd=mkTDeck([['L1','苹果','apple']],T),it=dd.items[0];
    it.m={};
    dd.learn={date:T,ids:['L1'],done:0};
    dd.session={kind:'learn',date:T,modes:['A','B'],wordIds:['L1']};
    c(settleLearn(dd,it,'A',T)==='settled'&&it.m.A.level===1&&it.m.A.next===addDaysFrom(T,1)&&it.m.A.last===T,'A 结算：'+it.m.A.level+' / '+it.m.A.next);
    c(dd.learn.ids.length===1&&dd.learn.done===0,'只过一个模式不算学完');
    settleLearn(dd,it,'B',T);
    c(dd.learn.ids.length===0&&dd.learn.done===1,'两个模式都过 → 离开清单且 done=1');
    c(isBankItem(it)===false,'学过的词不再是词库词汇');
    c(settleLearn(dd,it,'A',T)==='skip','同一对重复结算 → skip');
  });

  g('⑰ 每日学习配额 = 上限 − 清单未学完 − 已学完；跨天不结转',function(c){
    var dd=mkTDeck([['a','甲','a']],T);
    dd.dailyLimit=3;
    c(dailyLimit(dd)===3,'读到本词库设的上限 3');
    dd.learn={date:T,ids:['x','y'],done:0};
    c(learnLeft(dd,T)===1,'3-2-0=1，实得 '+learnLeft(dd,T));
    dd.learn.done=1;
    c(learnLeft(dd,T)===0,'3-2-1=0，实得 '+learnLeft(dd,T));
    dd.learn={date:T,ids:[],done:0};
    c(learnLeft(dd,T)===3,'清单空 → 满额 3');
    dd.learn={date:'2026-10-01',ids:['x'],done:9};
    c(learnLeft(dd,T)===3&&learnInfo(dd,T).ids.length===0,'跨天清空、不结转');
    dd.dailyLimit='abc';
    c(dailyLimit(dd)===20,'无效的词库上限回退到 20');
    dd.dailyLimit=0;
    c(dailyLimit(dd)===20,'上限 0 回退到 20');
  });

  g('⑱ 挑词：顺序 / 随机不重复 / 取满 / 排除已在清单的',function(c){
    var dd=mkTDeck([['b1','甲','b1'],['b2','乙','b2'],['b3','丙','b3'],['b4','丁','b4'],['b5','戊','b5']],T);
    for(var i=0;i<dd.items.length;i++)dd.items[i].m={};
    c(pickBankIds(dd,3,false).join()==='b1,b2,b3','顺序取前 3：'+pickBankIds(dd,3,false).join());
    var rr=pickBankIds(dd,4,true);
    c(rr.length===4&&rr.filter(function(x,i){return rr.indexOf(x)===i;}).length===4&&rr.filter(function(x){return ['b1','b2','b3','b4','b5'].indexOf(x)>=0;}).length===4,'随机 4 个不重复且在池子里：'+rr.join());
    c(pickBankIds(dd,99,false).length===5,'要 99 个只给 5 个');
    c(pickBankIds(dd,3,false,['b1','b2']).join()==='b3,b4,b5','排除清单里的 2 个后按顺序取 3 → '+pickBankIds(dd,3,false,['b1','b2']).join());
    c(pickBankIds(dd,2,false,['b1','b2','b3','b4','b5']).length===0,'全被排除 → 空');
  });

  g('⑲ 补三 B 方案：A 错立即重测，重测答对只放行不结算',function(c){
    c(judgeOutcome('A',false,false)==='retry','A 第一次答错 → 立即重测');
    c(judgeOutcome('A',true,true)==='pass','A 重测答对 → 放行，不结算');
    c(judgeOutcome('A',true,false)==='settle','A 第一次就答对 → 结算');
    c(judgeOutcome('B',false,false)==='fail','B 答错 → 本轮失败进下轮');
    c(judgeOutcome('B',true,false)==='settle','B 答对 → 结算');
    c(judgeOutcome('C',true,false)==='settle','C 答对 → 结算');
    c(judgeOutcome('C',false,false)==='fail','C 答错 → 本轮失败（重测只给 A）');
  });

  g('⑳ TXT：解析、坏行跳过、多义拆分、导出往返一致',function(c){
    var r=parseTxtImport('apple | 苹果\nbanana|香蕉/芭蕉\n没竖线的一行\n | 空的\ncherry ｜ 樱桃');
    c(r.ok===true&&r.rows.length===3&&r.skipped===2,'3 行可用、跳过 2 行，实得 '+r.rows.length+' / '+r.skipped);
    c(r.rows[1].meanings.length===2&&r.rows[1].meanings[1]==='芭蕉','一个词多个意思用 / 拆开');
    c(r.rows[2].word==='cherry'&&r.rows[2].meanings[0]==='樱桃','全角竖线也认');
    var dd=mkTDeck([['t1','苹果','alpha']],T);
    var txt=exportTxtText(dd.items);
    c(txt==='alpha | 苹果','导出格式：'+txt);
    var back=parseTxtImport(txt);
    c(back.ok===true&&back.rows.length===1&&back.rows[0].word==='alpha'&&back.rows[0].meanings[0]==='苹果','导出再导入：词和意思都对上');
    c(parseTxtImport('').ok===false,'空内容要报错');
  });

  g('㉑ 重算不误伤：没学过的词库词汇不能被当成毕业词扔回收站',function(c){
    var dd=mkTDeck([['k1','甲','k1'],['k2','乙','k2']],T);
    dd.items[0].m={};dd.items[1].m={};   /* 两个都是词库词汇 */
    dd.trash=[];
    var st=recomputeDeck(dd,T);
    c(dd.items.length===2&&dd.trash.length===0&&st.retired===0,'词库词汇要原地不动：items='+dd.items.length+' trash='+dd.trash.length);
    c(isBankItem(dd.items[0])===true,'还是词库态');
    var dd2=mkTDeck([['k3','丙','k3']],T);
    dd2.items[0].m={A:null,B:null,C:null};
    dd2.trash=[];
    var st2=recomputeDeck(dd2,T);
    c(dd2.items.length===0&&dd2.trash.length===1&&st2.retired===1,'真的三模式全毕业 → 照旧进回收站');
  });

  g('㉒ 外部同步口径：只有「外部更新」或「本地为空」才问；否则静默保留本地；损坏就忽略',function(c){
    var old={version:2,updatedAt:100,decks:[{id:'a',items:[1]}]};
    var neu={version:2,updatedAt:200,decks:[{id:'b',items:[2]}]};
    c(extDecision(old,neu)==='adopt','外部有效 → applyExt 采纳外部');
    c(extDecision(old,null)==='ignore','外部读不到 → 忽略');
    c(extBootAction(old,neu)==='pull','外部比本地新 → 问用户');
    c(extBootAction(neu,old)==='keep','外部比本地旧 → 静默保留本地，不弹窗');
    c(extBootAction(old,null)==='ignore','外部读不到 → 忽略');
    c(extBootAction(old,'<html>垃圾')==='ignore','外部不是对象 → 忽略');
    c(extBootAction({version:2,updatedAt:100,decks:[]},neu)==='empty','本地空词库 → 问用户');
    c(extBootAction(null,neu)==='empty','本地无文档（刚装 app）→ 问用户');
    c(extBootAction(old,{foo:1})==='ignore','外部结构不对 → 忽略');
    /* 每天打开不弹窗的关键：learn/session/时间戳每天必变，内容相同必须判 same */
    var mk=function(ts,learnDate,level){
      return {version:2,updatedAt:ts,ping:{writtenAt:ts},
        decks:[{id:'a',name:'t',modes:{A:true,B:true,C:true},intervals:[0,1],maxLevel:8,
          items:[{id:'i1',word:'w',meanings:['w'],m:{A:{level:level,next:'2026-11-04',last:null}}}],
          trash:[],
          session:(learnDate?{date:learnDate,kind:'review',modes:['A'],wordIds:['i1'],round:1,modeRound:{},tasks:[],idx:0,firstTry:{},failed:{},passed:{},settled:{},phase:'ask',judge:null,answer:'',spoken:null,retrying:null}:null),
          learn:{date:learnDate||'2026-11-04',ids:[],done:0},createdAt:1,updatedAt:1}],
        openDeck:null};
    };
    var A=mk(100,'2026-11-03',1),B=mk(200,'2026-11-04',1);   /* B 只变了时间戳/learn/session */
    c(extSame(A,B)===true,'时间戳/learn/session 不同、真实内容相同 → 视为相同（每天打开不再弹窗）');
    c(extBootAction(A,B)==='same','同上 → same，不问');
    B.decks[0].items[0].m.A.level=2;
    c(extSame(A,B)===false,'真实进度不同 → 不相同');
    c(extBootAction(A,B)==='pull','内容不同且外部更新 → 问用户');
    c(extBootAction(B,A)==='keep','内容不同但外部更旧 → 静默保留本地');
    var savedDoc=DB.doc;
    DB.doc={decks:[{id:'x',items:[1]}]};c(localIsEmpty()===false,'本地有词库 → 不算空');
    DB.doc={decks:[]};c(localIsEmpty()===true,'本地空词库 → 视为空');
    DB.doc=null;c(localIsEmpty()===true,'本地无文档 → 视为空');
    DB.doc=savedDoc;
    c(extDeckCount({decks:[{items:[1,2,3]},{items:[]}]})===3,'词条计数');
  });

  g('㉓ 部分题型毕业、满额补测和学习中加题型',function(c){
    var d=mkTDeck([['p','苹果','apple'],['q','梨','pear']],T),it=d.items[0];
    it.m={};d.items[1].m={};
    d.dailyLimit=1;
    d.learn={date:T,ids:['p'],done:0,doneIds:[]};
    d.session={kind:'learn',date:T,modes:['B'],wordIds:['p'],tasks:[],passed:{}};
    settleLearn(d,it,'B',T);
    c(learnLeft(d,T)===0&&needsLearning(it,['A']),'只学 B，A 仍未学习，配额已用完');
    d.modes={A:true,B:true,C:false};
    c(pickBankIds(d,0,false,[],d.learn.doneIds).join()==='p','满额仍可重新挑当天已学的词');
    d.learn.ids.push('p');
    c(addModeToSession(d,d.session,'A')===1,'学习中途只为未学 A 补一题');
    settleLearn(d,it,'A',T);
    c(it.m.A.level===1&&d.learn.done===1&&d.learn.ids.length===0,'补测为 1 级，同一词当天只计一次');
    it.m.B.level=d.maxLevel;
    c(settlePair(d,it,'B',false,T)==='graduated'&&!allModesGone({m:{B:null}})&&!d.trash.length,'只有 B 毕业不会把整词归档');
    c(settleLearn(d,it,'B',T)==='skip','毕业题型不能当未学题型重复学习');
  });

  g('㉔ 独立会话保存、跨日及当前题删除',function(c){
    var d=mkTDeck([['p','苹果','apple'],['q','梨','pear']],T);
    var review={kind:'review',date:T,modes:['B'],wordIds:['p','q'],tasks:[{id:'p',m:'B'},{id:'q',m:'B'}],idx:0,phase:'judge',judge:true,answer:'apple',firstTry:{},failed:{},passed:{},settled:{}};
    var learn={...review,kind:'learn',modes:['A'],tasks:[{id:'p',m:'A'}],phase:'ask'};
    d.session=review;
    activateSession(d,learn);
    c(deckSession(d,'review',T)===review&&d.session===learn,'学习入口保留原复习进度');
    var loaded=sanitizeDeck(JSON.parse(JSON.stringify(d)),T);
    c(loaded.session.kind==='learn'&&loaded.pausedSession.phase==='judge','重载保留两个队列和作答阶段');
    loaded.session=null;
    activateSession(loaded,learn);
    c(deckSession(loaded,'review',T)?.phase==='judge','完成一轮学习后再开学习也保留已暂停的复习');
    activateSession(loaded,deckSession(loaded,'review',T));
    removeItemFromSession(loaded.session,'p');
    c(loaded.session.tasks[0].id==='q'&&loaded.session.phase==='ask'&&loaded.session.answer==='','删当前题清除原判定');
    c(normalizeDeck(loaded,addDaysFrom(T,1))&&!loaded.session&&!loaded.pausedSession,'跨日过期两个队列');
  });

  g('㉕ 词库配置隔离、旧库迁移与 JSON 配置读取',function(c){
    var a=sanitizeDeck({intervals:[0,2,4],maxLevel:2},T,7);
    var b=sanitizeDeck({intervals:[0,6,9],maxLevel:1,dailyLimit:3},T,7);
    c(dailyLimit(a)===7&&dailyLimit(b)===3&&dailyLimit(sanitizeDeck({},T))===20,'旧库继承、新库默认及显式设置');
    a.intervals[1]=8;a.dailyLimit=11;
    var item=mkTItem('p','苹果','apple',T);
    var dump={format:'vocab-deck',version:2,name:'A',items:[item],intervals:a.intervals,maxLevel:a.maxLevel,dailyLimit:a.dailyLimit};
    var restored=sanitizeDeck(validateImport(dump),T);
    c(restored.intervals[1]===8&&restored.maxLevel===2&&restored.dailyLimit===11&&b.intervals[1]===6&&b.dailyLimit===3,'往返后配置与另一词库独立');
    c(!extSame({decks:[b]},{decks:[{...b,dailyLimit:9}]}),'完整同步可识别只改学习上限');
  });

  L.push('');
  L.push('结果：'+groups+' 组断言，通过 '+(groups-gFail)+' 组，失败 '+gFail+' 组；共 '+checks+' 项检查，失败 '+cFail+' 项。');
  return {lines:L,groups:groups,pass:groups-gFail,fail:gFail,checks:checks,checksFail:cFail,ok:(gFail===0&&cFail===0)};
}

