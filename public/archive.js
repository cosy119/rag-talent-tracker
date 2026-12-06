'use strict';
/* ============================================================
   知行人才培养 · 学生详细档案
   教务信息 / 宿舍 / 课表 / 成绩绩点 / 竞赛获奖（含凭证）/ 活动 / 班级荣誉
   —— 按学期归档，分块独立审核
   本文件加载在 charts.js 之后，通过「保存原函数再赋值」覆盖展示层。
   ============================================================ */

const ARC_TAB_DEF = [
  ['overview', '概览'],
  ['basic', '教务与住宿'],
  ['timetable', '课表'],
  ['grade', '成绩'],
  ['award', '获奖与荣誉'],
  ['activity', '活动']
];

const ARC_SECTIONS = [
  { key: 'grade', label: '成绩', icon: 'grade' },
  { key: 'award', label: '竞赛获奖', icon: 'cert' },
  { key: 'activity', label: '活动参与', icon: 'activities' },
  { key: 'honor', label: '班级荣誉', icon: 'honor' }
];

const ARC_META_FIELDS = [
  ['gender', '性别'], ['birthDate', '出生日期'], ['nation', '民族'], ['politicalStatus', '政治面貌'],
  ['origin', '生源地'], ['phone', '手机'], ['email', '邮箱'], ['enrollDate', '入学日期'],
  ['graduateDate', '预计毕业'], ['eduLevel', '培养层次'], ['duration', '学制'],
  ['enrollType', '招生类型'], ['enrollStatus', '学籍状态'], ['advisor', '导师'], ['counselor', '辅导员']
];

const ARC_TERM_RE = /^\d{4}-\d{4}-[12]$/;
const arcState = { term: '', tab: 'overview', student: '', sec: 'all', status: null, page: 0, picks: new Set(), scrollY: 0 };
const ARC_PAGE_SIZE = 20;

const arcDash = v => (v === undefined || v === null || String(v).trim() === '') ? '—' : String(v);

function arcTermLabel(t) {
  const m = /^(\d{4})-(\d{4})-([12])$/.exec(String(t || ''));
  return m ? m[1] + '-' + m[2] + ' 学年 第 ' + m[3] + ' 学期' : (t || '未标注学期');
}
function arcTermOptions(list, current) {
  return list.map(t => `<option value="${esc(t)}"${t === current ? ' selected' : ''}>${esc(arcTermLabel(t))}</option>`).join('');
}
function arcCollectTerms(settings, archives, timetables, students) {
  const set = new Set();
  (archives || []).forEach(a => { if (ARC_TERM_RE.test(String(a.term || ''))) set.add(String(a.term)); });
  (timetables || []).forEach(t => { if (ARC_TERM_RE.test(String(t.term || ''))) set.add(String(t.term)); });
  (students || []).forEach(s => { if (s.termStats) Object.keys(s.termStats).forEach(t => { if (ARC_TERM_RE.test(t)) set.add(t); }); });
  (settings?.archivedTerms || []).forEach(t => { if (ARC_TERM_RE.test(String(t))) set.add(String(t)); });
  if (ARC_TERM_RE.test(String(settings?.currentTerm || ''))) set.add(String(settings.currentTerm));
  if (!set.size) set.add('2026-2027-1');
  return [...set].sort().reverse();
}

/* 百分制 → 4.0 制绩点（与服务端 scripts/archive-seed.cjs 保持一致） */
function arcGradePoint(score) {
  const s = Number(score);
  if (!Number.isFinite(s)) return null;
  if (s >= 90) return 4.0;
  if (s >= 85) return 3.7;
  if (s >= 82) return 3.3;
  if (s >= 78) return 3.0;
  if (s >= 75) return 2.7;
  if (s >= 72) return 2.3;
  if (s >= 68) return 2.0;
  if (s >= 64) return 1.5;
  if (s >= 60) return 1.0;
  return 0;
}

function arcGpa(grades) {
  let credit = 0, pts = 0, raw = 0, rawCredit = 0;
  grades.filter(g => g.status === '已通过').forEach(g => {
    const d = g.data || {};
    const c = Number(d.credit) || 0;
    /* 存量数据可能只有分数没有绩点，按换算表回退，避免整门课被漏算 */
    const p = Number.isFinite(Number(d.gpa)) ? Number(d.gpa) : arcGradePoint(d.score);
    const sc = Number(d.score);
    if (c > 0 && Number.isFinite(p)) { credit += c; pts += c * p; }
    if (c > 0 && Number.isFinite(sc)) { rawCredit += c; raw += c * sc; }
  });
  return {
    gpa: credit > 0 ? pts / credit : null,
    credit,
    mean: rawCredit > 0 ? raw / rawCredit : null
  };
}
/* 0 分是合法值，不能用真值判断 */
const arcNum = v => (v === undefined || v === null || String(v).trim() === '' || !Number.isFinite(Number(v))) ? null : Number(v);

const arcStatus = s => `<span class="status-pill" data-state="${esc(s || '待审核')}">${esc(s || '待审核')}</span>`;

function arcThumbs(atts) {
  if (!Array.isArray(atts) || !atts.length) return '';
  return `<div class="arc-thumbs">${atts.map(a =>
    `<button type="button" class="arc-thumb" data-view="${esc(a.id)}" data-name="${esc(a.name || '凭证')}" title="点击放大：${esc(a.name || '凭证')}" aria-label="查看凭证 ${esc(a.name || '')}">
      <img src="${sidUrl('/api/attachment/' + encodeURIComponent(a.id))}" alt="${esc(a.name || '获奖凭证')}" loading="lazy">
      <span class="arc-thumb-zoom" aria-hidden="true">⤢</span>
    </button>`).join('')}</div>`;
}

let arcLbTrigger = null;
function arcLightbox(id, name) {
  let box = document.getElementById('arc-lightbox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'arc-lightbox';
    box.className = 'arc-lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', '凭证预览');
    box.innerHTML = '<button type="button" class="arc-lb-close" aria-label="关闭预览">✕</button><img alt="凭证预览"><p class="arc-lb-cap"></p>';
    document.body.appendChild(box);
    box.addEventListener('click', e => {
      if (e.target === box || e.target.classList.contains('arc-lb-close')) arcLightboxClose();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && box.classList.contains('on')) arcLightboxClose();
      if (e.key === 'Tab' && box.classList.contains('on')) {
        e.preventDefault();
        box.querySelector('.arc-lb-close').focus();
      }
    });
  }
  arcLbTrigger = document.activeElement;
  box.querySelector('img').src = sidUrl('/api/attachment/' + encodeURIComponent(id));
  box.querySelector('.arc-lb-cap').textContent = name || '获奖凭证';
  box.classList.add('on');
  box.querySelector('.arc-lb-close').focus();
}
function arcLightboxClose() {
  const box = document.getElementById('arc-lightbox');
  if (!box) return;
  box.classList.remove('on');
  if (arcLbTrigger && arcLbTrigger.focus) arcLbTrigger.focus();
  arcLbTrigger = null;
}

document.addEventListener('click', e => {
  const v = e.target.closest('[data-view]');
  if (v) { arcLightbox(v.dataset.view, v.dataset.name); }
});

/* ============================================================
   档案详情：Tab 分区
   ============================================================ */
/* 学生可以维护自己的基本信息；其他人的档案只有学院管理员能改 */
const arcCanEditThis = id => user.role === '学院管理员' || (user.role === '学生' && id === user.id);

function arcDetailShell(s, ctx) {
  const { archives, timetables, settings, terms, records, idx } = ctx;
  const values = legacyScores(s.id, records);
  const missing = legacyDimensions.filter((_, i) => values[i] === null);
  const canEdit = arcCanEditThis(s.id);
  const term = arcState.term;
  /* 指标与「档案概览」同口径：都按档案条目统计，避免出现 0 条却已归档 10 条的矛盾 */
  const myArch = archives.filter(a => (a.studentId || a.owner) === s.id);
  const termArch = myArch.filter(a => a.term === term);
  const pendArch = termArch.filter(a => a.status === '待审核').length;

  return `
    <div class="detail-head">
      ${qtAvatar(s.name, idx).replace('pa-avatar', 'pa-avatar detail-avatar')}
      <div class="detail-id">
        <h2>${esc(s.name)}<span class="tag">${esc(s.id)}</span></h2>
        <p>${esc(s.college || '未填写学院')} · ${esc(s.major || '未填写专业')} · ${esc(s.className || '未填写班级')}${s.year ? ' · ' + esc(s.year) + ' 级' : ''}</p>
      </div>
      <div class="detail-actions">
        <label class="arc-term-pick"><span>学期</span>
          <select id="arc-term">${arcTermOptions(terms, term)}</select>
        </label>
        ${canEdit ? `<button class="button" data-profile-edit="${esc(s.id)}">${user.role === '学生' ? '完善我的基本信息' : '编辑基本信息'}</button>` : ''}
        ${user.role !== '学院管理员' && user.role !== '学生' ? '<button class="button" type="button" data-arc-import-open="1">批量导入</button>' : ''}
        <button class="button" id="arc-export-btn">导出档案</button>
      </div>
    </div>
    <div class="detail-facts">
      <div class="fact"><span>档案条目</span><b>${myArch.length}<em>条</em></b></div>
      <div class="fact"><span>本学期</span><b>${termArch.length}<em>条</em></b></div>
      <div class="fact"><span>待审核</span><b>${pendArch}<em>条</em></b></div>
      <div class="fact"><span>画像完整度</span><b>${5 - missing.length}<em>/5</em></b></div>
    </div>
    <div class="arc-tabs" role="tablist" aria-label="档案分区">
      ${ARC_TAB_DEF.map(([k, l], i) => `<button type="button" role="tab" id="arc-tab-${k}" aria-controls="arc-body" class="arc-tab${arcState.tab === k ? ' is-on' : ''}" data-arc-tab="${k}" aria-selected="${arcState.tab === k}" tabindex="${arcState.tab === k ? 0 : -1}">${l}</button>`).join('')}
    </div>
    <div class="arc-body" id="arc-body" role="tabpanel" aria-labelledby="arc-tab-${arcState.tab}" tabindex="0">${arcTabHtml(s, ctx, { values, missing })}</div>`;
}

function arcTabHtml(s, ctx, base) {
  const tab = arcState.tab;
  if (tab === 'overview') return arcOverview(s, ctx, base);
  if (tab === 'basic') return arcBasic(s, ctx);
  if (tab === 'timetable') return arcTimetable(s, ctx);
  if (tab === 'grade') return arcGrades(s, ctx);
  if (tab === 'award') return arcAwards(s, ctx);
  if (tab === 'activity') return arcActivities(s, ctx);
  return '';
}

function arcOverview(s, ctx, base) {
  const { archives, settings } = ctx;
  const term = arcState.term;
  const mine = archives.filter(a => (a.studentId || a.owner) === s.id && a.term === term);
  const grades = mine.filter(a => a.section === 'grade');
  const g = arcGpa(grades);
  const stat = (s.termStats || {})[term] || null;
  const done = mine.filter(a => a.status === '已通过').length;
  const pending = mine.filter(a => a.status === '待审核').length;
  const awards = mine.filter(a => a.section === 'award' && a.status === '已通过').length;
  const acts = mine.filter(a => a.section === 'activity' && a.status === '已通过').length;
  const honors = mine.filter(a => a.section === 'honor' && a.status === '已通过').length;
  const hours = mine.filter(a => a.section === 'activity' && a.status === '已通过')
    .reduce((n, a) => n + (Number(a.data?.hours) || 0), 0);

  const canFill = arcCanSubmit(s.id, settings);
  const returned = mine.filter(a => a.status === '已退回').length;
  /* 概览页默认不列条目，被退回的材料在这里提一句，避免学生只在「我的信息」里看不到 */
  const redoBar = returned && (user.role === '学生' || user.role === '班级管理员')
    ? `<div class="arc-fillbar is-reject">
        <div class="arc-fillbar-txt"><b>有 ${returned} 条材料被退回</b><span>点右侧按钮到「我的档案」，把状态筛选切到「已退回」，即可看到退回原因并修改后重新提交。</span></div>
        <div class="arc-fillbar-acts"><button class="button" data-to-archive="1">去处理</button></div>
      </div>` : '';
  const fillBar = user.role === '学生' || user.role === '班级管理员'
    ? (canFill.ok
      ? `<div class="arc-fillbar">
          <div class="arc-fillbar-txt"><b>${user.role === '学生' ? '这里是你的档案填报入口' : '可代该生补录档案'}</b><span>${user.role === '学生' ? '点下面的按钮即可新增条目，提交后进入「档案审核」等待管理员审核；审核通过才计入统计。' : '点下面的按钮为该生新增条目，提交后进入「档案审核」等待审核，审核通过才计入统计。'}</span></div>
          <div class="arc-fillbar-acts">
            <button class="button is-primary" data-arc-new="grade">＋ 成绩</button>
            <button class="button" data-arc-new="award">＋ 竞赛获奖</button>
            <button class="button" data-arc-new="activity">＋ 活动</button>
          </div>
        </div>`
      : `<div class="arc-fillbar is-mute">
          <div class="arc-fillbar-txt"><b>当前不可填报</b><span>${esc(canFill.why)}</span></div>
        </div>`)
    : '';

  return `
    ${fillBar}${redoBar}
    <div class="block-title">${esc(arcTermLabel(term))} 档案概览</div>
    <div class="block-title is-sub">学业</div>
    <div class="arc-ov">
      <div class="arc-ov-item"><span>加权绩点</span><b>${g.gpa !== null ? g.gpa.toFixed(2) : '—'}</b><small>4.0 制</small></div>
      <div class="arc-ov-item"><span>综测成绩</span><b>${arcNum(stat && stat.comprehensive) !== null ? arcNum(stat.comprehensive).toFixed(1) : '—'}</b><small>${stat && stat.rank ? '班级 ' + esc(stat.rank) : '未录入'}</small></div>
      <div class="arc-ov-item"><span>本期学分</span><b>${g.credit || 0}</b><small>${stat && stat.creditsTotal ? '计划 ' + esc(stat.creditsTotal) : '已通过课程'}</small></div>
    </div>
    <div class="block-title is-sub">成果</div>
    <div class="arc-ov">
      <div class="arc-ov-item"><span>竞赛获奖</span><b>${awards}</b><small>项（已审核）</small></div>
      <div class="arc-ov-item"><span>活动参与</span><b>${acts}</b><small>${hours} 学时</small></div>
      <div class="arc-ov-item"><span>班级荣誉</span><b>${honors}</b><small>项（已审核）</small></div>
    </div>
    <div class="arc-ov-foot">
      <span>本学期已归档 <b>${done}</b> 条</span>
      ${pending ? `<span class="is-warn">待审核 <b>${pending}</b> 条</span>` : '<span>全部审核完毕</span>'}
      ${settings.archivedTerms.includes(term) ? '<span class="is-lock">该学期已封存</span>' : ''}
    </div>
    <div class="block-title is-gap">五方向培养画像</div>
    <div class="arc-radar-wrap">
      ${base.missing.length
        ? `<div class="empty">${qtIcon('chart', 26)}缺少${base.missing.map(esc).join('、')}的已审核评分，暂不绘制完整雷达图</div>${qtDimList(base.values)}`
        : qtRadar([{ name: s.name, values: base.values }])}
    </div>
    <p class="arc-radar-note">五方向画像取自「培养记录」中已通过且有评分的条目；上方档案概览统计的是本学期的成绩、获奖、活动与荣誉，两套口径独立统计，互不换算。</p>`;
}

function arcBasic(s, ctx) {
  const meta = s.meta || {}, dorm = s.dorm || {};
  const rows = ARC_META_FIELDS.map(([k, label]) => `<div class="arc-kv"><span>${label}</span><b>${esc(arcDash(meta[k]))}</b></div>`).join('');
  const canEdit = user.role === '学院管理员';
  return `
    <div class="arc-sec-head">
      <div><h3>教务系统基本信息</h3><p class="sub">来源于教务系统，由学院管理员维护。</p></div>
      ${canEdit ? '<button class="button" id="arc-edit-basic">编辑教务与住宿</button>' : ''}
    </div>
    <div class="arc-kv-grid">${rows}</div>
    <div class="block-title">住宿信息</div>
    <div class="arc-dorm">
      <div class="arc-dorm-main">
        <div class="arc-kv"><span>楼栋</span><b>${esc(arcDash(dorm.building))}</b></div>
        <div class="arc-kv"><span>房间</span><b>${esc(arcDash(dorm.room))}</b></div>
        <div class="arc-kv"><span>床位</span><b>${esc(arcDash(dorm.bed))}</b></div>
        <div class="arc-kv"><span>宿舍电话</span><b>${esc(arcDash(dorm.phone))}</b></div>
      </div>
      ${dorm.note ? `<p class="sub">${esc(dorm.note)}</p>` : ''}
    </div>`;
}

function arcTimetable(s, ctx) {
  const mine = ctx.timetables.filter(t => (t.studentId || t.owner) === s.id);
  const terms = [...new Set(mine.map(t => t.term))].sort().reverse();
  if (!terms.length) {
    return `<div class="empty">${qtIcon('timetable', 28)}尚未导入课表<br><span class="sub">管理员可在「数据与账号 → 档案导入」上传教务系统导出的课表文件，系统按文件原样显示。</span></div>`;
  }
  const showTerm = terms.includes(arcState.term) ? arcState.term : terms[0];
  const tt = mine.find(t => t.term === showTerm);
  const matrix = Array.isArray(tt.matrix) ? tt.matrix : [];
  if (!matrix.length) return `<div class="empty">${qtIcon('timetable', 28)}该学期课表内容为空</div>`;

  const head = matrix[0] || [];
  const body = matrix.slice(1);
  return `
    <div class="arc-sec-head">
      <div><h3>课表 · ${esc(arcTermLabel(showTerm))}</h3><p class="sub">来源：${esc(tt.sourceFile || '导入文件')} · 按文件原始行列显示</p></div>
      ${terms.length > 1 ? `<label class="arc-term-pick"><span>课表学期</span><select id="arc-tt-term">${arcTermOptions(terms, showTerm)}</select></label>` : ''}
    </div>
    <p class="arc-tt-tip">表格较宽，可左右滑动查看完整课表</p>
    <div class="arc-tt-scroll">
      <table class="arc-tt">
        <thead><tr>${head.map((h, i) => `<th${i === 0 ? ' class="arc-tt-corner"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${body.map(row => `<tr>${(row || []).map((c, i) => i === 0
          ? `<th scope="row">${esc(c)}</th>`
          : `<td${c ? '' : ' class="is-empty"'}>${esc(String(c || '')).split('\n').map((line, li) =>
              li === 0 ? `<b>${esc(line)}</b>` : `<small>${esc(line)}</small>`).join('')}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function arcGrades(s, ctx) {
  const term = arcState.term;
  const mine = ctx.archives.filter(a => (a.studentId || a.owner) === s.id && a.section === 'grade' && a.term === term);
  const stat = (s.termStats || {})[term] || null;
  const g = arcGpa(mine);
  const canSubmit = arcCanSubmit(s.id, ctx.settings);
  if (!mine.length) {
    return `<div class="empty">${qtIcon('grade', 28)}该学期暂无成绩记录
      <br><span class="sub">可通过「档案导入」上传教务成绩单，或由管理员手动录入。</span>
      ${canSubmit.ok ? '<br><button class="button" data-arc-new="grade">＋ 录入一门成绩</button>' : ''}</div>`;
  }
  return `
    <div class="arc-metrics">
      <div class="arc-metric"><span>加权绩点</span><b>${g.gpa !== null ? g.gpa.toFixed(2) : '—'}</b></div>
      <div class="arc-metric"><span>加权均分</span><b>${g.mean !== null ? g.mean.toFixed(1) : '—'}</b></div>
      <div class="arc-metric"><span>已获学分</span><b>${g.credit}</b></div>
      <div class="arc-metric"><span>综测 / 排名</span><b>${arcNum(stat && stat.comprehensive) !== null ? arcNum(stat.comprehensive).toFixed(1) : '—'}<em>${stat && stat.rank ? esc(stat.rank) : ''}</em></b></div>
    </div>
    <div class="arc-sec-head">
      <div><h3>${esc(arcTermLabel(term))} 课程成绩</h3><p class="sub">共 ${mine.length} 门，仅统计已通过课程计入绩点。</p></div>
      ${canSubmit.ok ? '<button class="button" data-arc-new="grade">＋ 录入成绩</button>' : ''}
    </div>
    <div class="arc-table-wrap">
      <table class="arc-table is-clickable">
        <thead><tr><th>课程</th><th>类型</th><th class="num">学分</th><th class="num">成绩</th><th class="num">绩点</th><th>教师</th><th>状态</th><th class="arc-more-col">详情</th></tr></thead>
        <tbody>${mine.map(a => `<tr class="arc-row" data-entry="${esc(a.id)}">
          <td><b>${esc(a.title)}</b></td>
          <td>${esc(arcDash(a.data?.type))}</td>
          <td class="num">${esc(arcDash(a.data?.credit))}</td>
          <td class="num arc-score">${esc(arcDash(a.data?.score))}</td>
          <td class="num">${Number.isFinite(Number(a.data?.gpa)) ? Number(a.data.gpa).toFixed(1) : '—'}</td>
          <td>${esc(arcDash(a.data?.teacher))}</td>
          <td>${arcStatus(a.status)}</td>
          <td class="arc-more-col"><span class="arc-more">查看 ›</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>
    <p class="sub arc-table-tip">点任意一行查看该课程的完整信息（审核意见、提交与流转记录）。</p>`;
}

/* 队列行的关键指标摘要 */
function arcBrief(a) {
  const d = a.data || {};
  if (a.section === 'grade') return [d.score !== undefined && d.score !== '' ? d.score + ' 分' : '', d.credit ? d.credit + ' 学分' : ''].filter(Boolean).join(' · ');
  if (a.section === 'award') return [d.level, d.rank].filter(Boolean).join(' · ');
  if (a.section === 'activity') return [d.type, d.hours ? d.hours + ' 学时' : ''].filter(Boolean).join(' · ');
  return [d.level, d.target].filter(Boolean).join(' · ');
}

function arcCanDelete(a, settings) {
  if ((settings?.archivedTerms || []).includes(String(a.term))) return false;
  if (user.role.includes('管理员')) return true;
  if (a.status !== '待审核') return false;
  const first = (Array.isArray(a.history) ? a.history[0] : null) || {};
  return first.operator === user.name && (a.owner === user.id || a.studentId === user.id);
}

/* 列表卡只放摘要：标题 + 一行关键信息 + 状态；凭证、审核意见、流转记录都收进详情 */
function arcItem(a, ctx) {
  const d = a.data || {};
  const canReview = user.role.includes('管理员');
  const nAtt = Array.isArray(a.attachments) ? a.attachments.length : 0;
  const meta = a.section === 'award'
    ? [d.level, d.rank, d.organizer && '主办：' + d.organizer, a.date].filter(Boolean).map(esc).join(' · ')
    : a.section === 'activity'
      ? [d.type, d.role, d.hours && d.hours + ' 学时', a.date].filter(Boolean).map(esc).join(' · ')
      : [d.level, d.target, a.date].filter(Boolean).map(esc).join(' · ');
  return `<article class="arc-item is-compact" data-state="${esc(a.status || '待审核')}">
    <div class="arc-item-head">
      <div class="arc-item-title">
        <b>${esc(a.title)}</b>
        <small>${meta || '—'}</small>
      </div>
      ${arcStatus(a.status)}
    </div>
    <div class="arc-item-foot">
      <span class="arc-src">${nAtt ? nAtt + ' 份凭证 · ' : ''}${esc(a.source || '—')}</span>
      <span class="arc-item-acts">
        <button class="button is-mini is-ghost" data-arc-detail="${esc(a.id)}">详情</button>
        ${canReview && a.status === '待审核' ? `<button class="button is-mini" data-arc-review="${esc(a.id)}">审核</button>` : ''}
        ${a.status === '已退回' && ctx.settings && !(ctx.settings.archivedTerms || []).includes(String(a.term)) && arcCanSubmit(a.studentId || a.owner, ctx.settings).ok ? `<button class="button is-mini is-ghost" data-arc-redo="${esc(a.id)}">修改后重提</button>` : ''}
        ${arcCanDelete(a, ctx.settings) ? `<button class="button is-mini is-ghost" data-arc-del="${esc(a.id)}" data-arc-del-title="${esc(a.title)}">${canReview ? '删除' : '撤回'}</button>` : ''}
      </span>
    </div>
  </article>`;
}

/* 档案条目详情：成绩行 / 获奖卡 / 活动卡共用 */
const ARC_SECTION_CN = { grade: '课程成绩', award: '竞赛获奖', honor: '班级荣誉', activity: '活动参与' };

function arcEntryDetail(a, studentName) {
  const d = a.data || {};
  const pairs = [['所属学期', esc(arcTermLabel(a.term))], ['状态', arcStatus(a.status)]];
  if (a.section === 'grade') {
    pairs.push(
      ['课程类型', esc(arcDash(d.type))],
      ['学分', esc(arcDash(d.credit))],
      ['成绩', `<span class="arc-score">${esc(arcDash(d.score))}</span>`],
      ['绩点', Number.isFinite(Number(d.gpa)) ? Number(d.gpa).toFixed(1) : esc(arcDash(arcGradePoint(d.score)))],
      ['任课教师', esc(arcDash(d.teacher))]
    );
  } else if (a.section === 'award') {
    pairs.push(
      ['获奖级别', esc(arcDash(d.level))],
      ['获奖等次', esc(arcDash(d.rank))],
      ['团队角色', esc(arcDash(d.teamRole))],
      ['主办单位', esc(arcDash(d.organizer))],
      ['证书编号', esc(arcDash(d.certNo))],
      ['获奖日期', esc(arcDash(a.date))]
    );
  } else if (a.section === 'activity') {
    pairs.push(
      ['活动类别', esc(arcDash(d.type))],
      ['参与角色', esc(arcDash(d.role))],
      ['学时 / 时长', d.hours ? esc(d.hours) + ' 学时' : '—'],
      ['主办单位', esc(arcDash(d.organizer))],
      ['活动日期', esc(arcDash(a.date))]
    );
  } else if (a.section === 'honor') {
    pairs.push(
      ['荣誉级别', esc(arcDash(d.level))],
      ['荣誉对象', esc(arcDash(d.target))],
      ['授予日期', esc(arcDash(a.date))]
    );
  }
  const first = (Array.isArray(a.history) ? a.history[0] : null) || {};
  if (first.operator) pairs.push(['提交人', esc(first.operator)]);
  if (a.createdAt) pairs.push(['提交时间', esc(String(a.createdAt).slice(0, 16).replace('T', ' '))]);
  if (a.reviewer) pairs.push(['审核人', esc(a.reviewer)]);

  const scopeText = d.scope || (a.section === 'grade' ? '' : '');
  openDetail({
    title: a.title,
    sub: esc((ARC_SECTION_CN[a.section] || '档案条目') + ' · ' + [studentName, arcTermLabel(a.term)].filter(Boolean).join(' · ')),
    html: dtlKV(pairs) +
      (scopeText ? dtlSec('说明', dtlP(scopeText)) : '') +
      (a.section === 'grade' ? '' : dtlSec('凭证材料', dtlImages(a.attachments, a.section === 'award' ? '未上传凭证' : '该类条目无需凭证'))) +
      (a.reviewNote ? `<section class="dtl-sec"><h3>审核意见</h3><div class="dtl-note">${esc(a.reviewNote)}${a.reviewer ? '（' + esc(a.reviewer) + '）' : ''}</div></section>` : '') +
      dtlSec('流转记录', dtlHistory(a.history)) +
      `<p class="sub dtl-src">数据来源：${esc(a.source || '—')}</p>`
  });
}

function arcAwards(s, ctx) {
  const term = arcState.term;
  const mine = ctx.archives.filter(a => (a.studentId || a.owner) === s.id && a.term === term);
  const awards = mine.filter(a => a.section === 'award');
  const honors = mine.filter(a => a.section === 'honor');
  const can = arcCanSubmit(s.id, ctx.settings);
  return `
    <div class="arc-sec-head">
      <div><h3>竞赛获奖 · ${esc(arcTermLabel(term))}</h3><p class="sub">${awards.length} 条，凭证图片可点击放大核验。</p></div>
      ${can.ok ? '<button class="button is-primary" data-arc-new="award">＋ 填报获奖</button>' : ''}
    </div>
    ${awards.length ? `<div class="arc-list">${awards.map(a => arcItem(a, ctx)).join('')}</div>`
      : `<div class="empty">${qtIcon('cert', 26)}该学期暂无竞赛获奖记录</div>`}
    <div class="arc-sec-head is-gap">
      <div><h3>班级荣誉 · ${esc(arcTermLabel(term))}</h3><p class="sub">${honors.length} 条集体荣誉。</p></div>
      ${can.ok ? '<button class="button" data-arc-new="honor">＋ 填报荣誉</button>' : ''}
    </div>
    ${honors.length ? `<div class="arc-list">${honors.map(a => arcItem(a, ctx)).join('')}</div>`
      : `<div class="empty">${qtIcon('honor', 26)}该学期暂无班级荣誉记录</div>`}`;
}

function arcActivities(s, ctx) {
  const term = arcState.term;
  const mine = ctx.archives.filter(a => (a.studentId || a.owner) === s.id && a.section === 'activity' && a.term === term);
  const can = arcCanSubmit(s.id, ctx.settings);
  const hours = mine.filter(a => a.status === '已通过').reduce((n, a) => n + (Number(a.data?.hours) || 0), 0);
  return `
    <div class="arc-sec-head">
      <div><h3>活动参与 · ${esc(arcTermLabel(term))}</h3><p class="sub">${mine.length} 条记录，已审核累计 ${hours} 学时。</p></div>
      ${can.ok ? '<button class="button is-primary" data-arc-new="activity">＋ 填报活动</button>' : ''}
    </div>
    ${mine.length ? `<div class="arc-list">${mine.map(a => arcItem(a, ctx)).join('')}</div>`
      : `<div class="empty">${qtIcon('activities', 26)}该学期暂无活动参与记录</div>`}`;
}

/* 当前身份能否为该学生提交条目 */
function arcCanSubmit(studentId, settings) {
  if (settings.archivedTerms.includes(arcState.term)) return { ok: false, why: '该学期已封存，只可查看' };
  if (user.role === '学院管理员') return { ok: true };
  if (user.role === '学生') {
    if (user.id !== studentId) return { ok: false, why: '只能填报本人档案' };
    return settings.allowStudentSubmit ? { ok: true } : { ok: false, why: '学生填报通道已关闭' };
  }
  if (user.role === '班级管理员') return settings.allowClassSubmit ? { ok: true } : { ok: false, why: '班级填报通道已关闭' };
  return { ok: false, why: '当前角色不可填报' };
}

/* ============================================================
   学生成长档案（覆盖 charts.js 版本）
   ============================================================ */
renderProfiles = async function (c) {
  const [students, records, archives, timetables, settings] = await Promise.all([
    get('students'), get('records'), get('archives'), get('timetables'), api('settings')
  ]);
  const terms = arcCollectTerms(settings, archives, timetables, students);
  if (!arcState.term || !terms.includes(arcState.term)) arcState.term = settings.currentTerm || terms[0];

  const canEdit = user.role === '学院管理员';
  const scored = students.map(s => ({ s, values: legacyScores(s.id, records) }));
  const complete = scored.filter(x => x.values.every(v => v !== null));
  const keep = arcState.student && students.find(s => s.id === arcState.student);
  const pick = keep || (complete[0] || scored[0] || {}).s;

  const PROF_HEAD = {
    学生: ['我的信息', '本人档案与培养记录；在下方档案分区可补录成绩、竞赛获奖与活动，提交后等待审核。'],
    导师: ['我的学生', '名下学生的教务信息、课表、成绩与获奖记录，点条目可查看每条明细与审核意见。'],
    班级管理员: ['本班学生', '本班学生的档案与培养记录，可按学期查看并审核待审核条目。'],
    学院管理员: ['学生档案', '教务信息、课表、成绩、竞赛获奖与活动记录，按学期归档并逐块审核；缺失方向不视为零分。']
  };
  const [profTitle, profSub] = PROF_HEAD[user.role] || PROF_HEAD['学院管理员'];
  c.innerHTML = head(profTitle, profSub) +
    `<div class="profile-layout">
      <section class="card">
        <div class="viz-head"><div><h2>${user.role === '学生' ? '本人' : '可查看的学生'}</h2><p class="sub">${user.role === '学生' ? '按学期查看本人档案' : students.length + ' 人 · 按档案条目数排序'}</p></div></div>
        <div class="profile-toolbar">
          <input id="profile-search" placeholder="搜索姓名、学号、班级">
          ${canEdit ? '<button class="button" id="profile-add">新增</button>' : ''}
        </div>
        <div id="profile-list">${students.length ? [...scored].sort((a, b) =>
            archives.filter(x => (x.studentId || x.owner) === b.s.id).length -
            archives.filter(x => (x.studentId || x.owner) === a.s.id).length)
          .map(({ s }, i) => {
            const n = archives.filter(x => (x.studentId || x.owner) === s.id).length;
            const pend = archives.filter(x => (x.studentId || x.owner) === s.id && x.status === '待审核').length;
            const ok = legacyScores(s.id, records).every(v => v !== null);
            return `<button class="profile-person" data-profile="${esc(s.id)}" data-name="${esc((s.name + ' ' + s.id + ' ' + (s.className || '')).toLowerCase())}">
              ${qtAvatar(s.name, i)}
              <span class="pa-main"><b>${esc(s.name)}</b><small>${esc(s.id)} · ${n} 条档案</small></span>
              ${pend ? `<span class="tag is-warn" title="${pend} 条待审核">${pend}</span>` : (ok ? '' : '<span class="tag is-warn" title="部分方向缺少已审核评分">待补</span>')}
            </button>`;
          }).join('') : '<p class="sub">暂无可见学生</p>'}</div>
      </section>
      <section class="card" id="profile-detail"><div class="empty">${students.length
        ? qtIcon('user', 26) + '请选择学生查看个人档案'
        : qtIcon('user', 26) + '你的账号已开通，但还没有个人档案' + (user.role === '学生'
          ? '<div class="empty-act"><button class="button is-primary" id="profile-create" type="button">创建我的档案</button></div>'
          : '<div class="empty-act"><p class="sub">请联系学院管理员先导入你的学生名册信息。</p></div>')}</div></section>
    </div>`;

  const detail = $('#profile-detail');
  const ctx = { archives, timetables, settings, records, terms };

  const render = id => {
    const s = students.find(x => x.id === id);
    if (!s) return;
    arcState.student = id;
    ctx.idx = students.indexOf(s);
    const values = legacyScores(s.id, records);
    const missing = legacyDimensions.filter((_, i) => values[i] === null);
    document.querySelectorAll('[data-profile]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.profile === id)));
    detail.innerHTML = arcDetailShell(s, ctx);
    qtPaint(detail);
    // ===== 新增：档案导出按钮 =====
    const exportBtn = detail.querySelector('#arc-export-btn');
    if (exportBtn) {
      exportBtn.onclick = () => {
        const link = document.createElement('a');
        link.href = sidUrl(`/api/archive-export/${encodeURIComponent(s.id)}`);
        link.download = `${s.name}-档案.html`;
        link.click();
      };
    }
    /* 学期切换 */
    const termSel = $('#arc-term');
    if (termSel) termSel.onchange = () => { arcState.term = termSel.value; render(id); };
    /* Tab 切换（支持左右方向键 / Home / End） */
    const tabBtns = [...detail.querySelectorAll('[data-arc-tab]')];
    tabBtns.forEach((btn, i) => {
      btn.onclick = () => { arcState.tab = btn.dataset.arcTab; render(id); };
      btn.onkeydown = e => {
        let to = -1;
        if (e.key === 'ArrowRight') to = (i + 1) % tabBtns.length;
        else if (e.key === 'ArrowLeft') to = (i - 1 + tabBtns.length) % tabBtns.length;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = tabBtns.length - 1;
        if (to < 0) return;
        e.preventDefault();
        arcState.tab = tabBtns[to].dataset.arcTab;
        render(id);
        const next = detail.querySelector(`[data-arc-tab="${arcState.tab}"]`);
        if (next) next.focus();
      };
    });
    /* 课表学期切换 */
    const ttSel = $('#arc-tt-term');
    if (ttSel) ttSel.onchange = () => { arcState.term = ttSel.value; render(id); };
    /* 编辑教务信息 */
    const eb = $('#arc-edit-basic');
    if (eb) eb.onclick = () => arcBasicEditor(s);
    /* 新增条目 */
    detail.querySelectorAll('[data-arc-new]').forEach(btn => {
      btn.onclick = () => arcEditor(btn.dataset.arcNew, { studentId: id, term: arcState.term, terms: ctx.terms });
    });
    detail.querySelectorAll('[data-to-archive]').forEach(btn => {
      btn.onclick = () => show('archive');
    });
    /* 条目详情（成绩行 / 获奖卡 / 活动卡） */
    detail.querySelectorAll('[data-entry], [data-arc-detail]').forEach(el => {
      el.onclick = ev => {
        if (ev.target.closest('[data-arc-review], [data-arc-del], [data-arc-redo]')) return;
        const id = el.dataset.entry || el.dataset.arcDetail;
        const a = ctx.archives.find(x => x.id === id);
        if (a) arcEntryDetail(a, s.name);
      };
    });
    /* 条目审核 / 删除 */
    detail.querySelectorAll('[data-arc-review]').forEach(btn => {
      btn.onclick = () => arcReviewDialog(btn.dataset.arcReview, () => render(id));
    });
    detail.querySelectorAll('[data-arc-del]').forEach(btn => {
      btn.onclick = () => arcDeleteDialog(btn.dataset.arcDel, btn.dataset.arcDelTitle, () => refreshAfterDelete(id));
    });
    detail.querySelectorAll('[data-arc-redo]').forEach(btn => {
      btn.onclick = () => {
        const a = ctx.archives.find(x => x.id === btn.dataset.arcRedo);
        if (a) arcEditor(a.section, { term: a.term, studentId: a.studentId || a.owner, terms: ctx.terms, prefill: a });
      };
    });
  };

  /* 删除后：重新拉取档案、局部刷新详情与左侧计数，不重建整页 */
  const refreshAfterDelete = async id => {
    const [arch2, tt2] = await Promise.all([get('archives'), get('timetables')]);
    ctx.archives = arch2;
    ctx.timetables = tt2;
    ctx.terms = arcCollectTerms(ctx.settings, arch2, tt2, students);
    render(id);
    document.querySelectorAll('[data-profile]').forEach(b => {
      const sid = b.dataset.profile;
      const n = arch2.filter(x => (x.studentId || x.owner) === sid).length;
      const small = b.querySelector('.pa-main small');
      if (small) small.textContent = sid + ' · ' + n + ' 条档案';
    });
  };

  document.querySelectorAll('[data-profile]').forEach(b => b.onclick = () => render(b.dataset.profile));
  const search = $('#profile-search');
  if (search) search.oninput = () => {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll('[data-profile]').forEach(b => { b.hidden = !!q && !b.dataset.name.includes(q); if (!b.hidden) visible++; });
    let hint = $('#profile-empty');
    if (q && !visible) {
      if (!hint) {
        hint = document.createElement('p');
        hint.id = 'profile-empty';
        hint.className = 'sub arc-search-empty';
        $('#profile-list').appendChild(hint);
      }
      hint.textContent = '没有匹配「' + search.value.trim() + '」的学生';
    } else if (hint) hint.remove();
  };
  if ($('#profile-add')) $('#profile-add').onclick = () => studentEditor();
  const createBtn = $('#profile-create');
  if (createBtn) createBtn.onclick = () => studentEditor({ id: user.id, name: user.name });
  qtPaint(c);
  if (pick) render(pick.id);
};

/* ============================================================
   教务与住宿编辑
   ============================================================ */
function arcBasicEditor(s) {
  const meta = s.meta || {}, dorm = s.dorm || {};
  const inp = (scope, k, label, val, type = 'text') =>
    `<label>${label}<input name="${scope}.${k}" type="${type}" value="${esc(val || '')}"></label>`;
  const metaHtml = ARC_META_FIELDS.map(([k, l]) => inp('meta', k, l, meta[k], k === 'birthDate' || k === 'enrollDate' || k === 'graduateDate' ? 'date' : 'text')).join('');
  const dormHtml = [['building', '楼栋'], ['room', '房间'], ['bed', '床位'], ['phone', '宿舍电话'], ['note', '备注']]
    .map(([k, l]) => inp('dorm', k, l, dorm[k])).join('');
  dialog('编辑教务与住宿信息', `<form class="arc-form-grid">
      ${field('name', '姓名')}
      ${field('className', '班级')}
      ${field('college', '学院')}
      ${field('major', '专业')}
      ${field('year', '年级')}
      ${metaHtml}
      ${dormHtml}
      <button class="primary">保存</button>
    </form>`, v => {
    const meta = {}, dm = {};
    Object.keys(v).forEach(key => {
      const [scope, k] = key.split('.');
      if (scope === 'meta') meta[k] = v[key];
      if (scope === 'dorm') dm[k] = v[key];
    });
    return api('profile-action', {
      method: 'POST',
      body: JSON.stringify({
        action: 'student-save', id: s.id, name: v.name, className: v.className,
        college: v.college, major: v.major, year: v.year, meta, dorm: dm
      })
    });
  });
}

/* ============================================================
   条目填报（学生 / 班级管理员 / 管理员共用）
   ============================================================ */
function arcEditor(section, opt) {
  const def = ARC_SECTIONS.find(x => x.key === section);
  if (!def) return;
  const term = opt.term || arcState.term;
  const pre = opt.prefill || null;
  const pd = (pre && pre.data) || {};
  const picked = [];
  /* 修改后重提：把原条目的凭证带回来，避免重新上传 */
  if (pre && section === 'award' && Array.isArray(pre.attachments)) {
    pre.attachments.forEach(x => picked.push({ id: x.id, name: x.name, mime: x.mime, size: x.size }));
  }
  const termList = (Array.isArray(opt.terms) && opt.terms.length ? opt.terms : [term]).slice().sort().reverse();
  const termField = `<label>所属学期<select name="term">${arcTermOptions(termList, pre ? String(pre.term) : term)}</select></label>`;
  const dateField = field('date', '发生日期', false, 'date', pre ? pre.date : '');
  /* 带初值的下拉：重提时把原来选的级别/等次原样选中 */
  const sel = (name, label, opts, cur) => `<label>${label}<select name="${name}">${opts.map(o => `<option${String(o) === String(cur || '') ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
  const tip = pre ? `<p class="sub">正在修改已退回的条目「${esc(pre.title || '')}」，提交后原条目会被替换为新的待审核条目。</p>` : '';
  /* 原条目若没留下可用凭证，提前说明，避免提交时才被拦 */
  const attTip = (pre && section === 'award' && !(Array.isArray(pre.attachments) ? pre.attachments.length : 0))
    ? '<p class="sub is-warn">原条目没有可用凭证，请在下方重新上传获奖凭证。</p>' : '';

  let body = '';
  if (section === 'grade') {
    body = tip + field('title', '课程名称', true, 'text', pre ? pre.title : '') + sel('type', '课程类型', ['必修', '选修', '实践'], pd.type)
      + field('credit', '学分', false, 'number', pd.credit) + field('score', '成绩（0—100）', true, 'number', pd.score)
      + field('teacher', '任课教师', false, 'text', pd.teacher) + dateField;
  } else if (section === 'award') {
    body = tip + attTip + field('title', '竞赛名称', true, 'text', pre ? pre.title : '') + sel('level', '获奖级别', ['国家级', '省级', '校级', '院级'], pd.level)
      + sel('rank', '获奖等次', ['一等奖', '二等奖', '三等奖', '优秀奖', '优胜奖', '金奖', '银奖', '铜奖'], pd.rank)
      + field('organizer', '主办单位', false, 'text', pd.organizer) + field('certNo', '证书编号', false, 'text', pd.certNo)
      + sel('teamRole', '团队角色', ['个人', '队长', '队员'], pd.teamRole) + dateField
      + `<div class="arc-upload">
          <span class="arc-upload-label" id="arc-upload-label">获奖凭证（必填，可一次选择多张，支持 JPG/PNG/WebP，自动压缩）</span>
          <input type="file" id="arc-file" accept="image/jpeg,image/png,image/webp" multiple aria-labelledby="arc-upload-label">
          <div id="arc-file-box" class="arc-file-box"></div>
        </div>`;
  } else if (section === 'activity') {
    body = tip + field('title', '活动名称', true, 'text', pre ? pre.title : '') + sel('type', '活动类别', ['学术科技', '志愿服务', '社会实践', '社会工作', '文体活动', '实习实践'], pd.type)
      + sel('role', '参与角色', ['参与者', '负责人', '骨干成员'], pd.role)
      + field('hours', '学时 / 时长', false, 'number', pd.hours) + field('organizer', '主办单位', false, 'text', pd.organizer) + dateField;
  } else {
    body = tip + field('title', '荣誉名称', true, 'text', pre ? pre.title : '') + sel('level', '荣誉级别', ['国家级', '省级', '校级', '院级'], pd.level)
      + sel('target', '荣誉对象', ['班级', '个人', '集体'], pd.target)
      + `<label>说明<textarea name="scope" rows="2">${esc(pd.scope || '')}</textarea></label>` + dateField;
  }

  dialog((pre ? '修改并重新提交 · ' : '填报') + def.label, `<form>${termField}${body}<button class="primary">${pre ? '提交修改（重新进入审核）' : '提交（进入审核）'}</button></form>`, async v => {
    const data = { type: v.type, level: v.level, rank: v.rank, organizer: v.organizer, certNo: v.certNo, teamRole: v.teamRole, role: v.role, hours: v.hours, target: v.target, scope: v.scope, teacher: v.teacher, credit: v.credit, score: v.score, course: v.title };
    if (section === 'grade') { data.gpa = arcGradePoint(v.score); }
    if (section === 'award' && !picked.length) throw Error('竞赛获奖必须上传获奖凭证');
    await api('archive-action', {
      method: 'POST',
      body: JSON.stringify({
        action: 'submit', studentId: opt.studentId, section, term: v.term || term, redoId: pre ? pre.id : undefined,
        title: v.title, date: v.date, data,
        attachments: picked.map(p => ({ id: p.id, name: p.name, mime: p.mime, size: p.size }))
      })
    });
    /* 提交后自动切到对应分区，让填报人立刻看到刚提交的条目 */
    arcState.tab = section === 'honor' ? 'award' : section;
  });

  const fileInput = document.querySelector('#dialog-content #arc-file');
  const box = document.querySelector('#dialog-content #arc-file-box');
  if (fileInput && box) {
    const paintBox = () => {
      if (!picked.length) { box.innerHTML = ''; return; }
      box.innerHTML = picked.map((p, i) => `<div class="arc-file-item">
          <img src="${esc(sidUrl(p.url || '/api/attachment/' + encodeURIComponent(p.id)))}" alt="${esc(p.name)} 预览">
          <div><b>${esc(p.name)}</b><small>${(p.size / 1024).toFixed(0)} KB · 已上传</small></div>
          <button type="button" class="button is-mini" data-file-del="${i}">移除</button>
        </div>`).join('');
      box.querySelectorAll('[data-file-del]').forEach(b => {
        b.onclick = () => { picked.splice(Number(b.dataset.fileDel), 1); paintBox(); };
      });
    };
    paintBox();   /* 修改后重提时把原有凭证先画出来 */
    fileInput.onchange = async () => {
      const files = [...(fileInput.files || [])];
      if (!files.length) return;
      for (const f of files) {
        box.insertAdjacentHTML('beforeend', '<p class="sub" data-uploading="1">正在上传 ' + esc(f.name) + '…</p>');
        try {
          const prepared = await arcPrepareImage(f);
          const r = await api('attachment', {
            method: 'POST',
            body: JSON.stringify({ owner: opt.studentId, name: prepared.name, mime: prepared.mime, data: prepared.data })
          });
          picked.push(r);
        } catch (err) {
          notify(f.name + '：' + err.message);
        }
      }
      fileInput.value = '';
      paintBox();
    };
  }
}

/* 前端压缩：长边 1600、质量 0.82，控制请求体大小 */
async function arcPrepareImage(file) {
  const name = file.name || '凭证.jpg';
  const type = file.type || 'image/jpeg';
  const toB64 = f => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
    fr.onerror = () => reject(Error('读取图片失败'));
    fr.readAsDataURL(f);
  });
  if (!/^image\/(jpeg|png|webp)$/.test(type)) {
    if (type === 'image/gif' || type === 'image/svg+xml') {
      return { name, mime: type, data: await toB64(file) };
    }
    throw Error('请选择 JPG、PNG 或 WebP 图片');
  }
  if (file.size <= 900 * 1024) return { name, mime: type, data: await toB64(file) };
  const bmp = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  const dataUrl = cv.toDataURL('image/jpeg', 0.82);
  return { name: name.replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg', data: dataUrl.split(',')[1] };
}

/* ============================================================
   审核 / 删除（局部刷新，不整页重渲染）
   ============================================================ */
/* 与 app.js 的 dialog() 同构，但提交后只执行 refresh()，不调用 show()，
   以免把整页 DOM 重建、把滚动位置和当前分页状态打回原点。 */
function arcDialog(title, html, submit, refresh) {
  $('#dialog-title').textContent = title;
  $('#dialog-content').innerHTML = html;
  const msg = $('#dialog-msg');
  if (msg) { msg.hidden = true; msg.textContent = ''; msg.className = 'dialog-msg'; }
  const showMsg = (t, bad) => {
    if (!msg) { notify(t); return; }
    msg.textContent = t; msg.hidden = false; msg.className = 'dialog-msg' + (bad ? ' bad' : '');
  };
  $('#dialog').showModal();
  const f = $('#dialog-content form');
  if (f) {
    /* 与 app.js 的 dialog() 一致：关掉浏览器自带气泡，只在提交时标出第一个空字段 */
    f.setAttribute('novalidate', '');
    f.addEventListener('input', e => { if (e.target.classList) e.target.classList.remove('field-invalid'); });
    f.addEventListener('change', e => { if (e.target.classList) e.target.classList.remove('field-invalid'); });
    f.onsubmit = async e => {
      e.preventDefault();
      const bad = f.querySelector(':invalid');
      if (bad) {
        f.querySelectorAll('.field-invalid').forEach(el => el.classList.remove('field-invalid'));
        bad.classList.add('field-invalid');
        const lb = bad.closest('label');
        const raw = lb && lb.firstChild && lb.firstChild.nodeType === 3 ? lb.firstChild.nodeValue : (lb ? lb.textContent : '');
        showMsg((bad.tagName === 'SELECT' ? '请选择「' : '请填写「') + String(raw || bad.name).replace(/\*/g, '').replace('（选填）', '').trim().slice(0, 20) + '」', true);
        try { bad.focus(); } catch (_) {}
        return;
      }
      const btn = f.querySelector('button.primary');
      if (btn) btn.disabled = true;
      try {
        await submit(Object.fromEntries(new FormData(f)));
        $('#dialog').close();
        notify('已保存');
        if (refresh) await refresh();
      } catch (err) {
        showMsg(err.message || '保存失败', true);
        if (btn) btn.disabled = false;
      }
    };
  }
}

function arcReviewDialog(id, refresh) {
  arcDialog('审核档案条目', `<form>
      <label>审核结果<select name="status"><option>已通过</option><option>已退回</option></select></label>
      <label>审核意见<textarea name="note" rows="3" placeholder="通过可留空；退回请说明需补充的材料"></textarea></label>
      <button class="primary">保存审核</button></form>`, async v => {
    await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'review', id, status: v.status, note: v.note }) });
  }, refresh);
}

function arcDeleteDialog(id, title, refresh) {
  arcDialog('确认删除档案条目', `<form>
      <p class="sub">将删除「${esc(title || '该条目')}」及其关联的凭证图片，操作不可撤销。</p>
      <label>删除原因<span class="opt">（选填，写入操作记录）</span><input name="note"></label>
      <button class="primary">确认删除</button></form>`, async v => {
    await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'delete', id, note: v.note || '' }) });
  }, refresh);
}

/* ============================================================
   档案填报与审核页
   ============================================================ */
async function renderArchive(c) {
  const [archives, students, settings, timetables] = await Promise.all([
    get('archives'), get('students'), api('settings'), get('timetables')
  ]);
  const terms = arcCollectTerms(settings, archives, timetables, students);
  if (!arcState.term || !terms.includes(arcState.term)) arcState.term = settings.currentTerm || terms[0];
  const isAdmin = user.role === '学院管理员' || user.role === '班级管理员';
  const term = arcState.term;
  let mine = archives.filter(a => a.term === term);
  const pending = mine.filter(a => a.status === '待审核');
  const passed = mine.filter(a => a.status === '已通过');
  const returned = mine.filter(a => a.status === '已退回');
  const nameOf = id => (students.find(s => s.id === id) || {}).name || id;
  const canSeed = user.role === '学院管理员';
  if (arcState.status === null) arcState.status = isAdmin ? '待审核' : '';

  const ARC_TITLE = { 学院管理员: '档案审核', 班级管理员: '本班档案', 导师: '学生档案', 学生: '我的档案' };
  const ARC_SUB = {
    学院管理员: '成绩、竞赛获奖、活动、班级荣誉按学期归档，分块独立审核；退回只影响单条内容。',
    班级管理员: '只显示本班学生的档案条目，可按类别与状态筛选后逐条审核。',
    导师: '只显示名下学生的档案条目，可逐条查看明细与审核意见；审核由学院或班级管理员完成。',
    学生: '按学期查看本人档案与审核进度；补录请到「我的信息」页，在档案分区点「＋成绩 / ＋竞赛获奖 / ＋活动」提交。'
  };
  c.innerHTML = head(ARC_TITLE[user.role] || '档案审核', ARC_SUB[user.role] || ARC_SUB['学院管理员'],
    canSeed ? '<button class="button" id="arc-seed" title="为现有学生生成演示用的教务、课表、成绩与获奖数据">生成演示档案</button>' : '') +
    (!isAdmin && user.role === '学生' ? `<section class="card arc-guide">
        <div class="arc-guide-body">${qtIcon('archive', 30)}
          <div><h2>需要补录？到「我的信息」页提交</h2>
          <p class="sub">本页汇总你已提交的条目和审核状态，不能直接修改。补录成绩、竞赛获奖或活动，请到「我的信息」选择本人后点「＋成绩 / ＋竞赛获奖 / ＋活动」，提交后回到本页查看进度。</p></div>
        </div>
        <button class="button is-primary" id="arc-go-fill">去填报</button>
      </section>` : '') +
    `<section class="card">
      <div class="arc-toolbar">
        <label class="arc-term-pick"><span>学期</span><select id="arc-page-term">${arcTermOptions(terms, term)}</select></label>
        <label class="arc-term-pick"><span>分块</span><select id="arc-page-sec">
          <option value="all">全部</option>
          ${ARC_SECTIONS.map(s => `<option value="${s.key}">${s.label}</option>`).join('')}
        </select></label>
        <label class="arc-term-pick"><span>状态</span><select id="arc-page-status">
          <option value="">全部</option><option value="待审核">待审核</option><option value="已通过">已通过</option><option value="已退回">已退回</option>
        </select></label>
        <div class="arc-toolbar-note">
          ${settings.archivedTerms.includes(term) ? '<span class="arc-chip is-lock">该学期已封存·只读</span>' : '<span class="arc-chip">可填报</span>'}
          ${settings.allowStudentSubmit ? '' : '<span class="arc-chip is-warn">学生填报已关闭</span>'}
        </div>
      </div>
      <div class="arc-stats">
        <div class="arc-stat"><span>待审核</span><b>${pending.length}</b></div>
        <div class="arc-stat"><span>已通过</span><b>${passed.length}</b></div>
        <div class="arc-stat"><span>已退回</span><b>${returned.length}</b></div>
        <div class="arc-stat"><span>合计</span><b>${mine.length}</b></div>
      </div>
      ${isAdmin ? `<div class="arc-bulk" id="arc-bulk">
        <label class="arc-check"><input type="checkbox" id="arc-check-all"><span id="arc-check-all-label">全选待审核</span></label>
        <button class="button" id="arc-bulk-pass" disabled>批量通过</button>
        <button class="button" id="arc-bulk-back" disabled>批量退回</button>
        <button class="button is-mini is-ghost" id="arc-bulk-clear" disabled>清空选择</button>
        <span class="arc-bulk-count" id="arc-bulk-count">未选择</span>
      </div>` : ''}
      <div id="arc-queue"></div>
    </section>`;

  const queue = $('#arc-queue');
  const filtered = () => mine.filter(a => (arcState.sec === 'all' || a.section === arcState.sec) && (!arcState.status || a.status === arcState.status));
  const allPending = () => filtered().filter(a => a.status === '待审核');
  /* 已退回条目：本人可改后重提，管理员不需要这个入口 */
  const canRedo = (a, sid) => {
    if (a.status !== '已退回' || isAdmin) return false;
    if (settings.archivedTerms.includes(String(a.term))) return false;
    if (user.role === '学生') return user.id === sid && !!settings.allowStudentSubmit;
    if (user.role === '班级管理员') return !!settings.allowClassSubmit;
    return false;
  };

  const paintQueue = () => {
    const rows = filtered();
    if (!rows.length) {
      queue.innerHTML = `<div class="empty">${qtIcon('archive', 26)}该筛选条件下暂无档案条目${arcState.status ? '，可把「状态」切换为「全部」查看' : ''}</div>`;
      syncBulk();
      return;
    }
    const pages = Math.max(1, Math.ceil(rows.length / ARC_PAGE_SIZE));
    if (arcState.page > pages - 1) arcState.page = 0;
    const pageRows = rows.slice(arcState.page * ARC_PAGE_SIZE, (arcState.page + 1) * ARC_PAGE_SIZE);
    const groups = ARC_SECTIONS.map(s => ({ s, rows: pageRows.filter(a => a.section === s.key) })).filter(g => g.rows.length);
    queue.innerHTML = groups.map(g => `<div class="arc-group">
        <div class="arc-group-head"><h3>${g.s.label}</h3><span class="group-meta">${g.rows.length} 条</span></div>
        <div class="arc-queue-list">${g.rows.map(a => {
          const sid = a.studentId || a.owner;
          const label = nameOf(sid) + ' ' + sid + ' 的「' + a.title + '」';
          return `<div class="arc-queue-row" data-state="${esc(a.status)}">
            ${isAdmin && a.status === '待审核' ? `<label class="arc-check"><input type="checkbox" class="arc-pick" value="${esc(a.id)}" aria-label="选择 ${esc(label)}"${arcState.picks.has(a.id) ? ' checked' : ''}><span class="sr-only">选择 ${esc(label)}</span></label>` : '<span class="arc-check-ph"></span>'}
            <div class="arc-q-main">
              <b>${esc(a.title)}</b>
              <small>${esc(nameOf(sid))} · ${esc(sid)} · ${esc(a.date || '—')}${arcBrief(a) ? ' · ' + esc(arcBrief(a)) : ''} · ${esc(a.source || '—')}</small>
            </div>
            ${arcThumbs(a.attachments)}
            ${arcStatus(a.status)}
            <span class="arc-q-acts">
              <button class="button is-mini is-ghost" data-arc-detail="${esc(a.id)}">详情</button>
              ${isAdmin && a.status === '待审核' ? `<button class="button is-mini" data-arc-review="${esc(a.id)}">审核</button>` : ''}
              ${arcCanDelete(a, settings) ? `<button class="button is-mini is-ghost" data-arc-del="${esc(a.id)}" data-arc-del-title="${esc(a.title)}">${isAdmin ? '删除' : '撤回'}</button>` : ''}
              ${canRedo(a, sid) ? `<button class="button is-mini is-ghost" data-arc-redo="${esc(a.id)}">修改后重提</button>` : ''}
            </span>
          </div>`;
        }).join('')}</div>
      </div>`).join('');
    queue.insertAdjacentHTML('beforeend', `<div class="arc-pager">
        <span class="arc-pager-info">共 <b>${rows.length}</b> 条 · 第 ${arcState.page + 1} / ${pages} 页</span>
        <button class="button is-mini" id="arc-prev"${arcState.page === 0 ? ' disabled' : ''}>‹ 上一页</button>
        <button class="button is-mini" id="arc-next"${arcState.page >= pages - 1 ? ' disabled' : ''}>下一页 ›</button>
      </div>`);
    queue.querySelectorAll('[data-arc-detail]').forEach(btn => {
      btn.onclick = () => {
        const a = mine.find(x => x.id === btn.dataset.arcDetail);
        if (a) arcEntryDetail(a, nameOf(a.studentId || a.owner));
      };
    });
    queue.querySelectorAll('[data-arc-redo]').forEach(btn => {
      btn.onclick = () => {
        const a = mine.find(x => x.id === btn.dataset.arcRedo);
        if (a) arcEditor(a.section, { term: a.term, studentId: a.studentId || a.owner, terms, prefill: a });
      };
    });
    queue.querySelectorAll('[data-arc-review]').forEach(b => {
      b.onclick = () => arcReviewDialog(b.dataset.arcReview, reload);
    });
    queue.querySelectorAll('[data-arc-del]').forEach(b => {
      b.onclick = () => arcDeleteDialog(b.dataset.arcDel, b.dataset.arcDelTitle, reload);
    });
    const prev = queue.querySelector('#arc-prev'), next = queue.querySelector('#arc-next');
    if (prev) prev.onclick = () => { arcState.page--; paintQueue(); };
    if (next) next.onclick = () => { arcState.page++; paintQueue(); };
    syncBulk();
  };

  const syncBulk = () => {
    const picks = [...arcState.picks];
    const passBtn = $('#arc-bulk-pass'), backBtn = $('#arc-bulk-back'), clearBtn = $('#arc-bulk-clear'), cnt = $('#arc-bulk-count');
    if (passBtn) passBtn.disabled = !picks.length;
    if (backBtn) backBtn.disabled = !picks.length;
    if (clearBtn) clearBtn.disabled = !picks.length;
    if (cnt) cnt.textContent = picks.length ? `已选 ${picks.length} 条` : '未选择';
    const allBox = $('#arc-check-all');
    if (allBox) {
      const total = allPending().length;
      const onPage = allPending().filter(a => arcState.picks.has(a.id)).length;
      allBox.checked = total > 0 && onPage === total;
      allBox.indeterminate = onPage > 0 && onPage < total;
      const lb = $('#arc-check-all-label');
      if (lb) lb.textContent = total ? `全选待审核（${total} 条）` : '全选待审核';
    }
  };

  /* 局部重载：只重画队列与统计，不清页面滚动 */
  const reload = async () => {
    const fresh = await get('archives');
    archives.length = 0;
    fresh.forEach(x => archives.push(x));
    mine = archives.filter(a => a.term === term);
    const cur = mine;
    ['待审核', '已通过', '已退回'].forEach((st, i) => {
      const el = document.querySelectorAll('.arc-stat b')[i];
      if (el) el.textContent = cur.filter(a => a.status === st).length;
    });
    const totalEl = document.querySelectorAll('.arc-stat b')[3];
    if (totalEl) totalEl.textContent = cur.length;
    [...arcState.picks].forEach(id => { if (!fresh.some(a => a.id === id)) arcState.picks.delete(id); });
    paintQueue();
  };

  const termSel = $('#arc-page-term');
  if (termSel) termSel.onchange = () => { arcState.term = termSel.value; arcState.page = 0; arcState.picks.clear(); renderArchive(c); };
  const secSel = $('#arc-page-sec');
  if (secSel) { secSel.value = arcState.sec; secSel.onchange = () => { arcState.sec = secSel.value; arcState.page = 0; paintQueue(); }; }
  const stSel = $('#arc-page-status');
  if (stSel) { stSel.value = arcState.status; stSel.onchange = () => { arcState.status = stSel.value; arcState.page = 0; paintQueue(); }; }

  const all = $('#arc-check-all');
  if (all) all.onchange = () => {
    const total = allPending();
    if (all.checked) total.forEach(a => arcState.picks.add(a.id));
    else total.forEach(a => arcState.picks.delete(a.id));
    paintQueue();
  };
  queue.addEventListener('change', e => {
    if (!e.target.classList.contains('arc-pick')) return;
    const id = e.target.value;
    if (e.target.checked) arcState.picks.add(id); else arcState.picks.delete(id);
    syncBulk();
  });

  const bulk = async status => {
    const ids = [...arcState.picks];
    if (!ids.length) return;
    if (status === '已退回') {
      arcDialog('批量退回', `<form><label>退回原因（将写入每条记录）<textarea name="note" rows="3" required placeholder="例如：缺少获奖证书原件"></textarea></label><button class="primary">确认退回 ${ids.length} 条</button></form>`,
        async v => { const r = await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'batch-review', ids, status, note: v.note }) }); notify(`已退回 ${r.done} 条` + (r.locked ? `，${r.locked} 条因学期封存跳过` : '')); arcState.picks.clear(); }, reload);
      return;
    }
    const r = await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'batch-review', ids, status, note: '批量审核通过' }) });
    notify(`已通过 ${r.done} 条` + (r.locked ? `，${r.locked} 条因学期封存跳过` : ''));
    arcState.picks.clear();
    await reload();
  };
  const bp = $('#arc-bulk-pass'); if (bp) bp.onclick = () => bulk('已通过');
  const bb = $('#arc-bulk-back'); if (bb) bb.onclick = () => bulk('已退回');
  const bc = $('#arc-bulk-clear'); if (bc) bc.onclick = () => { arcState.picks.clear(); paintQueue(); };

  const seedBtn = $('#arc-seed');
  if (seedBtn) seedBtn.onclick = async () => {
    if (!confirm('为现有学生生成演示用的教务信息、课表、成绩、获奖（含凭证）、活动与班级荣誉？已生成的演示数据不会重复创建。')) return;
    try {
      const r = await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'seed' }) });
      notify(r.skipped ? '演示档案已存在' : `已生成 ${r.archives} 条档案、${r.students} 名学生资料`);
      arcState.picks.clear();
      renderArchive(c);
    } catch (e) { notify(e.message); }
  };

  const goFill = $('#arc-go-fill');
  if (goFill) goFill.onclick = () => show('students');

  paintQueue();
  qtPaint(c);
}

/* ============================================================
   数据页：填报设置 + 档案导入
   ============================================================ */
const arcBaseShow = show;
let arcLastPage = '';
show = async function (page) {
  const samePage = page === arcLastPage;
  const keepY = window.scrollY;
  arcLastPage = page;
  await arcBaseShow(page);
  /* 同一页重渲染（审核/保存后）保留滚动位置；切页则回到顶部 */
  if (samePage && keepY > 0) {
    requestAnimationFrame(() => {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, Math.min(keepY, max));
    });
  }
  const label = (nav.find(x => x[0] === page) || [])[1];
  document.title = (label ? label + ' · ' : '') + '知行人才培养跟踪管理系统';
  if (user && user.role === '学院管理员') {
    if (page === 'data') { try { await arcDecorateData(); } catch (e) { /* 数据页主体已渲染 */ } }
  }
  if (user) {
    if (page === 'dashboard') { try { await arcDecorateDashboard(); } catch (e) { /* 总览主体已渲染 */ } }
  }
};

/* 工作总览追加「档案待办」卡，让总览与档案功能不再脱节 */
let arcDashRunning = false;
async function arcDecorateDashboard() {
  const c = $('#content');
  if (!c || arcDashRunning || c.querySelector('#arc-dash-card')) return;
  arcDashRunning = true;
  try {
    const settings = await api('settings');
    const [archives, students] = await Promise.all([get('archives'), get('students')]);
    /* 等待期间可能已切页或重复进入，二次确认后再插入，避免出现两张卡 */
    if (current !== 'dashboard' || !c.isConnected || c.querySelector('#arc-dash-card')) return;
    const term = settings.currentTerm;
    const cur = archives.filter(a => String(a.term) === String(term));
    const pending = cur.filter(a => a.status === '待审核');
    const passedN = cur.filter(a => a.status === '已通过').length;
    const awardN = cur.filter(a => a.section === 'award' && a.status === '已通过').length;
    const card = document.createElement('section');
    card.className = 'card';
    card.id = 'arc-dash-card';
    /* 档案卡也按角色换口径：学生只看自己这一份，管理员看全范围覆盖 */
    const dashRole = (user && user.role) || '';
    const dashStudent = dashRole === '学生';
    const rosterLabel = (typeof window.pageLabelOf === 'function' ? window.pageLabelOf('students') : '学生档案');
    const cardTitle = dashStudent ? '我的档案填报'
      : dashRole === '班级管理员' ? '本班档案填报'
        : dashRole === '导师' ? '名下学生档案填报' : '档案填报概览';
    const coverNow = new Set(cur.map(a => a.studentId || a.owner)).size;
    card.innerHTML = `<h2>${cardTitle}<span class="group-meta">${esc(arcTermLabel(term))}</span></h2>
      <div class="arc-dash">
        <div class="arc-dash-item"><span>${dashStudent ? '我的待审核' : '待审核'}</span><b>${pending.length}</b></div>
        <div class="arc-dash-item"><span>已通过</span><b>${passedN}</b></div>
        <div class="arc-dash-item"><span>获奖（已审）</span><b>${awardN}</b></div>
        <div class="arc-dash-item"><span>${dashStudent ? '我的覆盖' : '覆盖学生'}</span><b>${dashStudent ? (coverNow ? '已填报' : '未填报') : `${coverNow}<em>/ ${students.length}</em>`}</b></div>
      </div>
      <div class="arc-dash-acts">
        ${pending.length ? `<button class="button is-primary" data-arc-jump="archive">${dashStudent ? `查看 ${pending.length} 条待审核` : `去审核 ${pending.length} 条待办`}</button>` : '<span class="sub">当前学期没有待审核条目</span>'}
        <button class="button" data-arc-jump="students">${dashStudent ? '查看我的档案' : `打开${rosterLabel}`}</button>
      </div>`;
    /* 插到指标条之后、其它卡片之前，保证首屏可见 */
    const lead = c.querySelector('.grid');
    if (lead && lead.parentNode) lead.parentNode.insertBefore(card, lead.nextSibling);
    else c.appendChild(card);
    card.querySelectorAll('[data-arc-jump]').forEach(b => { b.onclick = () => show(b.dataset.arcJump); });
  } finally {
    arcDashRunning = false;
  }
}

let arcDataRunning = false;
/* ===== 档案导入面板（管理员在数据页内嵌，其他角色在弹窗中使用） ===== */
const IMP_KIND_DEF = [['grade', '成绩'], ['award', '竞赛获奖'], ['activity', '活动参与'], ['honor', '班级荣誉'], ['timetables', '课表'], ['students-meta', '学生扩展信息'], ['students', '学生名册'], ['accounts', '账号信息']];
const impKindLabel = k => (IMP_KIND_DEF.find(x => x[0] === k) || [, k])[1];
const IMP_TPL_HEAD = {
  grade: ['学号', '学期', '课程', '学分', '成绩', '成绩类型', '课程性质', '任课教师'],
  award: ['学号', '学期', '竞赛名称', '级别', '等次', '主办单位', '日期', '证书编号'],
  activity: ['学号', '学期', '活动名称', '类别', '学时', '角色', '主办单位', '日期'],
  honor: ['学号', '学期', '荣誉名称', '级别', '日期'],
  'students-meta': ['学号', '性别', '政治面貌', '生源地', '手机号', '邮箱', '导师', '辅导员', '宿舍楼', '房间', '床位'],
  students: ['学号', '姓名', '班级', '学院', '专业', '年级'],
  accounts: ['账号', '姓名', '角色', '数据范围', '初始密码'],
  timetables: ['节次', '周一', '周二', '周三', '周四', '周五']
};
const IMP_TPL_SAMPLE = {
  grade: ['S001', '2026-2027-1', '高等数学', '4', '91', '正考', '必修', '张老师'],
  award: ['S001', '2026-2027-1', '全国大学生数学建模竞赛', '国家级', '一等奖', '中国工业与应用数学学会', '2026-09-20', 'CERT-001'],
  activity: ['S001', '2026-2027-1', '企业参观实践', '企业实践', '4', '参与者', '计算机学院', '2026-10-12'],
  honor: ['S001', '2026-2027-1', '先进班集体', '校级', '2026-10-10'],
  'students-meta': ['S001', '男', '共青团员', '浙江省杭州市', '13700000000', 's001@stu.example.edu.cn', '演示导师', '演示辅导员', '紫荆 3 号楼', '402', '2'],
  students: ['S009', '新同学', '图灵2501', '计算机学院', '数据科学', '2025'],
  accounts: ['T1002', '李老师', '导师', 'S001,S002', ''],
  timetables: ['第 1-2 节', '高等数学', '', '大学英语', '', '']
};
const IMP_COLS = {
  grade: { studentId: ['学号', '学生学号'], term: ['学期', '学年学期'], title: ['课程', '课程名称'], credit: ['学分'], score: ['成绩', '分数'], gradeType: ['成绩类型', '考核方式'], type: ['课程性质', '课程类型'], teacher: ['任课教师', '教师'] },
  award: { studentId: ['学号'], term: ['学期'], title: ['竞赛名称', '竞赛', '名称'], level: ['级别', '获奖级别'], rank: ['等次', '获奖等次'], organizer: ['主办单位', '主办'], date: ['日期', '获奖日期'], certNo: ['证书编号', '证书号'] },
  activity: { studentId: ['学号'], term: ['学期'], title: ['活动名称', '活动', '名称'], type: ['类别', '活动类别'], hours: ['学时', '时长'], role: ['角色', '参与角色'], organizer: ['主办单位', '主办'], date: ['日期'] },
  honor: { studentId: ['学号'], term: ['学期'], title: ['荣誉名称', '荣誉', '名称'], level: ['级别'], date: ['日期'] },
  'students-meta': { studentId: ['学号'], gender: ['性别'], politicalStatus: ['政治面貌'], origin: ['生源地', '籍贯'], phone: ['手机', '手机号'], email: ['邮箱'], advisor: ['导师'], counselor: ['辅导员'], building: ['宿舍楼', '楼栋'], room: ['房间', '宿舍房间'], bed: ['床位'] },
  students: { studentId: ['学号'], name: ['姓名'], className: ['班级'], college: ['学院'], major: ['专业'], year: ['年级'] },
  accounts: { id: ['账号', '学号', '工号'], name: ['姓名'], role: ['角色', '身份'], scope: ['数据范围', '范围', '班级'], password: ['初始密码', '密码'] }
};
const IMP_PREVIEW_COLS = {
  grade: ['studentId', 'term', 'title', 'credit', 'score', 'gradeType', 'type'],
  award: ['studentId', 'term', 'title', 'level', 'rank', 'organizer'],
  activity: ['studentId', 'term', 'title', 'type', 'hours', 'date'],
  honor: ['studentId', 'term', 'title', 'level', 'date'],
  'students-meta': ['studentId', 'gender', 'politicalStatus', 'advisor', 'building', 'room'],
  students: ['studentId', 'name', 'className', 'college', 'major', 'year'],
  accounts: ['id', 'name', 'role', 'scope']
};
const IMP_COL_LABEL = { id: '账号', scope: '数据范围', role: '角色', password: '初始密码', studentId: '学号', term: '学期', title: '名称', name: '姓名', className: '班级', college: '学院', major: '专业', year: '年级', credit: '学分', score: '成绩', gradeType: '类型', teacher: '教师', level: '级别', rank: '等次', organizer: '主办单位', date: '日期', certNo: '证书编号', type: '类别', hours: '学时', role: '角色', gender: '性别', politicalStatus: '政治面貌', advisor: '导师', building: '宿舍楼', room: '房间' };

function impRoleKinds() {
  return user.role === '学生' ? ['grade', 'award', 'activity']
    : user.role === '导师' ? ['grade', 'award', 'activity', 'honor']
      : user.role === '班级管理员' ? ['grade', 'award', 'activity', 'honor', 'timetables', 'students-meta']
        : ['grade', 'award', 'activity', 'honor', 'timetables', 'students-meta', 'students'];
}
/* 登录账号属于「账号」而不是「档案数据」，单独一个导入面板，类别固定，不与成绩等混在一个下拉里 */
const IMP_ACCOUNT_KINDS = ['accounts'];
function impScopeText(kind) {
  if (kind === 'accounts') return user.role === '学院管理员' ? '按学号 / 工号开通登录账号；已存在的账号只更新姓名、角色和范围，不改密码' : '仅学院管理员可导入账号';
  if (kind === 'students') return '导入学生名册会同时为没有账号的学生开通登录（账号=学号）';
  return user.role === '学院管理员' ? '可导入全部学生数据'
    : user.role === '导师' ? '仅可导入名下学生（' + (String(user.scope || '').split(',').filter(Boolean).join('、') || '未配置') + '）'
      : user.role === '班级管理员' ? '仅可导入本班学生（' + (user.scope || '') + '）'
        : '仅可导入本人数据，学号列可不填';
}
/* kinds 只给一个类别时，类别固定不需下拉（账号导入用），学期与重复项也一并隐去 */
function impPanelHtml(term, kinds) {
  const list = kinds || impRoleKinds();
  const only = list.length === 1 ? list[0] : '';
  return `<div class="imp-body">
    <div class="imp-grid"${only ? ' hidden' : ''}>
      ${only ? `<input class="imp-kind" type="hidden" value="${esc(only)}">` : `<label>导入类别<select class="imp-kind">${list.map(k => `<option value="${k}">${impKindLabel(k)}</option>`).join('')}</select></label>`}
      <label>学期<input class="imp-term" value="${esc(term || '')}" placeholder="2026-2027-1"></label>
      <label>重复项<select class="imp-mode"><option value="merge">跳过重复</option><option value="update">覆盖更新（成绩更正）</option></select></label>
    </div>
    <div class="imp-actions">
      <button class="button imp-tpl" type="button">下载模板</button>
      <input class="imp-file" type="file" accept=".csv,.xlsx,.xls" multiple aria-label="选择要导入的文件">
      <button class="button is-primary imp-check" type="button">检查预览</button>
    </div>
    <p class="sub imp-hint">${esc(impScopeText(only || list[0]))}</p>
    ${only === 'accounts' ? `<div class="imp-scope-help">
      <p><b>数据范围怎么填</b></p>
      <ul>
        <li><b>学生</b>：填本人学号；留空会自动填成账号本身。</li>
        <li><b>导师</b>：填名下学生的学号，多个用逗号隔开，例如 <code>S001,S002</code>。逗号前后有空格、用中文逗号或顿号都会自动整理。</li>
        <li><b>班级管理员</b>：填班级名称，须与学生名册里的班级完全一致，例如 <code>图灵2501</code>。</li>
        <li><b>学院管理员</b>：填「全部」或留空。</li>
      </ul>
      <p class="sub">初始密码留空则统一使用默认密码；自己填时至少 6 位。学号或班级名对不上时，检查预览会给出提示，不会悄悄丢掉。</p>
    </div>` : ''}
    <div class="imp-preview"></div>
    <div class="arc-sec-head is-gap"><div><h3>最近导入</h3><p class="sub">${only === 'accounts' ? '账号批次即时生效，不可撤回。' : '可整批撤回；已审核通过的条目不会被撤回。'}</p></div></div>
    <div class="imp-batches"></div>
  </div>`;
}

function setupImpPanel(root, termDefault, kinds) {
  const q = s => root.querySelector(s);
  const kindSel = q('.imp-kind'), termInput = q('.imp-term'), modeSel = q('.imp-mode'), fileInput = q('.imp-file');
  const box = q('.imp-preview'), batchBox = q('.imp-batches');
  if (!kindSel || !box) return;
  /* 本面板只显示自己类别范围内的导入记录，账号批次不会出现在档案导入里，反之亦然。
     服务端会把成绩/获奖/活动/荣誉归一为 kind=archives + section=<类别>，所以两边都要比对。 */
  const kindSet = new Set(kinds || impRoleKinds());
  const inPanel = b => b.kind === 'archives' ? (b.section ? kindSet.has(b.section) : !kindSet.has('accounts')) : kindSet.has(b.kind);
  if (termDefault && !termInput.value) termInput.value = termDefault;

  /* 账号 / 学生名册不需要学期；课表不需要「重复项」 */
  const TERM_KINDS = ['grade', 'award', 'activity', 'honor', 'timetables'];
  const hintEl = q('.imp-hint');
  function syncKindFields() {
    const k = kindSel.value;
    const termLabel = termInput.closest('label'), modeLabel = modeSel.closest('label');
    if (termLabel) termLabel.style.display = TERM_KINDS.includes(k) ? '' : 'none';
    if (modeLabel) modeLabel.style.display = ['grade', 'award', 'activity', 'honor'].includes(k) ? '' : 'none';
    if (hintEl) hintEl.textContent = impScopeText(k);
  }
  kindSel.addEventListener('change', syncKindFields);
  syncKindFields();

  q('.imp-tpl').onclick = () => {
    const kind = kindSel.value;
    const head = (IMP_TPL_HEAD[kind] || []).slice(), row = (IMP_TPL_SAMPLE[kind] || []).slice();
    if (user.role === '学生' && IMP_COLS[kind] && IMP_COLS[kind].studentId) { head.shift(); row.shift(); }
    const csv = [head, row].map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = '导入模板-' + impKindLabel(kind) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  async function readSheet(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (!/\.(csv|txt)$/i.test(file.name)) {
      const wb = XLSX.read(buf, { type: 'array' });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
    }
    let text = '';
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { try { text = new TextDecoder('gbk').decode(buf); } catch (e2) { text = new TextDecoder('utf-8').decode(buf); } }
    if (/\uFFFD/.test(text)) { try { text = new TextDecoder('gbk').decode(buf); } catch (e) { } }
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    const wb = XLSX.read(text, { type: 'string' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
  }

  const normHead = s => String(s).replace(/\s|（.*?）|\(.*?\)/g, '');
  function buildRows(kind, rows) {
    if (!rows.length || rows.length < 2) throw Error('文件里只有表头，没有数据行');
    const headers = rows[0].map(h => String(h == null ? '' : h).trim());
    const col = names => { for (const n of names) { const i = headers.findIndex(h => normHead(h) === normHead(n)); if (i >= 0) return i; } return -1; };
    const spec = IMP_COLS[kind], idx = {};
    Object.entries(spec).forEach(([k, names]) => { idx[k] = col(names); });
    const isAcc = kind === 'accounts';
    const needId = user.role !== '学生' && !isAcc;
    if (isAcc && idx.id < 0) throw Error('缺少「账号」列（学号 / 工号）');
    if (needId && idx.studentId < 0) throw Error('缺少「学号」列（学生本人导入无需学号）');
    const out = [];
    rows.slice(1).forEach((r, k) => {
      if (!r || !r.some(x => String(x == null ? '' : x).trim())) return;
      const o = { __row: k + 2 };
      if (isAcc) {
        o.id = String(r[idx.id] == null ? '' : r[idx.id]).trim();
        if (!o.id) throw Error('第 ' + (k + 2) + ' 行：账号为空');
      } else {
        const sid = needId ? String(r[idx.studentId] == null ? '' : r[idx.studentId]).trim() : user.id;
        if (!sid) throw Error('第 ' + (k + 2) + ' 行：学号为空');
        o.studentId = sid;
      }
      Object.entries(idx).forEach(([key, i]) => {
        if (key === 'studentId' || key === 'id' || i < 0) return;
        o[key] = String(r[i] == null ? '' : r[i]).trim();
      });
      if (!isAcc && !o.term) o.term = termInput.value.trim();
      out.push(o);
    });
    if (!out.length) throw Error('没有可导入的数据行');
    return out;
  }

  function resultHtml(r, okText) {
    const parts = ['已导入 <b>' + (r.written || 0) + '</b> 条', r.updated ? '更新 <b>' + r.updated + '</b> 条' : '', r.skipped ? '跳过 <b>' + r.skipped + '</b> 条' : '', r.accountsCreated ? '新开账号 <b>' + r.accountsCreated + '</b> 个（初始密码 Init@123456）' : ''].filter(Boolean).join(' · ');
    return '<div class="imp-result"><b>' + (okText || '导入完成') + '</b><p>' + parts + '</p><button class="button is-mini imp-refresh" type="button">刷新档案看结果</button></div>';
  }
  function errorHtml(errors, warnings) {
    const e = errors && errors.length ? '<div class="imp-errors"><b>发现 ' + errors.length + ' 处问题，修正后重新上传</b>' + errors.slice(0, 12).map(x => '<p>' + esc(x) + '</p>').join('') + (errors.length > 12 ? '<p>…共 ' + errors.length + ' 处</p>' : '') + '</div>' : '';
    const w = warnings && warnings.length ? '<div class="imp-warn">' + warnings.slice(0, 6).map(x => '<p>' + esc(x) + '</p>').join('') + '</div>' : '';
    return e + w;
  }
  function previewTable(kind, rows) {
    const cols = IMP_PREVIEW_COLS[kind] || Object.keys(rows[0] || {}).filter(k => k !== '__row');
    const labelOf = c => c === 'type' ? (kind === 'grade' ? '课程性质' : '类别') : (IMP_COL_LABEL[c] || c);
    return '<p class="sub">识别到 <b>' + rows.length + '</b> 行，展示前 20 行。</p><div class="table-wrap imp-table"><table><thead><tr>' + cols.map(c => '<th>' + esc(labelOf(c)) + '</th>').join('') + '</tr></thead><tbody>' + rows.slice(0, 20).map(r => '<tr>' + cols.map(c => '<td>' + esc(r[c] == null ? '' : r[c]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  let pending = null, pendingKind = '';
  function bindConfirm() {
    const btn = q('.imp-confirm-btn');
    if (!btn) return;
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = '导入中…';
      try {
        const r = await api('import', {
          method: 'POST', body: JSON.stringify({
            kind: pendingKind, rows: pending, term: termInput.value.trim(),
            mode: modeSel.value, file: [...fileInput.files].map(f => f.name).join(', '), confirm: true
          })
        });
        if (r.errors && r.errors.length) { box.innerHTML = errorHtml(r.errors, r.warnings); return; }
        box.innerHTML = resultHtml(r);
        const rl = q('.imp-refresh');
        if (rl) rl.onclick = () => show('archive');
        loadBatches();
      } catch (e) {
        box.innerHTML = '<div class="imp-errors"><p>' + esc(e.message) + '</p></div>';
      } finally { btn.disabled = false; btn.textContent = '确认导入'; }
    };
  }

  q('.imp-check').onclick = async () => {
    box.innerHTML = ''; pending = null;
    const files = [...fileInput.files];
    if (!files.length) return notify('请选择文件');
    const kind = kindSel.value, term = termInput.value.trim();
    try {
      if (term && !/^\d{4}-\d{4}-[12]$/.test(term)) throw Error('学期格式应为 2026-2027-1');

      if (kind === 'timetables') {
        const rows = [];
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          let sid = '';
          if (files.length > 1) {
            const base = f.name.replace(/\.[^.]+$/, '');
            const tok = base.split(/[^A-Za-z0-9]+/).filter(t => /\d{3,}/.test(t));
            if (!tok.length) throw Error('文件名里找不到学号：' + f.name + '（可重命名为 S001.xlsx）');
            sid = tok.sort((a, b) => b.length - a.length)[0];
          }
          const matrix = (await readSheet(f)).map(r => r.map(x => String(x == null ? '' : x)));
          if (matrix.length < 2) throw Error(f.name + ' 内容为空');
          rows.push({ __row: i + 2, studentId: sid, term, matrix, sourceFile: f.name });
        }
        if (files.length === 1) {
          const students = await api('students');
          box.innerHTML = '<div class="imp-grid is-tt"><label>学生<select class="imp-tt-sid">' + students.map(s => '<option value="' + esc(s.id) + '">' + esc(s.name) + ' · ' + esc(s.id) + '</option>').join('') + '</select></label><label>学期<input class="imp-tt-term" value="' + esc(term) + '" placeholder="2026-2027-1"></label></div>'
            + '<p class="sub">按文件原样显示：' + rows[0].matrix.length + ' 行 × ' + rows[0].matrix[0].length + ' 列。多选文件时按文件名识别学号，可一次导入多人。</p>'
            + '<button class="button is-primary imp-one" type="button">确认导入</button>';
          q('.imp-one').onclick = async () => {
            const sid = q('.imp-tt-sid').value;
            try {
              const r = await api('import', { method: 'POST', body: JSON.stringify({ kind: 'timetables', rows: [{ studentId: sid, term: q('.imp-tt-term').value.trim(), matrix: rows[0].matrix, sourceFile: files[0].name }], file: files[0].name, confirm: true }) });
              box.innerHTML = resultHtml(r, '课表导入完成');
              const rl = q('.imp-refresh'); if (rl) rl.onclick = () => show('archive');
              loadBatches();
            } catch (e) { notify(e.message); }
          };
          return;
        }
        pending = rows; pendingKind = 'timetables';
        box.innerHTML = '<p class="sub">识别到 <b>' + rows.length + '</b> 份课表。</p><div class="table-wrap imp-table"><table><thead><tr><th>学号</th><th>学期</th><th>文件</th><th>规模</th></tr></thead><tbody>'
          + rows.map(r => '<tr><td>' + esc(r.studentId) + '</td><td>' + esc(r.term) + '</td><td>' + esc(r.sourceFile) + '</td><td>' + r.matrix.length + ' 行 × ' + r.matrix[0].length + ' 列</td></tr>').join('')
          + '</tbody></table></div><button class="button is-primary imp-confirm-btn" type="button">确认导入 ' + rows.length + ' 份课表</button>';
        bindConfirm();
        return;
      }

      const rows = [];
      for (const f of files) rows.push(...buildRows(kind, await readSheet(f)));
      pending = rows; pendingKind = kind;
      box.innerHTML = previewTable(kind, rows) + '<p class="sub">正在校验…</p>';
      const res = await api('import', { method: 'POST', body: JSON.stringify({ kind, rows, term, mode: modeSel.value, file: files.map(f => f.name).join(', '), confirm: false }) });
      if (res.errors && res.errors.length) { box.innerHTML = errorHtml(res.errors, res.warnings); pending = null; return; }
      box.innerHTML = previewTable(kind, rows) + errorHtml([], res.warnings) + '<button class="button is-primary imp-confirm-btn" type="button">确认导入</button>';
      bindConfirm();
    } catch (e) {
      box.innerHTML = '<div class="imp-errors"><p>' + esc(e.message) + '</p></div>';
      pending = null;
    }
  };

  async function loadBatches() {
    if (!batchBox) return;
    try {
      const r = await api('import-batches');
      const batches = (r.batches || []).filter(inPanel);
      if (!batches.length) { batchBox.innerHTML = '<p class="sub">还没有导入记录。</p>'; return; }
      batchBox.innerHTML = batches.slice(0, 6).map(b => '<div class="imp-batch' + (b.status === 'undone' ? ' is-undone' : '') + '"><div class="imp-batch-main"><b>' + esc(b.file || '未命名文件') + '</b><small>'
        + esc(b.kind === 'archives' && b.section ? impKindLabel(b.section) : impKindLabel(b.kind)) + (b.kind !== 'archives' && b.section ? ' · ' + esc(b.section) : '') + ' · 新增 ' + (b.written || 0) + ' / 更新 ' + (b.updated || 0) + ' / 跳过 ' + (b.skipped || 0)
        + ' · ' + esc(b.operatorName || '') + ' · ' + esc(String(b.createdAt || '').replace('T', ' ').slice(0, 16)) + '</small></div>'
        + (b.status === 'undone' ? '<span class="tag">已撤回</span>' : b.undoable === false ? '<span class="tag">账号批次·不可撤回</span>' : '<button class="button is-mini imp-undo" type="button" data-batch="' + esc(b.batchId) + '">撤回</button>') + '</div>').join('');
      batchBox.querySelectorAll('.imp-undo').forEach(btn => {
        btn.onclick = async () => {
          if (!confirm('撤回这次导入新增的条目？已审核通过的会保留。')) return;
          try {
            const res = await api('import-undo', { method: 'POST', body: JSON.stringify({ batchId: btn.dataset.batch }) });
            notify('已撤回 ' + res.removed + ' 条' + (res.blocked ? '，' + res.blocked + ' 条已通过保留' : ''));
            loadBatches();
          } catch (e) { notify(e.message); }
        };
      });
    } catch (e) {
      batchBox.innerHTML = '<p class="sub">导入记录读取失败。</p>';
    }
  }
  loadBatches();
}

/* 非管理员：在档案页用弹窗打开导入面板 */
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-arc-import-open]');
  if (!btn) return;
  dialog('批量导入', '<div id="imp-dialog">' + impPanelHtml(arcState.term || '') + '</div>');
  setupImpPanel(document.getElementById('imp-dialog'), arcState.term || '');
});

async function arcDecorateData() {
  const c = $('#content');
  const grid = c.querySelector('.grid');
  if (!grid || arcDataRunning || c.querySelector('#arc-settings-card')) return;
  arcDataRunning = true;
  try {
  const settings = await api('settings');
  if (current !== 'data' || c.querySelector('#arc-settings-card')) return;
  const card = document.createElement('section');
  card.className = 'card';
  card.id = 'arc-settings-card';
  card.innerHTML = `<h2>档案填报设置</h2>
    <p class="sub">控制当前学期与填报通道；封存后的学期对所有角色只读。</p>
    <div class="arc-form-grid">
      <label>当前学期<input id="set-term" value="${esc(settings.currentTerm)}" placeholder="2026-2027-1"></label>
      <label class="arc-switch"><input type="checkbox" id="set-student" ${settings.allowStudentSubmit ? 'checked' : ''}><span>允许学生自填（需审核）</span></label>
      <label class="arc-switch"><input type="checkbox" id="set-class" ${settings.allowClassSubmit ? 'checked' : ''}><span>允许班级管理员填报</span></label>
      <label>封存的学期（逗号分隔，只读）<input id="set-archived" value="${esc(settings.archivedTerms.join(', '))}" placeholder="2024-2025-2, 2025-2026-1"></label>
    </div>
    <button class="primary" id="set-save">保存设置</button>
    <div class="arc-sec-head is-gap"><div><h3>凭证存储维护</h3><p class="sub">清理已删除条目残留、以及上传后未提交的孤儿图片，避免磁盘只增不减。</p></div></div>
    <div class="arc-maint">
      <button class="button" id="arc-gc">清理孤儿凭证</button>
      <span class="sub" id="arc-gc-info">—</span>
    </div>`;
  /* 放在 .grid 之外：跨列元素若放进 auto-fit 网格会锁死所有轨道，把同行的卡片压到 215px */
  if (grid.nextSibling) grid.parentNode.insertBefore(card, grid.nextSibling);
  else grid.parentNode.appendChild(card);

  $('#set-save').onclick = async () => {
    try {
      await api('settings', {
        method: 'POST',
        body: JSON.stringify({
          currentTerm: $('#set-term').value.trim(),
          allowStudentSubmit: $('#set-student').checked,
          allowClassSubmit: $('#set-class').checked,
          archivedTerms: $('#set-archived').value.split(/[,，\s]+/).map(x => x.trim()).filter(Boolean)
        })
      });
      notify('设置已保存');
    } catch (e) { notify(e.message); }
  };

  const gcBtn = $('#arc-gc');
  if (gcBtn) {
    const refreshGcInfo = async () => {
      try {
        const s = await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'stats' }) });
        const info = $('#arc-gc-info');
        if (info) info.textContent = `当前学期待审核 ${s.pending} 条 · 未被引用的凭证 ${s.orphan} 个`;
      } catch (e) { /* 统计失败不影响主流程 */ }
    };
    refreshGcInfo();
    gcBtn.onclick = async () => {
      if (!confirm('清理所有未被档案条目引用的凭证图片（含上传后未提交的）。此操作不可撤销。')) return;
      try {
        const r = await api('archive-action', { method: 'POST', body: JSON.stringify({ action: 'gc-attachments', force: true }) });
        notify(`已清理 ${r.removed} 个，保留 ${r.kept} 个`);
        refreshGcInfo();
      } catch (e) { notify(e.message); }
    };
  }

  /* 导入拆成两张卡：档案数据导入 / 登录账号导入，各自独立的类别、预览与导入记录 */
  const impCard = document.createElement('section');
  impCard.className = 'card';
  impCard.id = 'arc-import-card';
  impCard.innerHTML = '<div class="arc-sec-head"><div><h3>档案数据导入</h3><p class="sub">批量导入成绩、竞赛获奖、活动参与、班级荣誉、课表、学生扩展信息与学生名册；导入后默认待审核。</p></div></div>' + impPanelHtml(settings.currentTerm || '');
  const accImpCard = document.createElement('section');
  accImpCard.className = 'card';
  accImpCard.id = 'acc-import-card';
  accImpCard.innerHTML = '<div class="arc-sec-head"><div><h3>登录账号导入</h3><p class="sub">按学号 / 工号批量开通或更新登录账号，导入即时生效、不进审核。</p></div></div>' + impPanelHtml('', IMP_ACCOUNT_KINDS);
  const panes = c.querySelectorAll('.data-pane');
  if (panes[1]) { panes[1].prepend(accImpCard); panes[1].prepend(impCard); }
  else if (card.parentNode) { card.parentNode.insertBefore(accImpCard, card.nextSibling); card.parentNode.insertBefore(impCard, accImpCard); }
  setupImpPanel(impCard, settings.currentTerm || '');
  setupImpPanel(accImpCard, '', IMP_ACCOUNT_KINDS);
  } finally {
    arcDataRunning = false;
  }
}

/* 导航项（nav 为 const 数组，可追加） */
if (!nav.some(x => x[0] === 'archive')) nav.push(['archive', '档案填报与审核']);
navIcons.archive = '▥';
