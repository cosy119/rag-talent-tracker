'use strict';
/* 知识库演示数据整理：
   1. 删除早期联调留下的空文档（无正文、0 切片）
   2. 给种子文档补 type/status/chunkCount
   3. 新增 3 份与培养制度相关、内容完整的虚构资料，并按段落切片
   幂等：同名文档存在则跳过 */
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const db = new DatabaseSync('demo.sqlite');

const uid = () => crypto.randomBytes(8).toString('hex');

/* ---------- 1. 清理空文档 ---------- */
let removed = 0;
for (const r of db.prepare("SELECT id,body FROM items WHERE kind='documents'").all()) {
  let b = {};
  try { b = JSON.parse(r.body); } catch { }
  const text = String(b.text || '').trim();
  const chunkCount = Number(b.chunkCount || 0);
  if (!text && chunkCount === 0) {
    db.prepare('DELETE FROM items WHERE kind=? AND id=?').run('documents', r.id);
    db.prepare("DELETE FROM items WHERE kind='document_chunks' AND body LIKE ?").run(`%"docId":"${r.id}"%`);
    removed += 1;
    console.log('清理空文档', r.id, b.title || '(无标题)');
  }
}
console.log('清理空文档数', removed);

/* ---------- 2. 种子文档补字段 ---------- */
const seedTitle = '【虚构示例】实验班培养方案';
const seed = db.prepare("SELECT id,body FROM items WHERE kind='documents' AND json_extract(body,'$.title')=?").get(seedTitle);
if (seed) {
  const b = JSON.parse(seed.body);
  b.type = b.type || 'plan';
  b.status = b.status || '已入库';
  b.chunkCount = Number(b.chunkCount || 0) || 1;
  db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(b), seed.id);
  console.log('种子文档字段已补齐');
}

/* ---------- 3. 追加知识资料 ---------- */
const DOCS = [
  {
    title: '【虚构示例】双导师制实施办法',
    type: 'plan',
    text: [
      '第一条 实验班实行双导师制。每位学生同时配备一名学业导师和一名企业导师，两类导师职责不同、协同指导。',
      '第二条 学业导师由学院专任教师担任，负责课程规划、科研训练与学业预警。学业导师每学期初与学生共同制定学习计划，学期末对计划完成情况作出评价。',
      '第三条 企业导师由合作企业推荐的技术骨干担任，负责工程实践、项目实训与职业发展指导。企业导师每学期至少安排一次线上或线下交流。',
      '第四条 学生每学期需与学业导师、企业导师各完成不少于两次面谈，并在系统中提交阶段总结。面谈记录由学生填写，导师确认后归档。',
      '第五条 导师指导情况纳入年度考核。连续两学期未完成指导任务或学生评价不合格的导师，由学院调整指导名单。'
    ].join('\n\n')
  },
  {
    title: '【虚构示例】竞赛与成果认定办法',
    type: 'rule',
    text: [
      '第一条 本办法适用于实验班学生在校期间参加的学科竞赛、科研项目与创新创业活动认定。',
      '第二条 竞赛分级：国家级、省级、校级三级。以主办单位行政级别为准，学会、协会主办的赛事按下一级认定。',
      '第三条 竞赛获奖认定标准：国家级一等奖及以上计 5 学分，国家级二等奖计 4 学分，省级一等奖计 3 学分，省级二等奖及校级一等奖计 2 学分，校级二等奖及以下计 1 学分。',
      '第四条 科研项目认定：主持校级及以上大学生创新创业训练计划项目并结题，计 2 学分；参与并结题计 1 学分。',
      '第五条 认定流程：学生提交获奖证书或结题证明，学业导师初审，学院教学委员会复核，复核通过后计入档案与综合测评。',
      '第六条 同一成果不得重复认定。团队成果按署名顺序折算，第一完成人按全额计，其余成员按 50% 计。'
    ].join('\n\n')
  },
  {
    title: '【虚构示例】学分、绩点与毕业要求说明',
    type: 'rule',
    text: [
      '第一条 实验班毕业总学分要求为 160 学分，其中通识课程 40 学分、专业基础课程 45 学分、专业核心课程 35 学分、实践环节 30 学分、素质拓展 10 学分。',
      '第二条 绩点换算：百分制成绩 90 分及以上绩点 4.0，85 至 89 分绩点 3.7，82 至 84 分绩点 3.3，78 至 81 分绩点 3.0，75 至 77 分绩点 2.7，72 至 74 分绩点 2.3，68 至 71 分绩点 2.0，64 至 67 分绩点 1.5，60 至 63 分绩点 1.0，60 分以下绩点 0。',
      '第三条 加权平均绩点按课程学分加权计算，重修课程以最高成绩计入。',
      '第四条 毕业要求：修满规定学分，加权平均绩点不低于 2.0，通过毕业论文（设计）答辩，且无记过及以上处分。',
      '第五条 推免资格以专业方向为单位排序，参考加权平均绩点、科研训练表现与综合测评成绩，具体比例由学院当年文件确定。'
    ].join('\n\n')
  }
];

/* 按句号切分并合并到 500 字以内，与 server.js chunkDocument 保持同一量级 */
function chunk(text, size = 500) {
  const paras = String(text).split(/\n{2,}/).filter(x => x.trim());
  const out = [];
  let buf = '';
  for (const p of paras) {
    if (buf && (buf.length + p.length) > size) { out.push(buf); buf = p; }
    else buf = buf ? buf + '\n\n' + p : p;
  }
  if (buf) out.push(buf);
  return out.filter(c => c.trim().length > 20);
}

for (const d of DOCS) {
  const exist = db.prepare("SELECT id FROM items WHERE kind='documents' AND json_extract(body,'$.title')=?").get(d.title);
  if (exist) { console.log('已存在，跳过', d.title); continue; }
  const id = 'DOC-' + uid();
  const parts = chunk(d.text);
  db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(id, 'documents', 'public', JSON.stringify({
    title: d.title, type: d.type, status: '已入库', text: d.text,
    chunkCount: parts.length, uploadedBy: '演示管理员', uploadedAt: new Date().toISOString()
  }));
  parts.forEach((t, i) => {
    db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(
      `${id}-${i}`, 'document_chunks', 'public',
      JSON.stringify({ docId: id, index: i, text: t, tokens: Math.ceil(t.length / 4) })
    );
  });
  console.log('新增资料', d.title, parts.length, '个片段');
}

db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
const docs = db.prepare("SELECT body FROM items WHERE kind='documents'").all()
  .map(r => JSON.parse(r.body))
  .map(b => `${b.title}｜${b.type || '—'}｜${b.status || '—'}｜${b.chunkCount || 0} 段`);
console.log('--- 知识库现状 ---');
docs.forEach(x => console.log(' ', x));
