'use strict';
/* 为演示补 3 条「待审核」培养记录，让记录审核流程有可操作对象 */
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const db = new DatabaseSync('demo.sqlite');

const students = db.prepare("SELECT id, body FROM items WHERE kind='students'").all()
  .map(r => ({ id: r.id, name: JSON.parse(r.body).name }))
  .filter(s => !/^DEMO/.test(s.id));
const pick = id => students.find(s => s.id === id);

const rows = [
  ['S001', '数据结构课程设计', '学业成绩', 88, '完成校园导航图的最短路径模块，含需求说明与测试报告。'],
  ['S002', '校级创新创业训练项目立项', '科研项目', 85, '作为核心成员参与「面向校园的智能问答」项目，负责语料整理与评测。'],
  ['S003', '蓝桥杯省赛（软件类）', '竞赛成果', 82, 'Java 组省赛二等奖，已上传获奖证书。']
];

const today = new Date().toISOString().slice(0, 10);
let added = 0;
for (const [sid, title, category, score, desc] of rows) {
  if (!pick(sid)) { console.log('跳过（无此学生）', sid); continue; }
  const dup = db.prepare("SELECT id FROM items WHERE kind='records' AND owner=? AND json_extract(body,'$.title')=?")
    .get(sid, title);
  if (dup) { console.log('已存在，跳过', sid, title); continue; }
  const body = {
    title, category, score, description: desc, date: today,
    status: '待审核', studentId: sid,
    source: '学生自主提交',
    history: [{ action: '提交', operator: pick(sid).name, date: today }]
  };
  db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)')
    .run('REC-' + crypto.randomBytes(4).toString('hex'), 'records', sid, JSON.stringify(body));
  added++;
}
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
const n = db.prepare("SELECT COUNT(*) c FROM items WHERE kind='records' AND json_extract(body,'$.status')='待审核'").get().c;
console.log(`新增 ${added} 条，待审核记录共 ${n} 条`);
