// main.js —— 入口：装配 + window 桥 + boot
import * as config from './config.js';
import * as util from './util.js';
import * as model_engine from './model-engine.js';
import * as storage from './storage.js';
import * as selftest from './selftest.js';
import * as state from './state.js';
import { $ } from './feedback.js';
import * as feedback from './feedback.js';
import * as ui_decks from './ui-decks.js';
import * as ui_review from './ui-review.js';
import * as tts from './tts.js';
import * as ui_lib from './ui-lib.js';
import * as ui_modal from './ui-modal.js';
import * as keys from './keys.js';

if (typeof window !== 'undefined') {
  for (const m of [config, util, model_engine, storage, selftest, state, feedback, ui_decks, ui_review, tts, ui_lib, ui_modal, keys]) Object.assign(window, m);
}

/* ===================== 启动 ===================== */
function boot(){
  document.addEventListener('click',function(e){
    var t=e.target;
    if(t&&t.closest){
      var b=t.closest('button');
      if(b&&b.blur)b.blur();
    }
  });
  document.addEventListener('keydown',onKey);
  /* 中文输入法组字（composition）全局守卫：组字期间 UI.composing=true，Enter 等不误触发 */
  UI.composing=false;
  document.addEventListener('compositionstart',function(){UI.composing=true;},true);
  document.addEventListener('compositionupdate',function(){UI.composing=true;},true);
  document.addEventListener('compositionend',function(){UI.composing=false;},true);
  document.addEventListener('blur',function(e){var t=(e.target&&e.target.tagName||'').toLowerCase();if(t==='input'||t==='textarea')UI.composing=false;},true);
  window.addEventListener('popstate',onPop);
  window.addEventListener('pagehide',function(){try{save();}catch(e){}});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')onVisible();});
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize',fitView);
    window.visualViewport.addEventListener('scroll',fitView);
  }
  if(window.speechSynthesis&&window.speechSynthesis.onvoiceschanged!==undefined){
    try{window.speechSynthesis.onvoiceschanged=function(){pickVoice();};}catch(e){}
  }
  var fi=$('import-file');
  if(fi)fi.addEventListener('change',function(){
    var f=fi.files&&fi.files[0];
    if(!f)return;
    try{
      var fr=new FileReader();
      fr.onload=function(){onImportFileChosen(String(fr.result||''),f.name);};
      fr.onerror=function(){setImportStatus('❌ 文件读取失败，请改用粘贴');toast('文件读取失败，请改用粘贴');};
      fr.readAsText(f);
    }catch(e){setImportStatus('❌ 文件读取失败，请改用粘贴');toast('文件读取失败，请改用粘贴');}
  });
  var itBox=$('import-text');
  if(itBox)itBox.addEventListener('input',function(){
    if(UI.importPayload){UI.importPayload=null;setImportStatus('（已改为使用下面粘贴的内容）');}
  });
  bootStorage()['then'](function(){
    var d=curDeck();
    if(!d&&DB.doc.openDeck)UI.deckId=DB.doc.openDeck;
    show('p-decks');
    updateFolderWarn();
    maybePromptFolder();
    if(AUTO_SELF)openSelfTest();
  })['catch'](function(e){
    banner('⚠️ 存储初始化出错：'+(e&&e.message?e.message:e)+'（数据可能只在内存里，请用导出 JSON 保管）');
    show('p-decks');
  });
}

if (typeof document !== 'undefined') import('./core-bridge.js').then(({prepareCore})=>prepareCore()).then(boot);
