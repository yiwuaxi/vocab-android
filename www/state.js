// state.js —— 机械搬迁自 vocabulary.html v2.7（L1531-1538），函数体零改动
import { MAXLEVEL_DEFAULT } from './config.js';

/* ===================== 运行时状态 ===================== */
export var UI={page:'p-decks',deckId:null,day:'',bootPing:0,pushed:0,editId:null,editBase:{},askCb:null,hinted:{},selDeck:0,selLib:0,selTrash:0,libOrder:[],trashOrder:[],libFilter:'all',pickMode:false,importCanMerge:false,importFmt:'json',restoreId:null};
UI.importPayload=null;
UI.libSearch='';
UI.libSearchDeck=null;
export var UI_SET={iv:[],max:MAXLEVEL_DEFAULT};
export var TTS={lastEngine:''};
export var SESS={add:0,merge:0,skip:0};
export var PARENT={'p-home':'p-decks','p-add':'p-home','p-lib':'p-home','p-trash':'p-lib','p-review':'p-home','p-done':'p-home','p-adv':'p-decks'};
export var HINTS={'p-decks':'↑↓ 选词库 · Enter 进入 · 1-9 直进 · N 新建 · I 导入 · A 高级 · R 改名 · X 删除 · K 快捷键表','p-home':'G 学习新词 · R 开始复习 · A 添加 · L 词库 · S 间隔设置 · D 调上限 · W 改名 · M/O/J 三种挑词 · K 快捷键表 · Q 返回','p-add':'中文 Enter → 英文 Enter 保存 · Q 结束','p-review':'Enter 提交/继续 · 空格 显示答案 · Y/N 判定 · R 重听 · C 切语音 · E 改词 · X 删除 · Q 暂停','p-lib':'↑↓ 选择 · E 编辑 · X 删除 · F 切筛选 · P 挑词（挑词模式） · T 回收站 · Q 返回/挑完','p-trash':'↑↓ 选择 · R 恢复 · X 彻底删除 · A 全部恢复 · C 清空 · Q 返回','p-done':'Q / H 返回','p-adv':'Q / ‹ 返回 回词库列表'};
