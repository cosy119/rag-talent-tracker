'use strict';
/* 生成演示用「详细档案」数据：教务信息、宿舍、课表、成绩、获奖（含凭证）、活动、班级荣誉。
   既可被 server.js require（POST /api/archive-action {action:'seed'}），也可直接执行：
     node scripts/archive-seed.cjs [db 路径]
   幂等：所有条目 id 以 SEED- 开头，已存在则跳过（force 除外）。 */
const fs = require('node:fs');
const path = require('node:path');

const TERMS = ['2025-2026-2', '2026-2027-1'];
const SLOTS = ['第 1-2 节', '第 3-4 节', '第 5-6 节', '第 7-8 节', '第 9-10 节'];
const DAYS = ['节次', '周一', '周二', '周三', '周四', '周五'];

const COURSES = [
  ['高等数学（下）', 5, '必修', '张明远'],
  ['线性代数', 3, '必修', '李若梅'],
  ['数据结构与算法', 4, '必修', '王建国'],
  ['计算机组成原理', 4, '必修', '陈立群'],
  ['概率论与数理统计', 3, '必修', '刘慧'],
  ['大学英语（四）', 2, '必修', 'Sarah Chen'],
  ['体育（四）', 1, '必修', '赵鹏'],
  ['机器学习导论', 3, '选修', '周予安'],
  ['操作系统', 4, '必修', '吴敏'],
  ['数据库系统原理', 3, '必修', '郑海'],
  ['形势与政策', 1, '必修', '孙丽'],
  ['程序设计实践', 2, '实践', '何江'],
  ['离散数学', 3, '必修', '许文'],
  ['数字逻辑实验', 2, '实践', '范宇']
];

const AWARDS = [
  ['全国大学生数学建模竞赛', '国家级', '二等奖', '中国工业与应用数学学会'],
  ['中国大学生计算机设计大赛', '国家级', '三等奖', '教育部高等学校计算机类专业教学指导委员会'],
  ['"蓝桥杯"全国软件和信息技术专业人才大赛', '省级', '一等奖', '工业和信息化部人才交流中心'],
  ['ACM-ICPC 亚洲区域赛', '国家级', '优胜奖', '国际计算机学会'],
  ['大学生创新创业训练计划', '省级', '优秀项目', '省教育厅'],
  ['全国大学生英语竞赛', '校级', '一等奖', '高等学校大学外语教学指导委员会'],
  ['校级程序设计竞赛', '校级', '二等奖', '教务处'],
  ['"挑战杯"课外学术科技作品竞赛', '省级', '三等奖', '共青团省委'],
  ['数据分析与挖掘竞赛', '院级', '一等奖', '计算与创新学院']
];

const ACTIVITIES = [
  ['学科竞赛集训营', '学术科技', '参与者', 32, '创新创业学院'],
  ['社区数字助老志愿服务', '志愿服务', '负责人', 24, '校青年志愿者协会'],
  ['实验室开放日讲解', '学术科技', '参与者', 8, '计算与创新学院'],
  ['寒假社会实践（乡村振兴调研）', '社会实践', '参与者', 56, '校团委'],
  ['程序设计周工作坊', '学术科技', '负责人', 16, '计算机学院学生会'],
  ['校园马拉松志愿服务', '志愿服务', '参与者', 10, '体育部'],
  ['新生朋辈辅导', '社会工作', '负责人', 20, '学工部'],
  ['企业参访（数据智能专场）', '实习实践', '参与者', 6, '就业指导中心']
];

const HONORS = [
  ['校级先进班集体', '校级', '班级', '全班同学协作完成课题并获评'],
  ['院级优秀团支部', '院级', '班级', '主题团日活动获学院表彰'],
  ['校级文明宿舍', '校级', '集体', '宿舍卫生与文化评比连续三月达标'],
  ['学院学风建设标兵班', '院级', '班级', '班级平均绩点位列年级前 10%'],
  ['校级社会实践优秀团队', '校级', '集体', '乡村振兴调研成果获校级立项']
];

const SURNAMES = ['林', '陈', '周', '吴', '郑', '何', '许', '范', '苏', '唐', '顾', '沈', '邵', '韩'];
const BUILDINGS = ['紫荆 3 号楼', '丁香 6 号楼', '梧桐 2 号楼', '梅园 5 号楼'];
const HOMETOWNS = ['浙江省杭州市', '江苏省南京市', '四川省成都市', '山东省青岛市', '广东省佛山市',
  '湖北省武汉市', '河南省郑州市', '福建省厦门市', '陕西省西安市', '安徽省合肥市'];
const NATIONS = ['汉族', '汉族', '汉族', '回族', '满族', '壮族'];
const POLITICAL = ['共青团员', '共青团员', '中共预备党员', '群众', '共青团员'];
const ADVISORS = ['张明远', '李若梅', '王建国', '陈立群', '刘慧', '周予安'];

/* 确定性伪随机，保证多次生成结果一致 */
function rng(seedText) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 百分制 → 4.0 制绩点 */
function gradePoint(score) {
  if (score >= 95) return 4.0;
  if (score >= 90) return 4.0;
  if (score >= 85) return 3.7;
  if (score >= 82) return 3.3;
  if (score >= 78) return 3.0;
  if (score >= 75) return 2.7;
  if (score >= 72) return 2.3;
  if (score >= 68) return 2.0;
  if (score >= 64) return 1.5;
  if (score >= 60) return 1.0;
  return 0;
}

const THEMES = [
  { main: '#2c3f74', soft: '#e8ecf7', metal: '#b08d57' },
  { main: '#7a2f36', soft: '#f7eaea', metal: '#c09a5b' },
  { main: '#1f5d52', soft: '#e6f2ee', metal: '#b9a06a' },
  { main: '#5a3a75', soft: '#f0eaf6', metal: '#bfa063' },
  { main: '#8a5a1f', soft: '#f8f0e2', metal: '#ad8b4e' },
  { main: '#26414f', soft: '#e7eff2', metal: '#a8905c' }
];

function esc(x) {
  return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* 生成一张「获奖证书」SVG（纯属性绘制，无脚本、无行内 style） */
function certSvg(o) {
  const t = THEMES[o.theme % THEMES.length];
  const seal = 620;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850" viewBox="0 0 1200 850" role="img" aria-label="获奖证书示例">
<rect width="1200" height="850" fill="#fdfaf2"/>
<rect x="26" y="26" width="1148" height="798" fill="none" stroke="${t.metal}" stroke-width="3"/>
<rect x="40" y="40" width="1120" height="770" fill="none" stroke="${t.metal}" stroke-width="1" stroke-dasharray="7 6"/>
<rect x="56" y="56" width="1088" height="738" fill="${t.soft}" fill-opacity="0.55"/>
<text x="600" y="150" text-anchor="middle" font-family="serif" font-size="52" font-weight="700" letter-spacing="12" fill="${t.main}">获 奖 证 书</text>
<text x="600" y="196" text-anchor="middle" font-family="serif" font-size="20" letter-spacing="6" fill="${t.metal}">CERTIFICATE OF AWARD</text>
<line x1="330" y1="222" x2="870" y2="222" stroke="${t.metal}" stroke-width="1.5"/>
<circle cx="600" cy="222" r="7" fill="${t.main}"/>
<text x="600" y="300" text-anchor="middle" font-family="serif" font-size="26" fill="#2f3238">${esc(o.name)} 同学：</text>
<text x="600" y="356" text-anchor="middle" font-family="serif" font-size="24" fill="#2f3238">在 ${esc(o.contest)} 中表现${o.rank.indexOf('一等奖') >= 0 ? '突出' : '优异'}，</text>
<text x="600" y="400" text-anchor="middle" font-family="serif" font-size="24" fill="#2f3238">荣获 <tspan font-size="30" font-weight="700" fill="${t.main}">${esc(o.level)}${esc(o.rank)}</tspan>。</text>
<text x="600" y="452" text-anchor="middle" font-family="serif" font-size="20" fill="#575b63">特发此证，以资鼓励。</text>
<g>
  <circle cx="${seal}" cy="606" r="78" fill="none" stroke="#b03a3a" stroke-width="4" stroke-opacity="0.82"/>
  <circle cx="${seal}" cy="606" r="66" fill="none" stroke="#b03a3a" stroke-width="1.5" stroke-opacity="0.62"/>
  <text x="${seal}" y="596" text-anchor="middle" font-family="serif" font-size="22" fill="#b03a3a" fill-opacity="0.9">${esc(o.issuer.slice(0, 6))}</text>
  <text x="${seal}" y="626" text-anchor="middle" font-family="serif" font-size="15" fill="#b03a3a" fill-opacity="0.85">证书专用章</text>
</g>
<text x="150" y="690" font-family="serif" font-size="20" fill="#3a3d44">发证单位：${esc(o.issuer)}</text>
<line x1="150" y1="742" x2="390" y2="742" stroke="${t.metal}" stroke-width="1.2"/>
<text x="150" y="768" font-family="serif" font-size="16" fill="#6c7079">发证日期：${esc(o.date)}</text>
<text x="1050" y="690" text-anchor="end" font-family="serif" font-size="20" fill="#3a3d44">证书编号：${esc(o.no)}</text>
<line x1="800" y1="742" x2="1050" y2="742" stroke="${t.metal}" stroke-width="1.2"/>
<text x="1050" y="768" text-anchor="end" font-family="serif" font-size="16" fill="#6c7079">扫码可核验（演示占位）</text>
</svg>`;
}

/* 按学生 + 获奖生成专属凭证图，返回附件元数据 */
function ensureCert({ AT_DIR, put, db, cache, studentName, a, date, no, theme }) {
  const key = no;
  if (cache.has(key)) return cache.get(key);
  const id = 'SEED-AT-' + no.replace(/[^0-9A-Za-z-]/g, '');
  const stored = 'seed-cert-' + no.replace(/[^0-9A-Za-z-]/g, '') + '.svg';
  const svg = certSvg({ theme, name: studentName, contest: a[0], level: a[1], rank: a[2], issuer: a[3], date, no });
  fs.mkdirSync(AT_DIR, { recursive: true });
  fs.writeFileSync(path.join(AT_DIR, stored), svg, 'utf8');
  const meta = { id, name: a[0] + ' 获奖证书.svg', mime: 'image/svg+xml', size: Buffer.byteLength(svg), stored, uploader: 'seed', createdAt: new Date().toISOString() };
  if (!db.prepare('SELECT id FROM items WHERE id=?').get(id)) put('attachments', 'public', meta, id);
  const ref = { id, name: meta.name, mime: meta.mime, size: meta.size };
  cache.set(key, ref);
  return ref;
}

function timetableMatrix(rand, studentName) {
  const usable = COURSES.slice(0, 10);
  const rows = [DAYS.slice()];
  for (let r = 0; r < SLOTS.length; r++) {
    const row = [SLOTS[r]];
    for (let d = 1; d <= 5; d++) {
      const hit = rand() < (r === 4 ? 0.25 : 0.62);
      if (!hit) { row.push(''); continue }
      const c = usable[Math.floor(rand() * usable.length)];
      row.push(c[0] + '\n' + ['A302', 'B415', 'C201', 'D106', '实验楼 E501'][Math.floor(rand() * 5)] + '\n' + c[3]);
    }
    rows.push(row);
  }
  return { matrix: rows, note: studentName + ' 的演示课表（虚构）' };
}

function seed({ db, put, list, admin, AT_DIR, force }) {
  const students = list(admin, 'students').filter(s => s && s.id);
  if (!students.length) return { ok: false, reason: '还没有学生，请先导入学生信息' };

  const existed = db.prepare("SELECT count(*) AS n FROM items WHERE kind='archives' AND id LIKE 'SEED-%'").get().n;
  if (existed > 0 && !force) return { ok: true, skipped: true, archives: existed, note: '演示档案已存在，未重复生成' };
  if (force) db.prepare("DELETE FROM items WHERE id LIKE 'SEED-%'").run();

  const certCache = new Map();
  let certCount = 0;

  const today = new Date().toISOString().slice(0, 10);
  let count = 0;
  const addArchive = (studentId, body, id) => {
    if (!force && db.prepare('SELECT id FROM items WHERE id=?').get(id)) return;
    if (force) db.prepare('DELETE FROM items WHERE id=?').run(id);
    put('archives', studentId, body, id);
    count++;
  };
  const base = (o) => Object.assign({
    attachments: [], reviewer: '', reviewNote: '',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }, o);

  db.exec('BEGIN');
  try {
    students.forEach((s, si) => {
      const rand = rng('seed|' + s.id);
      const surname = (s.name && SURNAMES.includes(s.name[0])) ? s.name[0] : SURNAMES[si % SURNAMES.length];
      const enrollYear = Number(s.year) || 2025;
      const idx = si + 1;

      /* ── 教务基本信息 + 宿舍 ── */
      const old = db.prepare('SELECT body FROM items WHERE kind=? AND id=?').get('students', s.id);
      if (old) {
        const b = JSON.parse(old.body);
        b.meta = Object.assign({
          gender: si % 2 === 0 ? '男' : '女',
          birthDate: (enrollYear - 18) + '-0' + (3 + (si % 6)) + '-' + String(8 + (si % 20)).padStart(2, '0'),
          nation: NATIONS[si % NATIONS.length],
          politicalStatus: POLITICAL[si % POLITICAL.length],
          origin: HOMETOWNS[si % HOMETOWNS.length],
          phone: '13' + String(700000000 + si * 1234567).slice(0, 9),
          email: s.id.toLowerCase() + '@stu.example.edu.cn',
          enrollDate: enrollYear + '-09-01',
          graduateDate: (enrollYear + 4) + '-06-30',
          eduLevel: '本科',
          duration: '4',
          enrollType: '普通高考',
          enrollStatus: si === 6 ? '休学（演示）' : '在籍',
          advisor: ADVISORS[si % ADVISORS.length],
          counselor: '卢文静'
        }, b.meta || {});
        b.dorm = Object.assign({
          building: BUILDINGS[si % BUILDINGS.length],
          room: String(301 + si * 2),
          bed: String(1 + (si % 4)),
          phone: '0571-88' + String(100000 + si * 137).slice(0, 6),
          note: si === 6 ? '因休学暂空置' : ''
        }, b.dorm || {});
        b.termStats = Object.assign({
          '2025-2026-2': { comprehensive: +(78 + rand() * 14).toFixed(1), rank: (3 + Math.floor(rand() * 12)) + '/42', creditsEarned: 20, creditsTotal: 23 },
          '2026-2027-1': { comprehensive: +(80 + rand() * 14).toFixed(1), rank: (1 + Math.floor(rand() * 10)) + '/42', creditsEarned: 21, creditsTotal: 24 }
        }, b.termStats || {});
        db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(b), s.id);
      }

      /* ── 成绩（两个学期）── */
      TERMS.forEach((term, ti) => {
        const picked = COURSES.slice(ti * 2, ti * 2 + 8);
        picked.forEach((c, ci) => {
          const score = Math.round(62 + rand() * 36);
          const status = (si + ci) % 11 === 0 ? '待审核' : '已通过';
          addArchive(s.id, base({
            studentId: s.id, section: 'grade', term,
            title: c[0],
            date: term.slice(0, 4) + (ti === 0 ? '-06-28' : '-01-12'),
            data: { course: c[0], credit: c[1], score, gpa: gradePoint(score), type: c[2], teacher: c[3], termCredits: c[1] },
            status, source: '导入',
            reviewer: status === '已通过' ? '演示管理员' : '',
            reviewNote: status === '已通过' ? '成绩单导入核对无误' : '',
            history: [{ action: status === '已通过' ? '导入提交' : '导入提交', operator: '演示管理员', date: today, note: '教务成绩单导入' }]
          }), 'SEED-G-' + s.id + '-' + term + '-' + ci);
        });
      });

      /* ── 竞赛获奖（每学期 1–2 条，含专属凭证）── */
      TERMS.forEach((term, ti) => {
        const cnt = 1 + Math.floor(rand() * 2);
        for (let ai = 0; ai < cnt; ai++) {
          const a = AWARDS[(si * 3 + ti * 2 + ai) % AWARDS.length];
          const date = term.slice(0, 4) + '-0' + (5 + ai) + '-16';
          const no = 'DEMO' + term.slice(0, 4) + '-' + String(2001 + si * 20 + ti * 5 + ai);
          const cert = ensureCert({ AT_DIR, put, db, cache: certCache, studentName: s.name, a, date, no, theme: (si + ti + ai) % 6 });
          certCount++;
          const pending = ti === TERMS.length - 1 && ai === 0 && si % 4 === 0;
          addArchive(s.id, base({
            studentId: s.id, section: 'award', term,
            title: a[0], date,
            data: { level: a[1], rank: a[2], organizer: a[3], certNo: no, teamRole: ai % 3 === 0 ? '队长' : '队员' },
            attachments: [cert],
            status: pending ? '待审核' : '已通过',
            source: pending ? '学生填报' : '管理员录入',
            reviewer: pending ? '' : '演示管理员',
            reviewNote: pending ? '' : '凭证已核验',
            history: [{ action: pending ? '提交' : '已通过', operator: pending ? s.name : '演示管理员', date: today, note: pending ? '已上传获奖证书' : '凭证真实有效' }]
          }), 'SEED-A-' + s.id + '-' + term + '-' + ai);
        }
      });

      /* ── 各类活动（每学期 1–2 条）── */
      TERMS.forEach((term, ti) => {
        const cnt = 1 + Math.floor(rand() * 2);
        for (let vi = 0; vi < cnt; vi++) {
          const a = ACTIVITIES[(si * 2 + ti * 3 + vi) % ACTIVITIES.length];
          const pending = ti === TERMS.length - 1 && vi === 0 && si % 3 === 0;
          addArchive(s.id, base({
            studentId: s.id, section: 'activity', term,
            title: a[0],
            date: term.slice(0, 4) + '-0' + (4 + vi) + '-20',
            data: { type: a[1], role: a[2], hours: a[3], organizer: a[4] },
            status: pending ? '待审核' : '已通过',
            source: pending ? '班级填报' : '管理员录入',
            reviewer: pending ? '' : '演示管理员',
            reviewNote: pending ? '' : '活动已归档',
            history: [{ action: pending ? '提交' : '已通过', operator: pending ? '演示班级管理员' : '演示管理员', date: today, note: '' }]
          }), 'SEED-V-' + s.id + '-' + term + '-' + vi);
        }
      });

      /* ── 班级荣誉（每学期 1 条）── */
      TERMS.forEach((term, ti) => {
        const h = HONORS[(si + ti) % HONORS.length];
        addArchive(s.id, base({
          studentId: s.id, section: 'honor', term,
          title: h[0],
          date: term.slice(0, 4) + '-0' + (3 + ti) + '-08',
          data: { level: h[1], target: h[2], scope: h[3] },
          status: '已通过', source: '管理员录入', reviewer: '演示管理员',
          reviewNote: '集体荣誉，已核验',
          history: [{ action: '已通过', operator: '演示管理员', date: today, note: '集体荣誉' }]
        }), 'SEED-H-' + s.id + '-' + term);
      });

      /* ── 课表（前 8 名学生有，其余留空演示导入）── */
      if (si < 8) {
        TERMS.forEach((term, ti) => {
          const id = s.id + '@' + term;
          const tt = timetableMatrix(rng('tt|' + s.id + '|' + term), s.name);
          const body = {
            studentId: s.id, term, sourceFile: term + ' 学期课表（演示）.xlsx',
            matrix: tt.matrix, merged: [], note: tt.note,
            importedAt: new Date().toISOString(), importedBy: '演示管理员'
          };
          const row = db.prepare('SELECT id FROM items WHERE id=?').get(id);
          if (row) db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(body), id);
          else put('timetables', s.id, body, id);
        });
      }
    });
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  return { ok: true, students: students.length, archives: count, attachments: certCount, terms: TERMS };
}

module.exports = { seed, certSvg, gradePoint };

/* 直接执行：对默认演示库写入 */
if (require.main === module) {
  const { DatabaseSync } = require('node:sqlite');
  const ROOT = path.join(__dirname, '..');
  const DB = process.argv[2] || path.join(ROOT, 'demo.sqlite');
  const db = new DatabaseSync(DB);
  const crypto = require('node:crypto');
  const uid = () => crypto.randomUUID();
  const put = (kind, owner, body, id = uid()) => {
    db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(id, kind, owner, JSON.stringify(body));
    return id;
  };
  const list = (u, kind) => db.prepare('SELECT id,owner,body FROM items WHERE kind=?').all(kind)
    .map(x => ({ ...JSON.parse(x.body), id: x.id, owner: x.owner }));
  const r = seed({ db, put, list, admin: { role: '学院管理员', id: 'admin', name: '演示管理员' }, AT_DIR: path.join(ROOT, 'data', 'attachments'), force: process.argv.includes('--force') });
  console.log(JSON.stringify(r, null, 1));
}
