// ui-review.js —— 机械搬迁自 vocabulary.html v2.7（L1808-2009），函数体零改动
import { MODES, MODE_NAME, MODE_SHORT } from './config.js';
import { coreCall, coreReady } from './core-bridge.js';
import { $, ask, curDeck, toast } from './feedback.js';
import { activateSession, addModeToSession, answerDiff, answerMatches, buildRound1, buildRoundN, cShowEnglish, deckSession, indexItems, initModeRound, itemById, judgeOutcome, normalizeDeck, pruneSession, selModes, settleLearn, settlePair } from './model-engine.js';
import { save } from './storage.js';
import { ttsSpeak } from './tts.js';
import { goBack, nav, show } from './ui-decks.js';
import { esc, pk, todayStr } from './util.js';

/* ===================== 复习 ===================== */
export function curTask(s){return (s&&s.tasks&&s.idx<s.tasks.length)?s.tasks[s.idx]:null;}
function canForcePass(s,key){return !s.settled[key]&&(s.phase!=='ask'||s.firstTry[key]==='err');}
export function startReview(){
  var d=curDeck();
  if(!d){show('p-decks');return;}
  var today=todayStr();
  if(normalizeDeck(d,today))save();
  var s=deckSession(d,'review',today);
  if(s){activateSession(d,s);save();nav('p-review');return;}
  var modes=selModes(d);
  if(!modes.length){toast('先在首页勾选至少一个测试');return;}
  var byId=indexItems(d),ids=[];
  for(var k=0;k<d.items.length;k++)ids.push(d.items[k].id);
  var tasks=buildRound1(ids,modes,byId,today);   /* 内部已按模式各自洗牌 */
  if(!tasks.length){toast('今天没有需要复习的内容');return;}
  activateSession(d,{kind:'review',date:today,modes:modes,wordIds:ids,round:1,modeRound:initModeRound(modes),idx:0,firstTry:{},failed:{},passed:{},settled:{},phase:'ask',judge:null,answer:'',spoken:null,retrying:null,tasks:tasks});
  save();
  nav('p-review');
}
export function renderReview(){
  var d=curDeck();
  if(!d){show('p-decks');return;}
  var s=d.session;
  if(s&&s.date!==todayStr()){d.session=null;s=null;save();}
  if(!s){show('p-home');return;}
  if(pruneSession(d,s))save();
  if(s.idx>=s.tasks.length){endRound();return;}
  var t=s.tasks[s.idx],it=itemById(d,t.id);
  var mTot=0,mLeft=0;
  for(var ri=0;ri<s.tasks.length;ri++){if(s.tasks[ri].m===t.m){mTot++;if(ri>=s.idx)mLeft++;}}
  $('rev-round').textContent=(s.kind==='learn'?'学习新词':'今日复习')+' · '+t.m+'「'+MODE_NAME[t.m]+'」· 第 '+(s.modeRound[t.m]||1)+' 轮 · 本轮剩 '+mLeft+' / '+mTot+' 题'+((s.retrying===pk(t.id,t.m))?' · 🔄 重测本题（答对才继续）':'');
  var ch='';
  for(var i=0;i<MODES.length;i++){
    var m=MODES[i],on=s.modes.indexOf(m)>=0;
    if(on)ch+='<div class="chip on lock">'+MODE_SHORT[m]+'<small>本次已选</small></div>';
    else ch+='<button class="chip" onclick="addModeNow(\''+m+'\')">+ '+MODE_SHORT[m]+'<small>点此加入 · <span class="kbd">'+(i+1)+'</span></small></button>';
  }
  $('rev-chips').innerHTML=ch;
  var html='<div class="label">'+t.m+' · '+MODE_NAME[t.m]+'</div>';
  if(t.m==='A')html+='<div class="prompt">'+esc(it.meanings.join(' / '))+'</div>';
  else if(cShowEnglish(t.m,s.phase))html+='<div class="prompt mono">'+esc(it.word)+'</div>';
  else html+='<div class="prompt" style="font-size:19px;color:#9ca3af">🔊 听发音，想中文</div>';
  if(t.m==='C')html+='<button class="btn btn-sm" onclick="replayTTS()">🔊 重听 <span class="kbd">R</span></button>';
  if(s.phase!=='ask')html+='<div class="answer">'+esc(it.meanings.join(' / '))+'</div>';
  $('rev-card').innerHTML=html;

  var a='';
  var forceButton='<button class="btn" onclick="continueTask(true)" aria-keyshortcuts="Control+Enter">强制一遍过 <span class="kbd">Ctrl+Enter</span></button>';
  if(s.phase==='ask'){
    if(t.m==='A'){
      a='<div class="card"><input id="rev-input" type="text" placeholder="输入英文，按 Enter 提交" value="'+esc(s.answer||'')+'" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn btn-primary" onclick="submitA()">提交 <span class="kbd">Enter</span></button></div>';
    }else{
      a='<div class="card"><button class="btn btn-primary" onclick="revealAnswer()">显示答案 <span class="kbd">Enter</span></button></div>';
    }
    if(canForcePass(s,pk(t.id,t.m)))a+=forceButton;
  }else{
    a='<div class="card">';
    if(s.phase==='judge'){
      var txt=(t.m==='A')?(s.judge?'✅ 判定：正确':'❌ 判定：错误'):(s.judge?'✅ 你判：对':'❌ 你判：错');
      a+='<div style="text-align:center;font-weight:700;margin-bottom:10px" class="'+(s.judge?'ok-t':'bad-t')+'">'+txt+'</div>';
    }
    if(t.m==='A'){
      var diff=answerDiff(it.word,s.answer);
      a+='<div class="exp diff-scroll"><div>正确答案</div><div class="diff-line">'+diff.correct+'</div>'+
         '<div style="margin-top:8px">你的答案</div><div class="diff-line">'+diff.user+'</div></div>';
    }else if(s.phase==='reveal'){
      a+='<div style="text-align:center;font-size:13px;color:#6b7280;margin:6px 0 8px">想对了吗？点下面的按钮</div>';
    }
    if(s.phase==='judge'&&t.m!=='A')a+='<div class="exp">中文：'+esc(it.meanings.join(' / '))+'</div>';
    a+='<div class="row"><button class="btn btn-success" onclick="setJudge(true)">✅ 对 <span class="kbd">Y</span></button>'+
       '<button class="btn btn-danger" onclick="setJudge(false)">❌ 错 <span class="kbd">N</span></button></div>';
    if(s.phase==='judge')a+='<button class="btn btn-primary" style="margin-top:8px" onclick="continueTask()">继续 <span class="kbd">Enter</span></button>';
    if(canForcePass(s,pk(t.id,t.m)))a+=forceButton;
    a+='</div>';
  }
  $('rev-actions').innerHTML=a;
  var hintPrefix=(s.retrying===pk(t.id,t.m))?'⚠️ 刚答错：本题要答对一次才继续 · ':'';
  $('rev-hint').textContent=hintPrefix+(t.m==='A'?'Enter 提交 · Y/N 改判 · Enter 继续':(t.m==='C'?'Enter/Space 显示答案 · R 重听 · Y/N 判定 · Enter 继续':'Enter/Space 显示答案 · Y/N 判定 · Enter 继续'))+' · E 改词 · X 删除 · Q 暂停';
  if(t.m==='A'&&s.phase==='ask')setTimeout(function(){var el=$('rev-input');if(el)el.focus();},60);
  if(t.m==='C'&&s.phase==='ask'){
    var key=pk(t.id,t.m)+'#'+s.round+'#'+s.idx;
    if(s.spoken!==key){s.spoken=key;setTimeout(replayTTS,150);}
  }
}
export function addModeNow(m){
  var d=curDeck(),s=d&&d.session;
  if(!s)return;
  var n=addModeToSession(d,s,m);
  save();
  toast(n?('已加入 '+m+'「'+MODE_NAME[m]+'」，补 '+n+' 题'):(s.kind==='learn'?'该题型没有可补测的未学词':'该题型今天没有到期的词'));
  renderReview();
}
export function submitA(){
  var d=curDeck(),s=d&&d.session;
  if(!s||s.phase!=='ask')return;
  var t=curTask(s);
  if(!t||t.m!=='A')return;
  var el=$('rev-input');
  if(!el)return;
  if(!el.value.trim()){toast('请输入英文');el.focus();return;}
  var it=itemById(d,t.id);
  if(!it)return;
  s.answer=el.value;
  s.judge=answerMatches(it.word,el.value);
  s.phase='judge';
  save();renderReview();
}
export function revealAnswer(){
  var d=curDeck(),s=d&&d.session;
  if(!s||s.phase!=='ask')return;
  var t=curTask(s);
  if(!t||t.m==='A')return;
  s.phase='reveal';s.judge=null;
  save();renderReview();
}
export function setJudge(v){
  var d=curDeck(),s=d&&d.session;
  if(!s||s.phase==='ask')return;
  s.judge=!!v;s.phase='judge';
  save();renderReview();
}
export function continueTask(force=false){
  var d=curDeck(),s=d&&d.session;
  var t=curTask(s),step='advance',msg='';
  if(!s||(force?(!t||!canForcePass(s,pk(t.id,t.m))):s.phase!=='judge'))return;
  if(t){
    var it=itemById(d,t.id);
    if(it){
      var key=pk(t.id,t.m);
      var act;
      if(coreReady()){
        var verdict=coreCall('verdict',{mode:t.m,judge:s.judge,retry:s.retrying===key,force,first:s.firstTry[key]});
        s.firstTry[key]=verdict.first;
        if(verdict.clearFailed)delete s.failed[key];
        act=verdict.action;
      }else{
        if(force){
          s.firstTry[key]='clean';
          delete s.failed[key];
        }
        if(!s.firstTry[key])s.firstTry[key]=s.judge?'clean':'err';
        act=force?'settle':judgeOutcome(t.m,s.judge,s.retrying===key);
      }
      if(act==='pass'){
        /* A 重测答对（补三 B 方案）：只放行、不结算；该对仍算本轮失败，进下一轮再考，下轮答对才算通过 */
        s.retrying=null;
      }else if(act==='settle'){
        s.passed[key]=1;s.retrying=null;
        if(!s.settled[key]){
          var r=(s.kind==='learn')?settleLearn(d,it,t.m,s.date):settlePair(d,it,t.m,s.firstTry[key]==='err',s.date);
          if(r!=='word-retired')s.settled[key]=1;
          if(r==='graduated')msg='🎓 '+t.m+'「'+MODE_NAME[t.m]+'」已毕业（到上限）';
          else if(r==='word-retired'){s.passed[key]=1;msg='🎓「'+it.word+'」三个模式全毕业，已移入回收站';step='stay';}
        }
      }else if(act==='retry'){
        s.failed[key]=1;s.retrying=key;step='retry';
      }else{
        s.failed[key]=1;
      }
    }
  }
  if(step==='stay'){ /* 整词已毕业，当前题已从队列移除，idx 不用动 */
    s.phase='ask';s.judge=null;s.answer='';
    save();if(msg)toast(msg);renderReview();return;
  }
  if(step==='retry'){ /* A 模式：同一词立即重测，答对才继续；仍算本轮失败 */
    s.phase='ask';s.judge=null;s.answer='';
    save();if(msg)toast(msg);renderReview();return;
  }
  s.idx++;s.phase='ask';s.judge=null;s.answer='';
  s.retrying=null;
  save();
  if(msg)toast(msg);
  if(s.idx>=s.tasks.length){endRound();return;}
  renderReview();
}
export function endRound(){
  var d=curDeck(),s=d&&d.session;
  if(!s)return;
  var pending=0;
  for(var k in s.failed){if(s.failed[k])pending++;}
  if(pending>0){
    s.round++;
    s.tasks=buildRoundN(s.wordIds,s.modes,s.failed);
    s.failed={};s.idx=0;s.retrying=null;
    var seenM={};
    for(var mi=0;mi<s.tasks.length;mi++){var mm=s.tasks[mi].m;if(!seenM[mm]){seenM[mm]=1;s.modeRound[mm]=(s.modeRound[mm]||1)+1;}}
    if(!s.tasks.length){finishSession();return;}
    save();show('p-review');return;
  }
  finishSession();
}
export function finishSession(){
  var d=curDeck();
  if(!d||!d.session)return;
  var s=d.session,learning=s.kind==='learn';
  var words=new Set(Object.keys(s.passed).filter(key=>s.passed[key]).map(key=>key.slice(0,key.lastIndexOf('|'))));
  d.session=null;
  save();
  $('done-title').textContent=learning?'本次学习完成！':'本次复习完成！';
  $('done-sub').textContent='本次通过 '+words.size+' 个词（共 '+s.round+' 轮）';
  show('p-done');
}
export function pauseReview(fromPop){
  var d=curDeck();
  if(d)save();
  if(fromPop){show('p-home');return;}
  goBack();
}
export function replayTTS(){
  var d=curDeck(),s=d&&d.session;
  if(!s)return;
  var t=curTask(s);
  if(!t||t.m!=='C')return;
  var it=itemById(d,t.id);
  if(it)ttsSpeak(it.word);
}
