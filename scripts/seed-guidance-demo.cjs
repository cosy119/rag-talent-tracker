/* ============================================================
   补齐演示数据：导师指导记录 / 阶段任务
   ------------------------------------------------------------
   背景：演示包里 guidance / tasks 为空，页面只有空状态，
   无法演示「列表摘要 → 点开详情」的交互。
   用法：node scripts/seed-guidance-demo.cjs
   ============================================================ */
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const db = new DatabaseSync(path.join(ROOT, 'demo.sqlite'));

const put = (kind, owner, body, id) => {
  const exists = db.prepare('SELECT id FROM items WHERE id=?').get(id);
  if (exists) return false;
  db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(id, kind, owner, JSON.stringify(body));
  return true;
};

const guidance = [
  {
    id: 'GD-DEMO-01', owner: 'S001',
    body: {
      title: '本学期研究计划第一次面谈',
      description: '围绕本学期研究方向做拆解：先补《数据结构与算法》的图论部分，再把「知识图谱在学情分析中的应用」拆成可交付的三步。约定两周一次面谈，每次带一页进展纪要。',
      type: '面对面', date: '2026-10-16', recorder: '张明远'
    }
  },
  {
    id: 'GD-DEMO-02', owner: 'S001',
    body: {
      title: '竞赛选题与组队建议',
      description: '建议以数据挖掘竞赛为切入口，组队时补一名负责工程实现的同学。指导重点是数据集切分与基线模型的复现，先跑通再有增量。',
      type: '线上沟通', date: '2026-11-06', recorder: '张明远'
    }
  },
  {
    id: 'GD-DEMO-03', owner: 'S001',
    body: {
      title: '阶段复盘：成绩与科研的平衡',
      description: '本学期两门专业核心课成绩稳定，但科研投入偏少。调整方案：每周固定两个半天做实验，把课程大作业与科研题目合并，避免重复投入。',
      type: '组会', date: '2026-11-24', recorder: '张明远'
    }
  }
];

const tasks = [
  {
    id: 'TK-DEMO-01', owner: 'S001',
    body: {
      title: '提交文献综述初稿',
      description: '围绕「知识图谱 + 学情分析」整理 15 篇近三年文献，形成 3000 字综述初稿，含研究脉络图与可复现的实验设置对比。',
      due: '2026-12-15', status: '进行中', recorder: '张明远'
    }
  },
  {
    id: 'TK-DEMO-02', owner: 'S001',
    body: {
      title: '复现基线模型并记录实验日志',
      description: '在公开数据集上复现两组基线，记录超参数与结果，形成可对比的实验日志表格。',
      due: '2026-12-08', status: '进行中', recorder: '张明远'
    }
  },
  {
    id: 'TK-DEMO-03', owner: 'S001',
    body: {
      title: '完成本学期竞赛报名',
      description: '完成数据挖掘竞赛报名与组队，提交队伍信息与选题说明。',
      due: '2026-11-20', status: '已完成', recorder: '张明远'
    }
  }
];

let added = 0;
db.exec('BEGIN');
try {
  for (const g of guidance) if (put('guidance', g.owner, g.body, g.id)) added++;
  for (const t of tasks) if (put('tasks', t.owner, t.body, t.id)) added++;
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
console.log('新增', added, '条（指导', guidance.length, '条 / 任务', tasks.length, '条）');
