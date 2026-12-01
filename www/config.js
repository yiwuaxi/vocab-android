// config.js —— 机械搬迁自 vocabulary.html v2.7（L421-445），函数体零改动
/* ===================== 常量 ===================== */
/* CONFIG：唯一调参入口。改可调参数只动这里，别去业务代码里翻魔法数字。 */
export var CONFIG={
  ver:'v2.17-rc',                                   /* 版本号，「关于」和诊断信息里显示 */
  intervals:[0,1,2,3,5,8,14,25,45],             /* 默认间隔序列（天），每个词库可在「间隔设置」里覆盖 */
  ebbinghausRef:[0,1,2,3,4,5,6,7,8,10,13,17,22,30,45,60,90,120], /* 间隔设置页右侧的参考刻度 */
  maxLevelDefault:8,                            /* 词库默认等级上限（实际可用上限还受间隔表长度限制） */
  levelHardCap:200,                             /* 等级硬上限，clampLevel/clampMaxLevel 共用 */
  dailyDefault:20,dailyMin:1,dailyMax:500,      /* 每日学习上限（默认/最小/最大） */
  toastMs:2200,                                 /* toast 提示停留时长 */
  ttsRate:0.95,                                 /* 浏览器 speechSynthesis 语速 */
  extPushDelayMs:600                            /* EXT_SYNC 外部同步写盘的节流间隔 */
};
export var MODES=['A','B','C'];
export var MODE_NAME={A:'中译英',B:'看英文想中文',C:'听英文想中文'};
export var MODE_SHORT={A:'中译英',B:'英→中',C:'听→中'};
export var INTERVALS=CONFIG.intervals;
export var EBBINGHAUS_REF=CONFIG.ebbinghausRef;
export var MAXLEVEL_DEFAULT=CONFIG.maxLevelDefault;
export var APP_VER=CONFIG.ver;
export var IDB_NAME='vocab-db',IDB_STORE='kv',IDB_KEY='doc';
export var LS_DOC='vocab2.doc',LS_SET='vocab2.settings',LS_PROBE='vocab2.probe';
export var AUTO_SELF=(typeof location!=='undefined')&&/[?&]selftest=1/.test(location.search||'');
