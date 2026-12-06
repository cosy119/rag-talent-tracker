/* ============================================================
   知行人才培养 · 简洁化脚本（最后加载）
   ------------------------------------------------------------
   1. 侧栏导航分组、统一命名、去掉 emoji
   2. 把演示声明收进侧栏，主区不再常驻横条
   3. 数据与账号页改为分段（账号 / 导入备份 / 档案设置）
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 1. 导航：重命名 + 去 emoji ---------- */
  const RENAME = {
    students: '学生档案',
    records: '记录审核',
    plans: '培养方案',
    guidance: '指导与任务',
    knowledge: '知识问答',
    'doc-manage': '知识库管理',
    'talent-selection': '人才选拔',
    'goals-management': '目标管理',
    archive: '档案审核',
    data: '数据与账号',
    audit: '操作记录'
  };
  nav.forEach(item => { if (RENAME[item[0]]) item[1] = RENAME[item[0]]; });

  /* ---------- 角色权限矩阵：权限越高，可见可操作的页面越多 ---------- */
  const BASE = ['dashboard', 'students', 'plans', 'guidance', 'activities', 'survey', 'knowledge', 'archive'];
  const ACCESS = {
    学生: BASE.concat(['records']),
    导师: BASE.concat(['records', 'selection']),
    班级管理员: BASE.concat(['records', 'selection', 'audit']),
    学院管理员: BASE.concat(['records', 'selection', 'audit', 'data', 'doc-manage', 'talent-selection', 'goals-management'])
  };
  const ARCHIVE_LABEL = { 学院管理员: '档案审核', 班级管理员: '本班档案', 导师: '学生档案', 学生: '我的档案' };
  /* 学生名册页也按角色改名，避免和「学生档案（填报审核）」重名 */
  const ROSTER_LABEL = { 学院管理员: '学生档案', 班级管理员: '本班学生', 导师: '我的学生', 学生: '我的信息' };
  const RECORD_LABEL = { 学院管理员: '记录审核', 班级管理员: '记录审核', 导师: '培养记录', 学生: '我的培养记录' };
  const labelOf = (k, role) => k === 'archive' ? (ARCHIVE_LABEL[role] || '档案')
    : k === 'students' ? (ROSTER_LABEL[role] || '学生档案')
      : k === 'records' ? (RECORD_LABEL[role] || '记录审核')
        : ((nav.find(x => x[0] === k) || [])[1] || k);
  const canSee = k => {
    const list = ACCESS[user && user.role] || BASE;
    return list.includes(k);
  };
  /* 供 charts.js 等早于本文件加载的脚本在运行时调用（挂到 window，避免作用域丢失） */
  window.canSeePage = canSee;
  window.pageLabelOf = (k, role) => labelOf(k, role || (user && user.role));

  /* 角色标记：样式层（simplify.css）据此做视角精简，JS 不硬编码一堆条件 */
  const ROLE_CLASS = { 学生: 'role-student', 导师: 'role-mentor', 班级管理员: 'role-class', 学院管理员: 'role-college' };
  function applyRoleClass(role) {
    const b = document.body;
    if (!b) return;
    b.classList.remove('role-student', 'role-mentor', 'role-class', 'role-college');
    if (ROLE_CLASS[role]) b.classList.add(ROLE_CLASS[role]);
  }
  window.applyRoleClass = applyRoleClass;

  Object.assign(navIcons, {
    'doc-manage': '▦',
    'talent-selection': '◈',
    'goals-management': '◎',
    archive: '▥',
    data: '▣',
    knowledge: '✦'
  });

  const NAV_GROUPS = [
    { label: '概览', keys: ['dashboard'] },
    { label: '培养跟踪', keys: ['students', 'records', 'plans', 'guidance', 'activities', 'survey'] },
    { label: '选拔与目标', keys: ['selection', 'talent-selection', 'goals-management'] },
    { label: '知识库', keys: ['knowledge', 'doc-manage'] },
    { label: '档案与数据', keys: ['archive', 'data', 'audit'] }
  ];

  function buildNav() {
    const box = document.getElementById('nav');
    if (!box) return;
    const prev = document.querySelector('[data-page].active');
    const activeKey = (prev && prev.dataset.page) || 'dashboard';
    const allowed = new Set(nav.filter(([k]) => canSee(k)).map(([k]) => k));
    const used = new Set();
    let html = '';
    NAV_GROUPS.forEach(g => {
      const items = g.keys.filter(k => allowed.has(k) && !used.has(k));
      if (!items.length) return;
      items.forEach(k => used.add(k));
      html += `<p class="nav-group-label">${g.label}</p>`;
      html += items.map(k => {
        const label = labelOf(k, user.role);
        return `<button data-page="${k}" data-glyph="${navIcons[k] || '·'}">${label}</button>`;
      }).join('');
    });
    /* 兜底：分组表里没列到的新页面也要能看到 */
    const rest = [...allowed].filter(k => !used.has(k));
    if (rest.length) {
      html += `<p class="nav-group-label">其他</p>`;
      html += rest.map(k => {
        const label = labelOf(k, user.role);
        return `<button data-page="${k}" data-glyph="${navIcons[k] || '·'}">${label}</button>`;
      }).join('');
    }
    box.innerHTML = html;
    document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === activeKey));
  }

  const baseStart = start;
  start = function () {
    const arch = nav.find(x => x[0] === 'archive');
    if (arch && user) arch[1] = ARCHIVE_LABEL[user.role] || '档案';
    const rec = nav.find(x => x[0] === 'records');
    if (rec && user) rec[1] = RECORD_LABEL[user.role] || '记录审核';
    const roster = nav.find(x => x[0] === 'students');
    if (roster && user) roster[1] = ROSTER_LABEL[user.role] || '学生档案';
    baseStart();
    /* 角色挂到 body 上，样式层据此精简（例如学生「我的信息」不再显示名册列表） */
    applyRoleClass(user && user.role);
    buildNav();
    /* 演示声明并入侧栏，主区不再有横条 */
    const note = document.querySelector('.sidebar-note');
    if (note) {
      note.innerHTML = '演示环境 · 数据均为虚构<br>正式使用前需完成部署与安全评估';
    }
  };

  /* ---------- 2. 数据页分段 ---------- */
  function decorateDataPage() {
    const c = document.getElementById('content');
    if (!c || c.querySelector('#data-seg')) return;
    const grid = c.querySelector('.grid');
    const headEl = c.querySelector('.page-head');
    if (!grid || !headEl) return;
    const cards = [...grid.children];
    if (cards.length < 2) return;

    const settings = c.querySelector('#arc-settings-card');
    const panes = document.createElement('div');
    panes.className = 'data-panes';

    const mkPane = html => {
      const d = document.createElement('div');
      d.className = 'data-pane';
      if (html) d.innerHTML = html;
      return d;
    };

    const p1 = mkPane(), p2 = mkPane(), p3 = mkPane();
    p1.appendChild(cards[0]);
    p2.appendChild(cards[1]);
    if (settings) { settings.remove(); p3.appendChild(settings); }

    panes.appendChild(p1);
    panes.appendChild(p2);
    panes.appendChild(p3);
    grid.replaceWith(panes);

    const seg = document.createElement('div');
    seg.className = 'seg';
    seg.id = 'data-seg';
    seg.innerHTML = `<button class="is-on" data-pane="0">账号与密码</button>
      <button data-pane="1">导入与备份</button>
      ${settings ? '<button data-pane="2">档案设置</button>' : ''}`;
    headEl.after(seg);

    const showPane = i => {
      [p1, p2, p3].forEach((p, idx) => { p.hidden = idx !== i; });
      seg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', Number(b.dataset.pane) === i));
    };
    seg.querySelectorAll('button').forEach(b => b.onclick = () => showPane(Number(b.dataset.pane)));
    showPane(0);
  }

  /* ---------- 3. 挂到 show 之后 ---------- */
  const baseShow = show;
  const titleOf = page => (nav.find(x => x[0] === page) || [])[1] || page;

  /* 权限守卫：当前角色看不到的页面直接给出说明，不再渲染完才报错。
     这里不再跟服务端对齐身份 —— 会话已按标签页隔离（见 app.js 的 X-Session），
     早先「每次切页拉一次 /api/me」的做法反而会把别的标签页的账号顶进来。 */
  function guard(page) {
    if (!user) { if (typeof window.forceLogin === 'function') window.forceLogin(); return false; }
    if (canSee(page)) return true;
    const c = document.getElementById('content');
    if (c) {
      c.innerHTML = `<div class="page-head"><div><p class="eyebrow">TALENT DEVELOPMENT</p><h1>${esc(titleOf(page))}</h1>
          <p class="sub">当前登录身份是「${esc(user.name)} · ${esc(user.role)}」，这个页面不在该角色的可见范围内。需要更高权限请联系学院管理员。</p></div></div>
        <button class="button is-primary" data-page="dashboard">返回工作总览</button>`;
      c.querySelectorAll('[data-page]').forEach(b => b.onclick = () => show(b.dataset.page));
    }
    return false;
  }

  show = async function (page) {
    if (!guard(page)) return;
    await baseShow(page);
    if (page === 'data' && user && user.role === '学院管理员') {
      try { decorateDataPage(); } catch (e) { /* 分段失败不影响原页面 */ }
    }
  };
})();
