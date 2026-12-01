import { CONFIG } from './config.js';
import { $, toast } from './feedback.js';
import { TTS } from './state.js';
import { NATIVE_FS } from './storage.js';

export function nativeTtsReady(){try{return !!(NATIVE_FS&&window.VocabFS.ttsReady&&window.VocabFS.ttsReady()==='1');}catch(e){return false;}}
export function nativeTtsInfo(){try{return NATIVE_FS&&window.VocabFS.ttsInfo?(window.VocabFS.ttsInfo()||''):'';}catch(e){return '';}}
export function speakOffline(text){
  /* 安卓壳里优先用系统 TTS：WebView 一般没有 speechSynthesis，不然离线就等于没声音 */
  if(NATIVE_FS&&window.VocabFS.speak){
    try{
      var r=window.VocabFS.speak(String(text));
      if(r==='ok'){TTS.lastEngine='native';return true;}

    }catch(e){}
  }
  try{
    if(!('speechSynthesis' in window)||!window.SpeechSynthesisUtterance)return false;
    window.speechSynthesis.cancel();
    var u=new window.SpeechSynthesisUtterance(String(text));
    u.lang='en-US';u.rate=CONFIG.ttsRate;
    var v=pickVoice();
    if(v)u.voice=v;
    /* Android WebView 里 cancel() 紧跟 speak() 有时会被吞掉，隔一拍再念 */
    setTimeout(function(){try{window.speechSynthesis.speak(u);}catch(e){}},80);
    TTS.lastEngine='web';
    return true;
  }catch(e){return false;}
}

export function ttsSpeak(text){
  if(!speakOffline(text))toast('请在系统语音设置中安装并启用英语语音。');
}
export function renderTtsDiag(){
  var el=$('tts-diag');
  if(!el)return;
  if(NATIVE_FS){
    el.textContent='系统朗读'+(nativeTtsReady()?'可用':'尚未就绪')+' '+nativeTtsInfo();
  }else{
    el.textContent=window.speechSynthesis?'可使用浏览器朗读':'浏览器未提供朗读功能';
  }
}
export function ttsTestOffline(){
  var ok=speakOffline('hello');
  toast(ok?('✅ 已触发离线发声（'+(TTS.lastEngine==='native'?'安卓系统 TTS':'WebView speechSynthesis')+'）'):'❌ 这个环境没有任何可用的离线语音');
  renderTtsDiag();
}
export function pickVoice(){
  try{
    var vs=window.speechSynthesis.getVoices()||[];
    var i,best=null;
    for(i=0;i<vs.length;i++){if(/^en[-_]us/i.test(vs[i].lang)&&vs[i].localService){best=vs[i];break;}}
    if(!best)for(i=0;i<vs.length;i++){if(/^en[-_]us/i.test(vs[i].lang)){best=vs[i];break;}}
    if(!best)for(i=0;i<vs.length;i++){if(/^en/i.test(vs[i].lang)){best=vs[i];break;}}
    return best;
  }catch(e){return null;}
}
