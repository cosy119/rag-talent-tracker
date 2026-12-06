/* ============================================================
   补齐已确认选拔记录的五维明细
   ------------------------------------------------------------
   背景：早期确认的「人才名单」只存了总分，点详情看不到分维度得分。
   本脚本按与 /api/talent-select 一致的算法重算一次，把
   scores / name / standardName / criteria 回填到该批次。
   用法：node scripts/enrich-selection.cjs
   ============================================================ */
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const db = new DatabaseSync(path.join(ROOT, 'demo.sqlite'));

const DIMS = ['创新意识', '学术能力', '实践能力', '领导力', '综合素质'];

function scoreStudent(studentId) {
  const records = db.prepare(`SELECT body FROM items WHERE kind='records' AND (owner=? OR json_extract(body,'$.studentId')=?)`).all(studentId, studentId) || [];
  const scores = Object.fromEntries(DIMS.map(d => [d, 0]));
  const counts = Object.fromEntries(DIMS.map(d => [d, 0]));
  for (const rec of records) {
    let body;
    try { body = JSON.parse(rec.body); } catch { continue; }
    if (body.status && body.status !== '已通过') continue;
    const score = Number(body.score || 0);
    if (!Number.isFinite(score) || score <= 0) continue;
    const category = body.category || '';
    if (category.includes('竞赛') || category.includes('创新')) { scores.创新意识 += score; counts.创新意识++; }
    if (category.includes('学业') || category.includes('成绩')) { scores.学术能力 += score; counts.学术能力++; }
    if (category.includes('项目') || category.includes('实践')) { scores.实践能力 += score; counts.实践能力++; }
    if (category.includes('荣誉') || category.includes('职位')) { scores.领导力 += score; counts.领导力++; }
    scores.综合素质 += score; counts.综合素质++;
  }
  for (const key of Object.keys(scores)) scores[key] = counts[key] ? Math.round(scores[key] / counts[key]) : 0;
  const overall = Object.values(scores).reduce((a, b) => a + b, 0) / DIMS.length;
  return { scores, overall };
}

const rows = db.prepare(`SELECT id, body FROM items WHERE kind='talent-selections'`).all();
let patched = 0;

db.exec('BEGIN');
try {
  for (const row of rows) {
    const body = JSON.parse(row.body);
    const std = body.standard_id
      ? db.prepare(`SELECT body FROM items WHERE kind='talent-standards' AND id=?`).get(body.standard_id)
      : null;
    const sBody = std ? JSON.parse(std.body) : null;

    body.students = (body.students || []).map(s => {
      const { scores } = scoreStudent(s.id);
      const stu = db.prepare(`SELECT body FROM items WHERE kind='students' AND id=?`).get(s.id);
      let name = s.name || '';
      if (!name && stu) { try { name = JSON.parse(stu.body).name || ''; } catch { } }
      return { ...s, name, scores: s.scores || scores };
    });
    if (sBody) {
      body.standardName = body.standardName || sBody.name;
      body.type = body.type || sBody.type;
      body.criteria = body.criteria || sBody.criteria;
    }
    db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(body), row.id);
    patched++;
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
console.log('回填选拔记录', patched, '条');
