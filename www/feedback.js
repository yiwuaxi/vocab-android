// feedback.js —— 机械搬迁自 vocabulary.html v2.7（L1539-1539 + L1541-1549 + L2897-2922），函数体零改动
import { CONFIG } from './config.js';
import { UI } from './state.js';
import { DB } from './storage.js';
import { show } from './ui-decks.js';

export var toastTimer=null;
export function $(id){return document.getElementById(id);}
export function curDeck(){if(!DB.doc||!UI.deckId)return null;for(var i=0;i<DB.doc.decks.length;i++){if(DB.doc.decks[i].id===UI.deckId)return DB.doc.decks[i];}return null;}
export function toast(msg){var el=$('toast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove('show');},CONFIG.toastMs);}
export function banner(msg){var el=$('banner');if(!el)return;el.textContent=msg;el.classList.add('show');}
export function hideBanner(){var el=$('banner');if(el)el.classList.remove('show');}
export function showModal(id){var el=$(id);if(el)el.classList.add('show');}
export function closeModal(id){var el=$(id);if(el)el.classList.remove('show');if(id==='m-ask')UI.askCb=null;if(id==='m-edit')UI.editId=null;}
export function anyModal(){var ms=document.querySelectorAll('.mask');for(var i=0;i<ms.length;i++){if(ms[i].classList.contains('show'))return ms[i].id;}return null;}
export function tsStr(n){if(!n)return '（无）';try{return new Date(n).toLocaleString('zh-CN');}catch(e){return String(n);}}
/* ===================== 询问弹窗 ===================== */
export function ask(o){
  UI.askCb=o.cb||null;
  $('ask-title').textContent=o.title||'确认';
  $('ask-text').innerHTML=o.text||'';
  var inp=$('ask-input'),ok=$('ask-ok');
  if(o.value!==undefined&&o.value!==null){
    inp.style.display='block';inp.value=o.value;
    setTimeout(function(){inp.focus();inp.select();},80);
  }else{
    inp.style.display='none';inp.value='';
  }
  ok.textContent=o.ok||'确定';
  ok.className='btn '+(o.danger===false?'btn-primary':'btn-danger');
  showModal('m-ask');
}
export function askOk(){
  var cb=UI.askCb;
  UI.askCb=null;
  var inp=$('ask-input');
  var v=(inp.style.display!=='none')?inp.value.trim():null;
  closeModal('m-ask');
  if(cb)cb(v);
}
export function closeAsk(){UI.askCb=null;closeModal('m-ask');}

