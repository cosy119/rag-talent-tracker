'use strict';
/* 为演示库补充：学生培养记录（五维评分）、示例选拔标准、示例培养目标。
   幂等：已存在则跳过。用法：node scripts/seed-demo-extras.cjs */
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');
const DB = process.env.DEMO_DB || path.join(ROOT, 'demo.sqlite');
const TERM = process.env.SEED_TERM || '2026-2027-1';

const db = new DatabaseSync(DB);
const uid = () => crypto.randomUUID();
const put = (kind, owner, body, id = uid()) => {
  db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(id, kind, owner, JSON.stringify(body));
  return id;
};
const exists = id => !!db.prepare('SELECT id FROM items WHERE id=?').get(id);

const seedRecords = (sid, scores, note) => Object.entries(scores).forEach(([category, score], i) => {
  const id = `SYNTH26-${sid}-${i + 1}`;
  if (exists(id)) return;
  const titles = {
    学业成绩: '综合学业测评',
    科研项目: '科研训练项目',
    竞赛成果: '程序设计竞赛',
    实践活动: '企业实践项目',
    荣誉任职: '班级服务岗位'
  };
  put('records', sid, {
    id,
    studentId: sid,
    category,
    title: `虚构${titles[category] || category}`,
    date: '2026-11-20',
    source: '演示补充数据',
    status: '已通过',
    score,
    reviewer: '演示管理员',
    reviewNote: '演示补充数据',
    history: [{ action: '提交', operator: note, date: '2026-11-20' }]
  }, id);
});

seedRecords('S001', { 学业成绩: 88, 科研项目: 79, 竞赛成果: 84, 实践活动: 91, 荣誉任职: 72 }, '林同学');
seedRecords('S002', { 学业成绩: 76, 科研项目: 82, 竞赛成果: 90, 实践活动: 68, 荣誉任职: 75 }, '陈同学');

/* 示例选拔标准 */
if (!db.prepare("SELECT id FROM items WHERE kind='talent-standards' LIMIT 1").get()) {
  put('talent-standards', 'public', {
    name: '创新型拔尖人才（示例）',
    type: 'innovation',
    description: '五维中等阈值示例标准，可在「新增标准」中自行调整。',
    criteria: { minScores: { 创新意识: 70, 学术能力: 70, 实践能力: 60, 领导力: 60, 综合素质: 65 } },
    created: new Date().toISOString()
  }, 'TS-DEMO-1');
}

/* 示例培养目标 */
const goalExists = db.prepare("SELECT id,body FROM items WHERE kind='goals'").all()
  .some(r => { try { return String(JSON.parse(r.body).title || '').indexOf('创新实践目标') === 0; } catch { return false; } });
if (!goalExists) {
  put('goals', 'public', {
    title: '创新实践目标（示例）',
    term: TERM,
    description: '以竞赛获奖、活动参与与学业成绩为主要抓手，用于演示目标完成度的计算方式。',
    dimensions: ['创新意识', '实践能力', '学术能力'],
    requiredActions: [
      { type: 'award', count: 1, description: '获校级以上竞赛奖' },
      { type: 'activity', count: 3, description: '参与学术或实践活动' },
      { type: 'grade', count: 1, description: '本学期成绩达标' }
    ],
    status: '进行中',
    created: new Date().toISOString()
  }, 'GOAL-DEMO-1');
}

const counts = db.prepare('SELECT kind,count(*) c FROM items GROUP BY kind').all();
console.log('已补数据:', JSON.stringify(counts));
