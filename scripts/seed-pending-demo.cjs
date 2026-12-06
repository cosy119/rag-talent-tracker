'use strict';
/* 补齐演示用的「待审核」档案：覆盖成绩/获奖/活动/荣誉四类与多个学生，并清理测试残留 */
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DB = process.argv[2] || path.join(__dirname, '..', 'demo.sqlite');
const db = new DatabaseSync(DB);
const TERM = '2026-2027-1';
const today = '2026-12-02';
const uid = () => crypto.randomUUID();

/* 1. 清理早前浏览器测试留下的垃圾条目 */
const junk = db.prepare("SELECT id,body FROM items WHERE kind='archives'").all()
  .filter(r => { try { return JSON.parse(r.body).title === '按照'; } catch { return false; } });
for (const r of junk) db.prepare('DELETE FROM items WHERE id=?').run(r.id);
if (junk.length) console.log('清理测试残留', junk.length, '条');

/* 2. 待审核样本 */
const samples = [
  { studentId: 'S001', section: 'award', title: '中国大学生计算机设计大赛', date: '2026-11-20', source: '学生填报', data: { level: '省级', rank: '一等奖', organizer: '教育部高等学校计算机类专业教学指导委员会', certNo: 'JSJ2026-0871', teamRole: '队长' } },
  { studentId: 'S002', section: 'award', title: '蓝桥杯全国软件和信息技术专业人才大赛', date: '2026-11-08', source: '学生填报', data: { level: '省级', rank: '二等奖', organizer: '工业和信息化部人才交流中心', certNo: 'LQB2026-3302', teamRole: '个人赛' } },
  { studentId: 'S001', section: 'activity', title: '开源社区贡献与维护', date: '2026-11-15', source: '导师代录', data: { type: '科研实践', hours: '36', role: '核心贡献者', organizer: '校开源协会' } },
  { studentId: 'DEMO202601', section: 'honor', title: '校级优秀学生干部', date: '2026-11-25', source: '班级代录', data: { level: '校级', issuer: '学生工作部' } },
  { studentId: 'S002', section: 'activity', title: '社区科普志愿服务', date: '2026-10-28', source: '学生填报', data: { type: '志愿服务', hours: '16', role: '志愿者', organizer: '计算机学院团委' } }
];

let added = 0;
for (const s of samples) {
  const dup = db.prepare("SELECT id,body FROM items WHERE kind='archives'").all()
    .some(r => { try { const b = JSON.parse(r.body); return b.studentId === s.studentId && b.title === s.title && b.term === TERM; } catch { return false; } });
  if (dup) continue;
  const body = {
    studentId: s.studentId, section: s.section, term: TERM, title: s.title, date: s.date,
    data: s.data, attachments: [], status: '待审核', source: s.source,
    reviewer: '', reviewNote: '',
    history: [{ action: '提交', operator: s.source === '学生填报' ? '学生本人' : s.source.replace('代录', ''), date: today, note: '' }],
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(uid(), 'archives', s.studentId, JSON.stringify(body));
  added++;
}
db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all();

const pending = db.prepare("SELECT body FROM items WHERE kind='archives'").all()
  .map(r => JSON.parse(r.body)).filter(b => b.status === '待审核' && b.term === TERM);
const bySec = {};
pending.forEach(b => { bySec[b.section] = (bySec[b.section] || 0) + 1; });
console.log('新增待审核', added, '条 | 当前学期待审核共', pending.length, bySec);
