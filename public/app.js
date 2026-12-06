'use strict';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let user=null,current='dashboard';const nav=[['dashboard','工作总览'],['students','学生成长档案'],['selection','选拔对比'],['records','培养记录审核'],['plans','培养方案与目标'],['guidance','导师指导与任务'],['activities','培养活动'],['survey','问卷反馈'],['knowledge','知识库与问答'],['doc-manage','知识库管理'],['talent-selection','人才选拔'],['goals-management','目标管理'],['data','数据与账号'],['archive','档案填报与审核'],['audit','操作记录']];
/* 每个标签页各自保存一份会话令牌（sessionStorage），请求时用 X-Session 头带上。
   只靠浏览器 cookie 的话，所有标签页共用一枚 sid，别的标签一换号，这个标签的身份就被顶掉。 */
const TAB_SID='tab_sid';
function tabSid(){try{return sessionStorage.getItem(TAB_SID)||''}catch(e){return ''}}
function setTabSid(t){try{if(t)sessionStorage.setItem(TAB_SID,String(t));else sessionStorage.removeItem(TAB_SID)}catch(e){}}
window.tabSid=tabSid;window.setTabSid=setTabSid;
/* 附件图片、导出等由浏览器直接发起的 GET 请求带不了自定义头，改用 ?sid= 带上本页令牌 */
window.sidUrl=function(u){const s=tabSid();if(!s||typeof u!=='string'||u.indexOf('/api/')!==0)return u;return u+(u.indexOf('?')>=0?'&':'?')+'sid='+encodeURIComponent(s)};
window.apiHeaders=function(){const s=tabSid();return s?{'X-Session':s}:{}};
function forceLogin(){user=null;setTabSid('');const sh=document.getElementById('shell'),lg=document.getElementById('login');if(sh)sh.hidden=true;if(lg)lg.hidden=false}
window.forceLogin=forceLogin;
async function api(path,opts={}){let r=await fetch('/api/'+path,{...opts,headers:{'Content-Type':'application/json',...apiHeaders(),...(opts.headers||{})}}),v=await r.json().catch(()=>({}));if(r.status===401){forceLogin();throw Error(v.error||'请先登录')}if(!r.ok)throw Error(v.error||'请求失败');return v}const get=kind=>api('items/'+kind);const post=(kind,value)=>api('items/'+kind,{method:'POST',body:JSON.stringify(value)});function notify(s){let e=$('#notice');e.textContent=s;e.style.display='block';clearTimeout(notify.timer);notify.timer=setTimeout(()=>e.style.display='none',3000)}
/* 操作记录时间：后端存 ISO（UTC），页面按本地时区显示，避免出现 2026-12-02T13:34:02.369Z */
function accTime(t){const d=new Date(t);if(!t||Number.isNaN(d.getTime()))return String(t||'—');const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`}
function dialog(title,html,submit){
  $('#dialog-title').textContent=title;
  $('#dialog-content').innerHTML=html;
  const msg=$('#dialog-msg');if(msg){msg.hidden=true;msg.textContent='';msg.className='dialog-msg'}
  const showMsg=(t,bad)=>{if(!msg){notify(t);return}msg.textContent=t;msg.hidden=false;msg.className='dialog-msg'+(bad?' bad':'')};
  $('#dialog').showModal();
  let f=$('#dialog-content form');
  if(f){
    /* 关掉浏览器自带的校验气泡：它和弹窗内提示同时出现会互相打架，
       而且会把所有空字段一起描红。这里只在提交时点出第一个没填的字段。 */
    f.setAttribute('novalidate','');
    f.addEventListener('input',e=>{if(e.target.classList)e.target.classList.remove('field-invalid')});
    f.addEventListener('change',e=>{if(e.target.classList)e.target.classList.remove('field-invalid')});
    f.onsubmit=async e=>{
      e.preventDefault();
      const bad=f.querySelector(':invalid');
      if(bad){
        f.querySelectorAll('.field-invalid').forEach(el=>el.classList.remove('field-invalid'));
        bad.classList.add('field-invalid');
        const lb=bad.closest('label');
        const raw=lb&&lb.firstChild&&lb.firstChild.nodeType===3?lb.firstChild.nodeValue:(lb?lb.textContent:'');
        const t=String(raw||bad.name).replace(/\*/g,'').replace('（选填）','').trim().slice(0,20);
        showMsg((bad.tagName==='SELECT'?'请选择「':'请填写「')+t+'」',true);
        try{bad.focus()}catch(_){}
        return;
      }
      const btn=f.querySelector('button.primary');
      if(btn&&btn.disabled)return;            /* 防连点重复提交 */
      if(btn)btn.disabled=true;
      try{await submit(Object.fromEntries(new FormData(f)));$('#dialog').close();await show(current);notify('保存成功')}
      catch(err){showMsg(err.message||'保存失败',true);if(btn)btn.disabled=false}
    };
  }
}$('#dialog-close').onclick=()=>$('#dialog').close();
/* 关闭弹窗时清掉校验提示，避免下次打开（含详情弹窗）看到上一次的错误文案 */
$('#dialog').addEventListener('close',()=>{const m=$('#dialog-msg');if(m){m.hidden=true;m.textContent='';m.className='dialog-msg'}});
$('#login-form').onsubmit=async e=>{e.preventDefault();try{user=await api('login',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});setTabSid(user.token);$('#login-error').textContent='';start()}catch(err){$('#login-error').textContent=err.message;$('#login-error').className='error'}};$('#logout').onclick=async()=>{try{await api('logout',{method:'POST'})}catch(e){}setTabSid('');user=null;$('#shell').hidden=true;$('#login').hidden=false};
const navIcons={dashboard:'◫',students:'▤',selection:'⇄',records:'✓',plans:'▦',guidance:'◇',activities:'◷',survey:'▩',knowledge:'✦','doc-manage':'▦','talent-selection':'◈','goals-management':'◎',data:'▣',archive:'▥',audit:'◉'};
function start(){$('#login').hidden=true;$('#shell').hidden=false;$('#identity').textContent=user.name+' · '+user.role;$('#nav').innerHTML=nav.filter(([k])=>k!=='audit'||user.role.includes('管理员')).map(([k,v])=>`<button data-page="${k}" data-glyph="${navIcons[k]||'·'}">${v}</button>`).join('');show('dashboard')}
function head(title,sub,action=''){return `<div class="page-head"><div><p class="eyebrow">TALENT DEVELOPMENT</p><h1>${title}</h1><p class="sub">${sub}</p></div>${action}</div>`}function reqMark(required){return required?'<i class="req" title="必填">*</i>':'<span class="opt">（选填）</span>'}
function field(name,label,required=true,type='text',value=''){const v=(value===''||value===null||value===undefined)?'':' value="'+String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')+'"';return `<label>${label}${reqMark(required)}<input name="${name}" type="${type}" ${required?'required':''}${v}></label>`}
function text(name,label,required=true){return `<label>${label}${reqMark(required)}<textarea name="${name}" ${required?'required':''}></textarea></label>`}function list(items,empty='暂无数据'){return items.length?items.map(x=>`<div class="list"><div><b>${esc(x.title||x.name||'未命名')}</b><small>${esc(x.description||x.note||x.text||x.className||'')} ${x.owner&&x.owner!=='public'?' · '+esc(x.owner):''}</small></div><span class="tag">${esc(x.status||'演示数据')}</span></div>`).join(''):`<p class="sub">${empty}</p>`}
async function show(page){current=page;$('#page-title').textContent=nav.find(x=>x[0]===page)?.[1]||page;document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));let c=$('#content');c.innerHTML='<p class="sub">正在加载…</p>';try{let canAdmin=user.role.includes('管理员');if(page==='dashboard'){await renderDashboard(c)}
else if(page==='students'){await renderProfiles(c)}
else if(page==='selection'){await renderSelection(c)}
else if(page==='records'){await renderRecordsPage(c)}
else if(page==='talent-selection'){if(user.role!=='学院管理员'){c.innerHTML=head('人才选拔','仅学院管理员可访问');return}if(typeof showTalentSelectionPage==='function'){return showTalentSelectionPage()}c.innerHTML='<p class="error">人才选拔功能加载失败</p>'}
else if(page==='goals-management'){if(user.role!=='学院管理员'){c.innerHTML=head('培养目标','仅学院管理员可访问');return}if(typeof showGoalsManagementPage==='function'){return showGoalsManagementPage()}c.innerHTML='<p class="error">目标管理功能加载失败</p>'}
else if(page==='plans'){await renderPlansPage(c)}
else if(page==='guidance'){await renderGuidancePage(c)}
else if(page==='activities'){await renderActivities(c)}
else if(page==='survey'){await renderSurveys(c)}
else if(page==='knowledge'){let d=await get('documents');c.innerHTML=head('知识库与问答','检索培养资料并查看来源；模型服务由管理员配置。',user.role==='学院管理员'?'<button class="primary" data-add="document">＋ 添加知识资料</button>':'')+`<div class="grid"><section class="card"><h2>知识问答</h2><form id="ask-form"><label>请输入问题<textarea name="question" placeholder="例如：培养计划分为哪些阶段？" required></textarea></label><button class="primary">检索并回答</button></form><div id="answer"></div></section><section class="card"><h2>可用资料</h2>${d.length
    ? `<div>${d.map(x=>{const t=String(x.text||'').replace(/\s+/g,' ').trim();return `<div class="list"><div><b>${esc(x.title||'未命名资料')}</b><small>${esc(t.slice(0,64))}${t.length>64?'…':''}</small></div><span class="tag">${esc(x.type||'资料')}</span></div>`}).join('')}</div>`
    : '<p class="sub">暂无可用资料，学院管理员可在「知识库管理」上传。</p>'}</section></div>`;$('#ask-form').onsubmit=async e=>{e.preventDefault();$('#answer').textContent='正在检索…';try{let r=await api('ask',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});$('#answer').innerHTML=`<div class="answer-mode">${esc(r.mode === '检索及模型生成' ? '模型生成回答 · 基于检索资料' : '检索结果 · 原文摘录')}</div><p class="answer">${esc(r.answer)}</p>${(r.sources||[]).length?(r.sources||[]).map((s,i)=>`<div class="source"><b>[${i+1}] ${esc(s.title||'知识资料')}</b><small>匹配度 ${esc(s.score==null?'—':s.score)} · 片段 ${esc(String(s.text||'').length)} 字</small><p>${esc(String(s.text||'').slice(0,150))}...</p></div>`).join(''):'<p class="sub">没有命中任何资料片段。</p>'}`}catch(err){$('#answer').textContent=err.message}}}
else if(page==='doc-manage'){
 if(user.role!=='学院管理员'){c.innerHTML=head('知识库管理','仅学院管理员可管理。');return}
 let docs=await api('documents/list');
 c.innerHTML=head('知识库管理','上传培养方案、指导意见等文档，系统自动切片用于知识检索。','<button class="primary" id="btn-upload-doc">上传文档</button>')+`<div class="card"><h2>已上传的文档</h2><div id="docs-list">${
  docs.length?docs.map(d=>`
   <div class="list">
    <div>
     <b>${esc(d.title || '未命名资料')}</b>
     <small>${esc(d.type || '资料')} · ${Number.isFinite(Number(d.chunkCount)) && d.chunkCount > 0 ? d.chunkCount + ' 个片段' : '整篇检索（未切片）'}</small>
    </div>
    <span class="tag">${esc(d.status || '已入库')}</span>
   </div>
  `).join(''):'<p class="sub">暂无文档</p>'
 }</div></div>`;
 $('#btn-upload-doc').onclick=()=>{
  let title=prompt('文档标题（如：2026级培养方案）：');
  if(!title)return;
  let input=document.createElement('input');
  input.type='file';
  input.accept='.txt,.md';
  input.onchange=async e=>{
   let file=e.target.files[0];
   if(!file)return;
   let reader=new FileReader();
   reader.onload=async()=>{
    try{
     let r=await api('documents/upload',{
      method:'POST',
      body:JSON.stringify({
       file:reader.result.split(',')[1],
       title:title,
       type:'plan'
      })
     });
     notify(`上传成功！生成 ${r.chunks} 个片段`);
     show('doc-manage');
    }catch(err){notify('失败：'+err.message)}
   };
   reader.readAsDataURL(file);
  };
  input.click();
 };
}
else if(page==='data'){await renderDataPage(c)}
else if(page==='archive'){await renderArchive(c)}
else if(page==='audit'){await renderAuditPage(c)}}catch(err){c.innerHTML=`<div class="card error">${esc(err.message)}</div>`}}
document.addEventListener('click',async e=>{let n=e.target.closest('[data-page]');if(n){show(n.dataset.page);return}let r=e.target.closest('[data-review]');if(r){dialog('审核记录',`<form><label>审核结果<select name="status"><option>已通过</option><option>已退回</option></select></label>${text('reviewNote','审核意见')}<button class="primary">保存审核</button></form>`,v=>api('items/records/'+encodeURIComponent(r.dataset.review),{method:'PATCH',body:JSON.stringify(v)}));return}let b=e.target.closest('[data-add]');if(!b)return;let k=b.dataset.add,owner='';
if(user.role==='学生'){owner=`<input type="hidden" name="owner" value="${esc(user.id)}">`}
else if(k==='record'){
  const st=await get('students').catch(()=>[]);
  owner=Array.isArray(st)&&st.length
    ? `<label>学生<i class="req" title="必填">*</i><select name="owner" required><option value="">请选择学生</option>${st.map(s=>`<option value="${esc(s.id)}">${esc(s.name)} · ${esc(s.id)}</option>`).join('')}</select></label>`
    : field('owner','学生学号（例如 S001）');
}else{owner=field('owner','学生学号（例如 S001）')}let forms={record:['新增培养记录','records',owner+field('title','记录名称')+'<label>记录类别<select name="category"><option>学业成绩</option><option>科研项目</option><option>竞赛成果</option><option>荣誉任职</option><option>实践活动</option><option>导师指导</option><option>发展去向</option></select></label>'+field('score','演示评分（0—100）',false,'number')+field('date','记录日期',false,'date')+text('description','记录说明')],plan:['新增培养方案','plans',field('title','方案名称')+text('description','方案说明')],goal:['新增阶段目标','goals',owner+field('title','目标名称')+text('description','目标说明')],guidance:['添加指导记录','guidance',owner+field('title','指导主题')+text('description','指导内容')],task:['添加指导任务','tasks',owner+field('title','任务名称')+text('description','任务说明')],activity:['新增活动','activities',owner+field('title','活动名称')+text('description','活动说明')],document:['添加知识资料','documents',field('title','资料标题')+text('text','资料内容')]};if(k==='user'){dialog('新增演示账号',`<form>${field('id','账号')}${field('name','姓名')}<label>角色<select name="role"><option>学生</option><option>导师</option><option>班级管理员</option><option>学院管理员</option></select></label>${field('scope','权限范围（学生填本人学号；导师填学号，逗号分隔；班级管理员填班级）')}${field('password','初始密码（至少 10 位）',true,'password')}<button class="primary">保存</button></form>`,v=>api('users',{method:'POST',body:JSON.stringify(v)}));return}let f=forms[k];if(f)dialog(f[0],`<form>${f[2]}<button class="primary">保存</button></form>`,v=>post(f[1],v))});
/* 会话按标签页隔离：新标签页没有自己的令牌就直接回登录页，不去继承浏览器 cookie，
   否则「B 标签退出」会把 A 标签正在用的会话一起删掉。sessionStorage 不可用时退回 cookie 模式。 */
const HAS_SS=(()=>{try{sessionStorage.setItem('__t','1');sessionStorage.removeItem('__t');return true}catch(e){return false}})();
const boot=()=>{$('#session-loading').hidden=true};
if(HAS_SS&&!tabSid()){forceLogin();boot()}
else{api('me').then(u=>{user=u;if(u.token)setTabSid(u.token);start()}).catch(()=>{$('#login').hidden=false}).finally(boot)};
