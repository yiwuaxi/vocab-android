// storage.js —— 机械搬迁自 vocabulary.html v2.7（L806-991 + L1401-1530），函数体零改动
import { CONFIG, IDB_KEY, IDB_NAME, IDB_STORE, LS_DOC, LS_PROBE, LS_SET } from './config.js';
import { $, ask, banner, hideBanner, toast } from './feedback.js';
import { sanitizeDeck } from './model-engine.js';
import { UI } from './state.js';
import { renderAdv, renderDecks, renderHome } from './ui-decks.js';
import { esc, todayStr } from './util.js';

/* ---- EXT_SYNC：安卓壳注入 window.EXT_SYNC={push(str),pull()} 后启用（说明见 <title> 后注释） ---- */
export var EXT_TIMER=null,EXT_ERR='',EXT_ERR_SHOWN=false,EXT_EMPTY_GUARD_SHOWN=false;
export var NATIVE_FS=(typeof window!=='undefined'&&!!window.VocabFS&&typeof window.VocabFS.writeAuto==='function');
/* 外部 vs 本地：单设备以本地为准——启动只在「外部比本地新」或「本地为空」时弹窗问是否读回；
   外部不新则静默保留本地（save() 会顺手把本地推出去对齐外部）；损坏/读不到才忽略。
   是否弹窗由 extBootAction 判定，applyExt/extDecision 只负责真正读回时校验。 */
export function extDecision(local,ext){
  if(!ext||typeof ext!=='object'||!Array.isArray(ext.decks))return 'ignore';
  return 'adopt';
}
export function localIsEmpty(){
  return !DB.doc||!Array.isArray(DB.doc.decks)||DB.doc.decks.length===0;
}
export function extDeckCount(doc){
  if(!doc||!Array.isArray(doc.decks))return 0;
  var n=0;
  for(var i=0;i<doc.decks.length;i++){var d=doc.decks[i];if(d&&Array.isArray(d.items))n+=d.items.length;}
  return n;
}
export function extItemCountLabel(doc){
  var nd=(doc&&Array.isArray(doc.decks))?doc.decks.length:0;
  return nd+' 个词库 / '+extDeckCount(doc)+' 个词条';
}
export function fmtExtTs(ts){
  try{
    if(!ts)return '未知时间';
    var d=new Date(ts);
    if(isNaN(d.getTime()))return '未知时间';
    return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
  }catch(e){return '未知时间';}
}
/* 稳定序列化：对象按 key 排序、数组保序，用于内容比较（与 key 写入顺序无关） */
function canon(v){
  if(Array.isArray(v))return '['+v.map(canon).join(',')+']';
  if(v&&typeof v==='object'){
    var ks=Object.keys(v).sort(),s='{';
    for(var i=0;i<ks.length;i++)s+=(i?',':'')+JSON.stringify(ks[i])+':'+canon(v[ks[i]]);
    return s+'}';
  }
  return JSON.stringify(v===undefined?null:v);
}
/* 词库内容指纹：剔除启动时每天都会变的 session/learn/时间戳/ping，只比真实内容 */
function docCore(doc){
  var decks=(doc&&Array.isArray(doc.decks))?doc.decks:[];
  var ds=[];
  for(var i=0;i<decks.length;i++){
    var d=decks[i]||{};
    ds.push({id:d.id,name:d.name,modes:d.modes,intervals:d.intervals,maxLevel:d.maxLevel,dailyLimit:d.dailyLimit,items:d.items,trash:d.trash,createdAt:d.createdAt,updatedAt:d.updatedAt});
  }
  return {version:doc&&doc.version,decks:ds,openDeck:doc?doc.openDeck:null};
}
export function extSame(a,b){
  try{return canon(docCore(a))===canon(docCore(b));}catch(e){return false;}
}
/* 启动读回判定（纯函数，便于自测）：
   'ignore' 外部无效；'empty' 本地为空→问；'same' 内容一致→不动；'keep' 外部不新→静默保留本地；'pull' 外部更新→问 */
export function extBootAction(localDoc,ext){
  if(!ext||typeof ext!=='object'||!Array.isArray(ext.decks))return 'ignore';
  if(!localDoc||!Array.isArray(localDoc.decks)||localDoc.decks.length===0)return 'empty';
  if(extSame(ext,localDoc))return 'same';
  var lt=Number(localDoc.updatedAt)||0,et=Number(ext.updatedAt)||0;
  return (et>lt)?'pull':'keep';
}
/* 启动 / 授权文件夹后的读回流程：只有「外部更新」或「本地为空」才弹窗，每天正常打开不再打扰 */
export function bootExtSync(){
  try{
    if(typeof window==='undefined'||!window.EXT_SYNC||typeof window.EXT_SYNC.pull!=='function')return 'none';
    var ext;
    try{ext=window.EXT_SYNC.pull();}catch(e){return 'error';}
    var a=extBootAction(DB.doc,ext);
    if(a==='ignore')return 'ignore';
    if(a==='same')return 'same';
    if(a==='keep'){ /* 外部不新：保留本地；bootStorage 随后的 save() 会把本地推出去对齐外部 */
      return 'keep';
    }
    var empty=(a==='empty');
    ask({title:'检测到外部数据',danger:false,
      text:empty?
        '本地还没有词库，外部文件夹里有一份：<b>'+esc(extItemCountLabel(ext))+'</b>（更新于 '+esc(fmtExtTs(ext.updatedAt))+'）<br><br>要<b>读回外部数据</b>吗？选「取消」则先不动，不会写入任何内容。':
        '外部文件夹里的数据<b>比本地新</b>：<b>'+esc(extItemCountLabel(ext))+'</b>（更新于 '+esc(fmtExtTs(ext.updatedAt))+'）<br>当前本地：<b>'+esc(extItemCountLabel(DB.doc))+'</b>（更新于 '+esc(fmtExtTs(DB.doc.updatedAt))+'）<br><br>要<b>读回外部数据覆盖本地</b>吗？选「取消」则保留本地。',
      ok:'读回外部数据',
      cb:function(){applyExt(ext);toast('✅ 已从外部读回');if(UI.page==='p-home')renderHome();if(UI.page==='p-adv')renderAdv();}});
    return 'prompt';
  }catch(e){return 'error';}
}
export function scheduleExtPush(str){
  if(typeof window==='undefined'||!window.EXT_SYNC||typeof window.EXT_SYNC.push!=='function')return;
  clearTimeout(EXT_TIMER);
  EXT_TIMER=setTimeout(function(){try{window.EXT_SYNC.push(str);}catch(e){}},CONFIG.extPushDelayMs);
}
export function applyExt(ext){
  var d=extDecision(DB.doc,ext);
  if(d!=='adopt')return d;
  DB.doc=ext;DB.doc.version=2;
  if(!Array.isArray(DB.doc.decks))DB.doc.decks=[];
  for(var i=0;i<DB.doc.decks.length;i++)DB.doc.decks[i]=sanitizeDeck(DB.doc.decks[i],todayStr(),DB.settings.dailyLimit);
  save();
  return d;
}
export function tryExtPull(){
  try{
    if(typeof window==='undefined'||!window.EXT_SYNC||typeof window.EXT_SYNC.pull!=='function')return 'none';
    var r=window.EXT_SYNC.pull();
    if(r&&typeof r.then==='function'){r['then'](function(v){applyExt(v);});return 'async';}
    return applyExt(r);
  }catch(e){return 'error';}
}
/* ---- 安卓壳侧：状态 / 手动同步（浏览器里这些按钮只显示说明） ---- */
export function fsHasFolder(){try{return !!(NATIVE_FS&&window.VocabFS.hasFolder()==='1');}catch(e){return false;}}
export function fsFolderName(){try{return NATIVE_FS?(window.VocabFS.folderName()||''):'';}catch(e){return '';}}
export function renderSync(){
  var el=$('sync-status');
  if(!el)return;
  if(!NATIVE_FS){
    el.innerHTML='这个页面是在浏览器里打开的，没有安卓原生桥：外部自动保存不可用，请用「导出词库 JSON」手动备份。';
  }else if(!fsHasFolder()){
    el.innerHTML='⚠️ <b>还没授权外部文件夹</b>：改动只存在这台设备里，卸载 app 就会丢。请先点下面的「选择 / 更换文件夹」。';
  }else{
    var last='';
    try{last=window.VocabFS.lastWrite()||'';}catch(e){}
    el.innerHTML='✅ 已授权：<b>'+esc(fsFolderName())+'</b> · 上次写入：'+esc(last||'（还没写过）')+(EXT_ERR?('<br>⚠️ 上次写入报错：'+esc(EXT_ERR)):'');
  }
  var be=$('sync-backups');
  if(be){
    var bl='';
    if(NATIVE_FS&&fsHasFolder()){try{bl=window.VocabFS.listBackups()||'';}catch(e){}}
    if(bl){be.style.display='block';be.textContent='日期轮换备份（最多 7 份）：\n'+bl;}else be.style.display='none';
  }
}
export function pickFolderNow(){
  if(!NATIVE_FS){toast('浏览器里没有这个功能，请用「导出词库 JSON」');return;}
  try{window.VocabFS.pickFolder();}catch(e){toast('打不开文件夹选择器：'+((e&&e.message)||e));}
}
export function extPushNow(){
  if(!NATIVE_FS){toast('浏览器里没有这个功能');return;}
  if(!fsHasFolder()){toast('先选一个外部文件夹');return;}
  if(!DB.doc){toast('还没有数据');return;}
  var ok=window.EXT_SYNC.push(JSON.stringify(DB.doc));
  toast(ok?'✅ 已写入外部文件夹':'❌ 写入失败：'+(EXT_ERR||'未知原因'));
  renderSync();
}
export function extPullNow(announce){
  if(!NATIVE_FS){if(announce)toast('浏览器里没有这个功能');return;}
  if(!fsHasFolder()){if(announce)toast('先选一个外部文件夹');return;}
  var r=tryExtPull(),msg='';
  if(r==='adopt')msg='✅ 已从外部读回';
  else if(r==='keep')msg='外部不比本地新，保持本地不动';
  else if(r==='ignore')msg='外部文件读不到或已损坏，保持本地不动';
  else msg='外部读取不可用';
  if(announce)toast(msg);
  renderSync();
  if(UI.page==='p-home')renderHome();
  if(UI.page==='p-adv')renderAdv();
}
export function updateFolderWarn(){
  var need=(NATIVE_FS&&!fsHasFolder());
  var w=$('folder-warn');
  if(w){
    if(need){
      w.style.display='block';
      w.innerHTML='<div style="font-size:15px;font-weight:700;margin-bottom:6px">⚠️ 先授权文件夹，再开始使用</div>'+
        '<div class="hint" style="text-align:left;margin-bottom:10px">选一个外部文件夹（建议 Documents/vocab）：之后每次改动都会自动写一份 JSON 进去。不授权的话词库只在这台设备里，卸载就丢。</div>'+
        '<button class="btn btn-primary" onclick="pickFolderNow()">📁 立即选择文件夹</button>';
    }else w.style.display='none';
  }
  var a=$('adv-folder-warn');
  if(a){
    if(need){
      a.style.display='block';
      a.innerHTML='<div style="font-size:16px;font-weight:700;margin-bottom:6px">⚠️ 第一步：先授权文件夹，再开始使用</div>'+
        '<div class="hint" style="text-align:left;margin-bottom:10px">选一个外部文件夹（建议 Documents/vocab）。卸载 app 不会删掉这个文件夹，重装后重新授权一次就能自动读回来。</div>'+
        '<button class="btn btn-primary" onclick="pickFolderNow()">📁 立即选择文件夹</button>';
    }else a.style.display='none';
  }
}
export function maybePromptFolder(){
  if(!NATIVE_FS||fsHasFolder())return;
  try{if(localStorage.getItem('vocab2.folderPrompted')==='1')return;localStorage.setItem('vocab2.folderPrompted','1');}catch(e){}
  ask({title:'先授权文件夹，再开始使用',danger:false,
    text:'选一个外部文件夹（建议 Documents/vocab）：之后每次改动都会自动写一份 JSON 进去，卸载 app 不会丢，重装后重新授权一次就能读回来。',
    ok:'现在选择文件夹',cb:function(){pickFolderNow();}});
}
if(NATIVE_FS){
  window.EXT_SYNC={
    push:function(str){
      try{
        /* 防空库覆盖：本地是空的而外部有数据时，暂停自动写入，保护外部备份 */
        if(localIsEmpty()){
          try{
            var ext=window.EXT_SYNC.pull();
            if(ext&&Array.isArray(ext.decks)&&ext.decks.length>0){
              if(!EXT_EMPTY_GUARD_SHOWN){EXT_EMPTY_GUARD_SHOWN=true;toast('⚠️ 本地词库为空，已暂停写入外部，防止覆盖外部备份');}
              return false;
            }
          }catch(e2){}
        }
        var r=window.VocabFS.writeAuto(String(str));
        if(r!=='ok'){EXT_ERR=String(r);if(!EXT_ERR_SHOWN){EXT_ERR_SHOWN=true;toast('⚠️ 外部写入失败：'+r);}return false;}
        EXT_ERR='';return true;
      }catch(e){EXT_ERR=String((e&&e.message)||e);return false;}
    },
    pull:function(){
      try{
        var t=window.VocabFS.readAuto();
        if(!t)return null;
        var o=JSON.parse(t);
        return (o&&typeof o==='object'&&Array.isArray(o.decks))?o:null;
      }catch(e){return null;}
    }
  };
  window.__vocabFolderPicked=function(ok,name){
    if(!ok){toast('没有选择文件夹，外部自动保存仍未开启');updateFolderWarn();return;}
    var r=bootExtSync();
    if(r==='adopt')toast('✅ 已授权「'+name+'」，并从外部读回了词库');
    else if(r==='prompt')toast('已授权「'+name+'」：请选择是否读回外部数据');
    else if(localIsEmpty())toast('⚠️ 已授权「'+name+'」，但外部没读到有效数据，且本地也是空的：先别慌，没有写入任何内容');
    else{save();toast('✅ 已授权「'+name+'」，已把当前词库写出去');}
    updateFolderWarn();
    if(UI.page==='p-adv')renderAdv();else renderHome();
  };
}
/* 首页数字：按词算，只统计本次勾选的模式 */
/* ===================== 存储层 ===================== */
export var DB={doc:null,idbOk:false,lsOk:false,idbDb:null,primary:'none',idbTs:0,lsTs:0,settings:{backend:'auto',mirror:true,tts:'offline',dailyLimit:20}};

export function probeLS(){
  try{
    if(!window.localStorage)return false;
    localStorage.setItem(LS_PROBE,'1');
    var v=localStorage.getItem(LS_PROBE);
    localStorage.removeItem(LS_PROBE);
    return v==='1';
  }catch(e){return false;}
}
export function lsGetDoc(){try{return localStorage.getItem(LS_DOC);}catch(e){return null;}}
export function lsSetDoc(str){try{localStorage.setItem(LS_DOC,str);return true;}catch(e){return false;}}
export function openIDB(){
  return new Promise(function(res,rej){
    if(!window.indexedDB)return rej(new Error('no indexedDB'));
    var done=false,to=setTimeout(function(){if(!done){done=true;rej(new Error('idb timeout'));}},2500);
    var rq;
    try{rq=window.indexedDB.open(IDB_NAME,1);}catch(e){clearTimeout(to);return rej(e);}
    rq.onupgradeneeded=function(){try{if(!rq.result.objectStoreNames.contains(IDB_STORE))rq.result.createObjectStore(IDB_STORE);}catch(e){}};
    rq.onsuccess=function(){if(done)return;done=true;clearTimeout(to);res(rq.result);};
    rq.onerror=function(){if(done)return;done=true;clearTimeout(to);rej(rq.error||new Error('idb error'));};
    rq.onblocked=function(){if(done)return;done=true;clearTimeout(to);rej(new Error('idb blocked'));};
  });
}
export function idbPutStr(str,key=IDB_KEY){
  return new Promise(function(res,rej){
    if(!DB.idbDb)return rej(new Error('idb not open'));
    try{
      var tx=DB.idbDb.transaction(IDB_STORE,'readwrite');
      tx.objectStore(IDB_STORE).put(str,key);
      tx.oncomplete=function(){res(true);};
      tx.onerror=function(){rej(tx.error||new Error('idb put error'));};
      tx.onabort=function(){rej(tx.error||new Error('idb put abort'));};
    }catch(e){rej(e);}
  });
}
export function idbGetStr(key=IDB_KEY){
  return new Promise(function(res,rej){
    if(!DB.idbDb)return rej(new Error('idb not open'));
    try{
      var tx=DB.idbDb.transaction(IDB_STORE,'readonly');
      var rq=tx.objectStore(IDB_STORE).get(key);
      rq.onsuccess=function(){res(rq.result===undefined?null:rq.result);};
      rq.onerror=function(){rej(rq.error||new Error('idb get error'));};
    }catch(e){rej(e);}
  });
}
export function emptyDoc(){return {version:2,updatedAt:0,decks:[],openDeck:null,ping:{writtenAt:0}};}
export function loadSettings(){
  try{
    var raw=localStorage.getItem(LS_SET);
    if(raw){var o=JSON.parse(raw);if(o&&typeof o==='object'){if(o.backend==='auto'||o.backend==='idb'||o.backend==='ls')DB.settings.backend=o.backend;DB.settings.mirror=(o.mirror!==false);var dl=Math.round(Number(o.dailyLimit));if(isFinite(dl)&&dl>=1&&dl<=500)DB.settings.dailyLimit=dl;}}
  }catch(e){}
}
export function saveSettings(){try{localStorage.setItem(LS_SET,JSON.stringify(DB.settings));}catch(e){}}
export function pickPrimary(){
  var want=DB.settings.backend;
  if(want==='idb')DB.primary=DB.idbOk?'idb':(DB.lsOk?'ls':'none');
  else if(want==='ls')DB.primary=DB.lsOk?'ls':(DB.idbOk?'idb':'none');
  else DB.primary=DB.idbOk?'idb':(DB.lsOk?'ls':'none');
}
export function backendName(){return DB.primary==='idb'?'IndexedDB':(DB.primary==='ls'?'localStorage':'不可用');}
export function save(){
  if(!DB.doc)return false;
  DB.doc.updatedAt=Date.now();
  if(!DB.doc.ping)DB.doc.ping={writtenAt:0};
  DB.doc.ping.writtenAt=DB.doc.updatedAt;
  var str;
  try{str=JSON.stringify(DB.doc);}catch(e){banner('⚠️ 保存失败：数据无法序列化');return false;}
  var wrote=false;
  if(DB.primary==='idb'&&DB.idbOk){
    idbPutStr(str)['catch'](function(){});
    wrote=true;
    if(DB.settings.mirror&&DB.lsOk&&lsSetDoc(str))wrote=true;
  }else if(DB.primary==='ls'&&DB.lsOk){
    wrote=lsSetDoc(str);
    if(DB.settings.mirror&&DB.idbOk)idbPutStr(str)['catch'](function(){});
  }
  if(wrote){hideBanner();scheduleExtPush(str);}
  else banner('⚠️ 这个浏览器不能保存数据：请用「导出词库 JSON」保管，现在的改动只存在内存里。');
  return wrote;
}
export function saveBoth(){
  if(!DB.doc)return;
  DB.doc.updatedAt=Date.now();
  if(!DB.doc.ping)DB.doc.ping={writtenAt:0};
  DB.doc.ping.writtenAt=DB.doc.updatedAt;
  var str=JSON.stringify(DB.doc);
  if(DB.idbOk)idbPutStr(str)['catch'](function(){});
  if(DB.lsOk)lsSetDoc(str);
}
export function bootStorage(){
  loadSettings();
  DB.lsOk=probeLS();
  return openIDB().then(function(db){
    DB.idbDb=db;
    return idbPutStr('probe','probe').then(function(){return idbGetStr('probe');}).then(function(v){DB.idbOk=(v==='probe');});
  })['catch'](function(){DB.idbOk=false;}).then(function(){
    pickPrimary();
    var pIdb=DB.idbOk?idbGetStr()['catch'](function(){return null;}):Promise.resolve(null);
    return pIdb.then(function(idbStr){
      var a=null,b=null;
      if(idbStr){try{var o1=JSON.parse(idbStr);if(o1&&typeof o1==='object'){a=o1;DB.idbTs=o1.updatedAt||0;}}catch(e){}}
      if(DB.lsOk){var lsStr=lsGetDoc();if(lsStr){try{var o2=JSON.parse(lsStr);if(o2&&typeof o2==='object'){b=o2;DB.lsTs=o2.updatedAt||0;}}catch(e){}}}
      var doc;
      if(a&&b)doc=(DB.idbTs>=DB.lsTs)?a:b;
      else doc=a||b||emptyDoc();
      UI.bootPing=(doc.ping&&doc.ping.writtenAt)||0;
      if(!Array.isArray(doc.decks))doc.decks=[];
      var today=todayStr(),decks=[];
      for(var i=0;i<doc.decks.length;i++)decks.push(sanitizeDeck(doc.decks[i],today,DB.settings.dailyLimit));
      doc.decks=decks;
      doc.version=2;
      DB.doc=doc;
      bootExtSync();
      UI.day=today;
      if(DB.primary==='none')banner('⚠️ 这个浏览器不允许保存数据（IndexedDB 和 localStorage 都不可用）：请用「导出词库 JSON」保管，改动只存在内存里。');
      save();
    });
  });
}
export function toggleMirror(){
  DB.settings.mirror=!DB.settings.mirror;
  saveSettings();
  if(DB.settings.mirror)saveBoth();
  toast('双写保险：'+(DB.settings.mirror?'已开':'已关'));
  if(UI.page==='p-adv')renderAdv();else renderDecks();
}
