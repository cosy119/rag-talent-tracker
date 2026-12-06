'use strict';
/* ============================================================
   知行人才培养 · 列表 / 详情分层
   ------------------------------------------------------------
   原则：列表页只放「一眼能判断」的摘要，完整信息收进详情面板。
   1. 通用详情面板 openDetail()，复用全局 #dialog，宽屏模式
   2. 培养方案与阶段目标 / 导师指导与任务 / 培养活动 / 问卷反馈
      四个页面按此原则重写（覆盖 integration.js 的旧实现）
   ============================================================ */

/* ---------------- 1. 详情面板基础件 ---------------- */
function openDetail(cfg) {
  const dlg = document.getElementById('dialog');
  const titleEl = document.getElementById('dialog-title');
  const box = document.getElementById('dialog-content');
  if (!dlg || !titleEl || !box) return;
  const wide = cfg.wide !== false;
  dlg.classList.toggle('is-wide', wide);
  titleEl.textContent = cfg.title || '详情';
  box.innerHTML =
    (cfg.sub ? `<p class="sub dtl-sub">${cfg.sub}</p>` : '') +
    (cfg.html || '') +
    (cfg.foot ? `<div class="dtl-foot">${cfg.foot}</div>` : '');
  if (!dlg.open) dlg.showModal();
  if (!dlg.dataset.dtlBound) {
    dlg.addEventListener('close', () => dlg.classList.remove('is-wide'));
    dlg.dataset.dtlBound = '1';
  }
}

/* 键值网格：值为 HTML 片段，空值自动跳过 */
function dtlKV(pairs) {
  const rows = (pairs || []).filter(p => p && p[1] !== undefined && p[1] !== null && String(p[1]).trim() !== '');
  if (!rows.length) return '';
  return `<div class="dtl-kv-grid">${rows.map(([k, v]) =>
    `<div class="dtl-kv"><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>`;
}

function dtlSec(title, html, note) {
  if (!html) return '';
  return `<section class="dtl-sec"><h3>${esc(title)}</h3>${note ? `<p class="sub">${note}</p>` : ''}${html}</section>`;
}

/* 多行文本：保留换行，不解析 HTML */
function dtlP(text, empty) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return `<p class="dtl-text is-empty">${esc(empty || '暂无内容')}</p>`;
  return `<p class="dtl-text">${esc(s).replace(/\r?\n/g, '<br>')}</p>`;
}

/* 凭证图：在详情内直接看，点击新窗口看原图（弹窗内无法再叠灯箱） */
function dtlImages(atts, emptyText) {
  const list = Array.isArray(atts) ? atts.filter(a => a && a.id) : [];
  if (!list.length) return `<p class="dtl-text is-empty">${esc(emptyText || '未上传凭证')}</p>`;
  return `<div class="dtl-ev">${list.map(a => `
    <a class="dtl-ev-item" href="${sidUrl('/api/attachment/' + encodeURIComponent(a.id))}" target="_blank" rel="noopener">
      <img src="${sidUrl('/api/attachment/' + encodeURIComponent(a.id))}" alt="${esc(a.name || '凭证')}" loading="lazy">
      <span>${esc(a.name || '凭证')}</span>
    </a>`).join('')}</div>`;
}

function dtlHistory(list) {
  const arr = Array.isArray(list) ? list : [];
  if (!arr.length) return '';
  return `<ol class="dtl-hist">${arr.map(h => `
    <li><b>${esc(h.action || '流转')}</b>
      <span>${esc(h.operator || '—')}</span>
      <small>${esc(h.date || '')}${h.note ? ' · ' + esc(h.note) : ''}</small></li>`).join('')}</ol>`;
}

function dtlChips(items) {
  const arr = (items || []).filter(Boolean);
  if (!arr.length) return '<p class="dtl-text is-empty">无</p>';
  return `<div class="dtl-chips">${arr.join('')}</div>`;
}

/* ---------------- 2. 列表行（摘要 + 箭头） ---------------- */
function dcRow(opt) {
  return `<button type="button" class="dc-row${opt.warn ? ' is-warn' : ''}" ${opt.attr}="${esc(opt.id)}">
    <span class="dc-row-main">
      <b>${esc(opt.title)}</b>
      ${opt.desc ? `<small>${esc(opt.desc)}</small>` : ''}
    </span>
    <span class="dc-row-side">
      ${opt.side ? `<span class="dc-row-tag">${esc(opt.side)}</span>` : ''}
      <span class="dc-row-arrow" aria-hidden="true">›</span>
    </span>
  </button>`;
}

const DT_ACTION_CN = { award: '竞赛获奖', activity: '项目活动', grade: '成绩要求', honor: '荣誉任职' };

/* ---------------- 3. 培养方案与阶段目标 ---------------- */
async function renderPlansPage(c) {
  const [plans, goals] = await Promise.all([get('plans'), get('goals')]);
  const pl = Array.isArray(plans) ? plans : [];
  const gl = Array.isArray(goals) ? goals : [];
  const isAdmin = user.role === '学院管理员';

  c.innerHTML = head('培养方案与阶段目标', '明确培养安排，记录目标及完成进度；列表只显示摘要，点条目查看详情。',
    isAdmin ? '<button class="primary" data-add="plan">＋ 新增方案</button>' : '') + `
    <div class="grid">
      <section class="card">
        <div class="panel-sub">
          <div><h2>培养方案</h2><p class="sub">${pl.length} 项 · 点条目查看详情</p></div>
        </div>
        ${pl.length
          ? `<div class="dc-list">${pl.map(p => dcRow({
              attr: 'data-plan', id: p.id, title: p.title || '未命名方案',
              desc: p.description || '', side: p.owner && p.owner !== 'public' ? p.owner : '全院适用'
            })).join('')}</div>`
          : `<div class="empty">暂无培养方案<br><span class="sub">学院管理员可在右上角新增。</span></div>`}
      </section>
      <section class="card">
        <div class="panel-sub">
          <div><h2>阶段目标</h2><p class="sub">${gl.length} 项 · 完成度按已审核通过的档案条目统计</p></div>
          ${isAdmin ? '<button class="button" data-add="goal">＋ 添加目标</button>' : ''}
        </div>
        ${gl.length
          ? `<div class="dc-list">${gl.map(g => dcRow({
              attr: 'data-goal', id: g.id, title: g.title || '未命名目标',
              desc: g.description || '', side: g.term || ''
            })).join('')}</div>`
          : `<div class="empty">暂无阶段目标${isAdmin ? '<br><span class="sub">可点右上角「添加目标」。</span>' : ''}</div>`}
      </section>
    </div>`;

  c.querySelectorAll('[data-plan]').forEach(btn => {
    btn.onclick = () => {
      const p = pl.find(x => String(x.id) === btn.dataset.plan);
      if (!p) return;
      const linked = gl.map(g => `<li><button type="button" class="dtl-link" data-goal-link="${esc(g.id)}"><b>${esc(g.title || '未命名目标')}</b><span>${esc((g.dimensions || []).join(' / ') || '未设置维度')}</span><small>${esc(g.term || '')}</small></button></li>`).join('');
      openDetail({
        title: p.title || '培养方案',
        sub: '培养方案 · 全院适用 · 完成情况以人工审核为准',
        html: dtlKV([
          ['归属', p.owner && p.owner !== 'public' ? esc(p.owner) : '公共（学院管理员维护）'],
          ['阶段目标', gl.length + ' 项'],
          ['数据状态', '演示数据']
        ]) +
          dtlSec('方案说明', dtlP(p.description)) +
          dtlSec('关联阶段目标', linked ? `<ul class="dtl-list">${linked}</ul>` : '', '点目标名可展开要求明细；进入「目标管理」可查看每位学生的完成度。')
      });
      /* 关联目标：在同一个详情面板里切换 */
      document.querySelectorAll('#dialog-content [data-goal-link]').forEach(btn => {
        btn.onclick = () => {
          const g2 = gl.find(x => String(x.id) === btn.dataset.goalLink);
          if (g2) openDetailGoal(g2);
        };
      });
    };
  });

  c.querySelectorAll('[data-goal]').forEach(btn => {
    btn.onclick = () => {
      const g = gl.find(x => String(x.id) === btn.dataset.goal);
      if (!g) return;
      openDetailGoal(g);
    };
  });
}

function openDetailGoal(g) {
  const req = Array.isArray(g.requiredActions) ? g.requiredActions : [];
  const reqHtml = req.length
    ? `<div class="dtl-table"><table>
        <thead><tr><th>要求类型</th><th class="num">最低数量</th><th>说明</th></tr></thead>
        <tbody>${req.map(r => `<tr>
          <td>${esc(DT_ACTION_CN[r.type] || r.type || '—')}</td>
          <td class="num">${esc(r.count == null ? '—' : r.count)}</td>
          <td>${esc(r.description || '—')}</td>
        </tr>`).join('')}</tbody></table></div>`
    : '<p class="dtl-text is-empty">未设置数量要求</p>';
  openDetail({
    title: g.title || '培养目标',
    sub: `阶段目标 · ${g.term || '未标注学期'}`,
    html: dtlKV([
      ['状态', esc({ active: '进行中', archived: '已归档', done: '已完成' }[g.status] || g.status || '进行中')],
      ['适用学期', esc(g.term || '—')],
      ['培养维度', (g.dimensions || []).length ? esc(g.dimensions.join(' / ')) : '—'],
      ['要求项', req.length + ' 项']
    ]) +
      dtlSec('目标描述', dtlP(g.description)) +
      dtlSec('具体要求', reqHtml, '只统计已审核通过的档案条目，未通过或待审核的记录不计入。'),
    foot: document.getElementById('gm-seg') ? '<button class="button" data-goal-go="1">查看学生进度</button>' : ''
  });
  const go = document.querySelector('#dialog-content [data-goal-go]');
  if (go) go.onclick = () => {
    document.getElementById('dialog').close();
    const pane = document.getElementById('gm-seg');
    if (pane) {
      const btn = pane.querySelector('button[data-tab="progress"]');
      if (btn) btn.click();
    }
  };
}

/* ---------------- 4. 导师指导与任务 ---------------- */
async function renderGuidancePage(c) {
  const [students, guidance, tasks] = await Promise.all([get('students'), get('guidance'), get('tasks')]);
  const st = Array.isArray(students) ? students : [];
  const gl = Array.isArray(guidance) ? guidance : [];
  const tl = Array.isArray(tasks) ? tasks : [];
  const canAdd = user.role === '学院管理员' || user.role === '导师';
  const nameOf = id => (st.find(s => s.id === id) || {}).name || id || '—';

  c.innerHTML = head('导师指导与任务', '记录指导内容、阶段任务和后续安排；列表只显示摘要，点条目查看详情。',
    canAdd ? '<button class="primary" data-gd-new="1">＋ 添加指导</button>' : '') + `
    <div class="grid">
      <section class="card">
        <div class="panel-sub">
          <div><h2>指导记录</h2><p class="sub">${gl.length} 条 · 按学生归档</p></div>
        </div>
        ${gl.length
          ? `<div class="dc-list">${gl.map(g => dcRow({
              attr: 'data-gd', id: g.id, title: g.title || '未命名指导',
              desc: g.description || '', side: [nameOf(g.owner), g.date || ''].filter(Boolean).join(' · ')
            })).join('')}</div>`
          : `<div class="empty">暂无指导记录${canAdd ? '<br><span class="sub">可点右上角「添加指导」。</span>' : ''}</div>`}
      </section>
      <section class="card">
        <div class="panel-sub">
          <div><h2>阶段任务</h2><p class="sub">${tl.length} 条 · 导师可标记完成</p></div>
          ${canAdd ? '<button class="button" data-tk-new="1">＋ 添加任务</button>' : ''}
        </div>
        ${tl.length
          ? `<div class="dc-list">${tl.map(t => dcRow({
              attr: 'data-tk', id: t.id, title: t.title || '未命名任务',
              desc: t.description || '',
              side: [nameOf(t.owner), t.due ? '截止 ' + t.due : '', t.status || ''].filter(Boolean).join(' · '),
              warn: t.status === '已完成'
            })).join('')}</div>`
          : `<div class="empty">暂无阶段任务${canAdd ? '<br><span class="sub">可点右上角「添加任务」。</span>' : ''}</div>`}
      </section>
    </div>`;

  c.querySelectorAll('[data-gd]').forEach(btn => {
    btn.onclick = () => {
      const g = gl.find(x => String(x.id) === btn.dataset.gd);
      if (!g) return;
      openDetail({
        title: g.title || '指导记录',
        sub: '导师指导 · ' + nameOf(g.owner),
        html: dtlKV([
          ['学生', esc(nameOf(g.owner)) + ' · ' + esc(g.owner || '—')],
          ['指导方式', esc(g.type || '—')],
          ['指导日期', esc(g.date || '—')],
          ['记录人', esc(g.recorder || g.ownerName || '—')]
        ]) + dtlSec('指导内容', dtlP(g.description))
          + (Array.isArray(g.attachments) && g.attachments.length
            ? dtlSec('相关附件', `<div class="dtl-atts">${g.attachments.map(a => `<a class="dtl-att" href="${sidUrl('/api/attachment/' + encodeURIComponent(a.id))}" target="_blank" rel="noopener">
                <img src="${sidUrl('/api/attachment/' + encodeURIComponent(a.id))}" alt="${esc(a.name || '附件')}" loading="lazy">
                <span>${esc(a.name || '附件')}</span></a>`).join('')}</div>`)
            : '')
      });
    };
  });

  c.querySelectorAll('[data-tk]').forEach(btn => {
    btn.onclick = () => {
      const t = tl.find(x => String(x.id) === btn.dataset.tk);
      if (!t) return;
      const done = t.status === '已完成';
      openDetail({
        title: t.title || '阶段任务',
        sub: '阶段任务 · ' + nameOf(t.owner),
        html: dtlKV([
          ['学生', esc(nameOf(t.owner)) + ' · ' + esc(t.owner || '—')],
          ['状态', esc(t.status || '进行中')],
          ['截止日期', esc(t.due || '—')],
          ['布置人', esc(t.recorder || '—')]
        ]) + dtlSec('任务说明', dtlP(t.description)),
        foot: canAdd ? `<button class="button is-primary" data-tk-toggle="${esc(t.id)}">${done ? '恢复为进行中' : '标记为已完成'}</button>` : ''
      });
      const tg = document.querySelector('#dialog-content [data-tk-toggle]');
      if (tg) tg.onclick = async () => {
        try {
          await api('items/tasks/' + encodeURIComponent(t.id), {
            method: 'PATCH',
            body: JSON.stringify({ status: done ? '进行中' : '已完成' })
          });
          document.getElementById('dialog').close();
          await show(current);
          notify(done ? '任务已恢复为进行中' : '任务已完成');
        } catch (err) { notify(err.message); }
      };
    };
  });

  const newBtn = c.querySelector('[data-gd-new]');
  if (newBtn) newBtn.onclick = () => guidanceEditor(st);
  const taskBtn = c.querySelector('[data-tk-new]');
  if (taskBtn) taskBtn.onclick = () => taskEditor(st);
}

function studentSelect(st, name) {
  return `<label>学生<select name="${name}" required>
    <option value="">请选择学生</option>
    ${st.map(s => `<option value="${esc(s.id)}">${esc(s.name)} · ${esc(s.id)}</option>`).join('')}
  </select></label>`;
}

const readAsDataURL = f => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result));
  r.onerror = () => rej(Error('读取文件失败'));
  r.readAsDataURL(f);
});

function guidanceEditor(st) {
  dialog('添加指导记录', `<form>
    ${studentSelect(st, 'owner')}
    ${field('title', '指导主题')}
    <label>指导方式<select name="type"><option>面对面</option><option>线上沟通</option><option>组会</option><option>企业走访</option></select></label>
    ${field('date', '指导日期', true, 'date')}
    ${text('description', '指导内容')}
    <label>相关附件（可选）<input type="file" name="files" accept="image/png,image/jpeg,image/webp" multiple></label>
    <p class="sub" style="margin:-4px 0 10px">可上传指导现场照片、批注截图等，单张不超过 4 MB；保存后可在记录详情里点开查看。</p>
    <button class="primary">保存</button></form>`,
    async v => {
      /* 附件先进附件库，再把 id 写进指导记录，记录删除时凭证也跟着回收 */
      const pic = document.querySelector('#dialog-content input[name="files"]');
      const files = pic && pic.files ? [...pic.files] : [];
      delete v.files;
      const attachments = [];
      for (const f of files) {
        if (!/^image\/(png|jpeg|webp)$/.test(f.type)) throw Error(`「${f.name}」不是支持的图片格式（PNG / JPG / WebP）`);
        if (f.size > 4 * 1024 * 1024) throw Error(`「${f.name}」超过 4 MB，请压缩后再传`);
        const data = await readAsDataURL(f);
        const r = await api('attachment', { method: 'POST', body: JSON.stringify({ owner: v.owner, name: f.name, mime: f.type, data }) });
        attachments.push({ id: r.id, name: r.name, mime: r.mime, size: r.size });
      }
      if (attachments.length) v.attachments = attachments;
      await api('items/guidance', { method: 'POST', body: JSON.stringify(v) });
    });
}

function taskEditor(st) {
  dialog('添加阶段任务', `<form>
    ${studentSelect(st, 'owner')}
    ${field('title', '任务名称')}
    ${field('due', '截止日期', true, 'date')}
    ${text('description', '任务说明')}
    <button class="primary">布置任务</button></form>`,
    v => api('items/tasks', { method: 'POST', body: JSON.stringify({ ...v, status: '进行中' }) }));
}

/* ---------------- 4.5 多选工具条（全选 / 反选 / 清空 + 关键字筛选） ---------------- */
/* 活动参与人、选拔候选人这类「十几个人逐个点」的勾选组，统一用这套工具条 */
function pickBar(name, total, placeholder) {
  const ph = placeholder || '按姓名或学号筛选';
  return `<div class="pick-tools" data-pick-tools="${esc(name)}">
      <input class="pick-filter" type="search" name="pickFilter" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off">
      <span class="pick-acts">
        <button type="button" class="button is-mini" data-pick="all" title="勾选当前筛选结果">全选</button>
        <button type="button" class="button is-mini" data-pick="invert" title="对当前筛选结果反选">反选</button>
        <button type="button" class="button is-mini is-ghost" data-pick="none" title="清空全部勾选">清空</button>
      </span>
      <span class="pick-count" data-pick-count="${esc(name)}">已选 <b>0</b> / ${Number(total) || 0} 人</span>
    </div>`;
}

function pickTools(name) {
  const root = document.getElementById('dialog-content');
  if (!root) return;
  const bar = root.querySelector(`[data-pick-tools="${name}"]`);
  const list = root.querySelector(`[data-pick-list="${name}"]`);
  if (!bar || !list) return;
  const boxes = [...list.querySelectorAll(`input[type="checkbox"][name="${name}"]`)];
  if (!boxes.length) return;
  const items = boxes.map(b => b.closest('label')).filter(Boolean);
  const filter = bar.querySelector('.pick-filter');
  const counter = bar.querySelector(`[data-pick-count="${name}"]`);
  let noneHint = null;

  /* 只对「当前筛选后可见」的勾选框做全选 / 反选，避免误勾被筛掉的条目 */
  const visible = () => boxes.filter((b, i) => items[i] && !items[i].classList.contains('is-off'));

  const sync = () => {
    const picked = boxes.filter(b => b.checked).length;
    if (counter) counter.innerHTML = `已选 <b>${picked}</b> / ${boxes.length} 人`;
    if (!visible().length) {
      if (!noneHint) {
        noneHint = document.createElement('p');
        noneHint.className = 'pick-none';
        noneHint.textContent = '没有匹配的学生，换个关键词再试';
        list.after(noneHint);
      }
    } else if (noneHint) { noneHint.remove(); noneHint = null; }
  };

  const applyFilter = () => {
    const kw = String(filter ? filter.value : '').trim().toLowerCase();
    items.forEach(lb => lb.classList.toggle('is-off', !!kw && !lb.textContent.toLowerCase().includes(kw)));
    sync();
  };

  bar.querySelectorAll('[data-pick]').forEach(btn => {
    btn.onclick = () => {
      const mode = btn.dataset.pick;
      if (mode === 'none') boxes.forEach(b => { b.checked = false; });
      else visible().forEach(b => { b.checked = mode === 'all' ? true : !b.checked; });
      sync();
    };
  });
  list.addEventListener('change', sync);
  if (filter) {
    filter.addEventListener('input', applyFilter);
    /* 回车会提交整个表单，这里只用来过滤 */
    filter.addEventListener('keydown', e => {
      if (e.key === 'Enter') e.preventDefault();
      if (e.key === 'Escape') { filter.value = ''; applyFilter(); }
    });
  }
  applyFilter();
}
window.pickBar = pickBar;
window.pickTools = pickTools;

/* ---------------- 5. 培养活动 ---------------- */
async function renderActivities(c) {
  const [activities, students] = await Promise.all([get('activities'), get('students')]);
  const al = Array.isArray(activities) ? activities : [];
  const st = Array.isArray(students) ? students : [];
  const canCreate = user.role === '学院管理员';
  const nameOf = id => (st.find(s => s.id === id) || {}).name || id;

  c.innerHTML = head('培养活动与指导', '记录活动并关联参与学生；列表只显示摘要，点条目查看参与名单与说明。',
    canCreate ? '<button class="primary" id="activity-create">＋ 新增活动</button>' : '') + `
    <section class="card">
      <div class="panel-sub">
        <div><h2>活动记录</h2><p class="sub">${al.length} 场 · 保存活动会为参与者生成待审核档案条目</p></div>
      </div>
      ${al.length ? `<div class="dc-list">${al.map(a => dcRow({
        attr: 'data-act', id: a.id, title: a.title || '未命名活动',
        desc: a.description || '',
        side: [a.type || '活动', a.date || '', '参与 ' + ((a.participants || []).length) + ' 人'].filter(Boolean).join(' · ')
      })).join('')}</div>` : '<div class="empty">暂无活动<br><span class="sub">学院管理员可在右上角新增。</span></div>'}
    </section>`;

  c.querySelectorAll('[data-act]').forEach(btn => {
    btn.onclick = () => {
      const a = al.find(x => String(x.id) === btn.dataset.act);
      if (!a) return;
      /* 参与名单按数据范围过滤：学院看全部，其他角色只看得到自己范围内的学生 */
      const allParts = Array.isArray(a.participants) ? a.participants : [];
      const shownParts = user.role === '学院管理员' ? allParts : allParts.filter(id => st.some(s => s.id === id));
      const hiddenParts = allParts.length - shownParts.length;
      const parts = shownParts.map(id => user.role === '学生'
        ? `<span class="dtl-chip"><b>${esc(nameOf(id))}</b>${esc(id)}</span>`
        : `<button type="button" class="dtl-chip is-link" data-stu-link="${esc(id)}"><b>${esc(nameOf(id))}</b>${esc(id)}</button>`);
      const partNote = user.role === '学生'
        ? '只显示你本人的参与记录。'
        : hiddenParts > 0
          ? `共 ${allParts.length} 人参与，其中 ${hiddenParts} 人不在你的数据范围内。`
          : '点学生姓名可打开其档案。';
      openDetail({
        title: a.title || '培养活动',
        sub: '培养活动 · ' + (a.type || '活动'),
        html: dtlKV([
          ['活动类别', esc(a.type || '—')],
          ['活动日期', esc(a.date || '—')],
          ['组织班级', esc(a.className || '—')],
          ['参与人数', (a.participants || []).length + ' 人'],
          ['数据状态', '演示数据']
        ]) +
          dtlSec('活动说明', dtlP(a.description)) +
          dtlSec('参与学生', parts.length ? dtlChips(parts) : '<p class="dtl-text is-empty">你的数据范围内没有该活动的参与者</p>', partNote)
      });
      document.querySelectorAll('#dialog-content [data-stu-link]').forEach(btn => {
        btn.onclick = () => {
          document.getElementById('dialog').close();
          arcState.student = btn.dataset.stuLink;
          arcState.tab = 'overview';
          show('students');
        };
      });
    };
  });

  if (canCreate) {
    document.getElementById('activity-create').onclick = () => {
      dialog('新增培养活动', `<form>
      ${field('title', '活动名称')}
      <label>类别<select name="type"><option>学者讲座</option><option>企业实践</option><option>文体活动</option><option>导师指导</option><option>班级荣誉</option></select></label>
      ${field('date', '日期', true, 'date')}
      ${field('className', '班级')}
      ${text('description', '活动说明')}
      <p class="pick-title">参与学生</p>
      ${pickBar('participant', st.length, '按姓名或学号筛选')}
      <div class="compare-pick" data-pick-list="participant">${st.map(s => `<label><input type="checkbox" name="participant" value="${esc(s.id)}">${esc(s.name)} · ${esc(s.id)}</label>`).join('')}</div>
      <p class="sub">保存后为参与者创建待审核记录。</p>
      <button class="primary">保存活动</button></form>`,
        v => {
          const parts = [...document.querySelectorAll('#dialog [name=participant]:checked')].map(x => x.value);
          if (!parts.length) throw Error('请至少选择一名参与学生');
          delete v.pickFilter;
          return doAction('activity-action', { ...v, participants: parts });
        });
      pickTools('participant');
    };
  }
}

/* ---------------- 6. 问卷反馈（按角色区分） ---------------- */
async function renderSurveys(c) {
  const surveys = await get('surveys');
  const qs = Array.isArray(surveys) ? surveys : [];
  const role = user.role;
  const canCreate = role === '学院管理员';
  const canFill = role === '学生' || role === '导师' || role === '班级管理员';
  const canAgg = role !== '学生';

  const sub = {
    学院管理员: '管理员负责创建问卷与查看汇总，不参与填写。',
    导师: '可填写问卷并查看汇总结果；填写内容计入总体统计。',
    班级管理员: '可填写问卷并查看本班可见的汇总结果。',
    学生: '填写并提交；只能看到自己的提交内容，不展示他人答案，再次提交会覆盖本人答案。'
  }[role] || '填写问卷并查看汇总。';

  c.innerHTML = head('问卷反馈', sub,
    canCreate ? '<button class="primary" id="survey-create">＋ 创建问卷</button>' : '') + `
    <section class="card">
      <div class="panel-sub">
        <div><h2>问卷列表</h2><p class="sub">${qs.length} 份 · ${canFill ? '可填写' : '只读'}${canAgg ? ' · 可查看汇总' : ''}</p></div>
      </div>
      ${qs.length ? `<div class="dc-list">${qs.map(q => `
        <div class="dc-row is-static" data-q="${esc(q.id)}">
          <span class="dc-row-main">
            <b>${esc(q.title)}</b>
            <small>${esc(q.question)}</small>
          </span>
          <span class="dc-row-side dc-row-acts">
            ${canAgg ? `<span class="dc-row-tag">${(q.responses || []).length} 份提交</span>` : ''}
            ${canFill ? `<span class="dc-row-tag${q.myAnswered ? ' is-done' : ''}">${q.myAnswered ? '我已提交' : '未提交'}</span>` : ''}
            ${canAgg ? `<button class="button is-mini" data-survey-preview="${esc(q.id)}">预览</button>` : ''}
            ${canFill ? `<button class="button is-mini is-primary" data-survey-answer="${esc(q.id)}">${q.myAnswered ? '修改答案' : '填写'}</button>` : ''}
            ${canAgg ? `<button class="button is-mini" data-survey-result="${esc(q.id)}">汇总</button>` : ''}
          </span>
        </div>`).join('')}</div>` : '<div class="empty">暂无问卷</div>'}
      ${role === '学院管理员' && qs.length ? '<p class="sub acc-tip">管理员账号不参与填写；如需验证填写流程，请用学生或导师账号登录。</p>' : ''}
      ${role === '学生' && qs.length ? '<p class="sub acc-tip">问卷按人记录：再次提交会覆盖你上一次的答案，不会重复计数。</p>' : ''}
    </section>`;

  c.querySelectorAll('[data-survey-preview]').forEach(el => {
    el.onclick = () => {
      const q = qs.find(x => x.id === el.dataset.surveyPreview);
      if (q) surveyPreview(q);
    };
  });

  c.querySelectorAll('[data-survey-answer]').forEach(el => {
    el.onclick = () => {
      const q = qs.find(x => x.id === el.dataset.surveyAnswer);
      if (!q) return;
      surveyAnswer(q);
    };
  });

  c.querySelectorAll('[data-survey-result]').forEach(el => {
    el.onclick = () => {
      const q = qs.find(x => x.id === el.dataset.surveyResult);
      if (q) surveySummary(q);
    };
  });

  if (canCreate) document.getElementById('survey-create').onclick = () => dialog('创建问卷', `<form>
    ${field('title', '标题')}
    ${field('question', '问题')}
    <label>题型<select name="type"><option value="single">单选</option><option value="multiple">多选</option><option value="text">文字回答</option></select></label>
    <label>选项（每行一项，文字题可留空）<textarea name="options"></textarea></label>
    <button class="primary">保存</button></form>`,
    v => {
      const opts = String(v.options || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
      if (v.type !== 'text' && opts.length < 2) throw Error('选择题至少需要填写 2 个选项（每行一个）');
      return doAction('survey-action', { ...v, action: 'create', options: opts });
    });
}

const DT_Q_TYPE = { single: '单选', multiple: '多选', text: '文字回答' };

function surveyPreview(q) {
  const opts = Array.isArray(q.options) ? q.options : [];
  const type = q.type || 'single';
  openDetail({
    title: q.title,
    sub: '问卷预览 · 只读，不产生提交',
    html: dtlKV([
      ['题型', esc(DT_Q_TYPE[type] || type)],
      ['已提交', ((q.responses || []).length) + ' 份'],
      ['填写对象', '学生 / 导师 / 班级管理员']
    ]) +
      dtlSec('题目', dtlP(q.question)) +
      (type === 'text' ? '' : dtlSec('选项', `<ol class="dtl-list is-num">${opts.map(o => `<li><b>${esc(o)}</b></li>`).join('')}</ol>`))
  });
}

function surveyAnswer(q) {
  const type = q.type || 'single';
  const opts = Array.isArray(q.options) ? q.options : [];
  dialog(q.title, `<form>
    <p class="dtl-q">${esc(q.question)}</p>
    ${type === 'text'
      ? text('answer', '回答')
      : opts.map((x, i) => `<label class="answer-option"><input type="${type === 'single' ? 'radio' : 'checkbox'}" name="answer" value="${i}">${esc(x)}</label>`).join('')}
    <button class="primary">提交</button></form>`,
    v => {
      const form = document.querySelector('#dialog form');
      const chosen = [...form.querySelectorAll('[name=answer]:checked')].map(x => Number(x.value));
      if (type === 'text') {
        const txt = String(form.elements.answer.value || '').trim();
        if (!txt) throw Error('请填写回答后再提交');
        return doAction('survey-action', { action: 'answer', id: q.id, answer: txt });
      }
      if (!chosen.length) throw Error(type === 'multiple' ? '请至少选择一项后再提交' : '请选择一项后再提交');
      return doAction('survey-action', { action: 'answer', id: q.id, answer: type === 'multiple' ? chosen : chosen[0] });
    });
}

function surveySummary(q) {
  const answers = Array.isArray(q.responses) ? q.responses : [];
  const type = q.type || 'single';
  const opts = Array.isArray(q.options) ? q.options : [];
  const total = answers.length || 0;
  if (!total) {
    openDetail({
      title: '问卷汇总 · ' + q.title,
      sub: '暂无提交',
      html: dtlSec('题目', dtlP(q.question)) + `<div class="dtl-text is-empty">还没有人提交这份问卷。</div>`
    });
    return;
  }
  let body = '';
  if (type === 'text') {
    body = `<ul class="dtl-answers">${answers.map(a => `<li>${esc(String(a))}</li>`).join('')}</ul>`;
  } else {
    const rows = opts.map((o, i) => {
      const n = answers.filter(a => Array.isArray(a) ? a.includes(i) : a === i).length;
      const pct = total ? Math.round((n / total) * 100) : 0;
      return `<div class="dtl-opt">
        <span class="dtl-opt-label">${esc(o)}</span>
        <span class="dtl-opt-bar"><i data-w="${Math.min(100, pct)}"></i></span>
        <b>${n} 份 · ${pct}%</b>
      </div>`;
    }).join('');
    body = `<div class="dtl-opts">${rows}</div>`;
  }
  openDetail({
    title: '问卷汇总 · ' + q.title,
    sub: `${DT_Q_TYPE[type] || type} · ${total} 份提交`,
    html: dtlSec('题目', dtlP(q.question)) + dtlSec('结果分布', body)
  });
  /* 条形宽度用脚本写入，避免内联 style 被 CSP 拦截 */
  requestAnimationFrame(() => {
    document.querySelectorAll('#dialog-content .dtl-opt-bar i').forEach(el => {
      el.style.width = (el.dataset.w || 0) + '%';
    });
  });
}

/* ---------------- 8. 操作记录（关键词搜索 / 分类筛选 / 分页） ---------------- */
const AUD = { q: '', type: '', page: 0, size: 10 };
const AUD_SIZES = [10, 20, 50, 100];

async function renderAuditPage(c) {
  let stats = {};
  try { stats = await api('audit-stats'); } catch (e) { stats = {}; }
  const byType = (stats && stats.byType) || {};
  const types = Object.keys(byType).sort((a, b) => byType[b] - byType[a]);

  /* 搜索、筛选、分页都在服务端完成，切换条件不会只作用于本页 */
  const qs = new URLSearchParams({ limit: String(AUD.size), offset: String(AUD.page * AUD.size) });
  if (AUD.q) qs.set('q', AUD.q);
  if (AUD.type) qs.set('type', AUD.type);

  let data;
  try { data = await api('audit?' + qs.toString()); }
  catch (err) { c.innerHTML = `<div class="card error">${esc(err.message)}</div>`; return; }
  const rows = Array.isArray(data) ? data : (data.rows || []);
  const total = Array.isArray(data) ? rows.length : (Number(data.total) || 0);
  const pages = Math.max(1, Math.ceil(total / AUD.size));
  if (AUD.page > pages - 1) { AUD.page = pages - 1; return renderAuditPage(c); }

  const typeOf = s => (String(s || '').split(/\s+/)[0] || '').replace(/[:：]+$/, '') || '其他';
  const box = (label, value) => `<div class="stat-box"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
  const users = Object.entries((stats && stats.byUser) || {}).sort((a, b) => b[1].count - a[1].count).slice(0, 5);

  const statCard = `<section class="card"><h2>操作统计</h2>
      <div class="stats-grid">
        ${box('总操作数', total)}
        ${box('24小时', stats.recent24h == null ? '—' : stats.recent24h)}
        ${box('操作类型', types.length || '—')}
        ${box('活跃用户', users.length || '—')}
      </div>
      ${types.length ? `<h3>操作分类</h3><div class="type-list">${types.slice(0, 8).map(k => `<div class="type-item"><span>${esc(k)}</span><b>${byType[k]}</b></div>`).join('')}</div>` : ''}
      ${users.length ? `<h3>用户活跃度</h3><div class="user-list">${users.map(([who, v]) => `<div class="user-item"><span>${esc(who)}</span><b>${v.count}</b><small>${esc((v.actions || []).join('、'))}</small></div>`).join('')}</div>` : ''}
    </section>`;

  const filterNote = AUD.q || AUD.type ? `筛选后 <b>${total}</b> 条` : `最近 <b>${total}</b> 条`;
  const logCard = `<section class="card">
      <div class="panel-sub"><div><h2>操作日志</h2><p class="sub">${filterNote} · 第 ${AUD.page + 1} / ${pages} 页</p></div></div>
      <div class="aud-tools">
        <label class="aud-field is-grow">关键词<input id="aud-q" type="search" value="${esc(AUD.q)}" placeholder="账号或操作，例如 admin / 审核" autocomplete="off"></label>
        <label class="aud-field">操作分类<select id="aud-type"><option value="">全部分类</option>${types.map(t => `<option value="${esc(t)}"${t === AUD.type ? ' selected' : ''}>${esc(t)}（${byType[t]}）</option>`).join('')}</select></label>
        <label class="aud-field">每页<select id="aud-size">${AUD_SIZES.map(n => `<option value="${n}"${n === AUD.size ? ' selected' : ''}>${n} 条</option>`).join('')}</select></label>
        <button type="button" class="button is-mini is-ghost" id="aud-reset">重置</button>
      </div>
      <div class="table-wrap"><table class="audit-table">
        <thead><tr><th>时间</th><th>账号</th><th>操作</th></tr></thead>
        <tbody>${rows.length ? rows.map(x => `<tr><td>${esc(accTime(x.time))}</td><td>${esc(x.actor)}</td><td><span class="audit-act">${esc(x.action)}</span></td></tr>`).join('')
        : `<tr><td colspan="3" class="aud-empty">${AUD.q || AUD.type ? '没有匹配的操作记录，可换个关键词或点「重置」' : '暂无操作记录'}</td></tr>`}</tbody>
      </table></div>
      <div class="aud-pager">
        <span class="aud-pager-info">共 <b>${total}</b> 条 · 每页 ${AUD.size} 条 · 第 <b>${AUD.page + 1}</b> / ${pages} 页</span>
        <button type="button" class="button is-mini" id="aud-first"${AUD.page === 0 ? ' disabled' : ''}>首页</button>
        <button type="button" class="button is-mini" id="aud-prev"${AUD.page === 0 ? ' disabled' : ''}>‹ 上一页</button>
        <button type="button" class="button is-mini" id="aud-next"${AUD.page >= pages - 1 ? ' disabled' : ''}>下一页 ›</button>
        <button type="button" class="button is-mini" id="aud-last"${AUD.page >= pages - 1 ? ' disabled' : ''}>末页</button>
      </div>
    </section>`;

  c.innerHTML = head('操作记录', '按时间倒序展示演示操作，可搜索账号或操作关键词、按分类筛选；不记录密码和问答内容。') +
    `<div class="grid">${statCard}${logCard}</div>`;

  const go = async focusSel => {
    await renderAuditPage(c);
    if (!focusSel) return;
    const el = c.querySelector(focusSel);
    if (el) {
      el.focus();
      if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length);
    }
  };

  const qEl = c.querySelector('#aud-q');
  const typeEl = c.querySelector('#aud-type');
  const sizeEl = c.querySelector('#aud-size');
  const resetEl = c.querySelector('#aud-reset');
  let timer = null;

  qEl.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { AUD.q = qEl.value.trim(); AUD.page = 0; go('#aud-q'); }, 320);
  };
  qEl.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); AUD.q = qEl.value.trim(); AUD.page = 0; go('#aud-q'); }
    if (e.key === 'Escape') { qEl.value = ''; clearTimeout(timer); AUD.q = ''; AUD.page = 0; go('#aud-q'); }
  };
  typeEl.onchange = () => { AUD.type = typeEl.value; AUD.page = 0; go(null); };
  sizeEl.onchange = () => { AUD.size = Number(sizeEl.value) || 20; AUD.page = 0; go(null); };
  resetEl.onclick = () => { AUD.q = ''; AUD.type = ''; AUD.page = 0; go('#aud-q'); };

  const jump = n => { AUD.page = Math.max(0, Math.min(pages - 1, n)); go(null); };
  ['first', 'prev', 'next', 'last'].forEach(k => {
    const b = c.querySelector('#aud-' + k);
    if (b) b.onclick = () => jump({ first: 0, prev: AUD.page - 1, next: AUD.page + 1, last: pages - 1 }[k]);
  });
}
