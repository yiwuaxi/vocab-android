// util.js —— 机械搬迁自 vocabulary.html v2.7（L447-468），函数体零改动
import { CONFIG, INTERVALS, MAXLEVEL_DEFAULT } from './config.js';

/* ===================== 纯工具 ===================== */
export function pad(n){return n<10?'0'+n:''+n;}
export function ymd(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
export function todayStr(){return ymd(new Date());}
export function addDaysFrom(base,days){var d=new Date(base+'T00:00:00');d.setDate(d.getDate()+days);return ymd(d);}
export function dayDiff(a,b){return Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/86400000);}
export function isDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);}
export function norm(s){return String(s==null?'':s).trim().toLowerCase();}
export function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
export function uid(p){return (p||'w')+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
export function pk(id,m){return id+'|'+m;}
export function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
export function daysForLevel(iv,lv){var d=(iv||INTERVALS)[lv];if(d===undefined||d<1)d=1;return d;}
export function clampLevel(v){v=Math.round(Number(v));if(!isFinite(v)||v<0)v=0;if(v>CONFIG.levelHardCap)v=CONFIG.levelHardCap;return v;}
export function sanitizeIntervals(a){
  var out=[];
  if(Array.isArray(a)){for(var i=0;i<a.length;i++){var v=Math.round(Number(a[i]));if(isFinite(v)&&v>=0&&v<=3650)out.push(v);}}
  return out.length?out:INTERVALS.slice();
}
export function clampMaxLevel(v){v=Math.round(Number(v));if(!isFinite(v)||v<0)v=MAXLEVEL_DEFAULT;if(v>CONFIG.levelHardCap)v=CONFIG.levelHardCap;return v;}
/* 实际上限 = min(用户设的上限, 间隔表长度-1) */
export function limitFor(d){var lim=clampMaxLevel(d&&d.maxLevel);var last=(d&&d.intervals?d.intervals:INTERVALS).length-1;return lim<last?lim:last;}
