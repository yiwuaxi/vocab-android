// ui-decks.js —— 机械搬迁自 vocabulary.html v2.7（L1551-1807），函数体零改动
import { APP_VER, MODES, MODE_SHORT } from './config.js';
import { $, ask, curDeck, toast } from './feedback.js';
import { dailyLimit, deckSession, deckStats, dueCountByMode, findByWord, itemById, learnInfo, learnLeft, newItem, normalizeDeck, sanitizeDeck, selModes } from './model-engine.js';
import { HINTS, PARENT, SESS, UI } from './state.js';
import { DB, backendName, pickPrimary, renderSync, save, saveBoth, saveSettings, updateFolderWarn } from './storage.js';
import { renderTtsDiag } from './tts.js';
import { renderLib, renderTrash } from './ui-lib.js';
import { pauseReview, renderReview } from './ui-review.js';
import { esc, todayStr } from './util.js';

/* ===================== 页面切换 ===================== */
export function show(id){
  var pages=document.querySelectorAll('.page');
  for(var i=0;i<pages.length;i++)pages[i].classList.remove('active');
  var el=$(id);
  if(el)el.classList.add('active');
  UI.page=id;
  if(UI.libSearchDeck!==UI.deckId){
    UI.libSearchDeck=UI.deckId;
    UI.libSearch='';
  }
  if(id==='p-decks')renderDecks();
  else if(id==='p-home')renderHome();
  else if(id==='p-add')renderAdd();
  else if(id==='p-review')renderReview();
  else if(id==='p-lib')renderLib();
  else if(id==='p-trash')renderTrash();
  else if(id==='p-adv')renderAdv();
  window.scrollTo(0,0);
  if(!UI.hinted[id]&&HINTS[id]){UI.hinted[id]=1;toast(HINTS[id]);}
  if(id==='p-add')setTimeout(function(){var e=$('in-cn');if(e)e.focus();},80);
}
export function nav(id){
  if(UI.page===id)return;
  show(id);
  try{history.pushState({n:UI.pushed+1},'');UI.pushed++;}
  catch(e){/* file:// 或 WebView 不给 pushState 时，退回直接切页 */}
}
export function goBack(){
  if(UI.pushed>0){try{history.back();return;}catch(e){}}
  show(PARENT[UI.page]||'p-decks');
}
export function onPop(){
  if(UI.pushed>0)UI.pushed--;
  var cur=UI.page;
  if(cur==='p-done'||cur==='p-decks'){show('p-decks'===cur?(cur):'p-home');return;}
  if(cur==='p-review'){pauseReview(true);return;}
  show(PARENT[cur]||'p-decks');
}
export function onVisible(){
  var t=todayStr();
  if(t===UI.day)return;
  UI.day=t;
  var d=curDeck();
  if(d){
    if(normalizeDeck(d,t))save();
    if(UI.page==='p-home')renderHome();
    else if(UI.page==='p-review')renderReview();
    else if(UI.page==='p-lib')renderLib();
  }
}
export function fitView(){
  var vv=window.visualViewport;
  if(!vv)return;
  document.documentElement.style.setProperty('--kb',Math.max(0,window.innerHeight-vv.height-vv.offsetTop)+'px');
  var el=document.activeElement;
  if(el&&/^(input|textarea)$/i.test(el.tagName)){try{el.scrollIntoView({block:'center'});}catch(e){}}
}

/* ===================== 词库列表 ===================== */
export function renderDecks(){
  if(!DB.doc)return;
  var ds=DB.doc.decks,today=todayStr(),h='';
  if(!ds.length)h='<div class="card" style="text-align:center;color:#6b7280">还没有词库，点上面「新建词库」或「导入词库 JSON」</div>';
  if(UI.selDeck>=ds.length)UI.selDeck=Math.max(0,ds.length-1);
  for(var i=0;i<ds.length;i++){
    var d=ds[i],st=deckStats(d,selModes(d),today);
    var ms={A:!!d.modes.A,B:!!d.modes.B,C:!!d.modes.C};
    var on=[];
    for(var j=0;j<MODES.length;j++){if(ms[MODES[j]])on.push(MODES[j]);}
    h+='<div class="item'+(i===UI.selDeck?' sel':'')+'"><div class="text">'+
      '<div class="en">'+esc(d.name)+'</div>'+
      '<div class="cn">'+st.total+' 词 · 待复习 '+st.due+(st.bank?(' · 词库待学 '+st.bank):'')+'</div>'+
      '<div class="tags"><span class="tag">'+(i<9?(i+1)+' 键':'—')+'</span><span class="tag">模式 '+(on.join('')||'无')+'</span><span class="tag">'+d.items.length+' 词</span></div>'+
      '</div><div class="acts">'+
      '<button class="ib" title="进入（Enter）" onclick="enterDeck(\''+d.id+'\')">▶<span class="ib-k">⏎</span></button>'+
      '<button class="ib" title="改名（R）" onclick="renameDeckById(\''+d.id+'\')">✏️<span class="ib-k">R</span></button>'+
      '<button class="ib del" title="删除（X）" onclick="deleteDeckById(\''+d.id+'\')">✕<span class="ib-k">X</span></button>'+
      '</div></div>';
  }
  $('deck-list').innerHTML=h;
  $('store-line').innerHTML='存储：'+esc(backendName())+' · 高级 <span class="kbd">A</span>';
}
export function moveSelDeck(d){
  if(!DB.doc)return;
  var n=DB.doc.decks.length;
  if(!n)return;
  UI.selDeck=Math.max(0,Math.min(n-1,UI.selDeck+d));
  renderDecks();
}
export function renameSelDeck(){if(DB.doc&&DB.doc.decks[UI.selDeck])renameDeckById(DB.doc.decks[UI.selDeck].id);}
export function deleteSelDeck(){if(DB.doc&&DB.doc.decks[UI.selDeck])deleteDeckById(DB.doc.decks[UI.selDeck].id);}
/* ===================== 高级设置页 ===================== */
export function openAdv(){if(!DB.doc)return;nav('p-adv');}
export function renderAdv(){
  var on=DB.settings.backend;
  $('adv-store').textContent='当前：'+backendName()+'（设置：'+on+'）· 双写'+(DB.settings.mirror?'开':'关')+' · '+APP_VER;
  renderSync();
  updateFolderWarn();
  renderTtsDiag();
  var rows=[
    ['auto','自动（推荐）','优先 IndexedDB，不行就 localStorage'],
    ['idb','IndexedDB','容量大、性能好，但个别浏览器 file:// 下不支持'],
    ['ls','localStorage','兼容性好，但容量小']
  ];
  var h='';
  for(var i=0;i<rows.length;i++){
    var v=rows[i][0],sel=(on===v);
    h+='<div onclick="setBackend(\''+v+'\')" style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:2px solid '+(sel?'#6366f1':'#e5e7eb')+';background:'+(sel?'#eef0ff':'#fff')+';border-radius:12px;margin-bottom:8px;cursor:pointer">'+
      '<div style="font-size:18px;line-height:1.25;color:'+(sel?'#4338ca':'#cbd5e1')+'">'+(sel?'●':'○')+'</div>'+
      '<div style="flex:1;min-width:0"><div style="font-size:15px;font-weight:600">'+rows[i][1]+'</div>'+
      '<div class="hint">'+rows[i][2]+'</div></div></div>';
  }
  $('adv-backends').innerHTML=h;
  var mb=$('adv-mirror');
  mb.textContent='双写保险：'+(DB.settings.mirror?'已开（建议保持）':'已关');
  mb.className='btn'+(DB.settings.mirror?' btn-success':'');
  $('adv-ver').textContent=APP_VER;
}
export function setBackend(v){
  DB.settings.backend=v;
  saveSettings();
  pickPrimary();
  saveBoth();
  renderAdv();
  if(DB.primary==='none')toast('这个浏览器两个存储都不能用');
  else toast('已切到「'+v+'」，数据已写入两边');
}
export function enterDeck(id){
  UI.deckId=id;
  DB.doc.openDeck=id;
  var d=curDeck();
  if(d&&normalizeDeck(d,todayStr()))save();
  save();
  nav('p-home');
}
export function newDeck(){
  ask({title:'新建词库',text:'给新词库起个名字：',value:'我的词库',ok:'创建',danger:false,cb:function(v){
    if(!v)return;
    var d=sanitizeDeck({name:v,items:[],modes:{A:true,B:true,C:true}},todayStr());
    DB.doc.decks.push(d);
    UI.deckId=d.id;DB.doc.openDeck=d.id;
    save();nav('p-home');toast('已新建「'+d.name+'」');
  }});
}
export function renameDeck(){var d=curDeck();if(!d)return;renameDeckById(d.id);}
export function renameDeckById(id){
  var d=null;
  for(var i=0;i<DB.doc.decks.length;i++){if(DB.doc.decks[i].id===id)d=DB.doc.decks[i];}
  if(!d)return;
  ask({title:'词库改名',text:'当前：'+esc(d.name),value:d.name,ok:'保存',danger:false,cb:function(v){
    if(!v)return;
    d.name=v;save();
    if(UI.page==='p-home')renderHome();else renderDecks();
    toast('已改名');
  }});
}
export function deleteDeckById(id){
  var d=null;
  for(var i=0;i<DB.doc.decks.length;i++){if(DB.doc.decks[i].id===id)d=DB.doc.decks[i];}
  if(!d)return;
  ask({title:'删除词库',text:'删除「'+esc(d.name)+'」（'+d.items.length+' 词）？建议先导出 JSON 备份。这会连进度一起删掉。',ok:'删除',cb:function(){
    DB.doc.decks.splice(DB.doc.decks.indexOf(d),1);
    if(UI.deckId===id)UI.deckId=null;
    if(DB.doc.openDeck===id)DB.doc.openDeck=null;
    save();show('p-decks');toast('已删除词库');
  }});
}

/* ===================== 词库首页 ===================== */
export function renderHome(){
  var d=curDeck();
  if(!d){show('p-decks');return;}
  var today=todayStr();
  var md=selModes(d);
  var st=deckStats(d,md,today),dueM=dueCountByMode(d,today);
  var L=learnInfo(d,today),left=learnLeft(d,today),pend=0;
  var learning=deckSession(d,'learn',today),review=deckSession(d,'review',today);
  for(var q=0;q<L.ids.length;q++){if(itemById(d,L.ids[q]))pend++;}
  $('home-title').textContent=d.name;
  $('s-total').textContent=st.total;
  $('s-bank').textContent=st.bank;
  $('s-due').textContent=st.due;
  $('s-learn').textContent=pend;
  $('review-line').textContent='待完成 '+st.due+' 词：按词库到期算，有多少是多少，不受每日上限影响；今天已经通过的词不再计入。';
  $('learn-line').textContent='待完成 '+pend+' 词：从未学题型中挑词；本词库每天可学 '+dailyLimit(d)+' 词，还能再挑 '+left+' 个新词。';
  var hdEl=$('home-daily');
  if(hdEl&&document.activeElement!==hdEl)hdEl.value=dailyLimit(d);
  var hdH=$('home-daily-hint');
  if(hdH)hdH.textContent='今天还能挑 '+left+' 个 · 改完立即生效（复习不受影响）';
  $('btn-learn-label').textContent=learning?'继续学习':(pend?('学习新词（'+pend+' 词）'):'开始学习新词');
  updateFolderWarn();
  $('btn-review-label').textContent=review?'继续今日复习':(st.due?('开始今日复习（'+st.due+' 词）'):'开始今日复习');
  var ch='';
  for(var i=0;i<MODES.length;i++){
    var m=MODES[i],on=!!d.modes[m];
    ch+='<button class="chip'+(on?' on':'')+'" onclick="toggleMode(\''+m+'\')">'+MODE_SHORT[m]+'<small><span class="kbd">'+(i+1)+'</span> · 到期 '+dueM[m]+'</small></button>';
  }
  $('home-chips').innerHTML=ch;
  $('home-chip-hint').textContent=md.length?('本次测试：'+md.join(' → ')+'（按这个顺序分组测试）'):'至少要勾一个测试才能开始复习或学习';
  if(learning&&review)$('home-chip-hint').textContent+=' ｜ 学习和复习均有未完成进度。';
}
export function toggleMode(m){
  var d=curDeck();
  if(!d)return;
  d.modes[m]=!d.modes[m];
  save();renderHome();
}

/* ===================== 添加词条 ===================== */
export function goAdd(){
  if(!curDeck())return;
  SESS.add=0;SESS.merge=0;SESS.skip=0; /* ESM 导入绑定只读，只能改属性不能整体赋值 */
  nav('p-add');
}
export function renderAdd(){
  $('cnt-add').textContent=SESS.add;
  $('cnt-merge').textContent=SESS.merge;
  $('cnt-skip').textContent=SESS.skip;
  renderRecent();
}
export function renderRecent(){
  var d=curDeck();
  if(!d)return;
  var n=Math.min(5,d.items.length),h='';
  for(var i=d.items.length-1;i>=0&&i>=d.items.length-n;i--){
    var it=d.items[i];
    h+='<div style="padding:8px 0;border-bottom:1px solid #f3f4f6"><div style="font-weight:700;font-family:ui-monospace,monospace">'+esc(it.word)+'</div><div style="font-size:13px;color:#6b7280">'+esc(it.meanings.join(' / '))+'</div></div>';
  }
  var card=$('recent-card');
  if(!h){card.style.display='none';return;}
  card.style.display='block';
  $('recent-list').innerHTML=h;
}
export function saveCurrentItem(){
  var d=curDeck();
  if(!d)return;
  var cnEl=$('in-cn'),enEl=$('in-en');
  var cn=cnEl.value.trim(),en=enEl.value.trim();
  if(!cn){toast('请先输入中文');cnEl.focus();return;}
  if(!en){toast('请输入英文');enEl.focus();return;}
  var ex=findByWord(d,en);
  if(ex){
    if(ex.meanings.indexOf(cn)>=0){SESS.skip++;toast('⏭ 已存在，跳过');}
    else{ex.meanings.push(cn);SESS.merge++;toast('➕ 已合并到「'+ex.word+'」');}
  }else{
    d.items.push(newItem(en,[cn],todayStr()));
    SESS.add++;
    toast('✅ 新增词条');
  }
  save();
  $('cnt-add').textContent=SESS.add;
  $('cnt-merge').textContent=SESS.merge;
  $('cnt-skip').textContent=SESS.skip;
  cnEl.value='';enEl.value='';
  renderRecent();
  cnEl.focus();
}

