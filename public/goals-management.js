// goals-management.js
// 培养目标：目标列表 → 创建目标 → 学生进度
// 视图层统一使用设计系统类名（无内联样式、无 emoji）。

(function () {
  'use strict';

  const TERM_OPTIONS = [
    ['2026-2027-1', '2026-2027 学年 第 1 学期'],
    ['2026-2027-2', '2026-2027 学年 第 2 学期'],
    ['2025-2026-2', '2025-2026 学年 第 2 学期']
  ];
  const ACTION_TYPE = { award: '竞赛获奖', activity: '项目活动', grade: '成绩要求', honor: '荣誉任职' };
  const STATUS = { active: '进行中', archived: '已归档', done: '已完成' };
  const DIMENSIONS = ['创新意识', '学术能力', '实践能力', '领导力', '综合素质'];

  const termOptions = (selected, withEmpty) =>
    (withEmpty ? '<option value="">请选择</option>' : '') +
    TERM_OPTIONS.map(([v, l]) => `<option value="${v}"${v === selected ? ' selected' : ''}>${l}</option>`).join('');

  window.showGoalsManagementPage = showGoalsManagementPage;

  async function showGoalsManagementPage() {
    const c = document.getElementById('content');
    if (!c) return;

    let currentTerm = '2026-2027-1';
    try {
      const s = await api('settings');
      if (s && s.currentTerm) currentTerm = s.currentTerm;
    } catch (e) { /* 用默认学期 */ }

    c.innerHTML = head('培养目标', '按学期设定培养目标与最低数量要求，并跟踪每位学生的完成度。') + `
      <div class="seg" id="gm-seg">
        <button data-tab="list" class="is-on">目标列表</button>
        <button data-tab="create">创建目标</button>
        <button data-tab="progress">学生进度</button>
      </div>

      <div class="gm-pane" id="gm-pane-list">
        <section class="card">
          <div class="panel-sub">
            <div><h2>当前学期的培养目标</h2><p class="sub">切换学期可查看不同学期的目标。</p></div>
            <label class="gm-inline">学期<select id="goals-term">${termOptions(currentTerm)}</select></label>
          </div>
          <div id="goals-list-container"></div>
        </section>
      </div>

      <div class="gm-pane" id="gm-pane-create" hidden>
        <section class="card">
          <div class="panel-sub"><div><h2>创建培养目标</h2><p class="sub">一个目标由维度、描述和若干数量要求组成。</p></div></div>
          <form id="goals-form" class="gm-form">
            <div class="arc-form-grid">
              <label>目标名称<input id="goal-name" required placeholder="如：创新意识培养"></label>
              <label>适用学期<select id="goal-term" required>${termOptions(currentTerm, true)}</select></label>
            </div>
            <p class="gm-form-label">培养维度</p>
            <div class="gm-dims">
              ${DIMENSIONS.map(d => `<label class="gm-check"><input type="checkbox" name="dimension" value="${d}"><span>${d}</span></label>`).join('')}
            </div>
            <label>目标描述<textarea id="goal-description" rows="3" required placeholder="说明目标的内容与衡量方式"></textarea></label>
            <p class="gm-form-label">具体要求</p>
            <div id="requirements-container"></div>
            <button type="button" class="button is-mini" id="gm-add-req">＋ 添加要求</button>
            <div class="gm-form-acts">
              <button type="submit" class="primary">创建目标</button>
              <button type="reset" class="button">重置</button>
            </div>
          </form>
        </section>
      </div>

      <div class="gm-pane" id="gm-pane-progress" hidden>
        <section class="card">
          <div class="panel-sub">
            <div><h2>学生完成进度</h2><p class="sub">按已通过档案条目统计，未通过的记录不计入。</p></div>
          </div>
          <div class="gm-inline-row">
            <label class="gm-inline">学生<select id="progress-student"><option value="">请选择学生</option></select></label>
            <label class="gm-inline">学期<select id="progress-term">${termOptions(currentTerm)}</select></label>
          </div>
          <div id="progress-container"></div>
        </section>
      </div>`;

    document.querySelectorAll('#gm-seg button').forEach(b => {
      b.onclick = () => {
        document.querySelectorAll('#gm-seg button').forEach(x => x.classList.toggle('is-on', x === b));
        document.querySelectorAll('.gm-pane').forEach(p => { p.hidden = p.id !== 'gm-pane-' + b.dataset.tab; });
      };
    });

    document.getElementById('goals-term').onchange = loadGoalsForTerm;
    document.getElementById('progress-student').onchange = loadStudentProgress;
    document.getElementById('progress-term').onchange = loadStudentProgress;
    document.getElementById('gm-add-req').onclick = addRequirement;
    document.getElementById('goals-form').onsubmit = saveGoal;

    await loadStudentsForProgress();
    await loadGoalsForTerm();
    addRequirement();
    loadStudentProgress();
  }

  /* ---------- 要求行 ---------- */
  function addRequirement() {
    const box = document.getElementById('requirements-container');
    if (!box) return;
    const row = document.createElement('div');
    row.className = 'gm-req';
    row.innerHTML = `
      <select class="req-type">
        <option value="">类型</option>
        ${Object.entries(ACTION_TYPE).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
      </select>
      <input type="number" class="req-count" min="1" value="1" aria-label="数量">
      <input class="req-desc" placeholder="说明（可选）">
      <button type="button" class="button is-mini is-ghost gm-req-del">移除</button>`;
    row.querySelector('.gm-req-del').onclick = () => row.remove();
    box.appendChild(row);
  }

  /* ---------- 目标列表 ---------- */
  async function loadGoalsForTerm() {
    const term = (document.getElementById('goals-term') || {}).value || '2026-2027-1';
    const box = document.getElementById('goals-list-container');
    if (!box) return;
    let goals = [];
    try {
      const data = await api('goals?term=' + encodeURIComponent(term));
      goals = data.goals || [];
    } catch (e) { goals = []; }

    if (!goals.length) {
      box.innerHTML = `<div class="empty">该学期还没有培养目标。<br><span class="sub">切到「创建目标」新增一条，学生进度会据此计算。</span>
        <div class="ts-empty-acts"><button class="button is-mini" id="gm-seed">生成示例目标</button></div></div>`;
      const seed = document.getElementById('gm-seed');
      if (seed) seed.onclick = () => seedGoal(term);
      return;
    }
    box.innerHTML = goals.map(g => `
      <div class="gm-goal">
        <div class="gm-goal-head">
          <div><b>${escHtml(g.title)}</b><small>${escHtml((g.dimensions || []).join(' / ') || '未设置维度')}</small></div>
          <div class="gm-goal-acts">
            <span class="tag">${escHtml(STATUS[g.status] || g.status || '进行中')}</span>
            <button class="button is-mini" data-goal-detail="${escHtml(g.id)}">详情</button>
          </div>
        </div>
        ${g.description ? `<p class="sub gm-goal-desc">${escHtml(g.description)}</p>` : ''}
        <div class="gm-rules">
          ${(g.requiredActions || []).map(a => `<span class="gm-rule">${escHtml(ACTION_TYPE[a.type] || a.type)} ≥ ${a.count}</span>`).join('') || '<span class="sub">无数量要求</span>'}
        </div>
      </div>`).join('');

    box.querySelectorAll('[data-goal-detail]').forEach(b => {
      b.onclick = () => {
        const g = goals.find(x => String(x.id) === b.dataset.goalDetail);
        if (g) openDetailGoal(g);
      };
    });
  }

  /* 示例目标：让演示时进度页立刻有内容（同学期不重复创建） */
  async function seedGoal(term) {
    try {
      const exist = await api('goals?term=' + encodeURIComponent(term));
      if ((exist.goals || []).some(g => String(g.title || '').indexOf('创新实践目标') === 0)) {
        notify('该学期已有示例目标');
        await loadGoalsForTerm();
        return;
      }
      await api('goals', {
        method: 'POST',
        body: JSON.stringify({
          title: '创新实践目标（示例）',
          term,
          description: '本目标以竞赛获奖、活动参与与学业成绩为主要抓手，用于演示目标完成度的计算方式。',
          dimensions: ['创新意识', '实践能力', '学术能力'],
          requiredActions: [
            { type: 'award', count: 1, description: '获校级以上竞赛奖' },
            { type: 'activity', count: 3, description: '参与学术或实践活动' },
            { type: 'grade', count: 1, description: '本学期成绩达标' }
          ]
        })
      });
      notify('示例目标已创建');
      await loadGoalsForTerm();
    } catch (err) { notify(err.message); }
  }

  /* ---------- 学生列表 ---------- */
  async function loadStudentsForProgress() {
    const sel = document.getElementById('progress-student');
    if (!sel) return;
    let list = [];
    try {
      list = await api('items/students?limit=100');
    } catch (e) { list = []; }
    if (!Array.isArray(list)) list = list.items || [];
    sel.innerHTML = '<option value="">请选择学生</option>' + list.map(s => {
      const name = s.name || (s.body && (typeof s.body === 'string' ? JSON.parse(s.body).name : s.body.name)) || '';
      return `<option value="${escHtml(s.id)}">${escHtml(name)}（${escHtml(s.id)}）</option>`;
    }).join('');
  }

  /* ---------- 学生进度 ---------- */
  async function loadStudentProgress() {
    const studentId = (document.getElementById('progress-student') || {}).value;
    const term = (document.getElementById('progress-term') || {}).value || '';
    const box = document.getElementById('progress-container');
    if (!box) return;
    if (!studentId) { box.innerHTML = '<div class="empty">请选择一名学生。</div>'; return; }

    let list = [];
    try {
      const data = await api('student-progress/' + encodeURIComponent(studentId) + '?term=' + encodeURIComponent(term));
      list = data.progress || [];
    } catch (e) { list = []; }

    if (!list.length) {
      box.innerHTML = `<div class="empty">该学期暂无可统计的目标。<br><span class="sub">需要该学期存在培养目标，且学生档案中有已通过的条目。</span></div>`;
      return;
    }
    box.innerHTML = list.map(p => `
      <div class="gm-prog">
        <div class="gm-prog-head">
          <b>${escHtml(p.goalTitle)}</b>
          <span class="gm-prog-pct">${Number(p.percentage) || 0}%</span>
        </div>
        <div class="gm-bar"><i data-w="${Math.max(0, Math.min(100, Number(p.percentage) || 0))}"></i></div>
        <p class="sub gm-prog-meta">已完成 ${p.completed || 0} / ${p.total || 0} 项要求</p>
        <div class="gm-details">
          ${(p.details || []).map(d => `<div class="gm-detail${d.done ? ' is-done' : ''}">
            <span class="gm-detail-dot"></span>
            <span>${escHtml(d.description || ACTION_TYPE[d.type] || d.type)}</span>
            <b>${d.done ? '已达成' : (d.completed || 0) + '/' + (d.required || 0)}</b>
          </div>`).join('')}
        </div>
      </div>`).join('');

    /* 进度条宽度用脚本设置，避免内联 style 被 CSP 拦 */
    requestAnimationFrame(() => {
      box.querySelectorAll('.gm-bar i').forEach(el => {
        el.style.width = (el.dataset.w || 0) + '%';
      });
    });
  }

  /* ---------- 保存目标 ---------- */
  async function saveGoal(e) {
    e.preventDefault();
    const name = document.getElementById('goal-name').value.trim();
    const term = document.getElementById('goal-term').value;
    const description = document.getElementById('goal-description').value.trim();
    const dimensions = [...document.querySelectorAll('input[name="dimension"]:checked')].map(x => x.value);
    const requiredActions = [...document.querySelectorAll('.gm-req')].map(row => ({
      type: row.querySelector('.req-type').value,
      count: Number(row.querySelector('.req-count').value) || 1,
      description: row.querySelector('.req-desc').value.trim()
    })).filter(a => a.type);

    if (!name || !term || !description) return notify('请填写目标名称、学期和描述');

    try {
      await api('goals', {
        method: 'POST',
        body: JSON.stringify({ title: name, term, description, dimensions, requiredActions })
      });
      notify('目标已创建');
      document.getElementById('goals-form').reset();
      const listTerm = document.getElementById('goals-term');
      if (listTerm) listTerm.value = term;
      document.querySelector('#gm-seg button[data-tab="list"]').click();
      await loadGoalsForTerm();
    } catch (err) { notify(err.message); }
  }

  function escHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
})();
