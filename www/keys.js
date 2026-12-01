// keys.js —— 机械搬迁自 vocabulary.html v2.7（L396-417 + L3038-3200），函数体零改动
import { MODES } from './config.js';
import { $, anyModal, ask, askOk, closeModal, curDeck, showModal, toast } from './feedback.js';
import { addToLearn, exitPickMode, goLearn, goPickManual, pickBankWords, setLibFilter } from './model-engine.js';
import { UI } from './state.js';
import { DB } from './storage.js';
import { deleteSelDeck, enterDeck, goAdd, goBack, moveSelDeck, nav, newDeck, openAdv, renameDeck, renameSelDeck, saveCurrentItem, toggleMode } from './ui-decks.js';
import { clearTrash, deleteSelected, doRestoreAsk, editSelected, moveSel, purgeSelected, restoreAll, restoreSelected } from './ui-lib.js';
import { addIntervalRow, addMeaningRow, applyDeckSettings, copyExport, copyTxt, delMeaningRowAt, deleteCurrent, deleteFromEdit, doImport, downloadExport, downloadTxt, editCurrent, openExport, openImport, openSettings, pickFile, resetIntervals, saveDailyLimit, saveEdit, setImportFmt } from './ui-modal.js';
import { addModeNow, continueTask, curTask, pauseReview, replayTTS, revealAnswer, setJudge, startReview, submitA } from './ui-review.js';
import { esc } from './util.js';

export function keysTableHtml(){
  function row(page,keys){return '<tr><td style="white-space:nowrap;font-weight:700">'+esc(page)+'</td><td>'+keys+'</td></tr>';}
  function K(s){return '<span class="kbd">'+esc(s)+'</span>';}
  var h='<table class="keys-t"><tr><th>页面</th><th>按键</th></tr>';
  h+=row('词库列表',[K('↑')+' '+K('↓')+' 选词库 · '+K('Enter')+' 进入 · '+K('1')+'-'+K('9')+' 直接进 · '+K('N')+' 新建 · '+K('I')+' 导入 · '+K('A')+' 高级设置 · '+K('R')+' 改名 · '+K('X')+' 删除 · '+K('K')+' 快捷键表'].join(''));
  h+=row('词库首页',[K('G')+' 学习新词 · '+K('R')+' 开始复习 · '+K('A')+' 添加词条 · '+K('L')+' 查看词库 · '+K('S')+' 间隔设置 · '+K('E')+' 导出 · '+K('I')+' 导入 · '+K('D')+' 调每日上限 · '+K('W')+' 词库改名 · '+K('M')+' 手动挑 · '+K('O')+' 顺序挑 · '+K('J')+' 随机挑 · '+K('1')+'/'+K('2')+'/'+K('3')+' 切模式 · '+K('Q')+' 返回 · '+K('K')+' 快捷键表'].join(''));
  h+=row('复习页',[K('Enter')+' 提交/显示答案/继续 · '+K('Ctrl+Enter')+' 强制一遍过 · '+K('空格')+' 显示答案 · '+K('Y')+'/'+K('N')+' 判定 · '+K('R')+' 重听 · '+K('E')+' 改词 · '+K('X')+' 删除 · '+K('Q')+' 暂停 · '+K('1')+'/'+K('2')+'/'+K('3')+' 中途加模式'].join(''));
  h+=row('添加词条',['中文框 '+K('Enter')+' → 英文框 · 英文框 '+K('Enter')+' 保存并回中文框 · '+K('Q')+' 返回'].join(''));
  h+=row('词库页',[K('↑')+' '+K('↓')+' 选择 · '+K('E')+' 编辑 · '+K('X')+' 删除 · '+K('F')+' 切筛选 · '+K('P')+' 挑词加入今日学习 · '+K('T')+' 回收站 · '+K('Q')+' 返回/挑完'].join(''));
  h+=row('回收站',[K('↑')+' '+K('↓')+' 选择 · '+K('R')+' 恢复 · '+K('X')+' 彻底删除 · '+K('A')+' 全部恢复 · '+K('C')+' 清空回收站 · '+K('Q')+' 返回'].join(''));
  h+=row('完成页',[K('Q')+' / '+K('H')+' 返回'].join(''));
  h+=row('通用',['任意页面 '+K('K')+' 打开快捷键表 · 弹窗 '+K('Q')+' / '+K('Esc')+' 关闭 · 输入框聚焦时字母键一律透传，只有 '+K('Enter')+'/'+K('Esc')+'/'+K('Ctrl+Enter')+' 生效'].join(''));
  h+=row('编辑词条弹窗',[K('Ctrl')+'+'+K('Enter')+' 保存 · '+K('X')+' 删除此词（不在输入框时）· '+K('N')+' 加义项 · '+K('Shift')+'+'+K('1-9')+' 删第 N 条义项 · 每条义项右边 '+K('✕')+' 逐条删'].join(''));
  h+=row('设置弹窗',[K('S')+' 保存并重算 · '+K('R')+' 恢复默认序列 · '+K('A')+' 加一行（均不在输入框时）· '+K('Q')+'/'+K('Esc')+' 关闭'].join(''));
  h+=row('恢复词条弹窗',[K('B')+' 回到词库 · '+K('K')+' 保留等级 · '+K('Q')+'/'+K('Esc')+' 取消'].join(''));
  h+=row('导出弹窗',[K('D')+' 下载 JSON · '+K('C')+' 复制 JSON · '+K('T')+' 下载 TXT · '+K('V')+' 复制 TXT · '+K('Q')+'/'+K('Esc')+' 关闭'].join(''));
  h+=row('导入弹窗',[K('O')+' 选择文件 · '+K('1')+'/'+K('2')+' 切 JSON/TXT · '+K('N')+' 新建词库 · '+K('M')+' 合并到当前词库 · '+K('Q')+'/'+K('Esc')+' 取消'].join(''));
  h+='</table>';
  h+='<div class="hint" style="text-align:left">提示：光标在输入框里打字时字母快捷键不触发，避免和输入冲突；中文输入法选字时的 Enter 也不会误提交。</div>';
  return h;
}
export function openKeys(){var el=$('keys-body');if(el)el.innerHTML=keysTableHtml();showModal('m-keys');}
/* ===================== 事件与快捷键（含物理键盘组字守卫，勿拆） ===================== */
export function handleEnterInText(){
  var el=document.activeElement,id=el?el.id:'';
  if(UI.page==='p-add'){
    if(id==='in-cn'){
      if(!$('in-cn').value.trim()){toast('请先输入中文');return;}
      $('in-en').focus();return;
    }
    if(id==='in-en'){saveCurrentItem();return;}
    return;
  }
  if(UI.page==='p-review'&&id==='rev-input'){submitA();return;}
  if(id==='home-daily'){saveDailyLimit($('home-daily').value);return;}
}
export function reviewEnter(){
  var d=curDeck(),s=d&&d.session;
  if(!s)return;
  var t=curTask(s);
  if(!t)return;
  if(s.phase==='ask'){
    if(t.m==='A'){var el=$('rev-input');if(el)submitA();else toast('点输入框输入答案');}
    else revealAnswer();
    return;
  }
  if(s.phase==='judge'){continueTask();return;}
  toast('请先点「对」或「错」');
}
export function reviewSpace(){
  var d=curDeck(),s=d&&d.session;
  if(!s)return;
  if(s.phase==='ask')revealAnswer();
}
export function reviewJudge(v){
  var d=curDeck(),s=d&&d.session;
  if(!s)return;
  var t=curTask(s);
  if(!t||t.m==='A'&&s.phase==='ask')return;
  if(s.phase==='ask')return;
  setJudge(v);
}
export function onKey(e){
  /* 物理键盘 + 中文输入法组字期间：keydown 带真实字母（如打拼音「qing」的 q）且 isComposing/keyCode 229，
     这里一律放行给输入法——组字期间一个键都不拦，包括 q/Esc（Esc 在组字里是取消候选，不是关弹窗）。
     软键盘走 keyCode 229/'Process' 本来就不会命中快捷键，此守卫对软键盘无影响。 */
  if(e.isComposing===true||e.keyCode===229||UI.composing===true)return;
  var k=e.key,mod=e.ctrlKey||e.altKey||e.metaKey;
  var open=anyModal();
  if(open){
    var tg0=(e.target&&e.target.tagName||'').toLowerCase();
    var inField=(tg0==='input'||tg0==='textarea');
    if(k==='Escape'||k==='q'||k==='Q'){e.preventDefault();closeModal(open);return;}
    if(mod&&k==='Enter'&&open==='m-edit'){e.preventDefault();saveEdit();return;}
    if(mod&&k==='Enter'&&open==='m-export'){e.preventDefault();copyExport();return;}
    if(k==='Enter'&&open==='m-ask'){e.preventDefault();askOk();return;}
    if(inField)return;   /* 光标在输入框里打字：字母快捷键一律不触发，避免和输入冲突 */
    if(k==='x'||k==='X'){if(open==='m-edit')deleteFromEdit();return;}
    if(k==='n'||k==='N'){if(open==='m-edit'){addMeaningRow();}else if(open==='m-import'){doImport(false);}return;}
    if(k==='m'||k==='M'){if(open==='m-import')doImport(true);return;}
    if(k==='o'||k==='O'){if(open==='m-import')pickFile();return;}
    if(k==='1'||k==='2'){if(open==='m-import')setImportFmt(k==='1'?'json':'txt');return;}
    /* 编辑弹窗：Shift+数字 = 删第 N 条义项（动态行，数字兜底；输入框聚焦时不触发，避免误删） */
    if(e.shiftKey){var dm=(e.code||'').match(/^Digit([1-9])$/);if(dm&&open==='m-edit'){e.preventDefault();delMeaningRowAt(parseInt(dm[1],10)-1);return;}}
    if(k==='s'||k==='S'){if(open==='m-set')applyDeckSettings();return;}
    if(k==='a'||k==='A'){if(open==='m-set')addIntervalRow();return;}
    if(k==='r'||k==='R'){if(open==='m-set')resetIntervals();return;}
    if(k==='b'||k==='B'){if(open==='m-restore')doRestoreAsk('bank');return;}
    if(k==='k'||k==='K'){if(open==='m-restore')doRestoreAsk('keep');return;}
    if(k==='d'||k==='D'){if(open==='m-export')downloadExport();return;}
    if(k==='t'||k==='T'){if(open==='m-export')downloadTxt();return;}
    if(k==='c'||k==='C'){if(open==='m-export')copyExport();return;}
    if(k==='v'||k==='V'){if(open==='m-export')copyTxt();return;}
    return;
  }
  if(UI.page==='p-review'&&k==='Enter'&&e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey){
    e.preventDefault();
    if(!e.repeat)continueTask(true);
    return;
  }
  var tag=(e.target&&e.target.tagName||'').toLowerCase();
  if(tag==='input'||tag==='textarea'){
    /* 能走到这里说明不在组字（顶部守卫已放行组字按键）：Enter 按页面语义跳转/提交 */
    if(k==='Enter'&&!mod){e.preventDefault();handleEnterInText();}
    return;
  }
  if(mod)return;
  var p=UI.page;
  if(k==='k'||k==='K'){e.preventDefault();openKeys();return;}
  if(p==='p-review'){
    var d=curDeck(),s=d&&d.session;
    if(k==='q'||k==='Q'){e.preventDefault();pauseReview();return;}
    if(k==='e'||k==='E'){e.preventDefault();editCurrent();return;}
    if(k==='x'||k==='X'){e.preventDefault();deleteCurrent();return;}
    if(s){
      if(k===' '){e.preventDefault();reviewSpace();return;}
      if(k==='Enter'){e.preventDefault();reviewEnter();return;}
      if((k==='r'||k==='R')){e.preventDefault();replayTTS();return;}
      if((k==='y'||k==='Y')){e.preventDefault();reviewJudge(true);return;}
      if((k==='n'||k==='N')){e.preventDefault();reviewJudge(false);return;}
      /* 数字兜底：把未选中的模式加入本次测试 */
      if(/^[123]$/.test(k)){var mi=MODES[parseInt(k,10)-1];if(s.modes.indexOf(mi)<0){e.preventDefault();addModeNow(mi);}return;}
    }
    return;
  }
  if(p==='p-decks'){
    if(k==='n'||k==='N'){e.preventDefault();newDeck();return;}
    if(k==='i'||k==='I'){e.preventDefault();openImport(false);return;}
    if(k==='a'||k==='A'){e.preventDefault();openAdv();return;}
    if(k==='ArrowUp'){e.preventDefault();moveSelDeck(-1);return;}
    if(k==='ArrowDown'){e.preventDefault();moveSelDeck(1);return;}
    if(k==='Enter'){var d0=DB.doc&&DB.doc.decks[UI.selDeck];if(d0){e.preventDefault();enterDeck(d0.id);}return;}
    if(k==='r'||k==='R'){e.preventDefault();renameSelDeck();return;}
    if(k==='x'||k==='X'){e.preventDefault();deleteSelDeck();return;}
    if(/^[1-9]$/.test(k)){
      var dd=DB.doc.decks[parseInt(k,10)-1];
      if(dd){e.preventDefault();enterDeck(dd.id);}
      return;
    }
    return;
  }
  if(p==='p-home'){
    if(k==='q'||k==='Q'){e.preventDefault();goBack();return;}
    if(k==='g'||k==='G'){e.preventDefault();goLearn();return;}
    if(k==='r'||k==='R'){e.preventDefault();startReview();return;}
    if(k==='a'||k==='A'){e.preventDefault();goAdd();return;}
    if(k==='l'||k==='L'){e.preventDefault();nav('p-lib');return;}
    if(k==='s'||k==='S'){e.preventDefault();openSettings();return;}
    if(k==='i'||k==='I'){e.preventDefault();openImport(true);return;}
    if(k==='e'||k==='E'){e.preventDefault();openExport();return;}
    if(k==='d'||k==='D'){e.preventDefault();var hd=$('home-daily');if(hd){hd.focus();hd.select();}return;}
    if(k==='w'||k==='W'){e.preventDefault();renameDeck();return;}
    if(k==='m'||k==='M'){e.preventDefault();goPickManual();return;}
    if(k==='o'||k==='O'){e.preventDefault();pickBankWords(false);return;}
    if(k==='j'||k==='J'){e.preventDefault();pickBankWords(true);return;}
    if(/^[123]$/.test(k)){e.preventDefault();toggleMode(MODES[parseInt(k,10)-1]);return;}
    return;
  }
  if(p==='p-add'){
    if(k==='q'||k==='Q'){e.preventDefault();goBack();}
    return;
  }
  if(p==='p-lib'){
    if(k==='q'||k==='Q'||k==='h'||k==='H'){e.preventDefault();if(UI.pickMode)exitPickMode();else goBack();return;}
    if(k==='ArrowUp'){e.preventDefault();moveSel('lib',-1);return;}
    if(k==='ArrowDown'){e.preventDefault();moveSel('lib',1);return;}
    if(k==='e'||k==='E'){e.preventDefault();editSelected();return;}
    if(k==='x'||k==='X'){e.preventDefault();deleteSelected();return;}
    if(k==='f'||k==='F'){e.preventDefault();var fo=['all','review','bank'];setLibFilter(fo[(fo.indexOf(UI.libFilter)+1)%fo.length]);return;}
    if(k==='t'||k==='T'){e.preventDefault();nav('p-trash');return;}
    if((k==='p'||k==='P')&&UI.pickMode){e.preventDefault();if(UI.libOrder.length)addToLearn(UI.libOrder[UI.selLib]);return;}
    return;
  }
  if(p==='p-trash'){
    if(k==='q'||k==='Q'||k==='h'||k==='H'){e.preventDefault();goBack();return;}
    if(k==='ArrowUp'){e.preventDefault();moveSel('trash',-1);return;}
    if(k==='ArrowDown'){e.preventDefault();moveSel('trash',1);return;}
    if(k==='r'||k==='R'){e.preventDefault();restoreSelected();return;}
    if(k==='x'||k==='X'){e.preventDefault();purgeSelected();return;}
    if(k==='a'||k==='A'){e.preventDefault();restoreAll();return;}
    if(k==='c'||k==='C'){e.preventDefault();clearTrash();return;}
    return;
  }
  if(p==='p-done'){
    if(k==='q'||k==='Q'||k==='h'||k==='H'){e.preventDefault();goBack();}
    return;
  }
}

