'use strict';
/* 修正演示学生的综测统计：排名人数与真实班级人数一致，已获学分与已通过课程学分一致 */
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('demo.sqlite');

const students = db.prepare("SELECT id,body FROM items WHERE kind='students'").all()
  .map(r => ({ id: r.id, ...JSON.parse(r.body) }));
const byClass = {};
students.forEach(s => { (byClass[s.className] = byClass[s.className] || []).push(s); });

const archives = db.prepare("SELECT owner,body FROM items WHERE kind='archives'").all()
  .map(r => ({ owner: r.owner, ...JSON.parse(r.body) }));

const terms = ['2025-2026-2', '2026-2027-1'];
for (const [cls, list] of Object.entries(byClass)) {
  for (const term of terms) {
    /* 按综测分排序得到名次，人数取真实班级人数 */
    const scored = list
      .map(s => ({ s, c: Number((s.termStats || {})[term]?.comprehensive) }))
      .filter(x => Number.isFinite(x.c))
      .sort((a, b) => b.c - a.c);
    scored.forEach((x, i) => {
      const s = x.s;
      const passed = archives.filter(a => a.owner === s.id && a.term === term && a.section === 'grade' && a.status === '已通过');
      const credit = passed.reduce((n, a) => n + (Number(a.data && a.data.credit) || 0), 0);
      s.termStats = s.termStats || {};
      const cur = s.termStats[term] || {};
      s.termStats[term] = {
        ...cur,
        rank: `${i + 1}/${scored.length}`,
        creditsEarned: credit,
        creditsTotal: Math.max(credit, Number(cur.creditsTotal) || 0, 24)
      };
      const row = db.prepare('SELECT body FROM items WHERE kind=? AND id=?').get('students', s.id);
      const body = JSON.parse(row.body);
      body.termStats = s.termStats;
      db.prepare('UPDATE items SET body=? WHERE kind=? AND id=?').run(JSON.stringify(body), 'students', s.id);
    });
    console.log(cls, term, scored.map(x => `${x.s.name}:${x.s.termStats[term].rank}/学分${x.s.termStats[term].creditsEarned}`).join(' | '));
  }
}
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
