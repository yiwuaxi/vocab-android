// ui-lib.js —— 机械搬迁自 vocabulary.html v2.7（L2404-2589），函数体零改动
import { MODES, MODE_SHORT } from './config.js';
import { coreCall, coreReady } from './core-bridge.js';
import { $, ask, closeModal, curDeck, showModal, toast } from './feedback.js';
import { addToLearn, dailyLimit, exitPickMode, isBankItem, itemById, learnLeft, needsLearning, removeItemFromSession, selModes, setLibFilter } from './model-engine.js';
import { UI } from './state.js';
import { save } from './storage.js';
import { show } from './ui-decks.js';
import { openEdit } from './ui-modal.js';
import { renderReview } from './ui-review.js';
import { esc, norm, todayStr } from './util.js';

/* ===================== 词库 / 回收站 ===================== */
export function setLibSearch(value){
  UI.libSearch=value;
  UI.selLib=0;
  renderLib();
}
export function renderLib(){
  var d=curDeck();
  if(!d){show('p-decks');return;}
  var input=$('lib-search');
  if(input.value!==UI.libSearch)input.value=UI.libSearch;
  $('lib-search-clear').hidden=!UI.libSearch;
  var query=norm(UI.libSearch);
  var matched=query&&coreReady()?new Set(coreCall('searchRows',{query,rows:d.items.map(it=>[norm(it.word),...it.meanings.map(norm)])})):null;
  var today=todayStr(),arr=[],nBank=0,nReview=0,modes=selModes(d);
  for(var i=0;i<d.items.length;i++){
    var it=d.items[i],mn='9999-99-99',bank=isBankItem(it);
    if(UI.pickMode&&!needsLearning(it,modes))continue;
    if(bank)nBank++;else nReview++;
    if(!bank){for(var j=0;j<MODES.length;j++){var s0=it.m[MODES[j]];if(s0&&s0.next<mn)mn=s0.next;}}
    if(UI.libFilter==='bank'&&!bank)continue;
    if(UI.libFilter==='review'&&bank)continue;
    if(matched?!matched.has(i):(query&&!norm(it.word).includes(query)&&!it.meanings.some(meaning=>norm(meaning).includes(query))))continue;
    arr.push({it:it,mn:mn,bank:bank});
  }
  arr.sort(function(a,b){
    if(a.bank!==b.bank)return a.bank?1:-1;   /* 词库词汇（还没学）排最后 */
    if(a.mn!==b.mn)return a.mn<b.mn?-1:1;
    var x=norm(a.it.word),y=norm(b.it.word);
    return x<y?-1:(x>y?1:0);
  });
  UI.libOrder=[];
  for(var k=0;k<arr.length;k++)UI.libOrder.push(arr[k].it.id);
  if(UI.selLib>=arr.length)UI.selLib=Math.max(0,arr.length-1);
  var fc=[['all','全部',nBank+nReview],['review','在学',nReview],['bank','词库',nBank]],ch='';
  for(var f=0;f<fc.length;f++){
    ch+='<button class="chip'+(UI.libFilter===fc[f][0]?' on':'')+'" onclick="setLibFilter(\''+fc[f][0]+'\')">'+fc[f][1]+'<small>'+fc[f][2]+' · <span class="kbd">F</span></small></button>';
  }
  $('lib-chips').innerHTML=ch;
  var pb=$('pick-bar');
  if(pb){
    if(UI.pickMode){
      pb.style.display='block';
      pb.innerHTML='<div style="font-size:15px;font-weight:700;margin-bottom:6px">✋ 挑词模式</div>'+
        '<div class="hint" style="text-align:left;margin-bottom:10px">点 ➕（P）加入所选题型中的未学题。今天还能挑 '+learnLeft(d,today)+' 个新词（本库上限 '+dailyLimit(d)+'）；当天已计过的词可继续补测。</div>'+
        '<button class="btn btn-primary" onclick="exitPickMode()">✅ 挑完了，回首页 <span class="kbd">Q</span></button>';
    }else pb.style.display='none';
  }
  var h='';
  if(!arr.length)h='<div class="card" style="text-align:center;color:#6b7280">'+(query?'没有匹配的词条':(UI.pickMode?'这个筛选下没有所选题型的未学词':(d.items.length?'这个筛选下没有词条':'词库是空的')))+'</div>';
  for(var q=0;q<arr.length;q++){
    var it2=arr[q].it,tags='',isBank=arr[q].bank;
    tags+=isBank?'<span class="tag">📚 词库词汇（还没学）</span>':'';
    for(var r=0;r<MODES.length;r++){
      var m=MODES[r],st=it2.m[m];
      if(st===undefined){tags+='<span class="tag">'+m+' 未学习</span>';continue;}
      if(st===null){tags+='<span class="tag done">'+m+' 已毕业</span>';continue;}
      var cls=(st.last===today)?'done':(st.next<=today?'due-now':'');
      tags+='<span class="tag '+cls+'">'+m+' 在学 Lv'+st.level+' · '+st.next.slice(5)+'</span>';
    }
    var plus=UI.pickMode?'<button class="ib" title="加入今日学习（P）" onclick="event.stopPropagation();addToLearn(\''+it2.id+'\')">➕<span class="ib-k">P</span></button>':'';
    h+='<div class="item'+(q===UI.selLib?' sel':'')+'" onclick="selRow(\'lib\','+q+')">'+
      '<div class="text"><div class="en">'+esc(it2.word)+'</div><div class="cn">'+esc(it2.meanings.join(' / '))+'</div><div class="tags">'+tags+'</div></div>'+
      '<div class="acts">'+plus+'<button class="ib" title="编辑（E）" onclick="event.stopPropagation();openEdit(\''+it2.id+'\')">✏️<span class="ib-k">E</span></button>'+
      '<button class="ib del" title="删除（X）" onclick="event.stopPropagation();askDeleteItem(\''+it2.id+'\')">✕<span class="ib-k">X</span></button></div></div>';
  }
  $('lib-list').innerHTML=h;
  var tn=(d.trash&&d.trash.length)?('('+d.trash.length+')'):'';
  $('trash-count').textContent=tn;
}
export function renderTrash(){
  var d=curDeck();
  if(!d){show('p-decks');return;}
  var tr=d.trash||[],h='';
  if(!tr.length)h='<div class="card" style="text-align:center;color:#6b7280">回收站是空的</div>';
  UI.trashOrder=[];
  for(var i=0;i<tr.length;i++)UI.trashOrder.push(tr[i].id);
  if(UI.selTrash>=tr.length)UI.selTrash=Math.max(0,tr.length-1);
  for(var j=0;j<tr.length;j++){
    var it=tr[j],tags='';
    if(it.graduated)tags+='<span class="tag done">🎓 已毕业</span>';
    for(var r=0;r<MODES.length;r++){var st=it.m[MODES[r]];tags+='<span class="tag">'+MODES[r]+(st?(' 在学 Lv'+st.level):(st===null?' 已毕业':' 未学习'))+'</span>';}
    h+='<div class="item'+(j===UI.selTrash?' sel':'')+'" onclick="selRow(\'trash\','+j+')">'+
      '<div class="text"><div class="en">'+esc(it.word)+'</div><div class="cn">'+esc(it.meanings.join(' / '))+'</div>'+
      '<div class="tags">'+tags+'<span class="tag">删于 '+esc(it.deletedAt||'')+'</span></div></div>'+
      '<div class="acts"><button class="ib" title="恢复（R）" onclick="event.stopPropagation();restoreItem(\''+it.id+'\')">♻️<span class="ib-k">R</span></button>'+
      '<button class="ib del" title="彻底删除（X）" onclick="event.stopPropagation();askPurge(\''+it.id+'\')">✕<span class="ib-k">X</span></button></div></div>';
  }
  $('trash-list').innerHTML=h;
}
export function selRow(kind,i){
  if(kind==='lib'){UI.selLib=i;renderLib();}
  else{UI.selTrash=i;renderTrash();}
}
export function moveSel(kind,d){
  if(kind==='lib'){UI.selLib=Math.max(0,Math.min(UI.libOrder.length-1,UI.selLib+d));renderLib();}
  else{UI.selTrash=Math.max(0,Math.min(UI.trashOrder.length-1,UI.selTrash+d));renderTrash();}
}
export function editSelected(){if(UI.libOrder.length)openEdit(UI.libOrder[UI.selLib]);}
export function deleteSelected(){if(UI.libOrder.length)askDeleteItem(UI.libOrder[UI.selLib]);}
export function restoreSelected(){if(UI.trashOrder.length)restoreItem(UI.trashOrder[UI.selTrash]);}
export function purgeSelected(){if(UI.trashOrder.length)askPurge(UI.trashOrder[UI.selTrash]);}
export function softDelete(d,id){
  var idx=-1;
  for(var i=0;i<d.items.length;i++){if(d.items[i].id===id){idx=i;break;}}
  if(idx<0)return null;
  var it=d.items.splice(idx,1)[0];
  it.deletedAt=todayStr();
  if(!d.trash)d.trash=[];
  d.trash.push(it);
  removeItemFromSession(d.session,id);
  removeItemFromSession(d.pausedSession,id);
  if(d.learn)d.learn.ids=d.learn.ids.filter(queued=>queued!==id);
  return it;
}
export function askDeleteItem(id){
  var d=curDeck(),it=itemById(d,id);
  if(!it)return;
  ask({title:'删除词条',text:'把「'+esc(it.word)+'」移到回收站？它今天剩下的测试会一起跳过，之后可以恢复。',ok:'移到回收站',cb:function(){
    softDelete(d,id);save();
    toast('已移到回收站');
    if(UI.page==='p-review')renderReview();else renderLib();
  }});
}
export function restoreItem(id){
  var d=curDeck(),tr=d&&d.trash;
  if(!tr)return;
  var it=null;
  for(var i=0;i<tr.length;i++){if(tr[i].id===id)it=tr[i];}
  if(!it)return;
  UI.restoreId=id;
  var lv=[];
  for(var j=0;j<MODES.length;j++){
    var st=it.m[MODES[j]];
    lv.push(MODES[j]+' '+MODE_SHORT[MODES[j]]+'：'+(st?('在学 Lv'+st.level+' · 下次 '+st.next):(st===null?'已毕业':'未学习')));
  }
  $('restore-text').innerHTML='「'+esc(it.word)+'」'+esc(it.meanings.join(' / '))+'<br>'+(it.graduated?'🎓 三个模式都毕业了，所以整词进了回收站。<br>':'')+esc(lv.join('　｜　'));
  showModal('m-restore');
}
/* 回收站两路恢复：bank=回到词库态（清空等级）；keep=保留原等级继续复习 */
export function doRestoreAsk(mode){
  var id=UI.restoreId;
  closeModal('m-restore');
  finishRestore(id,mode);
}
export function finishRestore(id,mode){
  var d=curDeck(),tr=d&&d.trash,today=todayStr();
  if(!tr||!id)return;
  var idx=-1;
  for(var i=0;i<tr.length;i++){if(tr[i].id===id){idx=i;break;}}
  if(idx<0)return;
  var it=tr.splice(idx,1)[0];
  if(coreReady()){
    it.m=coreCall('restoreModes',{states:it.m,reset:mode==='bank',today});
  }else if(mode==='bank'){
    it.m={};                                  /* 回到词库态：重新学，答对一次才有等级 */
  }else{
    for(var j=0;j<MODES.length;j++){var st=it.m[MODES[j]];if(st&&st.next<today)st.next=today;}
  }
  delete it.deletedAt;delete it.graduated;
  d.items.push(it);
  save();
  if(UI.page==='p-trash')renderTrash();else renderLib();
  toast(mode==='bank'?('♻️「'+it.word+'」已回到词库（等你要学时再挑）'):('♻️「'+it.word+'」已恢复，保留原等级'));
}
/* 一键把回收站整批放回词库（等级原样保留）——误删/误毕业时最省事 */
export function restoreAll(){
  var d=curDeck();
  if(!d||!d.trash||!d.trash.length){toast('回收站已经空了');return;}
  var n=d.trash.length;
  ask({title:'全部恢复',danger:false,text:'把回收站里 '+n+' 条全部放回词库？等级原样保留（过期的下次日期顺延到今天）。',ok:'全部恢复',cb:function(){
    var today=todayStr(),moved=d.trash.slice();
    d.trash=[];
    for(var i=0;i<moved.length;i++){
      var it=moved[i];
      if(coreReady())it.m=coreCall('restoreModes',{states:it.m,reset:false,today});
      else for(var j=0;j<MODES.length;j++){var st=it.m[MODES[j]];if(st&&st.next<today)st.next=today;}
      delete it.deletedAt;delete it.graduated;
      d.items.push(it);
    }
    save();
    renderTrash();
    toast('已恢复 '+moved.length+' 条');
  }});
}
export function askPurge(id){
  var d=curDeck(),tr=d&&d.trash;
  if(!tr)return;
  var it=null;
  for(var i=0;i<tr.length;i++){if(tr[i].id===id)it=tr[i];}
  if(!it)return;
  ask({title:'彻底删除',text:'彻底删除「'+esc(it.word)+'」？删掉就找不回来了。',ok:'彻底删除',cb:function(){
    for(var j=0;j<tr.length;j++){if(tr[j].id===id)tr.splice(j,1);}
    save();renderTrash();toast('已彻底删除');
  }});
}
export function clearTrash(){
  var d=curDeck();
  if(!d||!d.trash||!d.trash.length){toast('回收站已经空了');return;}
  ask({title:'清空回收站',text:'清空 '+d.trash.length+' 条已删词条？找不回来。',ok:'清空',cb:function(){
    d.trash=[];save();renderTrash();toast('回收站已清空');
  }});
}

