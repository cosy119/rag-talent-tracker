// talent-selection.js
// 拔尖人才选拔：标准管理 → 执行选拔 → 人才名单
// 视图层统一使用设计系统类名（无内联样式、无 emoji），避免被 CSP 拦截。

(function () {
  'use strict';

  const TYPE_NAME = { innovation: '创新型', academic: '学术型', leadership: '领导力型', balanced: '综合型' };
  const DIMS = ['创新意识', '学术能力', '实践能力', '领导力', '综合素质'];
  const DIM_INPUT = { 创新意识: 'req-innovation', 学术能力: 'req-academic', 实践能力: 'req-practice', 领导力: 'req-leadership', 综合素质: 'req-comprehensive' };
  const DIM_DEFAULT = { 创新意识: 80, 学术能力: 75, 实践能力: 75, 领导力: 70, 综合素质: 75 };

  const state = { tab: 'standards', standards: [], term: '2026-2027-1' };

  window.showTalentSelectionPage = showTalentSelectionPage;

  async function showTalentSelectionPage() {
    const c = document.getElementById('content');
    if (!c) return;

    c.innerHTML = head('人才选拔', '按五维评分标准自动筛选候选学生；确认后生成名单，供培养跟踪使用。') + `
      <div class="seg" id="ts-seg">
        <button data-tab="standards" class="is-on">选拔标准</button>
        <button data-tab="selection">执行选拔</button>
        <button data-tab="results">人才名单</button>
      </div>
      <div class="ts-pane" id="ts-pane-standards">
        <section class="card">
          <div class="panel-sub">
            <div><h2>选拔标准</h2><p class="sub">每个标准设定五维最低分，系统据此筛选候选人。</p></div>
            <button class="button is-primary" id="ts-add">＋ 新增标准</button>
          </div>
          <div id="ts-form-box"></div>
          <div id="ts-standards"></div>
        </section>
      </div>
      <div class="ts-pane" id="ts-pane-selection" hidden>
        <section class="card">
          <div class="panel-sub"><div><h2>执行选拔</h2><p class="sub">选择标准与学期，预览候选人后再确认。</p></div></div>
          <div class="ts-controls">
            <label>选拔标准<select id="ts-standard"></select></label>
            <label>学期<input id="ts-term" value="${escHtml(state.term)}" placeholder="2026-2027-1"></label>
            <button class="button" id="ts-preview">预览候选人</button>
          </div>
          <div id="ts-preview-box"></div>
        </section>
      </div>
      <div class="ts-pane" id="ts-pane-results" hidden>
        <section class="card">
          <div class="panel-sub"><div><h2>人才名单</h2><p class="sub">历次确认的选拔结果。</p></div></div>
          <div id="ts-results"></div>
        </section>
      </div>`;

    document.querySelectorAll('#ts-seg button').forEach(b => {
      b.onclick = () => {
        state.tab = b.dataset.tab;
        document.querySelectorAll('#ts-seg button').forEach(x => x.classList.toggle('is-on', x === b));
        document.querySelectorAll('.ts-pane').forEach(p => { p.hidden = p.id !== 'ts-pane-' + state.tab; });
      };
    });

    try {
      const s = await api('settings');
      if (s && s.currentTerm) {
        state.term = s.currentTerm;
        const t = document.getElementById('ts-term');
        if (t) t.value = s.currentTerm;
      }
    } catch (e) { /* 用默认学期 */ }

    document.getElementById('ts-add').onclick = toggleForm;
    document.getElementById('ts-preview').onclick = previewCandidates;

    await loadStandards();
    await loadResults();
  }

  /* ---------- 标准表单 ---------- */
  function toggleForm(force) {
    const box = document.getElementById('ts-form-box');
    if (!box) return;
    const open = force !== undefined ? force : !box.innerHTML;
    if (!open) { box.innerHTML = ''; return; }
    box.innerHTML = `<form class="ts-form" id="ts-form">
      <div class="arc-form-grid">
        <label>标准名称<input name="name" required placeholder="如：创新型拔尖人才"></label>
        <label>人才类型<select name="type" required>
          <option value="">请选择</option>
          <option value="innovation">创新型（竞赛、项目、发明）</option>
          <option value="academic">学术型（成绩、论文、科研）</option>
          <option value="leadership">领导力型（荣誉、管理、影响）</option>
          <option value="balanced">综合型（全面发展）</option>
        </select></label>
      </div>
      <p class="ts-form-label">五维最低分</p>
      <div class="ts-req-grid">
        ${DIMS.map(d => `<label>${d}<input type="number" min="0" max="100" id="${DIM_INPUT[d]}" value="${DIM_DEFAULT[d]}"></label>`).join('')}
      </div>
      <label>说明（可选）<textarea name="description" rows="2" placeholder="该标准的背景与适用对象"></textarea></label>
      <div class="ts-form-acts">
        <button type="submit" class="primary">保存标准</button>
        <button type="button" class="button" id="ts-cancel">取消</button>
      </div>
    </form>`;
    document.getElementById('ts-cancel').onclick = () => toggleForm(false);
    document.getElementById('ts-form').onsubmit = saveStandard;
  }

  async function saveStandard(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if (!v.name || !v.type) return notify('请填写标准名称和人才类型');
    const minScores = {};
    DIMS.forEach(d => { minScores[d] = Number(document.getElementById(DIM_INPUT[d]).value || DIM_DEFAULT[d]); });
    try {
      await api('talent-standards', {
        method: 'POST',
        body: JSON.stringify({ name: v.name, type: v.type, description: v.description || '', criteria: { minScores } })
      });
      notify('标准已保存');
      toggleForm(false);
      await loadStandards();
    } catch (err) { notify(err.message); }
  }

  /* 示例标准：阈值取中等，保证演示时有候选人 */
  async function seedStandard() {
    const minScores = { 创新意识: 60, 学术能力: 60, 实践能力: 55, 领导力: 55, 综合素质: 60 };
    try {
      await api('talent-standards', {
        method: 'POST',
        body: JSON.stringify({
          name: '创新型拔尖人才（示例）',
          type: 'innovation',
          description: '五维中等阈值示例标准，可在「新增标准」中自行调整。',
          criteria: { minScores }
        })
      });
      notify('示例标准已创建');
      await loadStandards();
    } catch (err) { notify(err.message); }
  }

  /* ---------- 标准列表 ---------- */
  async function loadStandards() {
    const box = document.getElementById('ts-standards');
    if (!box) return;
    try {
      const data = await api('talent-standards');
      state.standards = data.standards || [];
    } catch (e) { state.standards = []; }

    if (!state.standards.length) {
      box.innerHTML = `<div class="empty">还没有选拔标准。<br><span class="sub">可以点右上角「新增标准」，或先创建一条示例标准。</span>
        <div class="ts-empty-acts"><button class="button is-mini" id="ts-seed">生成示例标准</button></div></div>`;
      const seed = document.getElementById('ts-seed');
      if (seed) seed.onclick = seedStandard;
      refreshStandardSelect();
      return;
    }
    box.innerHTML = state.standards.map(std => {
      const mins = (std.criteria && std.criteria.minScores) || {};
      return `<div class="list">
        <div>
          <b>${escHtml(std.name)}<span class="tag">${TYPE_NAME[std.type] || escHtml(std.type)}</span></b>
          <small>${DIMS.map(d => d + ' ≥ ' + (mins[d] == null ? '—' : mins[d])).join(' · ')}</small>
          ${std.description ? `<small>${escHtml(std.description)}</small>` : ''}
        </div>
        <div><button class="button is-mini" data-use="${escHtml(std.id)}">用此标准选拔</button></div>
      </div>`;
    }).join('');
    box.querySelectorAll('[data-use]').forEach(b => {
      b.onclick = () => {
        const sel = document.getElementById('ts-standard');
        if (sel) sel.value = b.dataset.use;
        document.querySelector('#ts-seg button[data-tab="selection"]').click();
        previewCandidates();
      };
    });
    refreshStandardSelect();
  }

  function refreshStandardSelect() {
    const sel = document.getElementById('ts-standard');
    if (!sel) return;
    sel.innerHTML = state.standards.length
      ? state.standards.map(s => `<option value="${escHtml(s.id)}">${escHtml(s.name)}</option>`).join('')
      : '<option value="">暂无标准</option>';
  }

  /* ---------- 候选预览 ---------- */
  async function previewCandidates() {
    const box = document.getElementById('ts-preview-box');
    const standardId = document.getElementById('ts-standard').value;
    const term = (document.getElementById('ts-term').value || '').trim();
    if (!standardId) return notify('请先创建并选择选拔标准');
    if (!term) return notify('请填写学期');
    box.innerHTML = '<p class="sub">正在筛选…</p>';
    try {
      const r = await api('talent-select', {
        method: 'POST',
        body: JSON.stringify({ standardId, term, action: 'preview' })
      });
      const list = r.candidates || [];
      state.term = term;
      if (!list.length) {
        box.innerHTML = `<div class="empty">没有学生达到该标准的全部分数要求。<br><span class="sub">可下调某项最低分，或先在「档案审核」通过的记录中补充评分。</span></div>`;
        return;
      }
      box.innerHTML = `
        <p class="sub ts-preview-note">符合条件 <b>${list.length}</b> 人，按综合总分排序。</p>
        <div class="table-wrap"><table>
          <thead><tr><th>学号</th><th>姓名</th><th class="num">总分</th>${DIMS.map(d => `<th class="num">${d}</th>`).join('')}</tr></thead>
          <tbody>${list.map(c2 => `<tr>
            <td>${escHtml(c2.id)}</td>
            <td><b>${escHtml(c2.name || '')}</b></td>
            <td class="num"><b>${Number(c2.overallScore || 0).toFixed(1)}</b></td>
            ${DIMS.map(d => `<td class="num">${c2.scores && c2.scores[d] != null ? c2.scores[d] : '—'}</td>`).join('')}
          </tr>`).join('')}</tbody>
        </table></div>
        <div class="ts-form-acts">
          <button class="primary" id="ts-confirm">确认此次选拔（${list.length} 人）</button>
        </div>`;
      document.getElementById('ts-confirm').onclick = confirmSelection;
    } catch (err) {
      box.innerHTML = `<div class="empty">${escHtml(err.message)}</div>`;
    }
  }

  async function confirmSelection() {
    const standardId = document.getElementById('ts-standard').value;
    const term = (document.getElementById('ts-term').value || state.term).trim();
    if (!standardId || !term) return notify('请选择标准并填写学期');
    if (!confirm('确认此次选拔？符合条件的学生将写入人才名单。')) return;
    try {
      const r = await api('talent-select', {
        method: 'POST',
        body: JSON.stringify({ standardId, term, action: 'confirm' })
      });
      notify(`已确认 ${(r.candidates || []).length} 名学生入选`);
      await loadResults();
      document.querySelector('#ts-seg button[data-tab="results"]').click();
    } catch (err) { notify(err.message); }
  }

  /* ---------- 名单 ---------- */
  async function loadResults() {
    const box = document.getElementById('ts-results');
    if (!box) return;
    let list = [];
    try {
      const data = await api('talent-selections');
      list = data.selections || [];
    } catch (e) { list = []; }

    if (!list.length) {
      box.innerHTML = `<div class="empty">还没有确认的选拔结果。<br><span class="sub">到「执行选拔」选择标准并确认后，名单会出现在这里。</span></div>`;
      return;
    }
    box.innerHTML = list.map(sel => `
      <div class="ts-result">
        <div class="ts-result-head">
          <b>${escHtml(sel.name || '选拔记录')}</b>
          <small>${escHtml(sel.term || '')} · ${(sel.students || []).length} 人 · ${sel.created ? new Date(sel.created).toLocaleDateString() : ''}</small>
        </div>
        <div class="ts-result-list">
          ${(sel.students || []).slice(0, 12).map(s => `<span class="ts-chip">${escHtml(s.id)} ${escHtml(s.name || '')} · ${Number(s.score || 0).toFixed(1)}<em>${TYPE_NAME[s.type] || ''}</em></span>`).join('') || '<span class="sub">无学生记录</span>'}
          ${(sel.students || []).length > 12 ? `<span class="ts-chip is-more">另有 ${(sel.students || []).length - 12} 人</span>` : ''}
        </div>
        <div class="ts-result-foot">
          <span class="sub">名单按总分排序，明细见详情</span>
          <button class="button is-mini" data-sel-detail="${escHtml(sel.id)}">查看详情</button>
        </div>
      </div>`).join('');
    box.querySelectorAll('[data-sel-detail]').forEach(b => {
      b.onclick = () => {
        const sel = list.find(x => String(x.id) === b.dataset.selDetail);
        if (sel) openSelectionDetail(sel);
      };
    });
  }

  /* 名单详情：批次信息 + 标准门槛 + 每人得分 */
  function openSelectionDetail(sel) {
    const students = Array.isArray(sel.students) ? sel.students : [];
    const std = state.standards.find(x => String(x.id) === String(sel.standard_id));
    const mins = (std && std.criteria && std.criteria.minScores) || sel.criteria || null;
    const hasDims = students.some(s => s.scores && Object.keys(s.scores).length);
    const rows = students.map((s, i) => `<tr>
      <td class="num">${i + 1}</td>
      <td>${escHtml(s.id)}</td>
      <td><b>${escHtml(s.name || '')}</b></td>
      <td class="num"><b>${Number(s.score || 0).toFixed(1)}</b></td>
      ${DIMS.map(d => `<td class="num">${s.scores && s.scores[d] != null ? s.scores[d] : '—'}</td>`).join('')}
      <td>${TYPE_NAME[s.type] || escHtml(s.type || '—')}</td>
    </tr>`).join('');

    const kv = [
      ['所属学期', escHtml(sel.term || '—')],
      ['确认时间', sel.created ? new Date(sel.created).toLocaleString() : '—'],
      ['入选人数', students.length + ' 人'],
      ['选拔标准', escHtml(std ? std.name : (sel.standardName || '标准已删除'))],
      ['标准类型', TYPE_NAME[sel.type || (std && std.type)] || '—']
    ];

    openDetail({
      title: sel.name || '选拔结果',
      sub: escHtml('人才名单 · ' + (sel.term || '')),
      html: dtlKV(kv) +
        (mins ? `<section class="dtl-sec"><h3>入选门槛</h3>${dtlChips(DIMS.map(d => `<span class="dtl-chip"><b>${escHtml(d)}</b>≥ ${mins[d] == null ? '—' : mins[d]}</span>`))}</section>` : '') +
        `<section class="dtl-sec"><h3>入选名单</h3>
          <div class="dtl-table"><table>
            <thead><tr><th class="num">#</th><th>学号</th><th>姓名</th><th class="num">总分</th>${DIMS.map(d => `<th class="num">${escHtml(d)}</th>`).join('')}<th>类型</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          ${hasDims ? '' : '<p class="sub">该批次为早期记录，未保存分维度得分；重新执行一次选拔即可留下完整五维明细。</p>'}
        </section>`
    });
  }

  function escHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
})();
