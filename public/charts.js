'use strict';
/* ============================================================
   知行人才培养 · 图表与工作台
   1) 图标系统  2) 雷达图 / 柱状图 / 环形图 / 迷你图
   3) 工作台总览  4) 记录审核表  5) 学生档案与选拔对比的展示层
   ============================================================ */

/* ---------- 配色：单一蓝色阶，避免一屏出现五种色相 ---------- */
const QT_C = ['#0f3f7d', '#2f74c0', '#7aa9da', '#164a93', '#8fb6dd'];
const QT_DASH = ['', '7 4', '2 3.5', '10 4 2 4', '1 4'];

/* ---------- 图标 ---------- */
const QT_ICONS = {
  dashboard: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  students: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.8" cy="10.4" r="2.1"/><path d="M5.6 16.4c.5-1.6 1.7-2.5 3.2-2.5s2.7.9 3.2 2.5"/><path d="M15 9.6h3.4M15 13.2h3.4"/>',
  selection: '<path d="M12 3.5 4 7.2v4.4c0 4.4 3.3 7.6 8 9 4.7-1.4 8-4.6 8-9V7.2z"/><path d="m8.6 12.1 2.3 2.3 4.5-4.6"/>',
  records: '<path d="M9 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H15"/><rect x="9" y="2.5" width="6" height="4" rx="1.4"/><path d="m9 13.4 2 2 4-4.2"/>',
  plans: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>',
  guidance: '<path d="M20.5 12.6c0 3.9-3.8 7-8.5 7a10 10 0 0 1-2.6-.34L4.6 21l1.2-3.6A6.6 6.6 0 0 1 3.5 12.6c0-3.9 3.8-7 8.5-7s8.5 3.1 8.5 7z"/><path d="M8.6 11.9h6.8M8.6 14.9h4"/>',
  activities: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8.2 14.2h2M13.8 14.2h2M8.2 17.4h2"/>',
  survey: '<path d="M4.5 5.5A1.5 1.5 0 0 1 6 4h9.5L19.5 8v10.5A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M15 4v4h4.5"/><path d="M8 12.5h7M8 16h4.5"/>',
  knowledge: '<path d="M12 3.2 13.9 8l4.9.4-3.7 3.2 1.1 4.8-4.2-2.6-4.2 2.6 1.1-4.8L4.2 8.4 9.1 8z"/><path d="M6.4 18.6 5 20.8M17.6 18.6 19 20.8"/>',
  data: '<ellipse cx="12" cy="6.2" rx="7.5" ry="3.2"/><path d="M4.5 6.2v5.6c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2V6.2"/><path d="M4.5 11.8v5.8c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2v-5.8"/>',
  audit: '<path d="M3.6 12a8.4 8.4 0 1 0 2.6-6.1"/><path d="M3.4 4.6v3.9h3.9"/><path d="M12 8.2V12l2.8 1.8"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.2 4.2"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  check: '<path d="m4.8 12.6 4.6 4.6L19.2 7.4"/>',
  close: '<path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8"/>',
  chart: '<path d="M4 20V9.5M10 20V4.5M16 20v-7.6M4 20h16"/>',
  user: '<circle cx="12" cy="8.6" r="3.6"/><path d="M5 20.4c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.8"/>',
  file: '<path d="M6 3.5h7.5L19 9v11.5H6z"/><path d="M13.5 3.5V9H19"/>',
  upload: '<path d="M12 16.5V4.5M7.4 9.1 12 4.5l4.6 4.6"/><path d="M4.5 15.5v3A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
  download: '<path d="M12 4.5v12M7.4 12.4 12 17l4.6-4.6"/><path d="M4.5 18.5v1A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-1"/>',
  arrow: '<path d="M5.5 12h13M13 6.5l5.5 5.5L13 17.5"/>',
  book: '<path d="M4.5 5.2A1.7 1.7 0 0 1 6.2 3.5H19v17H6.2a1.7 1.7 0 0 0-1.7 1.7z"/><path d="M4.5 17.2h14.5"/>',
  empty: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 13.6h7M9.4 9.6h.01M14.6 9.6h.01"/>',
  archive: '<path d="M4 7.4A1.9 1.9 0 0 1 5.9 5.5h3.3l1.6 2.1h7.3A1.9 1.9 0 0 1 20 9.5v8.1a1.9 1.9 0 0 1-1.9 1.9H5.9A1.9 1.9 0 0 1 4 17.6z"/><path d="M4 11.4h16"/>',
  cert: '<rect x="3.6" y="4.4" width="16.8" height="12.2" rx="1.9"/><path d="M7 8.6h6M7 12h4"/><path d="M15.4 13.6v4.4M17.6 15.1l-2.2 1.6-2.2-1.6"/>',
  timetable: '<rect x="3.4" y="4.6" width="17.2" height="15.8" rx="2.1"/><path d="M3.4 9.2h17.2M9.1 9.2v11.2M15 9.2v11.2M3.4 14.8h17.2"/>',
  grade: '<path d="M13.4 3.4H6.6A1.6 1.6 0 0 0 5 5v14a1.6 1.6 0 0 0 1.6 1.6h10.8A1.6 1.6 0 0 0 19 19V9z"/><path d="M13.2 3.5V9H19"/><path d="m8.6 15.6 2 2 4-4.4"/>',
  dorm: '<path d="M3.4 18.6v-8.9M20.6 18.6v-8.9"/><path d="M3.4 13.4h17.2v5.2H3.4z"/><path d="M5.8 13.4V10a1.9 1.9 0 0 1 1.9-1.9h2.6A1.9 1.9 0 0 1 12 10v3.4"/><circle cx="8.9" cy="11.6" r="1.2"/>',
  honor: '<circle cx="12" cy="9.2" r="5.4"/><path d="m8.6 13.5-1.4 7 4.8-2.6 4.8 2.6-1.4-7"/><path d="m10.2 9.2 1.3 1.3 2.4-2.6"/>'
};
function qtIcon(name, size = 16) {
  const p = QT_ICONS[name] || QT_ICONS.empty;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${p}</svg>`;
}

/* ---------- 浮标 ---------- */
let qtTipEl = null;
function qtTipBox() {
  if (!qtTipEl) {
    qtTipEl = document.createElement('div');
    qtTipEl.className = 'viz-tip';
    qtTipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(qtTipEl);
  }
  return qtTipEl;
}
function qtTipShow(x, y, html) {
  const t = qtTipBox();
  t.innerHTML = html;
  t.classList.add('on');
  const w = t.offsetWidth, h = t.offsetHeight;
  const left = Math.min(x + 14, innerWidth - w - 12);
  const top = Math.max(10, y - h - 12);
  t.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
}
function qtTipHide() { if (qtTipEl) qtTipEl.classList.remove('on'); }

/* 严格 CSP（style-src 'self'）下不能写行内 style 属性，
   数据驱动的宽度与颜色统一在这里用 CSSOM 赋值。 */
function qtPaint(root) {
  if (!root) return;
  root.querySelectorAll('[data-w]').forEach(el => { el.style.width = el.dataset.w + '%'; });
  root.querySelectorAll('[data-bg]').forEach(el => { el.style.background = el.dataset.bg; });
  root.querySelectorAll('[data-fg]').forEach(el => { el.style.color = el.dataset.fg; });
}

/* ============================================================
   雷达图 v2
   五边网格 + 纵向渐变面积 + 衬线刻度 + 右侧维度明细
   ============================================================ */
let qtSeq = 0;
const QT_DIM = ['#1d5fb8', '#3f7cc0', '#5f95cd', '#8fb2da', '#2a5b96'];

/* 维度明细：数值 + 细条，同时承担「缺失」的表达 */
function qtDimList(values) {
  return `<div class="dim-list">${legacyDimensions.map((d, i) => {
    const v = values[i];
    const miss = v === null || v === undefined;
    const c = QT_DIM[i % QT_DIM.length];
    return `<div class="dim-row${miss ? ' is-missing' : ''}">
      <span class="dm-name"><i data-bg="${c}"></i>${esc(d)}</span>
      <span class="dm-val">${miss ? '缺失' : Number(v).toFixed(1)}</span>
      <span class="dm-track"><i data-w="${miss ? 0 : Math.max(2, Math.min(100, Number(v))).toFixed(1)}" data-bg="linear-gradient(90deg,${c}a8,${c})"></i></span>
    </div>`;
  }).join('')}</div>`;
}

function qtRadar(rows, opts = {}) {
  const ns = 'rz' + (++qtSeq);
  /* 窄屏用紧凑几何，避免 SVG 缩放后标签过小 */
  const narrow = opts.compact ?? (typeof innerWidth === 'number' && innerWidth <= 860);
  const W = narrow ? 380 : 540, H = narrow ? 362 : 456;
  const cx = narrow ? 190 : 270, cy = narrow ? 178 : 224;
  const R = narrow ? 112 : 168, LR = R + (narrow ? 22 : 24);
  const dims = legacyDimensions;
  const n = dims.length;
  const ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  const pt = (i, v, rr = R) => [cx + rr * v / 100 * Math.cos(ang(i)), cy + rr * v / 100 * Math.sin(ang(i))];
  const f2 = x => Math.round(x * 100) / 100;
  const poly = v => dims.map((_, i) => { const p = pt(i, v); return f2(p[0]) + ',' + f2(p[1]); }).join(' ');

  const complete = rows.filter(r => r.values.every(v => v !== null && v !== undefined));
  const single = complete.length === 1 && rows.length === 1;
  const showList = opts.list !== false && single;

  /* 网格：由外向内交替纸色，发丝描边；刻度只标在纵向主轴上 */
  let grid = '';
  [100, 75, 50, 25].forEach((v, idx) => {
    grid += `<polygon class="rz-band${idx % 2 ? ' rz-band-alt' : ''}" points="${poly(v)}"/>`;
  });
  dims.forEach((_, i) => {
    const p = pt(i, 100);
    grid += `<line class="rz-spoke" x1="${cx}" y1="${cy}" x2="${f2(p[0])}" y2="${f2(p[1])}"/>`;
  });
  grid += `<circle class="rz-hub" cx="${cx}" cy="${cy}" r="1.8"/>`;
  const ticks = [25, 50, 75, 100].map(v =>
    `<text class="rz-tick" x="${cx - 8}" y="${f2(cy - R * v / 100 + 3)}" text-anchor="end">${v}</text>`).join('');

  let defs = '', bodies = '';
  complete.forEach((row, i) => {
    const c = QT_C[i % QT_C.length];
    /* 多个学生重叠时把面积压淡，避免几层蓝糊成一块；单条曲线才用较实的面积 */
    const a1 = complete.length > 1 ? .10 : .26, a2 = complete.length > 1 ? .05 : .12;
    defs += `<linearGradient id="${ns}g${i}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${c}" stop-opacity="${a1}"/>
      <stop offset="46%" stop-color="${c}" stop-opacity="${a2}"/>
      <stop offset="100%" stop-color="${c}" stop-opacity=".03"/></linearGradient>`;
    const pts = row.values.map((v, k) => { const p = pt(k, v); return f2(p[0]) + ',' + f2(p[1]); }).join(' ');
    let dots = '';
    row.values.forEach((v, k) => {
      const p = pt(k, v);
      const tip = `<b>${esc(row.name)}</b> · ${esc(dims[k])} ${Number(v).toFixed(1)} 分`;
      dots += `<circle class="rz-dot-halo" cx="${f2(p[0])}" cy="${f2(p[1])}" r="7.4" fill="${c}"/>
        <circle class="rz-dot" data-series="${i}" cx="${f2(p[0])}" cy="${f2(p[1])}" r="3.7"
          stroke="${c}" data-tip="${esc(tip)}"/>`;
    });
    const dash = complete.length > 1 ? ` stroke-dasharray="${QT_DASH[i % QT_DASH.length] || 'none'}"` : '';
    bodies += `<g data-series="${i}">
      <polygon class="rz-area" points="${pts}" fill="url(#${ns}g${i})"/>
      <polyline class="rz-line" points="${pts}" stroke="${c}"${dash}/>
      ${dots}
    </g>`;
  });

  const axLabels = dims.map((d, i) => {
    const a = ang(i), s = Math.sin(a), co = Math.cos(a);
    const lx = cx + LR * co, ly = cy + LR * s;
    const anchor = Math.abs(co) < .25 ? 'middle' : co > 0 ? 'start' : 'end';
    const v = single ? complete[0].values[i] : null;
    const weak = single && (v === null || v === undefined);
    const ty = s < -.5 ? ly - 4 : s > .5 ? ly + 9 : ly + 3;
    let out = `<text class="rz-label${weak ? ' is-weak' : ''}" x="${f2(lx)}" y="${f2(ty)}" text-anchor="${anchor}">${esc(d)}</text>`;
    if (single) {
      const vy = ty + 13;
      out += `<text class="rz-value" x="${f2(lx)}" y="${f2(vy)}" text-anchor="${anchor}">${weak ? '—' : Number(v).toFixed(1)}</text>`;
    }
    return out;
  }).join('');

  const summary = rows.map(r => `${r.name}：${r.values.map((v, i) => dims[i] + (v === null ? '缺失' : Number(v).toFixed(1) + '分')).join('，')}`).join('；');

  return `<div class="radar-block${showList ? '' : ' is-single-col'}">
    <svg class="radar-plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc('多维演示评分雷达图，满分 100。' + summary)}">
      <defs>${defs}</defs>
      <g class="rz-grid">${grid}</g>
      <g class="rz-series">${bodies}</g>
      <g class="rz-labels">${ticks}${axLabels}</g>
    </svg>
    ${showList ? qtDimList(complete[0].values) : ''}
  </div>`;
}
radarPlot = function (rows) {
  if (!rows || !rows.length) return '<p class="sub">请选择学生。</p>';
  return qtRadar(rows);
};

/* ============================================================
   横向对比条 v2
   ============================================================ */
barPlot = function (rows, index = null) {
  if (!rows || !rows.length) return '<p class="sub">请选择学生。</p>';
  const dims = legacyDimensions;
  const ids = index === null ? dims.map((_, i) => i) : [index];
  return ids.map(i => {
    const vals = rows.map(r => r.values[i]).filter(v => v !== null && v !== undefined);
    const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    const best = rows.filter(r => r.values[i] !== null && r.values[i] !== undefined)
      .sort((a, b) => b.values[i] - a.values[i])[0];
    const meta = vals.length
      ? `均值 ${mean.toFixed(1)}` + (rows.length > 1 && best ? ` · 最高 ${esc(best.name)} ${best.values[i].toFixed(1)}` : '')
      : '暂无有效数据';
    const bars = rows.map((row, j) => {
      const v = row.values[i];
      const c = QT_C[j % QT_C.length];
      const miss = v === null || v === undefined;
      const w = miss ? 0 : Math.max(0, Math.min(100, v));
      return `<div class="compare-row">
        <span class="bar-name"><i class="bar-dot" data-bg="${c}"></i><span>${esc(row.name)}</span></span>
        <div class="bar-track"><span class="bar-fill" data-w="${w.toFixed(1)}" data-bg="linear-gradient(90deg,${c}a8,${c})"></span></div>
        <b class="bar-val${miss ? ' missing' : ''}">${miss ? '缺失' : v.toFixed(1)}</b>
      </div>`;
    }).join('');
    return `<div class="compare-group">
      <div class="group-head"><h3><i class="dm-dot" data-bg="${QT_DIM[i % QT_DIM.length]}"></i>${esc(dims[i])}</h3><span class="group-meta">${meta}</span></div>
      ${bars}</div>`;
  }).join('');
};
/* ============================================================
   环形图 / 迷你图
   ============================================================ */
function qtDonut(segments, opts = {}) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  const R = 52, C = 2 * Math.PI * R;
  const gap = segments.length > 1 ? 5 : 0;
  let off = 0;
  const arcs = segments.map(s => {
    const len = s.value / total * C;
    const draw = Math.max(0.8, len - gap);
    const arc = `<circle class="donut-seg" cx="66" cy="66" r="${R}" stroke="${s.color}"
      stroke-dasharray="${draw.toFixed(2)} ${(C - draw).toFixed(2)}"
      stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 66 66)"><title>${esc(s.label)} ${s.value}</title></circle>`;
    off += len;
    return arc;
  }).join('');
  return `<svg viewBox="0 0 132 132" role="img" aria-label="${esc(opts.aria || segments.map(s => s.label + ' ' + s.value).join('，'))}">
    <circle class="donut-track" cx="66" cy="66" r="${R}"/>
    ${arcs}
    <text class="donut-center-num" x="66" y="62" text-anchor="middle">${opts.centerValue ?? total}</text>
    <text class="donut-center-lab" x="66" y="78" text-anchor="middle">${esc(opts.centerLabel || '合计')}</text>
  </svg>`;
}
function qtSpark(values, color = '#1d5fb8') {
  const vs = values && values.length ? values : [0, 0];
  const max = Math.max(...vs, 1), min = Math.min(...vs, 0);
  const span = max - min || 1;
  const W = 120, H = 26;
  const pts = vs.map((v, i) => [(i / (vs.length - 1 || 1)) * W, H - 3 - (v - min) / span * (H - 8)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = line + ` L${W} ${H} L0 ${H} Z`;
  return `<div class="spark"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path class="sp-area" d="${area}" fill="${color}"/>
    <path class="sp-line" d="${line}" stroke="${color}"/>
  </svg></div>`;
}

/* ============================================================
   工作台总览
   ============================================================ */
async function renderDashboard(c) {
  const jobs = ['students', 'records', 'plans', 'tasks', 'goals', 'activities', 'batches', 'archives'].map(k => get(k).catch(() => []));
  const [students, records, plans, tasks, goals, activities, batches, archives] = await Promise.all(jobs);
  const settings = await api('settings').catch(() => null);
  const curTerm = (settings && settings.currentTerm) || '';

  const statuses = { 待审核: 0, 已通过: 0, 已退回: 0 };
  records.forEach(r => { const s = r.status || '待审核'; statuses[s] = (statuses[s] || 0) + 1; });
  const classes = [...new Set(students.map(s => s.className).filter(Boolean))];

  const cats = {};
  records.forEach(r => { const k = r.category || '其他'; cats[k] = (cats[k] || 0) + 1; });
  const catRows = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const catMax = Math.max(1, ...catRows.map(x => x[1]));

  /* 全员五方向均值 */
  const perStudent = students.map(s => legacyScores(s.id, records));
  const avg = legacyDimensions.map((_, i) => {
    const v = perStudent.map(x => x[i]).filter(x => x !== null && x !== undefined);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  });
  const withData = perStudent.filter(v => v.every(x => x !== null)).length;
  const dimsHave = avg.filter(v => v !== null).length;
  const passRate = records.length ? Math.round((statuses['已通过'] || 0) / records.length * 100) : 0;

  const recent = [...records].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 6);

  const taskDone = tasks.filter(t => t.status === '已完成').length;
  const taskDoing = tasks.length - taskDone;
  /* 档案口径：只看当前账号可见范围内、且属于当前学期的条目，与「档案填报」卡保持一致 */
  const arcCur = archives.filter(a => String(a.term || '') === String(curTerm));
  const arcPending = arcCur.filter(a => (a.status || '待审核') === '待审核').length;
  const arcPassed = arcCur.filter(a => a.status === '已通过').length;

  /* 工作总览按角色换口径：同一套卡片，学生看到的是「我的」，管理员看到的是「全院」 */
  const role = (typeof user !== 'undefined' && user && user.role) || '';
  const isStudent = role === '学生';
  const isMentor = role === '导师';
  const isClassAdmin = role === '班级管理员';
  const classNames = classes.length ? classes.join('、') : '—';

  let kpis;
  if (isStudent) {
    kpis = [
      ['我的培养记录', records.length, 'records', records.length ? `已通过 ${statuses['已通过'] || 0} · 待审核 ${statuses['待审核'] || 0}` : '还没有培养记录'],
      ['我的档案条目', archives.length, 'archive', archives.length ? `本学期待审核 ${arcPending} · 已通过 ${arcPassed}` : '本学期还没填报'],
      ['我的指导任务', tasks.length, 'guidance', tasks.length ? `进行中 ${taskDoing} · 已完成 ${taskDone}` : '暂无指导任务'],
      ['培养方案', plans.length, 'plans', `含 ${goals.length} 个阶段目标 · ${activities.length} 场活动`]
    ];
  } else if (isMentor) {
    kpis = [
      ['我的学生', students.length, 'students', students.length ? '名下指导学生' : '暂无名下学生'],
      ['培养记录', records.length, 'records', `已通过 ${statuses['已通过'] || 0} · 待审核 ${statuses['待审核'] || 0}`],
      ['待我审核', statuses['待审核'] || 0, 'records', statuses['待审核'] ? '提交后需及时核对' : '暂无需处理的记录'],
      ['指导任务', tasks.length, 'guidance', tasks.length ? `进行中 ${taskDoing} · 已完成 ${taskDone}` : '暂无阶段任务']
    ];
  } else if (isClassAdmin) {
    kpis = [
      ['本班学生', students.length, 'students', `班级 ${classNames}`],
      ['本班培养记录', records.length, 'records', `已通过 ${statuses['已通过'] || 0} · 待审核 ${statuses['待审核'] || 0}`],
      ['待审核记录', statuses['待审核'] || 0, 'records', `当前通过率 ${passRate}%`],
      ['档案条目', archives.length, 'archive', `本学期待审核 ${arcPending} · 已通过 ${arcPassed}`]
    ];
  } else {
    kpis = [
      ['可查看学生', students.length, 'students', classes.length ? `覆盖 ${classes.length} 个班级` : '当前账号可见范围'],
      ['培养记录', records.length, 'records', `已通过 ${statuses['已通过'] || 0} · 待审核 ${statuses['待审核'] || 0}`],
      ['培养方案', plans.length, 'plans', `含 ${goals.length} 个阶段目标 · ${activities.length} 场活动`],
      ['指导任务', tasks.length, 'guidance', tasks.length ? `进行中 ${taskDoing} · 已完成 ${taskDone}` : '暂无阶段任务']
    ];
  }

  const L = isStudent
    ? { profile: '我的五方向画像', status: '我的记录状态', recent: '我的最近记录', cats: '我的记录类别' }
    : isMentor
      ? { profile: '名下学生培养画像', status: '记录审核状态', recent: '最近培养记录', cats: '记录类别分布' }
      : isClassAdmin
        ? { profile: '本班培养画像', status: '本班审核状态', recent: '本班最近记录', cats: '记录类别分布' }
        : { profile: '五方向培养画像', status: '审核状态', recent: '最近培养记录', cats: '记录类别分布' };

  const scopeText = isStudent
    ? '这一屏只汇总你本人的记录与档案。'
    : isMentor
      ? `这一屏只汇总名下 ${students.length} 名学生的数据。`
      : isClassAdmin
        ? `这一屏只汇总 ${classNames} 的 ${students.length} 名学生。`
        : `这一屏汇总全院 ${students.length} 名学生、${classes.length || 0} 个班级。`;

  const legendSegs = [
    { label: '已通过', value: statuses['已通过'] || 0, color: '#1d5fb8' },
    { label: '待审核', value: statuses['待审核'] || 0, color: '#c08a2e' },
    { label: '已退回', value: statuses['已退回'] || 0, color: '#a8503f' }
  ].filter(s => s.value > 0);

  c.innerHTML = head('工作总览', '把培养过程、审核状态与多维画像放在同一屏。' + scopeText) +
    `<div class="grid">${kpis.map(([label, value, ico, foot]) => `<div class="card stat">
        <span>${label}</span><strong>${value}</strong>
        <div class="stat-ico">${qtIcon(ico, 15)}</div>
        <div class="stat-foot"><small>${esc(foot)}</small></div>
      </div>`).join('')}</div>
    <div class="dash-grid dash-gap">
      <div class="dash-col">
        <section class="card viz-card">
          <div class="viz-head">
            <div><h2>${L.profile}</h2>
              <p class="sub">${isStudent ? '按已审核且有评分的记录取均值，缺失方向不按零分处理。' : `已审核且有评分的记录取均值；${withData} 名学生五方向完整。${dimsHave < 5 ? `当前缺 ${legacyDimensions.filter((_, i) => avg[i] === null).join('、')} 的已审核评分；缺失方向不按 0 分计入，方向齐全后再绘制雷达图。` : '缺失方向不按零分处理。'}`}</p></div>
            <span class="viz-badge">满分 100</span>
          </div>
          ${dimsHave === 5
            ? qtRadar([{ name: '全体平均', values: avg }])
            : `<div class="empty">${qtIcon('chart', 26)}${dimsHave ? `缺 ${legacyDimensions.filter((_, i) => avg[i] === null).join('、')}，暂不绘制雷达图` : '暂无已审核评分，无法绘制画像'}</div>${dimsHave ? qtDimList(avg) : ''}`}
        </section>
        <section class="card viz-card">
          <div class="viz-head">
            <div><h2>${L.cats}</h2><p class="sub">共 ${records.length} 条培养记录，按类别计数。</p></div>
            <span class="viz-badge">${catRows.length} 类</span>
          </div>
          ${catRows.length ? `<div class="cat-list">${catRows.map(([k, v]) => `<div class="cat-row">
              <span title="${esc(k)}">${esc(k)}</span>
              <div class="cat-track"><span class="cat-fill" data-w="${(v / catMax * 100).toFixed(1)}"></span></div>
              <b>${v}</b></div>`).join('')}</div>`
            : `<div class="empty">${qtIcon('file', 26)}暂无记录</div>`}
        </section>
      </div>
      <div class="dash-col">
        <section class="card viz-card">
          <div class="viz-head"><div><h2>${L.status}</h2><p class="sub">通过率 ${passRate}% · 提交后需管理员核对。</p></div></div>
          ${legendSegs.length ? `<div class="donut-block">${qtDonut(legendSegs, { centerValue: records.length, centerLabel: '记录总数' })}
            <div class="donut-legend">${legendSegs.map(s => `<div class="legend-row">
              <i data-bg="${s.color}"></i><span>${esc(s.label)}</span><b>${s.value}</b></div>`).join('')}
            </div></div>`
            : `<div class="empty">${qtIcon('records', 26)}暂无记录</div>`}
        </section>
        <section class="card viz-card">
          <div class="viz-head"><div><h2>${L.recent}</h2><p class="sub">按记录日期倒序，取最近 6 条。</p></div></div>
          ${recent.length ? `<div class="timeline">${recent.map(r => {
            const st = r.status || '待审核';
            const who = students.find(s => s.id === (r.studentId || r.owner));
            return `<div class="tl-item">
              <span class="tl-dot">${qtIcon('file', 13)}</span>
              <div class="tl-main"><b>${esc(r.title || '未命名记录')}</b>
                <small>${esc(who ? who.name : (r.studentId || r.owner || ''))} · ${esc(r.category || '培养记录')} · ${esc(r.date || '—')}</small></div>
              <span class="tl-meta"><span class="status-pill" data-state="${esc(st)}">${esc(st)}</span></span>
            </div>`;
          }).join('')}</div>` : `<div class="empty">${qtIcon('empty', 26)}暂无培养记录</div>`}
        </section>
        <section class="card viz-card">
          <div class="viz-head"><div><h2>快捷入口</h2><p class="sub">常用操作直达。</p></div></div>
          <div class="quick-grid">
            ${[['students', 'students'], ['selection', 'selection'], ['records', 'records'], ['knowledge', 'knowledge']]
              .filter(([k]) => (typeof window.canSeePage === 'function' ? window.canSeePage(k) : true))
              .map(([k, ico]) => `<button class="quick-link" data-goto="${k}">${qtIcon(ico, 15)}${esc(typeof window.pageLabelOf === 'function' ? window.pageLabelOf(k) : k)}</button>`)
              .join('')}
          </div>
        </section>
      </div>
    </div>`;
  qtPaint(c);
}
/* ============================================================
   培养记录与审核
   ============================================================ */
/* 培养记录详情：列表只显示摘要，完整内容在这里 */
function recDetail(r, studentName) {
  const score = r.score === '' || r.score === null || r.score === undefined ? null : Number(r.score);
  const hist = Array.isArray(r.history) ? r.history : [];
  openDetail({
    title: r.title || '培养记录',
    sub: `${r.category || '培养记录'} · ${studentName || '—'} · ${r.date || '未填日期'}`,
    html: dtlKV([
      ['学生', esc(studentName || '—') + ' · ' + esc(r.studentId || r.owner || '—')],
      ['记录类别', esc(r.category || '—')],
      ['评分', score === null || !Number.isFinite(score) ? '—' : esc(score.toFixed(1))],
      ['当前状态', esc(r.status || '待审核')],
      ['审核人', esc(r.reviewer || '—')],
      ['数据来源', esc(r.source || '手工录入')]
    ]) +
      dtlSec('记录说明', dtlP(r.description)) +
      dtlSec('审核意见', r.reviewNote ? `<p class="dtl-note">${esc(r.reviewNote)}</p>` : '', r.reviewNote ? '' : '尚未填写审核意见。') +
      dtlSec('凭证', dtlImages(r.attachments), (Array.isArray(r.attachments) && r.attachments.length) ? '点击图片可查看原图。' : '') +
      dtlSec('流转记录', dtlHistory(hist), hist.length ? '' : '暂无流转记录。')
  });
}

async function renderRecordsPage(c) {
  const records = await get('records');
  const students = await get('students').catch(() => []);
  const canAdmin = user.role.includes('管理员');
  const nameOf = r => {
    const s = students.find(x => x.id === (r.studentId || r.owner));
    return s ? s.name : (r.studentId || r.owner || '—');
  };
  const rows = [...records].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const stateOf = r => r.status || '待审核';
  const passed = rows.filter(r => stateOf(r) === '已通过').length;
  const pending = rows.filter(r => stateOf(r) === '待审核').length;
  const returned = rows.filter(r => stateOf(r) === '已退回').length;
  const scores = rows.map(r => r.score).filter(x => x !== '' && x !== null && x !== undefined).map(Number).filter(Number.isFinite);
  const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '—';

  const strip = `<div class="grid">
    <div class="card stat"><span>记录总数</span><strong>${rows.length}</strong>
      <div class="stat-ico">${qtIcon('records', 15)}</div>
      <div class="stat-foot"><small>当前可见范围</small></div></div>
    <div class="card stat"><span>已通过</span><strong>${passed}</strong>
      <div class="stat-ico">${qtIcon('check', 15)}</div>
      <div class="stat-foot"><small>待审核 ${pending} · 已退回 ${returned}</small></div></div>
    <div class="card stat"><span>平均评分</span><strong>${avgScore}</strong>
      <div class="stat-ico">${qtIcon('chart', 15)}</div>
      <div class="stat-foot"><small>${scores.length} 条记录含评分</small></div></div>
    <div class="card stat"><span>参与学生</span><strong>${new Set(rows.map(r => r.studentId || r.owner)).size}</strong>
      <div class="stat-ico">${qtIcon('students', 15)}</div>
      <div class="stat-foot"><small>去重后的记录归属人</small></div></div>
  </div>`;

  const isStu = user.role === '学生';
  c.innerHTML = head(isStu ? '我的培养记录' : (user.role === '导师' ? '培养记录' : '培养记录与审核'),
      isStu ? '你在培养过程中提交的记录与审核结果；只显示本人记录，可点条目查看审核意见。'
        : (user.role === '导师' ? '名下学生的培养记录与审核状态；审核由管理员完成，导师可新增记录。' : '学生提交后由管理员核对；仅显示授权范围内的记录。'),
      isStu ? '' : '<button class="primary" data-add="record">＋ 新增记录</button>') +
    strip +
    `<div class="toolbar">
      <div class="toolbar-search">${qtIcon('search', 14)}<input id="rec-search" placeholder="搜索学生、记录名称或类别"></div>
      <div class="seg" id="rec-seg">
        <button class="is-on" data-st="">全部</button>
        <button data-st="待审核">待审核</button>
        <button data-st="已通过">已通过</button>
        <button data-st="已退回">已退回</button>
      </div>
      <span class="toolbar-meta">共 <b>${rows.length}</b> 条记录</span>
    </div>
    ${rows.length ? `<div class="table-wrap"><table class="record-table">
      <thead><tr><th>学生</th><th>记录名称</th><th>类别</th><th>日期</th><th class="num">评分</th><th>状态</th><th class="col-act">操作</th></tr></thead>
      <tbody id="rec-body">${rows.map(r => {
        const st = stateOf(r);
        const raw = r.score === '' || r.score === null || r.score === undefined ? null : Number(r.score);
        const cell = raw === null || !Number.isFinite(raw)
          ? `<span class="score-cell is-missing"><span class="sc-num">—</span></span>`
          : `<span class="score-cell"><span class="sc-bar"><i data-w="${Math.max(0, Math.min(100, raw)).toFixed(1)}"></i></span><span class="sc-num">${raw.toFixed(1)}</span></span>`;
        return `<tr data-state="${esc(st)}" data-rec="${esc(r.id)}" data-text="${esc([nameOf(r), r.title, r.category, r.date].join(' ').toLowerCase())}">
          <td>${esc(nameOf(r))}</td>
          <td><b>${esc(r.title || '未命名记录')}</b></td>
          <td><span class="tag">${esc(r.category || '培养记录')}</span></td>
          <td>${esc(r.date || '—')}</td>
          <td class="num">${cell}</td>
          <td><span class="status-pill" data-state="${esc(st)}">${esc(st)}</span></td>
          <td class="col-act"><button class="button is-mini is-ghost" data-rec-detail="${esc(r.id)}">详情</button>${canAdmin && st === '待审核' ? `<button class="button is-mini" data-review="${esc(r.id)}">审核</button>` : ''}</td>
        </tr>`;
      }).join('')}</tbody></table></div>
      <p class="sub center-note" id="rec-empty" hidden>没有符合条件的记录。</p>
      <p class="sub arc-table-tip">点任意一行查看完整记录（说明、评分、审核意见、流转记录与凭证）。</p>`
      : `<div class="card"><div class="empty">${qtIcon('empty', 26)}暂无记录${isStu ? '。' : '，可从右上角新增。'}</div></div>`}`;
  qtPaint(c);

  const search = $('#rec-search');
  let st = '';
  const apply = () => {
    const q = (search.value || '').trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('#rec-body tr').forEach(tr => {
      const okSt = !st || tr.dataset.state === st;
      const okQ = !q || tr.dataset.text.includes(q);
      const on = okSt && okQ;
      tr.hidden = !on;
      if (on) shown++;
    });
    const meta = document.querySelector('.toolbar-meta');
    if (meta) meta.innerHTML = `显示 <b>${shown}</b> / ${rows.length} 条记录`;
    const emp = $('#rec-empty');
    if (emp) emp.hidden = shown !== 0;
  };
  /* 记录详情：整行可点，也可点「详情」按钮 */
  const openRec = id => {
    const r = rows.find(x => String(x.id) === id);
    if (r) recDetail(r, nameOf(r));
  };
  c.querySelectorAll('tr[data-rec]').forEach(tr => {
    tr.onclick = e => {
      if (e.target.closest('button, a, input, select')) return;
      openRec(tr.dataset.rec);
    };
  });
  c.querySelectorAll('[data-rec-detail]').forEach(btn => {
    btn.onclick = e => { e.stopPropagation(); openRec(btn.dataset.recDetail); };
  });

  if (search) search.oninput = apply;
  document.querySelectorAll('#rec-seg button').forEach(b => b.onclick = () => {
    st = b.dataset.st;
    document.querySelectorAll('#rec-seg button').forEach(x => x.classList.toggle('is-on', x === b));
    apply();
  });
  apply();
}
/* ============================================================
   学生成长档案
   ============================================================ */
const qtAvatar = (name, i) => {
  /* 简化：所有头像同一枚蓝色，不再按序号换色 */
  const c = 'var(--accent)';
  const ch = (name || '?').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(-1) || '?';
  return `<span class="pa-avatar" data-bg="var(--accent-soft)" data-fg="${c}">${esc(ch)}</span>`;
};

renderProfiles = async function (c) {
  const [students, records] = await Promise.all([get('students'), get('records')]);
  /* 学生可以维护自己的基本信息；其他人的档案只有学院管理员能改 */
  const canEdit = user.role === '学院管理员';
  const canEditThis = id => canEdit || (user.role === '学生' && id === user.id);
  const scored = students.map(s => ({ s, values: legacyScores(s.id, records) }));
  const complete = scored.filter(x => x.values.every(v => v !== null));
  const pick = (complete[0] || scored[0] || {}).s;

  c.innerHTML = head('学生成长档案', '查看个人资料、培养记录和多维演示画像；缺失方向不视为零分。') +
    `<div class="profile-layout">
      <section class="card">
        <div class="viz-head"><div><h2>可查看的学生</h2><p class="sub">${students.length} 人 · 按记录数排序</p></div></div>
        <div class="profile-toolbar">
          <input id="profile-search" placeholder="搜索姓名、学号、班级">
          ${canEdit ? '<button class="button" id="profile-add">新增</button>' : ''}
        </div>
        <div id="profile-list">${students.length ? [...scored].sort((a, b) =>
            records.filter(r => (r.studentId || r.owner) === b.s.id).length -
            records.filter(r => (r.studentId || r.owner) === a.s.id).length)
          .map(({ s }, i) => {
            const n = records.filter(r => (r.studentId || r.owner) === s.id).length;
            const ok = legacyScores(s.id, records).every(v => v !== null);
            return `<button class="profile-person" data-profile="${esc(s.id)}" data-name="${esc((s.name + ' ' + s.id + ' ' + (s.className || '')).toLowerCase())}">
              ${qtAvatar(s.name, i)}
              <span class="pa-main"><b>${esc(s.name)}</b><small>${esc(s.id)} · ${n} 条记录</small></span>
              ${ok ? '' : '<span class="tag is-warn" title="部分方向缺少已审核评分">待补</span>'}
            </button>`;
          }).join('') : '<p class="sub">暂无可见学生</p>'}</div>
      </section>
      <section class="card" id="profile-detail"><div class="empty">${students.length
        ? qtIcon('user', 26) + '请选择学生查看个人档案'
        : qtIcon('user', 26) + '你的账号已开通，但还没有个人档案' + (user.role === '学生'
          ? '<div class="empty-act"><button class="button is-primary" id="profile-create">创建我的档案</button></div>'
          : '<div class="empty-act"><p class="sub">请联系学院管理员先导入你的学生名册信息。</p></div>')}</div></section>
    </div>`;

  const detail = $('#profile-detail');
  const render = id => {
    const s = students.find(x => x.id === id);
    if (!s) return;
    const rs = records.filter(x => (x.studentId || x.owner) === s.id);
    const values = legacyScores(s.id, records);
    const missing = legacyDimensions.filter((_, i) => values[i] === null);
    const passed = rs.filter(r => r.status === '已通过').length;
    const scores = rs.map(r => Number(r.score)).filter(n => Number.isFinite(n));
    const mean = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '—';
    const idx = students.indexOf(s);
    document.querySelectorAll('[data-profile]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.profile === id)));

    detail.innerHTML = `
      <div class="detail-head">
        ${qtAvatar(s.name, idx).replace('pa-avatar', 'pa-avatar detail-avatar')}
        <div class="detail-id">
          <h2>${esc(s.name)}<span class="tag">${esc(s.id)}</span></h2>
          <p>${esc(s.college || '未填写学院')} · ${esc(s.major || '未填写专业')} · ${esc(s.className || '未填写班级')}${s.year ? ' · ' + esc(s.year) + ' 级' : ''}</p>
        </div>
        ${canEditThis(s.id) ? `<button class="button" data-profile-edit="${esc(s.id)}">${user.role === '学生' ? '完善我的基本信息' : '编辑基本信息'}</button>` : ''}
      </div>
      <div class="detail-facts">
        <div class="fact"><span>培养记录</span><b>${rs.length}<em>条</em></b></div>
        <div class="fact"><span>已通过</span><b>${passed}<em>条</em></b></div>
        <div class="fact"><span>平均评分</span><b>${mean}</b></div>
        <div class="fact"><span>画像完整度</span><b>${5 - missing.length}<em>/5</em></b></div>
      </div>
      <div class="block-title">个人多维画像</div>
      ${missing.length
        ? `<div class="empty">${qtIcon('chart', 26)}缺少${missing.map(esc).join('、')}的已审核评分，暂不绘制完整雷达图</div>${qtDimList(values)}`
        : qtRadar([{ name: s.name, values }])}
      <div class="block-title">培养记录</div>
      ${rs.length ? rs.map(r => {
        const st = r.status || '待审核';
        return `<div class="list"><div><b>${esc(r.title || '未命名记录')}</b>
          <small>${esc(r.category || '培养记录')} · ${esc(r.date || '—')}${r.score !== undefined && r.score !== '' ? ' · 评分 ' + esc(r.score) : ''}${r.description ? ' · ' + esc(r.description) : ''}</small></div>
          <span class="status-pill" data-state="${esc(st)}">${esc(st)}</span></div>`;
      }).join('') : '<p class="sub">暂无培养记录</p>'}`;
    qtPaint(detail);
  };

  document.querySelectorAll('[data-profile]').forEach(b => b.onclick = () => render(b.dataset.profile));
  const search = $('#profile-search');
  if (search) search.oninput = () => {
    const q = search.value.trim().toLowerCase();
    document.querySelectorAll('[data-profile]').forEach(b => { b.hidden = !!q && !b.dataset.name.includes(q); });
  };
  if ($('#profile-add')) $('#profile-add').onclick = () => studentEditor();
  const createBtn = $('#profile-create');
  if (createBtn) createBtn.onclick = () => studentEditor({ id: user.id, name: user.name });
  qtPaint(c);
  if (pick) render(pick.id);
};

/* ============================================================
   选拔对比
   ============================================================ */
renderSelection = async function (c) {
  const [students, records, batches] = await Promise.all([get('students'), get('records'), get('batches')]);
  const admin = user.role === '学院管理员';
  const scored = students.map((s, i) => ({ s, i, values: legacyScores(s.id, records) }));
  const usable = scored.filter(x => x.values.every(v => v !== null));
  const def = (usable.length >= 3 ? usable : [...usable, ...scored.filter(x => !x.values.every(v => v !== null))])
    .slice(0, Math.min(3, students.length)).map(x => x.s.id);

  c.innerHTML = head('选拔对比', '按已审核记录比较不同学生，结果仅供演示与人工核对。') +
    `<section class="card">
      <div class="viz-head"><div><h2>多维可视化对比</h2>
        <p class="sub">最多选择 5 人；对比使用档案实时数据，旧批次快照不参与此处计算。</p></div>
        <span class="viz-badge">${qtIcon('selection', 12)} ${usable.length} 人画像完整</span></div>
      <div class="compare-pick">${scored.map(({ s, values }) => {
        const ok = values.every(v => v !== null);
        return `<label title="${ok ? '五方向数据完整' : '部分方向缺少已审核评分，不参与雷达图'}">
          <input type="checkbox" data-compare="${esc(s.id)}" ${def.includes(s.id) ? 'checked' : ''}>
          ${esc(s.name)} · ${esc(s.id)}${ok ? '' : ' <span class="soft-mark">待补</span>'}</label>`;
      }).join('')}</div>
      <div class="compare-controls">
        <button class="button" data-mode="radar">重叠雷达图</button>
        <button class="button" data-mode="bars">多方向柱状图</button>
        <button class="button" data-mode="single">单方向对比</button>
        <label>方向<select id="compare-direction">${legacyDimensions.map(d => `<option>${esc(d)}</option>`).join('')}</select></label>
      </div>
      <div id="comparison-output"></div>
    </section>
    <section class="card">
      <div class="viz-head"><div><h2>选拔批次</h2><p class="sub">结束批次后保存历史快照；评价结果仅供演示。</p></div>
        ${admin ? '<button class="button" id="create-batch">＋ 创建演示批次</button>' : ''}</div>
      <div id="batch-list">${batches.length ? batches.map(b => `<div class="list">
        <div><b>${esc(b.title)}</b><small>候选 ${(b.candidates || []).length} 人 · 计划 ${esc(b.quota)} 人 · ${esc(b.start || '')}${b.end ? ' 至 ' + esc(b.end) : ''}</small></div>
        <div><span class="status-pill" data-state="${esc(b.status)}">${esc(b.status)}</span>
        <button class="button" data-batch-view="${esc(b.id)}">查看</button></div>
      </div>`).join('') : `<div class="empty">${qtIcon('file', 26)}暂无批次</div>`}</div>
    </section>`;

  if ($('#create-batch')) $('#create-batch').onclick = () => createBatch(students);
  document.querySelectorAll('[data-batch-view]').forEach(el => el.onclick = () =>
    showBatch(batches.find(x => x.id === el.dataset.batchView), students, records));

  let mode = 'radar';
  const out = $('#comparison-output');
  const paintMode = () => {
    document.querySelectorAll('[data-mode]').forEach(b => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('primary', on);
      b.classList.toggle('button', !on);
      b.setAttribute('aria-pressed', String(on));
    });
  };
  function refresh() {
    const checked = [...document.querySelectorAll('[data-compare]:checked')];
    if (checked.length > 5) { checked.at(-1).checked = false; notify('最多比较 5 名学生'); return; }
    const rows = checked.map(el => {
      const s = students.find(x => x.id === el.dataset.compare);
      return { id: s.id, name: s.name, values: legacyScores(s.id, records) };
    });
    const miss = rows.filter(x => x.values.includes(null));
    const usableRows = rows.filter(x => x.values.every(v => v !== null));
    const legend = rows.length ? `<div class="cmp-legend">${rows.map((x, i) => `<span class="lg">
        <i data-bg="${QT_C[i % QT_C.length]}"></i>${esc(x.name)}<small>${esc(x.id)}</small></span>`).join('')}</div>` : '';
    const warning = miss.length
      ? `<p class="sub cmp-warn">${miss.map(x => `${esc(x.name)}：缺少 ${legacyDimensions.filter((_, i) => x.values[i] === null).map(esc).join('、')}`).join('；')}。缺失值未按零分处理${mode === 'radar' && usableRows.length ? `，雷达图仅绘制 ${usableRows.length} 人` : ''}。</p>`
      : '';
    let chart;
    if (!rows.length) chart = `<div class="empty">${qtIcon('selection', 26)}请先选择要对比的学生</div>`;
    else if (mode === 'radar') chart = usableRows.length
      ? qtRadar(usableRows.map((x, i) => ({ name: x.name, values: x.values })))
      : `<div class="empty">${qtIcon('chart', 26)}所选学生都缺少完整五方向评分，无法绘制雷达图</div>`;
    else chart = barPlot(rows, mode === 'single' ? $('#compare-direction').selectedIndex : null);

    const table = rows.length ? `<div class="table-wrap cmp-table"><table>
      <thead><tr><th>学生</th>${legacyDimensions.map(d => `<th class="num">${esc(d)}</th>`).join('')}<th class="num">完整度</th></tr></thead>
      <tbody>${rows.map(x => `<tr><td><b>${esc(x.name)}</b></td>
        ${x.values.map(v => `<td class="num">${v === null ? '<span class="soft-mark">缺失</span>' : v.toFixed(1)}</td>`).join('')}
        <td class="num">${x.values.filter(v => v !== null).length}/5</td></tr>`).join('')}</tbody></table></div>` : '';
    out.innerHTML = legend + warning + chart + table;
    qtPaint(out);
  }
  document.querySelectorAll('[data-compare]').forEach(x => x.onchange = refresh);
  document.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => { mode = x.dataset.mode; paintMode(); refresh(); });
  $('#compare-direction').onchange = refresh;
  paintMode();
  refresh();
};

/* ============================================================
   全局装饰：导航图标、状态标签、数据页分区、触感
   ============================================================ */
function qtDecorateNav() {
  document.querySelectorAll('#nav button[data-page]').forEach(b => {
    if (b.querySelector('.nav-ico')) return;
    const span = document.createElement('span');
    span.className = 'nav-ico';
    span.innerHTML = qtIcon(b.dataset.page, 17);
    b.prepend(span);
    b.dataset.glyph = '';
  });
}

function qtStatusPills(root) {
  root.querySelectorAll('.list .tag').forEach(t => {
    const s = t.textContent.trim();
    if (['待审核', '已通过', '已退回', '进行中', '已结束'].includes(s)) {
      t.classList.add('status-pill');
      t.dataset.state = s;
      if (!t.querySelector('svg') && t.childNodes.length === 1) t.textContent = s;
    }
  });
}

function qtGroupSections(root) {
  root.querySelectorAll('.card').forEach(card => {
    const heads = [...card.children].filter(el => el.tagName === 'H2');
    if (heads.length < 2) return;
    heads.forEach(h2 => {
      const wrap = document.createElement('section');
      wrap.className = 'setting-block';
      card.insertBefore(wrap, h2);
      let node = h2;
      while (node) {
        const next = node.nextSibling;
        wrap.appendChild(node);
        if (next && next.nodeType === 1 && next.tagName === 'H2') break;
        node = next;
      }
      const label = h2.textContent.trim();
      const ico = /账号|用户/.test(label) ? 'user'
        : /CSV|Excel|导入/.test(label) ? 'upload'
        : /旧版|迁移/.test(label) ? 'file'
        : /恢复|备份|导出/.test(label) ? 'download'
        : /数据/.test(label) ? 'data' : 'file';
      h2.insertAdjacentHTML('afterbegin', qtIcon(ico, 15));
    });
  });
}

/* 按压涟漪 */
document.addEventListener('click', e => {
  const go = e.target.closest && e.target.closest('[data-goto]');
  if (go) show(go.dataset.goto);
});
document.addEventListener('pointerdown', e => {
  const btn = e.target.closest && e.target.closest('.primary,.button,.quick-link');
  if (!btn || btn.disabled) return;
  const r = btn.getBoundingClientRect();
  const size = Math.max(r.width, r.height);
  const rip = document.createElement('span');
  rip.className = 'ripple';
  rip.style.width = rip.style.height = size + 'px';
  rip.style.left = (e.clientX - r.left - size / 2) + 'px';
  rip.style.top = (e.clientY - r.top - size / 2) + 'px';
  if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
  btn.appendChild(rip);
  setTimeout(() => rip.remove(), 520);
});

/* 图表最近点浮标 + 系列聚焦 */
function qtFocusSeries(svg, idx) {
  svg.querySelectorAll('[data-series]').forEach(el => {
    const on = idx === null || el.dataset.series === String(idx);
    el.classList.toggle('is-dim', !on && idx !== null);
    el.classList.toggle('is-focus', on && idx !== null);
  });
}
document.addEventListener('pointermove', e => {
  const svg = e.target.closest && e.target.closest('svg.radar-plot');
  if (!svg) { qtTipHide(); return; }
  const dots = [...svg.querySelectorAll('circle.rz-dot')];
  let best = null, bd = 1e9;
  for (const d of dots) {
    const r = d.getBoundingClientRect();
    const dx = e.clientX - (r.x + r.width / 2), dy = e.clientY - (r.y + r.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist < bd) { bd = dist; best = d; }
  }
  if (best && bd < 30) {
    qtFocusSeries(svg, best.dataset.series);
    qtTipShow(e.clientX, e.clientY, best.dataset.tip);
  } else {
    qtFocusSeries(svg, null);
    qtTipHide();
  }
});
document.addEventListener('pointerleave', () => qtTipHide());
document.addEventListener('scroll', () => qtTipHide(), true);

/* 页面渲染后统一装饰 */
const qtBaseShow = show;
show = async function (page) {
  await qtBaseShow(page);
  const root = document.getElementById('content');
  qtDecorateNav();
  qtStatusPills(root);
  if (page === 'data') qtGroupSections(root);
};
const qtBaseStart = start;
start = function () {
  qtBaseStart();
  qtDecorateNav();
};
