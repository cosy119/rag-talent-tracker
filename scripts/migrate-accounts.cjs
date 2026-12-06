'use strict';
/* 一次性迁移演示库账号：
   1. users 增加 must_change 列
   2. teacher/class 改为工号 T1001 / C1001
   3. 所有演示账号统一为初始密码 Init@123456（must_change=0，演示不打断）
   用法：node scripts/migrate-accounts.cjs [库文件] */
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DB = process.argv[2] || path.join(__dirname, '..', 'demo.sqlite');
const DEFAULT_PASSWORD = 'Init@123456';
const db = new DatabaseSync(DB);
const hash = (p, s) => crypto.scryptSync(p, s, 64).toString('hex');

try { db.exec('ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0'); console.log('已添加 must_change 列'); }
catch { console.log('must_change 列已存在'); }

for (const [oldId, newId] of [['teacher', 'T1001'], ['class', 'C1001']]) {
  const has = db.prepare('SELECT id FROM users WHERE id=?').get(oldId);
  const conflict = db.prepare('SELECT id FROM users WHERE id=?').get(newId);
  if (has && !conflict) {
    db.prepare('UPDATE users SET id=? WHERE id=?').run(newId, oldId);
    db.prepare('UPDATE sessions SET user_id=? WHERE user_id=?').run(newId, oldId);
    db.prepare('UPDATE audit SET actor=? WHERE actor=?').run(newId, oldId);
    console.log(`账号 ${oldId} → ${newId}`);
  }
}

for (const u of db.prepare('SELECT id,salt FROM users').all()) {
  const salt = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET password=?,salt=?,must_change=0 WHERE id=?').run(hash(DEFAULT_PASSWORD, salt), salt, u.id);
}
db.prepare('DELETE FROM sessions').run();
db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all();

console.log('账号清单：');
for (const u of db.prepare('SELECT id,name,role,scope FROM users').all()) {
  console.log(`  ${u.id.padEnd(12)} ${u.name.padEnd(10)} ${u.role.padEnd(6)} ${u.scope}`);
}
console.log(`初始密码统一为 ${DEFAULT_PASSWORD}`);
