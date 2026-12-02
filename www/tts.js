import { $, toast } from './feedback.js';
import { NATIVE_FS } from './storage.js';

export function nativeTtsReady(){try{return !!(NATIVE_FS&&window.VocabFS.ttsReady&&window.VocabFS.ttsReady()==='1');}catch(e){return false;}}
export function nativeTtsInfo(){try{return NATIVE_FS&&window.VocabFS.ttsInfo?(window.VocabFS.ttsInfo()||''):'';}catch(e){return '';}}
export function speakOffline(text){
  if(!NATIVE_FS)return false;
  try{
    return window.VocabFS.speak(String(text))==='ok';
  }catch(e){return false;}
}

export function ttsSpeak(text){
  if(!speakOffline(text))toast(NATIVE_FS?'请在系统语音设置中安装并启用英语语音。':'请在 Android 应用中使用系统朗读。');
}
export function renderTtsDiag(){
  var el=$('tts-diag');
  if(!el)return;
  if(NATIVE_FS){
    el.textContent='系统朗读'+(nativeTtsReady()?'可用':'尚未就绪')+' '+nativeTtsInfo();
  }else{
    el.textContent='朗读功能需要 Android 应用';
  }
}
export function ttsTestOffline(){
  var ok=speakOffline('hello');
  toast(ok?'✅ 已触发 Android 系统朗读':'❌ Android 系统朗读不可用');
  renderTtsDiag();
}
