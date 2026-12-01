// ui-modal.js —— 机械搬迁自 vocabulary.html v2.7（L737-757 + L767-805 + L2590-2896 + L2923-3037），函数体零改动
import { APP_VER, CONFIG, EBBINGHAUS_REF, INTERVALS, MAXLEVEL_DEFAULT, MODES, MODE_SHORT } from './config.js';
import { $, ask, closeModal, curDeck, showModal, toast, tsStr } from './feedback.js';
import { dailyLimit, exportTxtText, findByWord, isBankItem, itemById, learnLeft, parseTxtImport, recomputeDeck, sanitizeDeck, sanitizeItem, txtFileName, validateImport } from './model-engine.js';
import { SELFTEST } from './selftest.js';
import { UI, UI_SET } from './state.js';
import { DB, backendName, save } from './storage.js';
import { coreCall, coreReady } from './core-bridge.js';
import { nav, renderHome, show } from './ui-decks.js';
import { askDeleteItem, renderLib, softDelete } from './ui-lib.js';
import { curTask, renderReview } from './ui-review.js';
import { addDaysFrom, clampLevel, clampMaxLevel, daysForLevel, esc, limitFor, norm, todayStr, uid } from './util.js';

export function doImportTxt(){
  var v=UI.importPayload;
  if(!v||v.fmt!=='txt'){toast('请先读入 TXT 文件或粘贴 TXT 内容');return;}
  var d=curDeck();
  if(!d){toast('TXT 导入要先进词库再合并');return;}
  var today=todayStr(),added=0,merged=0;
  for(var i=0;i<v.rows.length;i++){
    var row=v.rows[i],ex=findByWord(d,row.word);
    if(ex){
      for(var j=0;j<row.meanings.length;j++){if(ex.meanings.indexOf(row.meanings[j])<0)ex.meanings.push(row.meanings[j]);}
      merged++;
    }else{
      var it=sanitizeItem({word:row.word,meanings:row.meanings},today);
      if(it){d.items.push(it);added++;}else{v.skipped=(v.skipped||0)+1;}
    }
  }
  UI.importPayload=null;$('import-text').value='';setImportStatus('');
  save();closeModal('m-import');
  toast('TXT 导入完成：新增 '+added+' · 合并 '+merged+' · 跳过 '+(v.skipped||0)+'（都是词库词汇）');
  renderHome();
}
export function copyTxtFallback(str){
  try{
    var ta=document.createElement('textarea');
    ta.value=str;document.body.appendChild(ta);ta.focus();ta.select();
    var ok=document.execCommand('copy');
    ta.remove();
    toast(ok?'✅ TXT 已复制':'复制失败');
    setExportStatus(ok?'📋 TXT 已复制：每行「英文 | 中文」，不含等级日期。':'⚠️ 复制失败：请改用「下载 TXT」。');
  }catch(e){toast('复制失败');}
}
export function copyTxt(){
  var d=curDeck();if(!d)return;
  var str=exportTxtText(d.items);
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(str)['then'](function(){toast('✅ TXT 已复制');setExportStatus('📋 TXT 已复制：每行「英文 | 中文」，不含等级日期。');},function(){copyTxtFallback(str);});
      return;
    }
  }catch(e){}
  copyTxtFallback(str);
}
export function downloadTxt(){
  var d=curDeck();if(!d)return;
  if(!canDownload()){copyTxt();setExportStatus('⚠️ 这个浏览器不给下载文件，已自动改成复制 TXT 到剪贴板。');return;}
  try{
    var str=exportTxtText(d.items),name=txtFileName(d);
    var blob=new Blob([str],{type:'text/plain'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;a.download=name;
    document.body.appendChild(a);a.click();
    setTimeout(function(){try{URL.revokeObjectURL(url);a.remove();}catch(e){}},2000);
    setExportStatus('📥 TXT 已保存到下载目录（'+name+'），只含英文和中文。');
    toast('已触发下载：'+name);
  }catch(e){
    copyTxt();
    setExportStatus('⚠️ 下载出错（'+((e&&e.message)||'')+'），已自动改成复制 TXT。');
  }
}
/* ===================== 编辑弹窗 ===================== */
/* 义项行：每条一个输入框 + 右边 ✕ 逐条删除 */
export function meaningRowHtml(v){
  return '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">'+
    '<input type="text" class="edit-mn" value="'+esc(v)+'" autocomplete="off" style="margin:0">'+
    '<button class="ib del" style="width:38px;height:38px;flex:0 0 38px" onclick="delMeaningRow(this)" title="删除这条义项（也可 Shift+序号）">✕</button></div>';
}
export function renderMeaningRows(arr){
  var h='';for(var i=0;i<arr.length;i++)h+=meaningRowHtml(arr[i]);
  $('edit-meanings').innerHTML=h||meaningRowHtml('');
}
export function addMeaningRow(){
  var box=$('edit-meanings');
  box.insertAdjacentHTML('beforeend',meaningRowHtml(''));
  var ins=box.querySelectorAll('input');
  if(ins.length)ins[ins.length-1].focus();
}
export function delMeaningRow(btn){
  var box=$('edit-meanings');
  var row=btn.parentNode;
  if(row&&row.parentNode===box)box.removeChild(row);
  if(!box.querySelector('input'))box.innerHTML=meaningRowHtml('');
}
/* Shift+数字 删第 N 条义项（快捷键兜底） */
export function delMeaningRowAt(i){
  var box=$('edit-meanings');
  if(!box)return;
  var rows=box.querySelectorAll('div');
  if(i<0||i>=rows.length)return;
  box.removeChild(rows[i]);
  if(!box.querySelector('input'))box.innerHTML=meaningRowHtml('');
}
export function readMeaningInputs(){
  var box=$('edit-meanings'),ins=box?box.querySelectorAll('input.edit-mn'):[],out=[];
  for(var i=0;i<ins.length;i++){
    var parts=String(ins[i].value||'').split('/'); /* 只认 / 分含义，，、;等保留在含义文本里 */
    for(var j=0;j<parts.length;j++){var s=parts[j].trim();if(s)out.push(s);}
  }
  return out;
}
export function openEdit(id){
  var d=curDeck(),it=itemById(d,id);
  if(!it)return;
  UI.editId=id;UI.editBase={};
  $('edit-title').textContent='✏️ 修改词条';
  $('edit-en').value=it.word;
  renderMeaningRows(it.meanings);
  var h='';
  var bank=isBankItem(it);
  var lb=$('edit-lv-label'),lh=$('edit-lv-hint');
  if(lb)lb.style.display=bank?'none':'block';
  if(lh)lh.style.display=bank?'none':'block';
  if(bank){
    h='<div class="hint" style="text-align:left;padding:2px 0">这是词库词汇：还没学过，所以没有等级。把它挑进今日学习、第一次答对后就会有等级（Lv1，'+daysForLevel(d.intervals,1)+' 天后复习）。</div>';
  }
  for(var i=0;i<MODES.length&&!bank;i++){
    var m=MODES[i];
    if(!it.m[m]){
      h+='<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">'+
        '<div style="width:104px;font-size:14px;font-weight:600">'+m+' '+MODE_SHORT[m]+'</div>'+
        '<div style="font-size:13px;color:#9ca3af;flex:1">'+(it.m[m]===null?'已毕业':'未学习')+'</div></div>';
      continue;
    }
    UI.editBase[m]=it.m[m].level;
    h+='<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">'+
      '<div style="width:104px;font-size:14px;font-weight:600">'+m+' '+MODE_SHORT[m]+'</div>'+
      '<input id="lv-'+m+'" type="number" min="0" max="'+limitFor(curDeck())+'" value="'+it.m[m].level+'" style="width:78px;margin:0;text-align:center">'+
      '<div style="font-size:12px;color:#6b7280;flex:1">在学 · 下次 '+it.m[m].next+'</div></div>';
  }
  $('edit-lvs').innerHTML=h;
  showModal('m-edit');
  setTimeout(function(){$('edit-en').focus();},100);
}
export function closeEdit(){closeModal('m-edit');UI.editId=null;}
export function saveEdit(){
  var d=curDeck(),it=d?itemById(d,UI.editId):null;
  if(!it){closeEdit();return;}
  var en=$('edit-en').value.trim();
  if(!en){toast('英文不能为空');return;}
  var meanings=readMeaningInputs();
  if(!meanings.length){toast('至少一个中文含义');return;}
  var lvs={},lim=limitFor(d);
  for(var i=0;i<MODES.length;i++){
    var m=MODES[i],lvlEl=$('lv-'+m);
    if(!lvlEl)continue;                     /* 已毕业的模式没有输入框 */
    var lvIn=clampLevel(lvlEl.value);
    if(lvIn>lim)lvIn=lim;
    lvs[m]=lvIn;
  }
  var today=todayStr(),dup=null;
  for(var j=0;j<d.items.length;j++){if(d.items[j].id!==it.id&&norm(d.items[j].word)===norm(en)){dup=d.items[j];break;}}
  if(dup){
    for(var k=0;k<meanings.length;k++){if(dup.meanings.indexOf(meanings[k])<0)dup.meanings.push(meanings[k]);}
    softDelete(d,it.id);
    toast('已合并到「'+dup.word+'」');
  }else{
    it.word=en;it.meanings=meanings;
    for(var q=0;q<MODES.length;q++){
      var m2=MODES[q],st2=it.m[m2];
      if(!st2||lvs[m2]===undefined)continue;
      if(lvs[m2]!==UI.editBase[m2]){st2.level=lvs[m2];st2.next=addDaysFrom(today,daysForLevel(d.intervals,lvs[m2]));}
    }
    toast('✅ 已保存');
  }
  save();closeEdit();
  if(UI.page==='p-review')renderReview();
  else if(UI.page==='p-lib')renderLib();
  else if(UI.page==='p-home')renderHome();
}
export function editCurrent(){
  var d=curDeck(),s=d&&d.session;
  var t=curTask(s);
  if(!t){toast('当前没有测试任务');return;}
  openEdit(t.id);
}
export function deleteFromEdit(){
  var d=curDeck(),id=UI.editId;
  if(!id)return;
  var it=itemById(d,id);
  if(!it)return;
  ask({title:'删除词条',text:'把「'+esc(it.word)+'」移到回收站？它今天剩下的测试会一起跳过，之后可以恢复。',ok:'移到回收站',cb:function(){
    closeEdit();
    softDelete(d,id);save();
    toast('已移到回收站');
    if(UI.page==='p-review')renderReview();else renderLib();
  }});
}
export function deleteCurrent(){
  var d=curDeck(),s=d&&d.session;
  var t=curTask(s);
  if(!t)return;
  askDeleteItem(t.id);
}

/* ===================== 导入导出 ===================== */
export function openExport(){
  var d=curDeck();
  if(!d)return;
  var payload={format:'vocab-deck',version:2,name:d.name,exportedAt:new Date().toISOString(),items:d.items,
    intervals:d.intervals,maxLevel:d.maxLevel,dailyLimit:dailyLimit(d)};
  $('export-hint').innerHTML='词库「'+esc(d.name)+'」共 '+d.items.length+' 条，包含题型进度和词库设置。回收站和当日清单随完整自动备份保存。';
  $('export-text').value=JSON.stringify(payload,null,1);
  setExportStatus('');
  showModal('m-export');
}
export function setExportStatus(t){var el=$('export-status');if(el)el.textContent=t||'';}
export function canDownload(){
  try{return !!(window.Blob&&window.URL&&URL.createObjectURL&&('download' in document.createElement('a')));}
  catch(e){return false;}
}
export function exportFileName(d){
  var n=String((d&&d.name)||'deck').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,40);
  return 'vocab-'+n+'-'+todayStr().replace(/-/g,'')+'.json';
}
export function copyExport(){
  var el=$('export-text'),str=el.value;
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(str)['then'](function(){
        toast('✅ 已复制');
        setExportStatus('📋 已复制到剪贴板：粘到备忘录/网盘存起来，建议定期备份。');
      },function(){fallbackCopy(el,str);});
      return;
    }
  }catch(e){}
  fallbackCopy(el,str);
}
export function fallbackCopy(el,str){
  try{
    el.removeAttribute('readonly');el.focus();el.select();el.setSelectionRange(0,999999);
    var ok=document.execCommand('copy');
    el.setAttribute('readonly','readonly');
    toast(ok?'✅ 已复制':'复制失败：长按文本框 → 全选 → 复制');
    setExportStatus(ok?'📋 已复制到剪贴板：粘到备忘录/网盘存起来，建议定期备份。':'⚠️ 复制失败：长按上面文本框 → 全选 → 复制，再粘到别处保存。');
  }catch(e){toast('复制失败：长按文本框 → 全选 → 复制');}
}
export function downloadExport(){
  var d=curDeck();
  if(!d)return;
  if(!canDownload()){
    copyExport();
    setExportStatus('⚠️ 这个浏览器不给下载文件，已自动改成复制到剪贴板：粘到备忘录/网盘保存，建议定期备份。');
    return;
  }
  try{
    var str=$('export-text').value;
    var name=exportFileName(d);
    var blob=new Blob([str],{type:'application/json'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;a.download=name;
    document.body.appendChild(a);a.click();
    setTimeout(function(){try{URL.revokeObjectURL(url);a.remove();}catch(e){}},2000);
    setExportStatus('📥 文件已保存到平板的下载目录（'+name+'），建议定期备份。');
    toast('已触发下载：'+name);
  }catch(e){
    copyExport();
    setExportStatus('⚠️ 下载出错（'+((e&&e.message)||'')+'），已自动改成复制到剪贴板，建议定期备份。');
  }
}
export function openImport(canMerge){
  UI.importPayload=null;
  UI.importCanMerge=!!canMerge;
  setImportFmt('json');
  showModal('m-import');
}
export function setImportStatus(t){var el=$('import-status');if(el)el.textContent=t||'';}
export function pickFile(){var f=$('import-file');f.value='';f.click();}
/* JSON 带等级进度；TXT 只有词（导入后一律词库态，只能合并进当前词库） */
export function setImportFmt(f){
  UI.importFmt=f;
  $('ifmt-json').classList.toggle('on',f==='json');
  $('ifmt-txt').classList.toggle('on',f==='txt');
  $('import-hint').innerHTML=(f==='txt')
    ?'TXT 名单：每行「英文 | 中文」（竖线可用全角 ｜；一个词多个意思用 / 分隔）。导入进来的一律是<b>词库词汇</b>（无等级、不进复习），只能合并进当前词库。'
    :'JSON 只接受 v2 格式（<b>format: vocab-deck</b> / <b>version: 2</b>），等级和复习进度一起带过来。';
  var nb=$('import-new-btn'),mb=$('import-merge-btn');
  if(nb){nb.style.display=(f==='txt')?'none':'block';nb.classList.toggle('btn-primary',f!=='txt'&&!UI.importCanMerge);}
  if(mb){
    var show=(f==='txt')||UI.importCanMerge;
    mb.style.display=show?'block':'none';
    mb.classList.toggle('btn-primary',show);
  }
  UI.importPayload=null;
  $('import-text').value='';
  setImportStatus('');
}
/* 选完文件：先解析 + 校验，成功就把结果存住，再点下面按钮导入 */
export function onImportFileChosen(text,fileName){
  if(UI.importFmt==='txt'){
    var tv=parseTxtImport(text);
    if(!tv.ok){
      UI.importPayload=null;
      setImportStatus('❌ '+tv.err);
      toast('❌ '+tv.err);
      return;
    }
    UI.importPayload={fmt:'txt',rows:tv.rows,skipped:tv.skipped||0};
    $('import-text').value='';
    setImportStatus('✅ 已读入 TXT「'+(fileName||'')+'」：'+tv.rows.length+' 行可用'+(tv.skipped?('（跳过 '+tv.skipped+' 行）'):'')+'，点「合并到当前词库」导入。');
    toast('已读入 '+tv.rows.length+' 行');
    return;
  }
  var obj=null,err='';
  try{obj=JSON.parse(text);}catch(e){err='JSON 解析失败：'+e.message;}
  var v=obj?validateImport(obj):null;
  if(v&&v.ok){
    UI.importPayload=v;
    $('import-text').value='';
    setImportStatus('✅ 已读入文件「'+(fileName||'')+'」：词库「'+v.name+'」· '+v.items.length+' 条'+(v.skipped?('（跳过 '+v.skipped+' 条无效）'):'')+'，点下面按钮导入。导入的旧词如果本来就没有等级，进来还是词库词汇。');
    toast('已读入 '+v.items.length+' 条');
  }else{
    UI.importPayload=null;
    setImportStatus('❌ '+(err||(v&&v.err)||'文件不可用'));
    toast('❌ '+(err||(v&&v.err)||'文件不可用'));
  }
}
export function doImport(merge){
  var v=UI.importPayload;
  if(v&&v.fmt==='txt'){
    if(!curDeck()){toast('TXT 导入要先进某个词库，再合并进去');return;}
    doImportTxt();return;
  }
  if(!v){
    var txt=$('import-text').value.trim();
    if(!txt){toast('请先选文件，或粘贴内容再导入');return;}
    if(UI.importFmt==='txt'){
      var tv=parseTxtImport(txt);
      if(!tv.ok){toast('❌ '+tv.err);return;}
      UI.importPayload={fmt:'txt',rows:tv.rows,skipped:tv.skipped||0};
      if(!curDeck()){toast('TXT 导入要先进某个词库，再合并进去');return;}
      doImportTxt();return;
    }
    var obj;
    try{obj=JSON.parse(txt);}catch(e){toast('❌ JSON 解析失败：'+e.message);return;}
    v=validateImport(obj);
    if(!v.ok){toast('❌ '+v.err);return;}
  }
  var d=curDeck();
  if(merge&&d){
    var added=0,merged=0;
    for(var i=0;i<v.items.length;i++){
      var src=v.items[i],ex=findByWord(d,src.word);
      if(ex){
        if(coreReady())ex.meanings=coreCall('mergeMeanings',{existing:ex.meanings,incoming:src.meanings});
        else for(var j=0;j<src.meanings.length;j++){if(ex.meanings.indexOf(src.meanings[j])<0)ex.meanings.push(src.meanings[j]);}
        merged++;
      }else{
        src.id=uid();
        d.items.push(src);
        added++;
      }
    }
    UI.importPayload=null;$('import-text').value='';setImportStatus('');
    save();closeModal('m-import');
    toast('合并完成：新增 '+added+' · 合并 '+merged);
    renderHome();
  }else{
    var nd=sanitizeDeck({name:v.name,items:v.items,intervals:v.intervals,maxLevel:v.maxLevel,dailyLimit:v.dailyLimit},todayStr());
    nd.id=uid('d');
    DB.doc.decks.push(nd);
    UI.deckId=nd.id;DB.doc.openDeck=nd.id;
    UI.importPayload=null;$('import-text').value='';setImportStatus('');
    save();closeModal('m-import');
    toast('已导入为新词库（'+nd.items.length+' 词）');
    nav('p-home');
  }
}

/* ===================== 自检 ===================== */
export function openSelfTest(){
  var r=SELFTEST();
  var info=[];
  info.push('版本 '+APP_VER+'（cache 无关，file:// 直接打开）');
  info.push('业务核心：'+(coreReady()?'C++ / WebAssembly':'v2.16 JavaScript'));
  info.push('当前后端：'+backendName()+'（设置：'+DB.settings.backend+'）· 双写：'+(DB.settings.mirror?'开':'关'));
  info.push('IndexedDB：'+(DB.idbOk?'可用':'不可用')+' · 上次数据时间 '+tsStr(DB.idbTs));
  info.push('localStorage：'+(DB.lsOk?'可用':'不可用')+' · 上次数据时间 '+tsStr(DB.lsTs));
  info.push('本次启动读到的写入时间：'+tsStr(UI.bootPing));
  info.push('本次已写入：'+tsStr(DB.doc&&DB.doc.ping?DB.doc.ping.writtenAt:0));
  var words=0,decks=0;
  if(DB.doc){decks=DB.doc.decks.length;for(var i=0;i<DB.doc.decks.length;i++)words+=DB.doc.decks[i].items.length;}
  info.push('词库 '+decks+' 个 · 词条 '+words+' 条');
  info.push('跨重启验证：完全关掉浏览器再打开，看这行「上次写入时间」是否就是上一次的时间。');
  $('self-body').textContent=info.join('\n')+'\n\n'+r.lines.join('\n');
  showModal('m-self');
  try{console.log(r.lines.join('\n'));}catch(e){}
  return r;
}

/* ===================== 间隔设置（每个词库一套） ===================== */
/* 本词库每日学习上限单独保存，立即生效 */
export function saveDailyLimit(v){
  var d=curDeck();
  if(!d)return false;
  var n=Math.round(Number(v));
  if(!isFinite(n)||n<CONFIG.dailyMin||n>CONFIG.dailyMax){toast('每日上限必须是 '+CONFIG.dailyMin+'~'+CONFIG.dailyMax+' 的整数');return false;}
  d.dailyLimit=n;
  save();
  /* 改完立即生效：今天剩余配额 = 新上限 − 清单未学完 − 已学完，learnLeft 实时按新值算 */
  var el=$('home-daily');if(el&&String(el.value)!==String(n))el.value=n;
  var hint=$('home-daily-hint');
  if(hint){
    var left=learnLeft(d,todayStr());
    hint.textContent='今天还能挑 '+left+' 个 · 已生效：本词库每天最多挑 '+n+' 个新词。';
  }
  toast('每日学习上限：'+n+' 词/天（已生效）');
  if(UI.page==='p-home')renderHome();
  return true;
}
export function openSettings(){
  var d=curDeck();
  if(!d)return;
  UI_SET.iv=(d.intervals||INTERVALS).slice();
  UI_SET.max=clampMaxLevel(d.maxLevel);
  renderSettings();
  showModal('m-set');
}
export function renderSettings(){
  var h='';
  for(var i=0;i<UI_SET.iv.length;i++){
    h+='<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">'+
       '<input type="number" min="0" max="3650" value="'+UI_SET.iv[i]+'" style="margin:0;padding:8px 10px;font-size:15px">'+
       '<button class="ib del" style="width:38px;height:38px;flex:0 0 38px" onclick="delIntervalRow('+i+')">✕</button></div>';
  }
  $('set-rows').innerHTML=h;
  var rh='';
  for(var j=0;j<EBBINGHAUS_REF.length;j++)rh+='<div style="font-size:15px;color:#9ca3af;padding:7px 0">'+EBBINGHAUS_REF[j]+'</div>';
  $('set-ref').innerHTML=rh;
  $('set-max').value=UI_SET.max;
  var lim=Math.min(UI_SET.max,UI_SET.iv.length-1);
  $('set-hint').textContent='共 '+UI_SET.iv.length+' 个间隔（level 0 ~ '+(UI_SET.iv.length-1)+'）；实际上限 = min(上限 '+UI_SET.max+', '+(UI_SET.iv.length-1)+') = '+lim+
    '。level 超过上限的模式会毕业：只删该模式的记录，词和其它模式保留；三个模式全毕业时整词进回收站（可恢复）。';
}
export function readSettingsRows(){
  var box=$('set-rows'),inputs=box?box.querySelectorAll('input'):[],arr=[];
  for(var i=0;i<inputs.length;i++){
    var v=Math.round(Number(inputs[i].value));
    if(!isFinite(v)||v<0||v>3650)return {err:'第 '+(i+1)+' 个间隔必须是 0~3650 的整数'};
    arr.push(v);
  }
  if(!arr.length)return {err:'至少要保留一个间隔'};
  return {iv:arr};
}
export function syncSetFromInputs(){
  var r=readSettingsRows();
  if(r.err)return r;
  UI_SET.iv=r.iv;
  var mx=Math.round(Number($('set-max').value));
  UI_SET.max=isFinite(mx)?clampMaxLevel(mx):UI_SET.max;
  return {ok:true};
}
export function addIntervalRow(){
  var r=syncSetFromInputs();
  if(r.err){toast(r.err);return;}
  UI_SET.iv.push(UI_SET.iv.length?UI_SET.iv[UI_SET.iv.length-1]:1);
  renderSettings();
}
export function delIntervalRow(i){
  var r=syncSetFromInputs();
  if(r.err){toast(r.err);return;}
  if(UI_SET.iv.length<=1){toast('至少保留一个间隔');return;}
  UI_SET.iv.splice(i,1);
  renderSettings();
}
export function resetIntervals(){
  UI_SET.iv=INTERVALS.slice();
  UI_SET.max=MAXLEVEL_DEFAULT;
  renderSettings();
  toast('已恢复默认序列与上限');
}
export function applyDeckSettings(){
  var d=curDeck();
  if(!d)return;
  var r=syncSetFromInputs();
  if(r.err){toast(r.err);return;}
  d.intervals=UI_SET.iv.slice();
  d.maxLevel=UI_SET.max;
  var st=recomputeDeck(d,todayStr());
  save();
  closeModal('m-set');
  toast('已保存并重算：改下次日期 '+st.recalc+' · 模式毕业 '+st.gradModes+' · 整词毕业 '+st.retired);
  if(UI.page==='p-home')renderHome();else if(UI.page==='p-lib')renderLib();
}

