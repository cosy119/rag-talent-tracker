'use strict';
/* 给本班（图灵2501）补一场活动，便于班级/导师/学生三端演示 */
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const db = new DatabaseSync('demo.sqlite');
const title = '【虚构】图灵2501 阶段复盘班会';
const dup = db.prepare("SELECT id FROM items WHERE kind='activities' AND json_extract(body,'$.title')=?").get(title);
if (dup) { console.log('已存在', dup.id); process.exit(0); }
const body = {
  title, type: '班级荣誉', className: '图灵2501', date: '2026-11-28',
  description: '围绕本学期课程进度、竞赛报名与科研入门做阶段复盘，学生逐一说明进展与困难，形成下一阶段任务清单。',
  participants: ['S001', 'S002'], source: '班级活动'
};
db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)')
  .run('ACT-' + crypto.randomBytes(4).toString('hex'), 'activities', 'public', JSON.stringify(body));
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
console.log('已新增本班活动');
