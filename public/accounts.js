'use strict';
/* ============================================================
   数据与账号页（学院管理员）
   ------------------------------------------------------------
   账号即学号/工号；初始密码统一；支持同步开号、批量重置、导入账号。
   本文件接管 app.js 的 data 分支，避免再靠后置 DOM 装饰改页面。
   ============================================================ */

const ACC_ROLE_ORDER = ['学院管理员', '班级管理员', '导师', '学生'];
const ACC_ROLE_TAG = { 学院管理员: '学院', 班级管理员: '班级', 导师: '导师', 学生: '学生' };
let accDefaultPwd = 'Init@123456';
/* 账号表的筛选与排序状态；放在模块级，重置密码 / 新增账号后重绘列表时不会丢 */
const accFilter = { q: '', role: '', cls: '', col: '', pwd: '', sort: '', dir: 1 };
const ACC_SORT_KEYS = { id: '账号', name: '姓名', role: '角色', className: '班级', college: '学院', scope: '数据范围', pwd: '密码状态' };
const ACC_ROLE_RANK = { 学院管理员: 1, 班级管理员: 2, 导师: 3, 学生: 4 };

async function renderDataPage(c) {
  if (!user || user.role !== '学院管理员') {
    c.innerHTML = head('数据与账号', '仅学院管理员可管理账号与备份。');
    return;
  }
  c.innerHTML = head('数据与账号', '账号以学号/工号为账号，初始密码统一，可随时重置；学生名册导入会自动开号。', '') + `
    <div class="seg" id="data-seg">
      <button class="is-on" data-pane="0">账号管理</button>
      <button data-pane="1">导入与备份</button>
      <button data-pane="2">档案设置</button>
    </div>
    <div class="data-panes">
      <div class="data-pane" id="pane-accounts"></div>
      <div class="data-pane" id="pane-import" hidden></div>
      <div class="data-pane" id="pane-settings" hidden><div class="grid" id="settings-host"></div></div>
    </div>`;

  const panes = [...c.querySelectorAll('.data-pane')];
  const seg = c.querySelector('#data-seg');
  const showPane = i => {
    panes.forEach((p, idx) => { p.hidden = idx !== i; });
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', Number(b.dataset.pane) === i));
  };
  seg.querySelectorAll('button').forEach(b => b.onclick = () => showPane(Number(b.dataset.pane)));

  const accountsPane = panes[0];
  await renderAccountsPane(accountsPane, () => {
    showPane(1);
    const card = document.querySelector('#acc-import-card');
    if (card) card.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  renderBackupPane(panes[1]);
}

/* ---------- 账号列表 ---------- */
async function renderAccountsPane(pane, gotoImport) {
  let data;
  try { data = await api('users'); } catch (e) { pane.innerHTML = `<div class="card error">${esc(e.message)}</div>`; return; }
  const users = data.users || [];
  accDefaultPwd = data.defaultPassword || accDefaultPwd;
  const count = role => users.filter(u => u.role === role).length;
  /* 导师可能带多个班，班级 / 学院按「、」拆开去重后再作为筛选项 */
  const splitList = v => String(v || '').split('、').map(x => x.trim()).filter(Boolean);
  const classOpts = [...new Set(users.flatMap(u => splitList(u.className)))].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  const collegeOpts = [...new Set(users.flatMap(u => splitList(u.college)))].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));

  pane.innerHTML = `
  <section class="card">
    <div class="acc-head">
      <div>
        <h2>账号管理</h2>
        <p class="sub">账号即学号 / 工号 · 初始密码 <code class="acc-code">${esc(accDefaultPwd)}</code> · 共 ${users.length} 个账号</p>
      </div>
      <div class="acc-actions">
        <button class="button" id="acc-sync" type="button">同步学生账号</button>
        <button class="button" id="acc-batch" type="button">批量重置密码</button>
        <button class="button" id="acc-import" type="button">导入账号</button>
        <button class="button is-primary" id="acc-new" type="button">新增账号</button>
      </div>
    </div>
    <div class="acc-stat" id="acc-stat">
      <button class="acc-chip" data-f-role="" type="button">全部 <b>${users.length}</b></button>
      ${ACC_ROLE_ORDER.map(r => `<button class="acc-chip" data-f-role="${r}" type="button">${r} <b>${count(r)}</b></button>`).join('')}
      <button class="acc-chip" data-f-pwd="init" type="button">待改初始密码 <b>${users.filter(u => u.mustChange).length}</b></button>
      <span class="acc-f-count" id="acc-count"></span>
    </div>
    <div class="acc-filter" id="acc-filter">
      <input class="acc-q" type="search" placeholder="搜索账号 / 姓名 / 班级 / 学院 / 数据范围" value="${esc(accFilter.q)}" aria-label="搜索账号">
      <select class="acc-f-role" aria-label="按角色筛选">${['', ...ACC_ROLE_ORDER].map(r => `<option value="${r}"${accFilter.role === r ? ' selected' : ''}>${r || '全部角色'}</option>`).join('')}</select>
      <select class="acc-f-cls" aria-label="按班级筛选">${['', ...classOpts].map(c => `<option value="${esc(c)}"${accFilter.cls === c ? ' selected' : ''}>${c ? esc(c) : '全部班级'}</option>`).join('')}</select>
      <select class="acc-f-col" aria-label="按学院筛选">${['', ...collegeOpts].map(c => `<option value="${esc(c)}"${accFilter.col === c ? ' selected' : ''}>${c ? esc(c) : '全部学院'}</option>`).join('')}</select>
      <select class="acc-f-pwd" aria-label="按密码状态筛选">
        <option value=""${accFilter.pwd === '' ? ' selected' : ''}>全部密码状态</option>
        <option value="init"${accFilter.pwd === 'init' ? ' selected' : ''}>初始密码</option>
        <option value="changed"${accFilter.pwd === 'changed' ? ' selected' : ''}>已修改</option>
      </select>
      <button class="button is-mini acc-f-clear" type="button">清空筛选</button>
    </div>
    <div class="table-wrap acc-table">
      <table>
        <thead><tr>
          ${['id', 'name', 'role', 'className', 'college', 'scope', 'pwd'].map(k => `<th data-sort="${k}" tabindex="0" role="button" aria-label="按${ACC_SORT_KEYS[k]}排序"><span>${ACC_SORT_KEYS[k]}</span><i class="acc-sort"></i></th>`).join('')}
          <th>操作</th>
        </tr></thead>
        <tbody id="acc-tbody"></tbody>
      </table>
    </div>
    <p class="sub acc-tip">学生登录账号由学生名册生成（学号即账号，范围自动为本人）；导师、辅导员工号可在「导入与备份 → 登录账号导入」中批量导入。重置密码会使该账号已登录的会话立即失效。</p>
  </section>`;

  const reload = async () => { await renderAccountsPane(pane, gotoImport); };

  /* ---------- 筛选 + 排序 + 绘制 ---------- */
  const tbody = pane.querySelector('#acc-tbody');
  const countEl = pane.querySelector('#acc-count');
  const fq = pane.querySelector('.acc-q'), fRole = pane.querySelector('.acc-f-role');
  const fCls = pane.querySelector('.acc-f-cls'), fCol = pane.querySelector('.acc-f-col'), fPwd = pane.querySelector('.acc-f-pwd');
  const chips = [...pane.querySelectorAll('#acc-stat .acc-chip')];

  const matched = () => {
    const q = accFilter.q.trim().toLowerCase();
    const list = users.filter(u => {
      if (accFilter.role && u.role !== accFilter.role) return false;
      if (accFilter.cls && !splitList(u.className).includes(accFilter.cls)) return false;
      if (accFilter.col && !splitList(u.college).includes(accFilter.col)) return false;
      if (accFilter.pwd === 'init' && !u.mustChange) return false;
      if (accFilter.pwd === 'changed' && u.mustChange) return false;
      if (q) {
        const hay = [u.id, u.name, u.role, u.className, u.college, u.major, u.scope].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const k = accFilter.sort;
    if (!k) return list;
    const val = u => k === 'role' ? (ACC_ROLE_RANK[u.role] || 9) : k === 'pwd' ? (u.mustChange ? 0 : 1) : String(u[k] || '');
    return [...list].sort((a, b) => {
      const va = val(a), vb = val(b);
      const c = typeof va === 'number' ? va - vb : va.localeCompare(vb, 'zh-Hans-CN', { numeric: true });
      return (c || a.id.localeCompare(b.id, 'zh-Hans-CN', { numeric: true })) * accFilter.dir;
    });
  };

  const draw = () => {
    const list = matched();
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="acc-empty">没有符合条件的账号，试试放宽筛选或点「清空筛选」。</td></tr>';
    } else {
      tbody.innerHTML = list.map(u => `<tr>
        <td><span class="acc-id">${esc(u.id)}</span></td>
        <td>${esc(u.name)}</td>
        <td><span class="tag">${esc(ACC_ROLE_TAG[u.role] || u.role)}</span></td>
        <td>${u.className ? esc(u.className) : '<span class="acc-none">—</span>'}</td>
        <td>${u.college ? esc(u.college) : '<span class="acc-none">—</span>'}</td>
        <td class="acc-scope">${esc(u.scope)}</td>
        <td>${u.mustChange ? '<span class="acc-dot is-init">初始密码</span>' : '<span class="acc-dot">已修改</span>'}</td>
        <td><button class="button is-mini" data-reset="${esc(u.id)}" type="button">重置密码</button></td>
      </tr>`).join('');
    }
    const active = accFilter.q || accFilter.role || accFilter.cls || accFilter.col || accFilter.pwd;
    countEl.innerHTML = active
      ? `筛选出 <b>${list.length}</b> / 共 ${users.length} 个`
      : `共 <b>${users.length}</b> 个账号`;
    /* 排序箭头与 aria */
    pane.querySelectorAll('th[data-sort]').forEach(th => {
      const on = th.dataset.sort === accFilter.sort;
      th.classList.toggle('is-sorted', on);
      th.setAttribute('aria-sort', on ? (accFilter.dir === 1 ? 'ascending' : 'descending') : 'none');
      const icon = th.querySelector('.acc-sort');
      if (icon) icon.textContent = on ? (accFilter.dir === 1 ? '▲' : '▼') : '';
    });
    /* chip 高亮 */
    chips.forEach(ch => {
      const r = ch.dataset.fRole, p = ch.dataset.fPwd;
      const on = p ? accFilter.pwd === p : (!p && accFilter.role === (r || ''));
      ch.classList.toggle('is-on', on);
    });
    bindReset();
  };

  const bindReset = () => {
    tbody.querySelectorAll('[data-reset]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.reset, u = users.find(x => x.id === id) || {};
        dialog('重置密码', `<form>
          <label>账号<input value="${esc(id)}" disabled></label>
          <label>姓名<input value="${esc(u.name || '')}" disabled></label>
          <label>新密码<input name="password" value="${esc(accDefaultPwd)}" required minlength="6"></label>
          <p class="sub">留空或使用默认值即重置为初始密码；重置后该账号需重新登录。</p>
          <button class="primary" type="submit">确认重置</button>
        </form>`, async v => {
          const r = await api('users/reset-password', { method: 'POST', body: JSON.stringify({ id, password: String(v.password || '').trim() || accDefaultPwd }) });
          notify(`已重置 ${id} 的密码为 ${r.password}`);
        });
      };
    });
  };

  const syncSelects = () => {
    fRole.value = accFilter.role; fCls.value = accFilter.cls; fCol.value = accFilter.col; fPwd.value = accFilter.pwd;
    if (fq.value !== accFilter.q) fq.value = accFilter.q;
  };
  const apply = () => { syncSelects(); draw(); };

  fq.oninput = () => { accFilter.q = fq.value; draw(); };
  fRole.onchange = () => { accFilter.role = fRole.value; draw(); };
  fCls.onchange = () => { accFilter.cls = fCls.value; draw(); };
  fCol.onchange = () => { accFilter.col = fCol.value; draw(); };
  fPwd.onchange = () => { accFilter.pwd = fPwd.value; draw(); };
  pane.querySelector('.acc-f-clear').onclick = () => {
    accFilter.q = ''; accFilter.role = ''; accFilter.cls = ''; accFilter.col = ''; accFilter.pwd = ''; accFilter.sort = ''; accFilter.dir = 1;
    apply();
  };
  chips.forEach(ch => {
    ch.onclick = () => {
      if (ch.dataset.fPwd) { accFilter.pwd = accFilter.pwd === ch.dataset.fPwd ? '' : ch.dataset.fPwd; }
      else { const r = ch.dataset.fRole || ''; accFilter.role = accFilter.role === r ? '' : r; }
      apply();
    };
  });
  pane.querySelectorAll('th[data-sort]').forEach(th => {
    const toggle = () => {
      const k = th.dataset.sort;
      if (accFilter.sort !== k) { accFilter.sort = k; accFilter.dir = 1; }
      else if (accFilter.dir === 1) accFilter.dir = -1;
      else { accFilter.sort = ''; accFilter.dir = 1; }
      draw();
    };
    th.onclick = toggle;
    th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
  });

  draw();

  const syncBtn = pane.querySelector('#acc-sync');
  syncBtn.onclick = async () => {
    if (!confirm('按学生名册为还没有账号的学生开通登录（账号=学号，初始密码=' + accDefaultPwd + '）？')) return;
    syncBtn.disabled = true;
    try {
      const r = await api('users/sync', { method: 'POST', body: '{}' });
      notify(r.created ? `新建 ${r.created} 个学生账号，初始密码 ${r.password}` : `全部 ${r.skipped} 名学生都已有账号`);
      await reload();
    } catch (e) { notify(e.message); syncBtn.disabled = false; }
  };

  pane.querySelector('#acc-batch').onclick = () => {
    dialog('批量重置密码', `<form>
      <label>范围<select name="role">
        <option value="all">全部学生、导师、班级管理员</option>
        <option value="学生">仅学生</option>
        <option value="导师">仅导师</option>
        <option value="班级管理员">仅班级管理员</option>
      </select></label>
      <p class="sub">统一重置为初始密码 ${esc(accDefaultPwd)}，并强制相关账号下线；学院管理员账号不受影响。</p>
      <button class="primary" type="submit">确认重置</button>
    </form>`, async v => {
      const r = await api('users/batch-reset', { method: 'POST', body: JSON.stringify({ role: v.role }) });
      notify(`已重置 ${r.count} 个账号为 ${r.password}`);
    });
  };

  pane.querySelector('#acc-import').onclick = () => gotoImport && gotoImport();

  pane.querySelector('#acc-new').onclick = () => {
    dialog('新增账号', `<form>
      <label>账号（学号 / 工号）<input name="id" required pattern="[A-Za-z0-9_-]{3,32}" placeholder="如 S2026001 或 T1002"></label>
      <label>姓名<input name="name" required></label>
      <label>角色<select name="role">
        <option>学生</option><option>导师</option><option>班级管理员</option><option>学院管理员</option>
      </select></label>
      <label>数据范围<input name="scope" placeholder="学生留空=本人学号；导师填 S001,S002；班级管理员填班级"></label>
      <label>初始密码<input name="password" placeholder="留空使用 ${esc(accDefaultPwd)}" minlength="6"></label>
      <p class="sub">至少 6 位；留空则使用默认初始密码 ${esc(accDefaultPwd)}。</p>
      <button class="primary" type="submit">创建</button>
    </form>`, async v => {
      const r = await api('users', { method: 'POST', body: JSON.stringify(v) });
      notify(r.password ? `账号已创建，初始密码 ${r.password}` : '账号已创建');
    });
  };
}

/* ---------- 导入与备份 ---------- */
function renderBackupPane(pane) {
  pane.innerHTML = `
  <section class="card" id="acc-backup-card">
    <h2>备份与恢复</h2>
    <p class="sub">导出包含全部业务数据的 JSON 快照；恢复时只新增不存在的编号，不覆盖现有数据，账号与密码不在备份内。</p>
    <div class="acc-actions">
      <button class="button" id="acc-backup" type="button">导出备份</button>
      <input type="file" id="acc-restore-file" accept=".json" aria-label="选择备份文件">
      <button class="button" id="acc-restore" type="button">检查并恢复</button>
    </div>
    <div id="acc-restore-result"></div>
  </section>`;

  pane.querySelector('#acc-backup').onclick = async () => {
    const btn = pane.querySelector('#acc-backup');
    btn.disabled = true;
    try {
      const r = await fetch('/api/backup', { headers: { 'Content-Type': 'application/json', ...(window.apiHeaders ? window.apiHeaders() : {}) } });
      if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || '导出失败');
      const blob = await r.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '人才培养跟踪备份-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      notify('备份已导出');
    } catch (e) { notify(e.message); } finally { btn.disabled = false; }
  };

  pane.querySelector('#acc-restore').onclick = async () => {
    const box = pane.querySelector('#acc-restore-result');
    const file = pane.querySelector('#acc-restore-file').files[0];
    if (!file) return notify('请先选择备份文件');
    let backup;
    try { backup = JSON.parse(await file.text()); } catch { return notify('备份文件不是有效的 JSON'); }
    try {
      const check = await api('restore-backup', { method: 'POST', body: JSON.stringify({ backup }) });
      box.innerHTML = `<div class="imp-warn"><p>备份 ${check.count} 条，其中 ${check.conflicts} 条与现有编号冲突（跳过），将新增 ${check.count - check.conflicts} 条。</p>
        <button class="button is-primary" id="acc-restore-confirm" type="button">确认恢复</button></div>`;
      box.querySelector('#acc-restore-confirm').onclick = async () => {
        try {
          const r = await api('restore-backup', { method: 'POST', body: JSON.stringify({ backup, confirm: true }) });
          box.innerHTML = `<div class="imp-result"><b>恢复完成</b><p>新增 ${r.inserted} 条，跳过冲突 ${r.conflicts} 条。</p></div>`;
          notify('恢复完成');
        } catch (e) { notify(e.message); }
      };
    } catch (e) { box.innerHTML = `<div class="imp-errors"><p>${esc(e.message)}</p></div>`; }
  };
}

/* ---------- 所有角色：修改自己的密码 ---------- */
function openChangePwd() {
  dialog('修改密码', `<form>
    <label>当前密码<input name="currentPassword" type="password" required autocomplete="current-password"></label>
    <label>新密码<input name="newPassword" type="password" required minlength="10" autocomplete="new-password" placeholder="10 位以上，含大小写字母和数字"></label>
    <label>确认新密码<input name="confirm" type="password" required minlength="10" autocomplete="new-password"></label>
    <p class="sub">修改后其他设备上的登录会失效。</p>
    <button class="primary" type="submit">保存</button>
  </form>`, async v => {
    if (v.newPassword !== v.confirm) throw Error('两次输入的新密码不一致');
    await api('change-password', { method: 'POST', body: JSON.stringify({ currentPassword: v.currentPassword, newPassword: v.newPassword }) });
    user.mustChange = false;
    notify('密码已修改');
  });
}
document.getElementById('change-pwd').onclick = openChangePwd;

/* 用初始密码登录时给一条常驻提示 */
function mustChangeBar() {
  const c = document.getElementById('content');
  if (!c || !user || !user.mustChange || c.querySelector('#acc-must')) return;
  const bar = document.createElement('div');
  bar.id = 'acc-must';
  bar.className = 'acc-must';
  bar.innerHTML = '<span>当前账号仍是初始密码，建议立即修改。</span><button class="quiet" id="acc-must-btn" type="button">修改密码</button>';
  c.prepend(bar);
  bar.querySelector('#acc-must-btn').onclick = openChangePwd;
}

/* 账号开通了但名册 / 班级对不上时，常驻一条说明，告诉用户为什么是空的、该找谁 */
function scopeIssueBar() {
  const c = document.getElementById('content');
  if (!c || !user || !Array.isArray(user.scopeIssues) || !user.scopeIssues.length) return;
  if (c.querySelector('#acc-scope-issue')) return;
  const bar = document.createElement('div');
  bar.id = 'acc-scope-issue';
  bar.className = 'acc-scope-issue';
  bar.innerHTML = user.scopeIssues.map(i =>
    '<div class="asi-item"><b>' + esc(i.text) + '</b>' + (i.fix ? '<span>' + esc(i.fix) + '</span>' : '') + '</div>'
  ).join('');
  c.prepend(bar);
}

const accBaseShow = show;
show = async function (page) {
  await accBaseShow(page);
  try { mustChangeBar(); } catch (e) { /* 提示失败不影响页面 */ }
  try { scopeIssueBar(); } catch (e) { /* 提示失败不影响页面 */ }
};
