'use strict';
// 本机/内网演示服务器；公网模式下由平台注入 PORT，自动监听 0.0.0.0。
// 公网正式使用前需 HTTPS、独立部署评估和学校授权。
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const ROOT=__dirname, DB=process.env.DEMO_DB||path.join(ROOT,'demo.sqlite'), HOST=process.env.HOST||(process.env.PORT?'0.0.0.0':'127.0.0.1'), PORT=Number(process.env.PORT||3100);
const db=new DatabaseSync(DB);db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,password TEXT NOT NULL,salt TEXT NOT NULL,scope TEXT NOT NULL); CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,kind TEXT NOT NULL,owner TEXT NOT NULL,body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,time TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL);`);
const DEFAULT_PASSWORD='Init@123456';
/* 初始密码（导入 / 新增 / 重置）最少 6 位；用户自己改密码仍要求 10 位含大小写和数字 */
const MIN_INIT_PWD=6;
try{db.exec('ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0')}catch{}
const roles=['学院管理员','班级管理员','导师','学生']; const kinds=['students','records','activities','plans','goals','guidance','tasks','documents','batches','surveys','imports','archives','timetables','settings','attachments','document_chunks'];
/* 备份是全表导出，选拔标准 / 选拔结果也在其中；恢复校验必须接受这两种，
   否则只要用过拔尖人才选拔，备份就永远恢复不了（预检报「备份项目无效或编号重复」）。 */
const RESTORE_KINDS=[...kinds,'talent-standards','talent-selections'];
const hash=(p,s)=>crypto.scryptSync(p,s,64).toString('hex'); const uid=()=>crypto.randomUUID();
// ===== 新增：HTML 转义函数（用于模板） =====
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let auditTick=0;
function audit(user,action){db.prepare('INSERT INTO audit(time,actor,action) VALUES(?,?,?)').run(new Date().toISOString(),user.id,action);if(++auditTick%100===0)try{db.prepare('DELETE FROM audit WHERE id<=?').run((db.prepare('SELECT id FROM audit ORDER BY id DESC LIMIT 1 OFFSET 5000').get()||{id:0}).id)}catch{}}
const uploadHits=new Map();
function uploadAllowed(id){let n=Date.now(),w=uploadHits.get(id)||{n:0,t:n};if(n-w.t>36e5){w={n:0,t:n}}w.n++;uploadHits.set(id,w);return w.n<=60}
function addUser(id,name,role,scope,password){let salt=crypto.randomBytes(16).toString('hex');db.prepare('INSERT INTO users(id,name,role,password,salt,scope,must_change) VALUES(?,?,?,?,?,?,1)').run(id,name,role,hash(password,salt),salt,scope)}
function accountExists(id){return !!db.prepare('SELECT id FROM users WHERE id=?').get(String(id))}
/* 账号即学号/工号；已存在则不动，返回是否新建 */
function createAccount(id,name,role,scope,password){id=String(id||'').trim();if(!id)return false;if(db.prepare('SELECT id FROM users WHERE id=?').get(id))return false;addUser(id,String(name||id).trim(),role,String(scope||id).trim(),String(password||DEFAULT_PASSWORD));return true}
/* 旧演示账号改为工号（保留原密码与范围），仅执行一次 */
for(const [oldId,newId] of [['teacher','T1001'],['class','C1001']]){const row=db.prepare('SELECT id FROM users WHERE id=?').get(oldId);if(row&&!db.prepare('SELECT id FROM users WHERE id=?').get(newId)){db.exec('BEGIN');try{db.prepare('UPDATE users SET id=? WHERE id=?').run(newId,oldId);db.prepare('UPDATE sessions SET user_id=? WHERE user_id=?').run(newId,oldId);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK')}}}
function put(kind,owner,body,id=uid()){db.prepare('INSERT INTO items(id,kind,owner,body) VALUES(?,?,?,?)').run(id,kind,owner,JSON.stringify(body));return id}
if(!db.prepare('SELECT id FROM users LIMIT 1').get()){
 for(const u of [['admin','演示管理员','学院管理员','全部'],['C1001','演示班级管理员','班级管理员','图灵2501'],['T1001','演示导师','导师','S001'],['S001','林同学','学生','S001'],['S002','陈同学','学生','S002']])addUser(...u,DEFAULT_PASSWORD);
 for(const s of [{id:'S001',name:'林同学',className:'图灵2501',major:'数据科学'}, {id:'S002',name:'陈同学',className:'图灵2501',major:'计算机科学'}])put('students',s.id,s,s.id);
 put('documents','public',{title:'【虚构示例】实验班培养方案',text:'本培养方案仅用于系统演示，不代表任何学校实际要求。实验班培养分为基础学习、科研训练和综合实践三个阶段。学生应在导师指导下制定学习计划，定期提交阶段总结。培养记录经教师审核后归档。',version:'1',status:'现行',created:new Date().toISOString()});
 put('plans','public',{title:'【虚构示例】拔尖人才培养计划',description:'基础学习、科研训练与综合实践，完成情况以人工审核为准。'});
}
const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body))};
function read(req){return new Promise((resolve,reject)=>{let chunks=[],n=0,done=false;req.on('data',c=>{n+=c.length;if(n>2e6){/* 超限不再直接销毁连接：给客户端回一个明确的 413，而不是 ECONNRESET */if(!done){done=true;req.pause();let e=Error('数据不能超过 2 MB');e.statusCode=413;reject(e)}}else chunks.push(c)});req.on('end',()=>{if(done)return;try{resolve(JSON.parse(Buffer.concat(chunks).toString()||'{}'))}catch{let e=Error('数据格式错误，应为 JSON');e.statusCode=400;reject(e)}});req.on('error',reject)})}
/* 会话令牌解析顺序：标签页自带的 X-Session 头 → 媒体/导出链接上的 ?sid= → 浏览器共用的 sid cookie。
   浏览器所有标签页共用一枚 cookie：A 标签登管理员、B 标签换号登录后，A 标签的 cookie 就被换掉了，
   A 一切页就变成 B 的身份。让每个标签页把登录时拿到的令牌存进 sessionStorage 并随请求带上，
   才能真正做到「各登各的、互不顶号」。 */
function tokenOf(req){let h=req.headers['x-session'];if(h&&/^[0-9a-f]{64}$/.test(String(h).trim()))return String(h).trim();try{let q=new URL(req.url,'http://localhost').searchParams.get('sid');if(q&&/^[0-9a-f]{64}$/.test(q))return q}catch{}let t=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('sid='))?.slice(4);return t||null}
function session(req){let t=tokenOf(req);if(!t)return null;return db.prepare('SELECT u.id,u.name,u.role,u.scope FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(t,Date.now())||null}
function admin(u){const r=String(u.role||'').trim();return r==='学院管理员'||r==='班级管理员'}
/* 403 说清楚是谁、缺什么权限，避免只回一句「无权查看」让人猜 */
const deny=(res,u,need)=>json(res,403,{error:'当前账号「'+u.name+'」的角色是「'+String(u.role||'').trim()+'」，该功能仅'+need+'可用'});
/* 班级管理员的操作记录范围：本人 + 本班学生；学院管理员返回 null 表示不限制 */
function auditActorScope(u){
  if(String(u.role||'').trim()!=='班级管理员')return null;
  const ids=[u.id];
  for(const r of db.prepare("SELECT id,body FROM items WHERE kind='students'").all()){
    try{ if(String(JSON.parse(r.body).className||'').trim()===String(u.scope||'').trim()) ids.push(r.id) }catch{}
  }
  return [...new Set(ids)];
}
/* 范围诊断：账号开通了但名册 / 班级对不上时，登录后直接说明原因，而不是让用户面对空白页 */
function scopeIssuesOf(u){
  const issues=[];
  const roster=new Map(db.prepare("SELECT id,body FROM items WHERE kind='students'").all().map(r=>{let b={};try{b=JSON.parse(r.body)}catch{};return [String(r.id),b]}));
  if(u.role==='学生'&&!roster.has(String(u.id)))issues.push({type:'no-profile',text:'你的账号已开通，但还没有个人档案。',fix:'到「我的信息」页点「创建我的档案」补全基本信息。'});
  if(u.role==='导师'){
    const miss=String(u.scope||'').split(',').map(x=>x.trim()).filter(Boolean).filter(id=>!roster.has(id));
    if(miss.length)issues.push({type:'missing-students',text:'数据范围里有 '+miss.length+' 个学号在学生名册中找不到：'+miss.join('、'),fix:'请学院管理员核对数据范围，或先导入这些学生的名册。'});
  }
  if(u.role==='班级管理员'){
    const cls=String(u.scope||'').trim();
    const has=[...roster.values()].some(b=>String(b.className||'').trim()===cls);
    if(!cls||!has)issues.push({type:'missing-class',text:cls?'学生名册中没有班级「'+cls+'」，当前看不到任何学生。':'账号没有配置班级，当前看不到任何学生。',fix:'请学院管理员把数据范围改成名册里已有的班级名。'});
  }
  return issues;
}
function allowed(u,owner,kind){if(owner==='public')return true;if(u.role==='学院管理员')return true;if(u.role==='学生')return owner===u.id;if(u.role==='导师')return u.scope.split(',').map(x=>x.trim()).includes(owner);if(u.role==='班级管理员'){let s=db.prepare('SELECT body FROM items WHERE kind=? AND owner=?').get('students',owner);return !!s&&JSON.parse(s.body).className===u.scope}return false}
const SECTIONS=['grade','award','activity','honor'];
const META_KEYS=['gender','birthDate','nation','politicalStatus','origin','phone','email','enrollDate','graduateDate','eduLevel','duration','enrollType','enrollStatus','advisor','counselor'];
const DORM_KEYS=['building','room','bed','phone','note'];
const TERM_RE=/^\d{4}-\d{4}-[12]$/;
const AT_DIR=process.env.DEMO_AT_DIR||path.join(ROOT,'data','attachments');   /* 测试可指向临时目录，避免删到演示素材 */
const AT_MIME={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','image/svg+xml':'.svg'};
// ===== 新增：文档处理与 RAG 链路 =====
const DOCS_DIR=path.join(ROOT,'data','documents');
fs.mkdirSync(DOCS_DIR,{recursive:true});
function chunkDocument(text,chunkSize=500,overlap=100){
 const paragraphs=text.split(/\n\n+/).filter(p=>p.trim());
 const chunks=[];
 let buffer=[];
 let bufferSize=0;
 for(const para of paragraphs){
  if(bufferSize+para.length>chunkSize&&buffer.length>0){
   chunks.push(buffer.join('\n\n'));
   buffer=[buffer.slice(-overlap)];
   bufferSize=overlap;
  }
  buffer.push(para);
  bufferSize+=para.length+2;
 }
 if(buffer.length>0)chunks.push(buffer.join('\n\n'));
 return chunks.filter(c=>c.trim().length>50);
}
function extractKeywords(text){
 return text.toLowerCase()
  .split(/[\s，。！？；：\n]+/)
  .filter(w=>w.length>1)
  .slice(0,5);
}
function textSimilarity(text1,text2){
 const kw1=new Set(extractKeywords(text1));
 const kw2=new Set(extractKeywords(text2));
 const intersection=new Set([...kw1].filter(x=>kw2.has(x)));
 return intersection.size/Math.max(kw1.size,kw2.size,1);
}
// ===== 改进2：增强的相似度计算（TF-IDF风格）=====
function tokenize(text){
 return text.toLowerCase()
  .split(/[\s，。！？；：\n\(\)\[\]\{\}]+/)
  .filter(w=>w.length>0)
  .slice(0,100);
}
function computeTFIDF(query,text){
 const qTokens=tokenize(query);
 const tTokens=tokenize(text);
 const qSet=new Set(qTokens);
 const tSet=new Set(tTokens);
 let score=0;
 for(const token of qSet){
  const qCount=qTokens.filter(t=>t===token).length;
  const tCount=tTokens.filter(t=>t===token).length;
  const tf=tCount/(tTokens.length||1);
  const idf=Math.log((tSet.size+1)/(tSet.has(token)?1:0.1));
  score+=tf*idf*qCount;
 }
 const intersection=qSet.size+tSet.size>0?[...qSet].filter(x=>tSet.has(x)).length:0;
 const jaccardIOU=qSet.size+tSet.size>0?(intersection)/([...new Set([...qSet,...tSet])].length):0;
 return Math.max(score*0.6,jaccardIOU)*10;
}
function enhancedSimilarity(query,text){
 const tfidf=computeTFIDF(query,text);
 const jaccard=textSimilarity(query,text);
 return Math.max(tfidf,jaccard*5);
}
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o&&o[k]!=null&&String(o[k]).trim()!=='').map(k=>[k,String(o[k]).trim()]));
const DEFAULT_SETTINGS={currentTerm:'2026-2027-1',allowStudentSubmit:true,allowClassSubmit:true,archivedTerms:[]};
function getSettings(){let r=db.prepare('SELECT body FROM items WHERE kind=? AND id=?').get('settings','global');let v=DEFAULT_SETTINGS;if(r){try{v={...DEFAULT_SETTINGS,...JSON.parse(r.body)}}catch{}}if(!Array.isArray(v.archivedTerms))v.archivedTerms=[];return v}
function saveSettings(v){let r=db.prepare('SELECT id FROM items WHERE kind=? AND id=?').get('settings','global');if(r)db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(v),'global');else put('settings','public',v,'global');return v}
function readRaw(req,max){return new Promise((resolve,reject)=>{let chunks=[],n=0,done=false;req.on('data',c=>{n+=c.length;if(n>max){/* 同 read：超限回 413 而不是断连 */if(!done){done=true;req.pause();let e=Error('请求内容过大');e.statusCode=413;reject(e)}}else chunks.push(c)});req.on('end',()=>{if(done)return;try{resolve(JSON.parse(Buffer.concat(chunks).toString()||'{}'))}catch{let e=Error('数据格式错误，应为 JSON');e.statusCode=400;reject(e)}});req.on('error',reject)})}
function badTerm(t){return !TERM_RE.test(String(t||''))}
/* 本地日期（服务器时区）。绝不能用 toISOString：UTC+8 下 00:00—08:00 会退一天。 */
function localDate(d){d=d||new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)}
/* 百分制 → 4.0 制绩点，与 public/archive.js 的 arcGradePoint 保持一致 */
function gradePoint(s){s=Number(s);if(!Number.isFinite(s))return null;return s>=90?4:s>=85?3.7:s>=82?3.3:s>=78?3:s>=75?2.7:s>=72?2.3:s>=68?2:s>=64?1.5:s>=60?1:0}
/* 编辑用：保留显式传入的键（含空串），使「清空字段」真的生效 */
const pickAll=(o,keys)=>Object.fromEntries(keys.filter(k=>o&&o[k]!=null).map(k=>[k,String(o[k]).trim()]))
/* 同一学期同一分块下的同名条目视为重复 */
function dupArchive(owner,section,term,title,exceptId){
 let rows=db.prepare('SELECT id,body FROM items WHERE kind=? AND owner=?').all('archives',owner);
 return rows.find(r=>{if(r.id===exceptId)return false;let b;try{b=JSON.parse(r.body)}catch{return false}return b.section===section&&String(b.term)===String(term)&&String(b.title).trim()===String(title).trim()})||null}
/* ===== 角色化批量导入（统一入口） ===== */
const IMPORT_KINDS = ['archives', 'timetables', 'students-meta', 'students', 'grade', 'award', 'activity', 'honor', 'accounts'];
const IMPORT_SECTIONS = ['grade', 'award', 'activity', 'honor'];
const IMPORT_DATA_KEYS = ['score', 'credit', 'course', 'level', 'rank', 'organizer', 'certNo', 'type', 'hours', 'role', 'target', 'teacher', 'gradeType', 'remark', 'content', 'teamRole'];
const GRADE_TYPES = ['正考', '补考', '重修', '免修'];
const importHits = new Map();
function importRateOk(u) {
  const now = Date.now(), win = 6e4, rec = (importHits.get(u.id) || []).filter(t => now - t < win);
  if (rec.length >= 12) return false;
  rec.push(now); importHits.set(u.id, rec); return true;
}
function importSource(u) {
  return u.role === '学生' ? '学生导入' : u.role === '导师' ? '导师代录' : u.role === '班级管理员' ? '班级代录' : '管理员导入';
}
function importRowNo(row, i) { const n = Number(row && row.__row); return n > 1 ? n : i + 2; }
function importNum(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const n = Number(v); return Number.isFinite(n) ? n : null;
}
function importCan(u, sid, map) {
  const st = map.get(sid);
  if (!st) return false;
  if (u.role === '学院管理员') return true;
  if (u.role === '学生') return sid === u.id;
  if (u.role === '导师') return String(u.scope || '').split(',').map(x => x.trim()).includes(sid);
  if (u.role === '班级管理员') return String(st.className || '').trim() === String(u.scope || '').trim();
  return false;
}
function importBatchList(u) {
  return db.prepare("SELECT id,owner,body FROM items WHERE kind='imports' ORDER BY rowid DESC LIMIT 40").all()
    .map(r => { let b = {}; try { b = JSON.parse(r.body) } catch { } return Object.assign(b, { id: r.id, owner: r.owner }) })
    .filter(b => u.role === '学院管理员' || b.operator === u.id);
}
/* 校验 + 写入；返回 {status, body} */
function runImport(u, v) {
  let kind = String(v.kind || ''), section = String(v.section || '');
  if (IMPORT_SECTIONS.includes(kind)) { section = kind; kind = 'archives'; }
  if (!IMPORT_KINDS.includes(kind)) return { status: 400, body: { error: '导入类别无效' } };
  if (kind === 'students' && u.role !== '学院管理员') return { status: 403, body: { error: '学生基础信息仅学院管理员可导入' } };
  if (kind === 'accounts' && u.role !== '学院管理员') return { status: 403, body: { error: '账号信息仅学院管理员可导入' } };
  const rows = Array.isArray(v.rows) ? v.rows : [];
  if (!rows.length) return { status: 400, body: { error: '没有可导入的数据行' } };
  if (rows.length > 1000) return { status: 400, body: { error: '单次最多导入 1000 行，当前 ' + rows.length + ' 行，请分批导入' } };

  const mode = v.mode === 'update' ? 'update' : 'merge';
  const settings = getSettings();
  const src = importSource(u);
  /* 用全量学生建索引，才能区分「学号不存在」与「无权导入」；可见性过滤交给 importCan */
  const students = new Map(db.prepare("SELECT id,body FROM items WHERE kind='students'").all().map(r => {
    let b = {}; try { b = JSON.parse(r.body) } catch { } b.id = b.id || r.id; return [String(r.id), b];
  }));
  const classNames = new Set([...students.values()].map(b => String(b.className || '').trim()).filter(Boolean));
  const seen = new Map();
  const errors = [], warnings = [], plan = [];

  if (kind === 'archives' && !IMPORT_SECTIONS.includes(section)) return { status: 400, body: { error: '档案分块无效' } };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || {}, n = importRowNo(row, i);
    if (typeof row !== 'object') { errors.push('第 ' + n + ' 行：数据无效'); continue; }

    if (kind === 'accounts') {
      const aid = String(row.id || row.account || row.studentId || '').trim();
      const aname = String(row.name || '').trim();
      const arole = String(row.role || '学生').trim();
      if (!aid) { errors.push('第 ' + n + ' 行：账号（学号/工号）必填'); continue; }
      if (!/^[A-Za-z0-9_-]{3,32}$/.test(aid)) { errors.push('第 ' + n + ' 行：账号格式不合法 ' + aid + '（3–32 位字母、数字、下划线）'); continue; }
      if (!aname) { errors.push('第 ' + n + ' 行：姓名必填'); continue; }
      if (!roles.includes(arole)) { errors.push('第 ' + n + ' 行：角色应为 学院管理员 / 班级管理员 / 导师 / 学生'); continue; }
      let ascope = String(row.scope || '').trim() || (arole === '学生' ? aid : arole === '学院管理员' ? '全部' : '');
      if (!ascope) { errors.push('第 ' + n + ' 行：' + arole + '需填写数据范围'); continue; }
      /* 学生权限按「本人学号」判定，数据范围填班级名或他人学号都会误导账号列表，
         所以统一纠正为学号本身，并提示班级信息应通过学生名册导入设置。 */
      if (arole === '学生' && ascope !== aid) {
        warnings.push('第 ' + n + ' 行：学生的数据范围已按本人学号 ' + aid + ' 处理（原填写「' + ascope + '」无效）；班级、学院请通过学生名册导入设置');
        ascope = aid;
      }
      /* 导师的范围是学号列表：拆开去空格、去空项再拼回去。写成「S001, S002」时若原样入库，
         登录后按逗号切分不含 trim，第二个学号会静默失效，所以这里统一规范化。 */
      if (arole === '导师') {
        ascope = ascope.split(/[,，、;；]/).map(x => x.trim()).filter(Boolean).join(',');
        if (!ascope) { errors.push('第 ' + n + ' 行：导师的数据范围需填写名下学号'); continue; }
        for (const sid of ascope.split(',')) if (!students.has(sid)) warnings.push('第 ' + n + ' 行：学生名册中暂无 ' + sid + '，该导师登录后看不到这名学生的数据');
      }
      if (arole === '班级管理员') {
        ascope = ascope.trim();
        if (!classNames.has(ascope)) warnings.push('第 ' + n + ' 行：名册中没有班级「' + ascope + '」，该班级管理员登录后看不到数据');
      }
      const apwd = String(row.password || '').trim() || DEFAULT_PASSWORD;
      if (apwd.length < MIN_INIT_PWD) { errors.push('第 ' + n + ' 行：初始密码至少 ' + MIN_INIT_PWD + ' 位'); continue; }
      if (seen.has('acc:' + aid)) { errors.push('第 ' + n + ' 行：文件内账号重复 ' + aid); continue; }
      seen.set('acc:' + aid, n);
      /* 学生账号若名册里没有，直接开通会导致登录后一片空白、什么都做不了，
         所以导入时顺手补一条空白名册记录（班级 / 学院留空，由学生或管理员后补）。 */
      const needRoster = arole === '学生' && !students.has(aid);
      if (needRoster) warnings.push('第 ' + n + ' 行：学生名册中暂无 ' + aid + '，已为该账号补建空白档案（班级、学院待补充）');
      plan.push({ kind: 'accounts', id: aid, name: aname, role: arole, scope: ascope, password: apwd, needRoster });
      continue;
    }

    const sid = String(row.studentId || row.id || '').trim();
    if (!sid) { errors.push('第 ' + n + ' 行：学号必填'); continue; }
    /* 导入学生名册时允许新学号；其余类别必须在名册内且在当前角色范围内 */
    if (kind !== 'students') {
      if (!students.has(sid)) { errors.push('第 ' + n + ' 行：学号不存在 ' + sid); continue; }
      if (!importCan(u, sid, students)) { errors.push('第 ' + n + ' 行：无权导入 ' + sid + ' 的数据'); continue; }
    }

    if (kind === 'archives') {
      const term = String(row.term || v.term || settings.currentTerm || '').trim();
      if (badTerm(term)) { errors.push('第 ' + n + ' 行：学期格式应为 2026-2027-1'); continue; }
      if (settings.archivedTerms.includes(term)) { errors.push('第 ' + n + ' 行：学期 ' + term + ' 已封存，不可导入'); continue; }
      const title = String(row.title || row.course || row.name || '').trim();
      if (!title) { errors.push('第 ' + n + ' 行：名称必填'); continue; }
      const data = {};
      IMPORT_DATA_KEYS.forEach(k => {
        if (row[k] === undefined || row[k] === null || String(row[k]).trim() === '') return;
        data[k] = typeof row[k] === 'string' ? row[k].trim() : row[k];
      });
      if (row.data && typeof row.data === 'object') Object.assign(data, row.data);

      if (section === 'grade') {
        const raw = row.score;
        if (raw === undefined || raw === null || String(raw).trim() === '') { errors.push('第 ' + n + ' 行：成绩不能为空'); continue; }
        const sc = Number(raw);
        if (!Number.isFinite(sc) || sc < 0 || sc > 100) { errors.push('第 ' + n + ' 行：成绩应为 0 至 100'); continue; }
        data.score = sc;
        const credit = importNum(row.credit);
        if (row.credit !== undefined && String(row.credit).trim() !== '' && (credit === null || credit < 0)) { errors.push('第 ' + n + ' 行：学分应为非负数字'); continue; }
        data.credit = credit === null ? 0 : credit;
        data.gpa = gradePoint(sc);
        data.course = title;
        const gt = String(row.gradeType || data.gradeType || '正考').trim();
        if (!GRADE_TYPES.includes(gt)) { errors.push('第 ' + n + ' 行：成绩类型应为 正考/补考/重修/免修'); continue; }
        data.gradeType = gt;
      }
      if (section === 'award' && !data.level) warnings.push('第 ' + n + ' 行：未填获奖级别，审核时需人工补充');
      const key = [sid, section, term, title].join('|');
      if (seen.has(key)) { errors.push('第 ' + n + ' 行：与第 ' + seen.get(key) + ' 行重复（' + title + '）'); continue; }
      seen.set(key, n);
      plan.push({ kind: 'archives', sid, section, term, title, data, row });
      continue;
    }

    if (kind === 'timetables') {
      const term = String(row.term || v.term || settings.currentTerm || '').trim();
      if (badTerm(term)) { errors.push('第 ' + n + ' 行：学期格式应为 2026-2027-1'); continue; }
      if (!Array.isArray(row.matrix) || row.matrix.length < 2 || !Array.isArray(row.matrix[0])) { errors.push('第 ' + n + ' 行：课表矩阵至少需要表头与一行'); continue; }
      plan.push({ kind: 'timetables', sid, term, matrix: row.matrix, sourceFile: String(row.sourceFile || v.file || '课表导入') });
      continue;
    }

    if (kind === 'students-meta') {
      const meta = {}, dorm = {};
      const md = row.meta && typeof row.meta === 'object' ? row.meta : row;
      const dd = row.dorm && typeof row.dorm === 'object' ? row.dorm : row;
      META_KEYS.forEach(k => { const val = md[k]; if (val !== undefined && val !== null && String(val).trim() !== '') meta[k] = String(val).trim(); });
      DORM_KEYS.forEach(k => { const val = dd[k]; if (val !== undefined && val !== null && String(val).trim() !== '') dorm[k] = String(val).trim(); });
      if (!Object.keys(meta).length && !Object.keys(dorm).length) { errors.push('第 ' + n + ' 行：没有可更新的字段'); continue; }
      plan.push({ kind: 'students-meta', sid, meta, dorm, row });
      continue;
    }

    if (kind === 'students') {
      if (!String(row.id || '').trim() || !String(row.name || '').trim() || !String(row.className || '').trim()) { errors.push('第 ' + n + ' 行：学号、姓名和班级必填'); continue; }
      plan.push({ kind: 'students', sid, row });
    }
  }

  if (errors.length || !v.confirm) {
    return { status: 200, body: { count: rows.length, written: 0, updated: 0, skipped: 0, errors, warnings, dryRun: true } };
  }

  const createdIds = [], updatedIds = [], skippedList = [];
  let written = 0, updated = 0, skipped = 0, accountsCreated = 0, rosterCreated = 0;
  db.exec('BEGIN');
  try {
    for (const p of plan) {
      if (p.kind === 'accounts') {
        if (db.prepare('SELECT id FROM users WHERE id=?').get(p.id)) {
          db.prepare('UPDATE users SET name=?,role=?,scope=? WHERE id=?').run(p.name, p.role, p.scope, p.id);
          updated++;
        } else {
          addUser(p.id, p.name, p.role, p.scope, p.password);
          written++; accountsCreated++;
        }
        if (p.needRoster && !db.prepare("SELECT id FROM items WHERE kind='students' AND id=?").get(p.id)) {
          put('students', p.id, { id: p.id, name: p.name, className: '', college: '', major: '', year: '' }, p.id);
          rosterCreated++;
        }
        continue;
      }
      if (p.kind === 'archives') {
        const dup = dupArchive(p.sid, p.section, p.term, p.title);
        if (dup) {
          if (mode !== 'update') { skipped++; skippedList.push(p.title); continue; }
          let prev = {}; try { prev = JSON.parse(dup.body) } catch { }
          if (prev.status === '已通过' && u.role === '学生') { errors.push('「' + p.title + '」已审核通过，需联系管理员更正'); skipped++; continue; }
          const body = Object.assign({}, prev, {
            date: String(p.row.date || prev.date || localDate()),
            data: Object.assign({}, prev.data || {}, p.data),
            status: '待审核',
            reviewer: '', reviewNote: '',
            updatedAt: new Date().toISOString()
          });
          body.history = (Array.isArray(prev.history) ? prev.history : []).concat([{ action: '更正导入', operator: u.name, date: localDate(), note: String(v.file || '') }]);
          db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(body), dup.id);
          updated++; updatedIds.push(dup.id);
          continue;
        }
        const body = {
          studentId: p.sid, section: p.section, term: p.term, title: p.title,
          date: String(p.row.date || localDate()), data: p.data, attachments: [],
          status: u.role === '学院管理员' && v.direct ? '已通过' : '待审核',
          source: src, reviewer: '', reviewNote: '',
          history: [{ action: '导入提交', operator: u.name, date: localDate(), note: String(v.file || '') }],
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
        };
        createdIds.push(put('archives', p.sid, body));
        written++;
        continue;
      }
      if (p.kind === 'timetables') {
        const id = p.sid + '@' + p.term;
        const old = db.prepare('SELECT id FROM items WHERE id=?').get(id);
        const body = { studentId: p.sid, term: p.term, sourceFile: p.sourceFile, matrix: p.matrix, merged: Array.isArray(p.row && p.row.merged) ? p.row.merged : [], importedAt: new Date().toISOString(), importedBy: u.name };
        if (old) { db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(body), id); updated++; updatedIds.push(id); }
        else { createdIds.push(put('timetables', p.sid, body, id)); written++; }
        continue;
      }
      if (p.kind === 'students-meta') {
        const old = db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('students', p.sid);
        if (!old) { skipped++; continue; }
        const b = JSON.parse(old.body);
        if (Object.keys(p.meta).length) b.meta = Object.assign({}, b.meta || {}, p.meta);
        if (Object.keys(p.dorm).length) b.dorm = Object.assign({}, b.dorm || {}, p.dorm);
        db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(b), old.id);
        updated++; updatedIds.push(old.id);
        continue;
      }
      if (p.kind === 'students') {
        const old = db.prepare('SELECT id FROM items WHERE id=?').get(p.sid);
        if (old) { skipped++; skippedList.push(p.sid); continue; }
        const sb = { id: p.sid, name: String(p.row.name).trim(), className: String(p.row.className).trim(), college: String(p.row.college || '').trim(), major: String(p.row.major || '').trim(), year: String(p.row.year || '').trim() };
        const meta = pick(p.row, META_KEYS), dorm = pick(p.row, DORM_KEYS);
        if (Object.keys(meta).length) sb.meta = meta;
        if (Object.keys(dorm).length) sb.dorm = dorm;
        createdIds.push(put('students', p.sid, sb, p.sid));
        if (createAccount(p.sid, sb.name, '学生', p.sid)) accountsCreated++;
        written++;
      }
    }
    const batchId = 'imp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const batch = { batchId, kind, section, term: String(v.term || ''), file: String(v.file || ''), operator: u.id, operatorName: u.name, role: u.role, mode, rows: rows.length, written, updated, skipped, accountsCreated, undoable: kind !== 'accounts', errors: errors.length, createdIds, updatedIds, status: 'active', createdAt: new Date().toISOString() };
    put('imports', u.id, batch, batchId);
    db.exec('COMMIT');
    audit(u, '批量导入 ' + kind + (section ? '/' + section : '') + ' 新增' + written + ' 更新' + updated);
    return { status: 200, body: { count: rows.length, written, updated, skipped, accountsCreated, errors, warnings, batchId, skippedList } };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
function undoImport(u, batchId) {
  const rec = db.prepare("SELECT id,owner,body FROM items WHERE kind='imports' AND id=?").get(String(batchId));
  if (!rec) return { status: 404, body: { error: '导入批次不存在' } };
  let b = {}; try { b = JSON.parse(rec.body) } catch { }
  if (b.operator !== u.id && u.role !== '学院管理员') return { status: 403, body: { error: '只能撤回自己执行的导入' } };
  if (b.status === 'undone') return { status: 409, body: { error: '该批次已撤回' } };
  const removed = [], blocked = [];
  db.exec('BEGIN');
  try {
    for (const id of (b.createdIds || [])) {
      const row = db.prepare('SELECT id,body FROM items WHERE id=?').get(id);
      if (!row) continue;
      let body = {}; try { body = JSON.parse(row.body) } catch { }
      if (body.status === '已通过') { blocked.push(body.title || id); continue; }
      db.prepare('DELETE FROM items WHERE id=?').run(id);
      removed.push(id);
    }
    b.status = 'undone'; b.undoneAt = new Date().toISOString(); b.undoneBy = u.name; b.removed = removed.length; b.blocked = blocked.length;
    db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(b), rec.id);
    db.exec('COMMIT');
    audit(u, '撤回导入批次 ' + batchId + ' 删除' + removed.length + '条');
    return { status: 200, body: { removed: removed.length, blocked: blocked.length, blockedList: blocked.slice(0, 10) } };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function attachmentRow(id){return db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('attachments',String(id))||null}
/* 删除条目时回收其占用的凭证文件与元数据 */
function dropAttachments(atts){
 (Array.isArray(atts)?atts:[]).forEach(a=>{let row=attachmentRow(a&&a.id);if(!row)return;let b={};try{b=JSON.parse(row.body)}catch{};let f=path.join(AT_DIR,String(b.stored||''));try{if(b.stored&&fs.existsSync(f))fs.unlinkSync(f)}catch{};db.prepare('DELETE FROM items WHERE id=?').run(row.id)})
}
/* 收集所有被档案条目引用的凭证 id */
function referencedAttachmentIds(){
 let set=new Set();
 db.prepare('SELECT body FROM items WHERE kind=?').all('archives').forEach(r=>{let b;try{b=JSON.parse(r.body)}catch{return}(Array.isArray(b.attachments)?b.attachments:[]).forEach(a=>{if(a&&a.id)set.add(String(a.id))})});
 return set;
}
/* 清理未被引用且超过 24 小时的孤儿凭证 */
function gcAttachments(force){
 let used=referencedAttachmentIds(),cut=Date.now()-864e5,removed=0,kept=0;
 db.prepare('SELECT id,body FROM items WHERE kind=?').all('attachments').forEach(r=>{let b={};try{b=JSON.parse(r.body)}catch{}
  let t=Date.parse(b.createdAt||'');let stale=!Number.isFinite(t)||t<cut;
  if(!used.has(r.id)&&(force||stale)){let f=path.join(AT_DIR,String(b.stored||''));try{if(b.stored&&fs.existsSync(f))fs.unlinkSync(f)}catch{};db.prepare('DELETE FROM items WHERE id=?').run(r.id);removed++}else kept++});
 return {removed,kept}
}
function list(u,kind){if(kind==='batches'&&u.role!=='学院管理员')return [];
 let rows=db.prepare('SELECT id,owner,body FROM items WHERE kind=?').all(kind),classSet=null;
 /* 班级管理员：一次性算出本班学生集合，避免每条都查一次数据库（原实现是 N+1） */
 if(u.role==='班级管理员'){classSet=new Set();db.prepare('SELECT id,body FROM items WHERE kind=?').all('students').forEach(r=>{try{if(String(JSON.parse(r.body).className||'').trim()===String(u.scope||'').trim())classSet.add(r.id)}catch{}})}
 return rows.filter(x=>{if(x.owner==='public')return true;if(u.role==='学院管理员')return true;if(u.role==='学生')return x.owner===u.id;if(u.role==='导师')return u.scope.split(',').map(x=>x.trim()).includes(x.owner);if(u.role==='班级管理员')return classSet.has(x.owner);return false}).map(x=>{let body=JSON.parse(x.body);if(kind==='surveys'){body.myAnswered=(body.answeredBy&&body.answeredBy[u.id])||null;delete body.answeredBy;if(u.role==='学生')delete body.responses;}return {...body,id:x.id,owner:x.owner}})}
function terms(s){let x=String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');let a=[];for(let i=0;i<x.length-1;i++)a.push(x.slice(i,i+2));return [...new Set(a)]}
async function ask(question,u){let t=terms(question);/* 检索语料：既包含整篇 text（表单录入的资料），也包含切片（上传文档只存切片，没有 text） */let docRows=db.prepare('SELECT id,body FROM items WHERE kind=?').all('documents'),docTitle=new Map(),chunkDocs=new Set(),disabled=new Set();let pieces=[];docRows.forEach(r=>{let b;try{b=JSON.parse(r.body)}catch{return}if(b.status==='停用'){disabled.add(r.id);return}docTitle.set(r.id,b.title||'知识资料');if(String(b.text||'').trim()){String(b.text).split(/(?<=[。！？\n])/).filter(x=>x.trim()).forEach(text=>pieces.push({title:b.title||'知识资料',id:r.id,text,from:'text'}))}});db.prepare('SELECT body FROM items WHERE kind=?').all('document_chunks').forEach(r=>{let b;try{b=JSON.parse(r.body)}catch{return}if(!b||!String(b.text||'').trim()||disabled.has(b.docId))return;chunkDocs.add(b.docId);pieces.push({title:docTitle.get(b.docId)||'知识资料',id:b.docId,text:b.text,from:'chunk'})});/* 同一文档若既有正文又有切片，优先用切片，避免重复命中 */pieces=pieces.filter(x=>x.from==='chunk'||!chunkDocs.has(x.id));let scored=pieces.map(({from,...x})=>({...x,score:terms(x.text).filter(w=>t.includes(w)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);/* 同一份资料最多取 2 个片段，避免一份文档占满来源列表 */let perDoc=new Map(),hits=[];for(const h of scored){const n=perDoc.get(h.id)||0;if(n>=2)continue;perDoc.set(h.id,n+1);hits.push(h);if(hits.length>=5)break}/* 相关性门槛：低于最高分一半的弱命中不参与引用，避免答非所问的资料混进来源 */if(hits.length>1){const top=hits[0].score;hits=hits.filter(h=>h.score>=Math.max(1,Math.ceil(top*0.4)))}if(!hits.length)return {answer:'未在当前知识库中找到相关依据。',sources:[],mode:'检索'};const docNames=[...new Set(hits.map(h=>h.title))];
let answer='依据《'+docNames.join('》《')+'》检索到 '+hits.length+' 个相关片段：\n\n'+hits.map((h,i)=>`【${i+1}】${h.text.slice(0,120)}${h.text.length>120?'…':''}`).join('\n\n')+'\n\n当前未配置模型，以上为原文片段摘录，未做改写。';
let mode='检索';if(process.env.LLM_BASE_URL&&process.env.LLM_API_KEY&&process.env.LLM_MODEL){try{let url=new URL('chat/completions',process.env.LLM_BASE_URL.replace(/\/?$/,''));let r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.LLM_API_KEY},body:JSON.stringify({model:process.env.LLM_MODEL,messages:[{role:'system',content:'仅根据给定资料回答。资料不足时明确说明，不要编造。'},{role:'user',content:'资料：\n'+hits.map((h,i)=>`[${i+1}] ${h.text}`).join('\n')+'\n问题：'+question}]}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('model response');let v=await r.json();if(!v.choices?.[0]?.message?.content)throw Error('empty response');answer=String(v.choices[0].message.content);mode='检索及模型生成'}catch{answer='模型服务暂不可用，以下展示检索到的资料片段。'}}return {answer,sources:hits.map(h=>({title:h.title,id:h.id,text:h.text,score:h.score})),mode}}
const failures=new Map();
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(req.method==='POST'&&url.pathname==='/api/login'){let v=await read(req),key=req.socket.remoteAddress||'local',f=failures.get(key)||{n:0,until:0};if(f.until>Date.now())return json(res,429,{error:'尝试次数过多，请稍后重试'});let u=db.prepare('SELECT * FROM users WHERE id=?').get(String(v.id||''));let test=hash(String(v.password||''),u?.salt||'00000000000000000000000000000000');if(!u||!crypto.timingSafeEqual(Buffer.from(test,'hex'),Buffer.from(u.password,'hex'))){f.n++;if(f.n>=8){f.n=0;f.until=Date.now()+60000}failures.set(key,f);return json(res,401,{error:'账号或密码错误'})}failures.delete(key);let token=crypto.randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,u.id,Date.now()+8*3600000);res.setHeader('Set-Cookie',`sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${process.env.COOKIE_SECURE==='1'?'; Secure':''}`);return json(res,200,{id:u.id,name:u.name,role:u.role,scope:u.scope,mustChange:!!u.must_change,scopeIssues:scopeIssuesOf(u),defaultPassword:u.role==='学院管理员'?DEFAULT_PASSWORD:undefined,token})}
 if(url.pathname.startsWith('/api/')){let u=session(req);if(!u)return json(res,401,{error:'请先登录'});if(req.method==='POST'&&url.pathname==='/api/logout'){let t=tokenOf(req);if(t)db.prepare('DELETE FROM sessions WHERE token=?').run(t);res.setHeader('Set-Cookie','sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return json(res,200,{ok:true})}if(req.method==='GET'&&url.pathname==='/api/me')return json(res,200,{...u,token:tokenOf(req),scopeIssues:scopeIssuesOf(u)});
 // ===== 新增接口：密码修改 =====
 if(req.method==='POST'&&url.pathname==='/api/change-password'){
  let v=await read(req);
  let userRow=db.prepare('SELECT * FROM users WHERE id=?').get(u.id);
  let oldHash=crypto.scryptSync(String(v.currentPassword),userRow.salt,64).toString('hex');
  if(!crypto.timingSafeEqual(Buffer.from(oldHash,'hex'),Buffer.from(userRow.password,'hex'))){
   return json(res,401,{error:'旧密码错误'});
  }
  if(!String(v.newPassword).match(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/)){
   return json(res,400,{error:'密码需 10 位以上，含大小写字母和数字'});
  }
  let newHash=crypto.scryptSync(String(v.newPassword),userRow.salt,64).toString('hex');
  db.prepare('UPDATE users SET password=?,must_change=0 WHERE id=?').run(newHash,u.id);
  audit(u,'修改密码');
  return json(res,200,{ok:true});
 }
 // ===== 新增接口：档案导出 =====
 let exportMatch=url.pathname.match(/^\/api\/archive-export\/([^\/]+)$/);
 if(req.method==='GET'&&exportMatch){
  try{
   let studentId=exportMatch[1];
   if(!allowed(u,studentId,'archives'))return json(res,403,{error:'无权导出该学生档案'});
   let student=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('students',studentId);
   if(!student)return json(res,404,{error:'学生不存在'});
   let studentBody=JSON.parse(student.body);
   let archives=db.prepare('SELECT * FROM items WHERE kind=? AND owner=?').all('archives',studentId);
   let html=`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${esc(studentBody.name||'')} - 档案总结</title>
  <style>
    body{font-family:'Microsoft YaHei',sans-serif;margin:40px;color:#333;}
    h1{text-align:center;border-bottom:2px solid #2c3f74;padding-bottom:10px;}
    .info{background:#f5f5f5;padding:15px;border-radius:5px;margin:20px 0;}
    .metric{display:inline-block;width:23%;margin:10px 1%;padding:10px;border:1px solid #ddd;text-align:center;}
    table{width:100%;border-collapse:collapse;margin:20px 0;}
    th,td{border:1px solid #ddd;padding:8px;text-align:left;}
    th{background:#2c3f74;color:white;}
    .footer{margin-top:40px;border-top:1px solid #ddd;padding-top:20px;font-size:12px;color:#666;}
  </style>
</head>
<body>
  <h1>档案总结报告</h1>
  <div class="info">
    <strong>学生信息</strong>
    <p>姓名：${esc(studentBody.name||'')} | 学号：${esc(studentId)} | 专业：${esc(studentBody.major||'')}</p>
    <p>学院：${esc(studentBody.college||'')} | 班级：${esc(studentBody.className||'')}</p>
  </div>
  <h2>📊 核心指标</h2>
  <div class="metric"><strong>学号</strong><br>${esc(studentId)}</div>
  <div class="metric"><strong>档案条目</strong><br>${archives.length}</div>
  <div class="metric"><strong>生成日期</strong><br>${esc(new Date().toLocaleString())}</div>
  <div class="metric"><strong>状态</strong><br>已生成</div>
  <h2>📋 档案汇总</h2>
  <table>
    <tr><th>分类</th><th>名称</th><th>状态</th><th>时间</th></tr>
    ${archives.slice(0,100).map(a=>{
      try{
        let body=JSON.parse(a.body);
        return '<tr><td>'+esc(body.section||'')+'</td><td>'+esc(body.title||'')+'</td><td>'+esc(body.status||'')+'</td><td>'+esc(body.date||'')+'</td></tr>';
      }catch(e){
        return '<tr><td>错误</td><td>'+esc(a.id)+'</td><td>-</td><td>-</td></tr>';
      }
    }).join('')}
  </table>
  <div class="footer">
    <p>此报告由系统自动生成，包含该学生的所有档案条目。</p>
    <p>生成于：${esc(new Date().toLocaleString())}</p>
  </div>
</body>
</html>`;
   res.writeHead(200,{
    'Content-Type':'text/html; charset=utf-8'
   });
   return res.end(html);
  }catch(e){
   console.error('Archive export error',e);
   return json(res,500,{error:'档案导出失败：'+e.message});
  }
 }
 // ===== 新增接口：文档上传 =====
 if(req.method==='POST'&&url.pathname==='/api/documents/upload'){
  if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可上传'});
  let v=await readRaw(req,50e6);
  if(!v.file||!v.title)return json(res,400,{error:'缺少文件或标题'});
  try{
   let docId='DOC-'+uid();
   let stored=docId+'.txt';
   let filePath=path.join(DOCS_DIR,stored);
   let buf=Buffer.from(String(v.file).replace(/^data:[^,]*,/,''),'base64');
   fs.writeFileSync(filePath,buf);
   let text=buf.toString('utf-8');
   let chunkTexts=chunkDocument(text);
   /* 短文档（不足 50 字）切片会被全部过滤，回退为整篇一段，避免上传后检索不到 */
   if(!chunkTexts.length&&String(text).trim())chunkTexts=[String(text).trim()];
   db.exec('BEGIN');
   try{
    put('documents','public',{
     title:String(v.title).trim(),
     type:v.type||'plan',
     status:'indexed',
     chunkCount:chunkTexts.length,
     uploadedBy:u.name,
     uploadedAt:new Date().toISOString(),
     stored
    },docId);
    for(let i=0;i<chunkTexts.length;i++){
     put('document_chunks','public',{
      docId,
      text:chunkTexts[i],
      index:i,
      tokens:Math.ceil(chunkTexts[i].length/4)
     },`${docId}-${i}`);
    }
    db.exec('COMMIT');
    audit(u,'上传文档 '+String(v.title).slice(0,30));
    return json(res,201,{
     id:docId,
     title:String(v.title),
     chunks:chunkTexts.length,
     status:'indexed'
    });
   }catch(e){
    db.exec('ROLLBACK');
    throw e;
   }
  }catch(e){
   console.error('Upload failed',e);
   return json(res,500,{error:'上传失败：'+e.message});
  }
 }
 // 新增接口：文档列表（仅管理员）
 if(req.method==='GET'&&url.pathname==='/api/documents/list'){if(!admin(u))return json(res,403,{error:'知识库管理仅管理员可用'});
  if(u.role!=='学院管理员')return json(res,403,{error:'仅管理员可查看'});
  let docs=db.prepare('SELECT id,body FROM items WHERE kind=?').all('documents');
  return json(res,200,docs.map(d=>({
   id:d.id,
   ...JSON.parse(d.body)
  })));
 }
 // 新增接口：某文档的所有 chunk
 let docChunkMatch=url.pathname.match(/^\/api\/document-chunks\/([^\/]+)$/);
 if(req.method==='GET'&&docChunkMatch){
  let docId=docChunkMatch[1];
  let chunks=db.prepare('SELECT id,body FROM items WHERE kind=? AND body LIKE ?')
   .all('document_chunks',`%"docId":"${docId}"%`)
   .map(r=>({id:r.id,...JSON.parse(r.body)}));
  return json(res,200,chunks.sort((a,b)=>a.index-b.index));
 }
 if(req.method==='POST'&&url.pathname==='/api/ask'){let v=await read(req);if(!String(v.question||'').trim()||String(v.question).length>1000)return json(res,400,{error:'问题长度应为 1 至 1000 字'});/* 检索覆盖：表单录入资料（整篇 text）与上传文档（切片），阈值改为关键词重叠 > 0 */
  let r=await ask(String(v.question),u);
  if(!r.sources.length)r.answer='未在知识库中检索到相关依据。可以换一种说法，或确认资料已上传并在「知识库管理」中显示为已入库。';
  return json(res,200,{...r,hasChunks:db.prepare('SELECT COUNT(*) c FROM items WHERE kind=?').get('document_chunks').c});
 }
 if(req.method==='POST'&&url.pathname==='/api/sample-import'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可导入'});let students=[{id:'S001',name:'林同学',college:'计算机学院',major:'数据科学',year:'2025',className:'图灵2501'},{id:'S002',name:'陈同学',college:'计算机学院',major:'计算机科学',year:'2025',className:'图灵2501'},{id:'S003',name:'周同学',college:'计算机学院',major:'数据科学',year:'2025',className:'图灵2501'}];let cats=['学业成绩','科研项目','竞赛成果','荣誉任职','实践活动'],titles=['高等数学','创新训练项目','程序设计竞赛','班级工作','企业实践'],values=[[91,78,84,72,88],[83,92,75,90,80],[88,70,93,85,76]],added=0;db.exec('BEGIN');try{students.forEach((st,i)=>{if(!db.prepare('SELECT id FROM items WHERE id=?').get(st.id)){put('students',st.id,st,st.id);added++}cats.forEach((cat,j)=>{let id=`legacy-sample-R${i}${j}`;if(!db.prepare('SELECT id FROM items WHERE id=?').get(id)){put('records',st.id,{studentId:st.id,title:titles[j],category:cat,date:'2026-10-01',source:'虚构样例',status:'已通过',score:values[i][j],reviewer:'演示管理员',reviewNote:'样例数据',history:[]},id);added++}})});db.exec('COMMIT');audit(u,'导入旧版虚构示例');return json(res,200,{added})}catch(e){db.exec('ROLLBACK');throw e}}
 if(req.method==='POST'&&url.pathname==='/api/batch-action'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可以管理选拔'});let v=await read(req),dims=['学业表现','科研项目','竞赛成果','实践活动','综合素养'];if(v.action==='create'){let candidates=Array.isArray(v.candidates)?[...new Set(v.candidates)]:[],students=list(u,'students'),quota=Number(v.quota);if(!String(v.title||'').trim()||!candidates.length||!Number.isInteger(quota)||quota<1||quota>candidates.length||!v.start||!v.end||v.start>v.end||candidates.some(id=>!students.some(s=>s.id===id)))return json(res,400,{error:'请检查名称、日期、人数和候选人'});let weights=Object.fromEntries(dims.map(d=>[d,20]));let id=put('batches','public',{title:String(v.title).trim(),quota,start:v.start,end:v.end,candidates,weights,status:'进行中',decisions:{},snapshot:null});audit(u,'创建选拔批次');return json(res,201,{id})}let row=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('batches',String(v.id||''));if(!row)return json(res,404,{error:'批次不存在'});let b=JSON.parse(row.body);if(b.status!=='进行中')return json(res,409,{error:'已结束批次不可修改'});if(v.action==='edit'){let candidates=Array.isArray(v.candidates)?[...new Set(v.candidates)]:[],quota=Number(v.quota),students=list(u,'students');if(!String(v.title||'').trim()||!candidates.length||!Number.isInteger(quota)||quota<1||quota>candidates.length||!v.start||!v.end||v.start>v.end||candidates.some(id=>!students.some(s=>s.id===id)))return json(res,400,{error:'批次信息无效'});Object.assign(b,{title:String(v.title).trim(),quota,start:v.start,end:v.end,candidates})}else if(v.action==='decision'){if(!b.candidates.includes(v.studentId)||!['待复核','建议进入下一环节','暂不推荐'].includes(v.result))return json(res,400,{error:'意见无效'});b.decisions=b.decisions||{};b.decisions[v.studentId]={result:v.result,note:String(v.note||''),operator:u.name,date:localDate()}}else if(v.action==='close'){let students=list(u,'students').filter(s=>b.candidates.includes(s.id)),records=list(u,'records').filter(r=>b.candidates.includes(r.studentId||r.owner));b.snapshot={at:new Date().toISOString(),students,records,weights:b.weights,candidates:b.candidates,decisions:b.decisions||{}};b.status='已结束'}else return json(res,400,{error:'操作无效'});db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(b),row.id);audit(u,v.action==='close'?'结束选拔并保存快照':v.action==='edit'?'调整选拔批次':'记录选拔意见');return json(res,200,{ok:true})}
 if(req.method==='POST'&&url.pathname==='/api/table-import'){if(u.role!=='学院管理员')return json(res,403,{error:'权限不足'});let v=await read(req),kind=v.kind;if(!['students','records'].includes(kind)||!Array.isArray(v.rows))return json(res,400,{error:'导入数据无效'});if(v.rows.length>1000)return json(res,400,{error:`单次最多 1000 行，当前 ${v.rows.length} 行，请分批导入`});let errors=[],seen=new Set(),ids=new Set(list(u,'students').map(s=>s.id));v.rows.forEach((row,i)=>{if(!row||typeof row!=='object'){errors.push(`第 ${Number(row&&row.__row)||i+2} 行数据无效`);return}if(kind==='students'){if(!row.id||!row.name||!row.className)errors.push(`第 ${Number(row&&row.__row)||i+2} 行：学号、姓名和班级必填`);if(ids.has(row.id)||seen.has(row.id))errors.push(`第 ${Number(row&&row.__row)||i+2} 行：学号重复 ${row.id}`);seen.add(row.id)}else{if(!ids.has(row.studentId))errors.push(`第 ${Number(row&&row.__row)||i+2} 行：学号不存在`);if(!['学业成绩','科研项目','竞赛成果','荣誉任职','实践活动','导师指导','发展去向','论文专利','竞赛获奖','社会服务','其他'].includes(row.category)||!row.title)errors.push(`第 ${Number(row&&row.__row)||i+2} 行：类别或名称无效`);if(row.score!==''&&row.score!=null&&(!Number.isFinite(Number(row.score))||Number(row.score)<0||Number(row.score)>100))errors.push(`第 ${Number(row&&row.__row)||i+2} 行：评分应为 0 至 100`);let key=[row.studentId,row.category,row.title,row.date||''].join('|');if(seen.has(key)||list(u,'records').some(r=>[r.studentId||r.owner,r.category,r.title,r.date||''].join('|')===key))errors.push(`第 ${Number(row&&row.__row)||i+2} 行：疑似重复记录`);seen.add(key)}});if(errors.length||!v.confirm)return json(res,200,{count:v.rows.length,errors});db.exec('BEGIN');try{for(let row of v.rows){if(kind==='students'){let sb={id:row.id,name:row.name,className:row.className,college:row.college||'',major:row.major||'',year:row.year||''};let meta=pick(row,META_KEYS),dorm=pick(row,DORM_KEYS);if(Object.keys(meta).length)sb.meta=meta;if(Object.keys(dorm).length)sb.dorm=dorm;put(kind,row.id,sb,row.id)}else{let clean={...row};delete clean.__row;put(kind,row.studentId,{...clean,status:'待审核',history:[{action:'导入提交',operator:u.name,date:localDate()}]})}}db.exec('COMMIT');audit(u,'表格导入 '+kind);return json(res,200,{count:v.rows.length,errors:[]})}catch(e){db.exec('ROLLBACK');throw e}}
 if(req.method==='POST'&&url.pathname==='/api/profile-action'){let v=await read(req);if(v.action==='student-save'){let id=String(v.id||'').trim();if(u.role!=='学院管理员'&&!(u.role==='学生'&&id===u.id))return json(res,403,{error:'仅学院管理员可维护学生信息；学生只能维护本人'});let name=String(v.name||'').trim(),className=String(v.className||'').trim();if(!id||!name||!className)return json(res,400,{error:'学号、姓名、班级必填'});let old=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('students',id),prev=old?JSON.parse(old.body):{},body={...prev,id,name,className,college:String(v.college||''),major:String(v.major||''),year:String(v.year||'')};if(v.meta&&typeof v.meta==='object')body.meta={...(prev.meta||{}),...pickAll(v.meta,META_KEYS)};if(v.dorm&&typeof v.dorm==='object')body.dorm={...(prev.dorm||{}),...pickAll(v.dorm,DORM_KEYS)};if(v.currentTerm)body.currentTerm=String(v.currentTerm);if(old)db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(body),id);else put('students',id,body,id);audit(u,'维护学生档案');return json(res,200,{ok:true})}return json(res,400,{error:'操作无效'})}
 if(req.method==='POST'&&url.pathname==='/api/survey-action'){let v=await read(req);if(v.action==='create'){if(u.role!=='学院管理员')return json(res,403,{error:'权限不足'});let title=String(v.title||'').trim(),question=String(v.question||'').trim(),type=v.type||'single',options=Array.isArray(v.options)?v.options.map(x=>String(x).trim()).filter(Boolean):[];if(!title||!question)return json(res,400,{error:'问卷标题和问题必填'});if(!['single','multiple','text'].includes(type))return json(res,400,{error:'题型无效'});if(type!=='text'&&options.length<2)return json(res,400,{error:'选择题至少需要 2 个选项'});let id=put('surveys','public',{title,question,type,options,responses:[]});audit(u,'创建问卷');return json(res,200,{id})}let row=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('surveys',String(v.id||''));if(!row)return json(res,404,{error:'问卷不存在'});let q=JSON.parse(row.body);if(v.action==='answer'){if(u.role==='学院管理员')return json(res,403,{error:'学院管理员不参与问卷填写'});let answer=v.answer,type=q.type||'single';if(type==='text'&&(!String(answer||'').trim()||String(answer).length>2000))return json(res,400,{error:'回答无效'});if(type==='single'&&(!Number.isInteger(answer)||answer<0||answer>=q.options.length))return json(res,400,{error:'选项无效'});if(type==='multiple'&&(!Array.isArray(answer)||!answer.length||answer.some(x=>!Number.isInteger(x)||x<0||x>=q.options.length)))return json(res,400,{error:'选项无效'});q.responses=q.responses||[];q.answeredBy=q.answeredBy||{};let prev=q.answeredBy[u.id];if(prev&&Number.isInteger(prev.idx)&&prev.idx<q.responses.length){q.responses[prev.idx]=answer;}else{q.responses.push(answer);q.answeredBy[u.id]={idx:q.responses.length-1,at:new Date().toISOString(),name:u.name};}q.answeredBy[u.id].at=new Date().toISOString();q.answeredBy[u.id].name=u.name;db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(q),row.id);audit(u,'提交问卷');return json(res,200,{ok:true})}return json(res,400,{error:'操作无效'})}
 if(req.method==='POST'&&url.pathname==='/api/activity-action'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可管理活动'});let v=await read(req),students=list(u,'students'),participants=Array.isArray(v.participants)?[...new Set(v.participants)]:[];if(!String(v.title||'').trim())return json(res,400,{error:'请填写活动名称'});if(!v.date)return json(res,400,{error:'请选择活动日期'});if(!String(v.className||'').trim())return json(res,400,{error:'请填写班级'});if(!participants.length)return json(res,400,{error:'请至少选择一名参与学生'});if(participants.some(id=>!students.some(s=>s.id===id)))return json(res,400,{error:'参与学生不在你的名册范围内'});let a={title:String(v.title).trim(),type:String(v.type||'实践活动'),date:String(v.date),className:String(v.className),description:String(v.description||''),participants},id=uid();db.exec('BEGIN');try{put('activities','public',a,id);let aterm=String(getSettings().currentTerm),actMap={'学者讲座':'学术科技','企业实践':'实习实践','文体活动':'文体活动','导师指导':'学术科技','班级荣誉':'社会工作'},aNow=new Date().toISOString();participants.forEach(studentId=>{if(dupArchive(studentId,'activity',aterm,a.title))return;put('archives',studentId,{studentId,section:'activity',term:aterm,title:a.title,date:a.date,data:{type:actMap[a.type]||'学术科技',role:'参与者',hours:'',organizer:'',description:a.description},attachments:[],status:'待审核',source:'活动关联：'+a.title,reviewer:'',reviewNote:'',createdAt:aNow,updatedAt:aNow,history:[{action:'活动关联生成',operator:u.name,date:localDate(),note:''}]})});db.exec('COMMIT');audit(u,'创建活动并关联学生');return json(res,200,{id})}catch(e){db.exec('ROLLBACK');throw e}}
 if(req.method==='POST'&&url.pathname==='/api/restore-backup'){if(u.role!=='学院管理员')return json(res,403,{error:'权限不足'});let v=await readRaw(req,64e6),backup=v.backup;if(!backup||backup.format!=='talent-demo-v2'||!Array.isArray(backup.items)||backup.items.length>10000)return json(res,400,{error:'备份格式无效'});let seen=new Set();for(let x of backup.items){if(!x||!x.id||!RESTORE_KINDS.includes(x.kind)||typeof x.owner!=='string'||!x.body||typeof x.body!=='object'||Array.isArray(x.body)||seen.has(x.id))return json(res,400,{error:'备份项目无效或编号重复'});seen.add(x.id)}let conflicts=backup.items.filter(x=>db.prepare('SELECT id FROM items WHERE id=?').get(x.id)).length;if(!v.confirm)return json(res,200,{count:backup.items.length,conflicts,current:db.prepare('SELECT count(*) AS n FROM items').get().n});db.exec('BEGIN');try{let inserted=0,files=0,refilled=0;fs.mkdirSync(AT_DIR,{recursive:true});for(let x of backup.items){let body={...x.body};let writeFile=()=>{if(x.kind!=='attachments'||!body.inline)return false;try{fs.writeFileSync(path.join(AT_DIR,String(body.stored||(x.id+'.bin'))),Buffer.from(String(body.inline),'base64'));files++;return true}catch{return false}};if(db.prepare('SELECT id FROM items WHERE id=?').get(x.id)){/* 记录已存在时只补回丢失的图片文件，不覆盖元数据 */if(writeFile())refilled++;continue}if(x.kind==='attachments'&&body.inline){writeFile();delete body.inline;if(!body.stored)body.stored=x.id+'.bin'}else delete body.inline;put(x.kind,x.owner,body,x.id);inserted++}db.exec('COMMIT');audit(u,'恢复备份（跳过冲突）');return json(res,200,{inserted,files,refilled,conflicts})}catch(e){db.exec('ROLLBACK');throw e}}
 if(req.method==='GET'&&url.pathname==='/api/backup'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可导出'});let withFiles=url.searchParams.get('files')==='1',inlined=0,tooBig=0;let items=db.prepare('SELECT id,kind,owner,body FROM items').all().map(x=>{let body=JSON.parse(x.body);if(withFiles&&x.kind==='attachments'){let f=path.join(AT_DIR,String(body.stored||''));try{if(body.stored&&fs.existsSync(f)){let buf=fs.readFileSync(f);if(buf.length<=3e6){body.inline=buf.toString('base64');inlined++}else tooBig++}}catch{}}return {...x,body}});audit(u,'导出备份'+(withFiles?'（含凭证图片）':''));return json(res,200,{format:'talent-demo-v2',exported:new Date().toISOString(),withFiles,inlined,tooBig,items})}
 if(req.method==='POST'&&url.pathname==='/api/legacy-import'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可导入'});let v=await read(req),old=v.backup;if(!old||old.version!==1||!Array.isArray(old.students)||!Array.isArray(old.records))return json(res,400,{error:'旧版备份格式无效'});let counts={},conflicts=0;for(const k of ['students','records','activities','batches','surveys','imports']){let rows=Array.isArray(old[k])?old[k]:[];counts[k]=rows.length;for(const row of rows)if(row.id&&db.prepare('SELECT id FROM items WHERE id=?').get(String(row.id)))conflicts++}if(!v.confirm)return json(res,200,{counts,conflicts,note:'仅新增不存在的编号，已有编号跳过；旧版账号与密码不迁移。'});db.exec('BEGIN');try{let imported=0;for(const k of Object.keys(counts)){for(const row of (old[k]||[])){if(!row||typeof row!=='object')continue;let id=String(row.id||uid());if(db.prepare('SELECT id FROM items WHERE id=?').get(id))continue;let owner=k==='students'?String(row.id||''):String(row.studentId||row.owner||'public');if(!owner)continue;put(k,owner,row,id);imported++}}db.exec('COMMIT');audit(u,'导入旧版备份');return json(res,200,{imported,conflicts})}catch(e){db.exec('ROLLBACK');throw e}}
  if(req.method==='GET'&&url.pathname==='/api/users'){
   if(String(u.role||'').trim()!=='学院管理员')return deny(res,u,'学院管理员');
   /* 账号表要能按班级 / 学院筛选，这些字段在学生名册里，这里按角色关联出来：
      学生取本人名册；班级管理员取 scope 班级；导师把 scope 里学号对应的班级 / 学院聚合去重。 */
   const roster=new Map(db.prepare("SELECT id,body FROM items WHERE kind='students'").all().map(r=>{let b={};try{b=JSON.parse(r.body)}catch{};return [String(r.id),{className:String(b.className||'').trim(),college:String(b.college||'').trim(),major:String(b.major||'').trim()}]}));
   const uniq=a=>[...new Set(a.filter(Boolean))].join('、');
   const users=db.prepare('SELECT id,name,role,scope,must_change FROM users ORDER BY CASE role WHEN \'学院管理员\' THEN 1 WHEN \'班级管理员\' THEN 2 WHEN \'导师\' THEN 3 ELSE 4 END,id').all().map(x=>{
     let className='',college='',major='';
     if(x.role==='学生'){const st=roster.get(String(x.id));if(st){className=st.className;college=st.college;major=st.major}}
     else if(x.role==='班级管理员'){
       className=String(x.scope||'').trim();
       const hits=[...roster.values()].filter(st=>st.className===className);
       college=uniq(hits.map(st=>st.college));major=uniq(hits.map(st=>st.major));
     }else if(x.role==='导师'){
       const ids=String(x.scope||'').split(',').map(t=>t.trim()).filter(Boolean);
       const hits=ids.map(id=>roster.get(id)).filter(Boolean);
       className=uniq(hits.map(st=>st.className));college=uniq(hits.map(st=>st.college));major=uniq(hits.map(st=>st.major));
     }
     return {id:x.id,name:x.name,role:x.role,scope:x.scope,mustChange:!!x.must_change,className,college,major};
   });
   return json(res,200,{users,defaultPassword:DEFAULT_PASSWORD});
  }
 if(req.method==='POST'&&url.pathname==='/api/users'){
  if(u.role!=='学院管理员')return json(res,403,{error:'无权操作'});
  let v=await read(req),id=String(v.id||'').trim(),name=String(v.name||'').trim(),role=String(v.role||'');
  if(!id||!name||!roles.includes(role))return json(res,400,{error:'请填写账号（学号/工号）、姓名和角色'});
  if(!/^[A-Za-z0-9_-]{3,32}$/.test(id))return json(res,400,{error:'账号应为 3–32 位字母、数字、下划线（学号或工号）'});
  let scope=String(v.scope||'').trim()||(role==='学生'?id:role==='学院管理员'?'全部':'');
  if(role==='导师')scope=scope.split(/[,，、;；]/).map(x=>x.trim()).filter(Boolean).join(',');
  if(!scope)return json(res,400,{error:'请填写数据范围：学生填本人学号，导师填名下学号，班级管理员填班级'});
  let password=String(v.password||'').trim()||DEFAULT_PASSWORD;
  if(password.length<MIN_INIT_PWD)return json(res,400,{error:'初始密码至少 '+MIN_INIT_PWD+' 位'});
  if(accountExists(id))return json(res,409,{error:'账号已存在'});
  addUser(id,name,role,scope,password);
  audit(u,'创建账号 '+id);
  return json(res,201,{ok:true,password:password===DEFAULT_PASSWORD?DEFAULT_PASSWORD:null});
}
if(req.method==='POST'&&url.pathname==='/api/users/reset-password'){
  if(u.role!=='学院管理员')return json(res,403,{error:'无权操作'});
  let v=await read(req),id=String(v.id||'').trim(),row=db.prepare('SELECT id FROM users WHERE id=?').get(id);
  if(!row)return json(res,404,{error:'账号不存在'});
  let password=String(v.password||'').trim()||DEFAULT_PASSWORD;
  if(password.length<MIN_INIT_PWD)return json(res,400,{error:'初始密码至少 '+MIN_INIT_PWD+' 位'});
  let salt=crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET password=?,salt=?,must_change=1 WHERE id=?').run(hash(password,salt),salt,id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  audit(u,'重置密码 '+id);
  return json(res,200,{ok:true,password});
}
if(req.method==='POST'&&url.pathname==='/api/users/batch-reset'){
  if(u.role!=='学院管理员')return json(res,403,{error:'无权操作'});
  let v=await read(req),role=String(v.role||'all');
  let rows=db.prepare('SELECT id,role FROM users').all().filter(x=>role==='all'?x.role!=='学院管理员':x.role===role);
  for(const x of rows){
    let salt=crypto.randomBytes(16).toString('hex');
    db.prepare('UPDATE users SET password=?,salt=?,must_change=1 WHERE id=?').run(hash(DEFAULT_PASSWORD,salt),salt,x.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(x.id);
  }
  audit(u,'批量重置密码 '+rows.length+' 个账号');
  return json(res,200,{count:rows.length,password:DEFAULT_PASSWORD});
}
if(req.method==='POST'&&url.pathname==='/api/users/sync'){
  if(u.role!=='学院管理员')return json(res,403,{error:'无权操作'});
  let created=0,skipped=0;
  db.prepare("SELECT id,body FROM items WHERE kind='students'").all().forEach(r=>{
    let b={};try{b=JSON.parse(r.body)}catch{};
    if(createAccount(r.id,b.name||r.id,'学生',r.id))created++;else skipped++;
  });
  audit(u,'同步学生账号 新建'+created);
  return json(res,200,{created,skipped,password:DEFAULT_PASSWORD});
}
 // ===== 改进5：审计日志增强（分类统计）=====
 if(req.method==='GET'&&url.pathname==='/api/audit'){
  if(!admin(u))return deny(res,u,'学院管理员或班级管理员');
  /* 支持关键词（账号 / 操作）、操作分类过滤与分页；total 为过滤后的总条数 */
  let q=String(url.searchParams.get('q')||'').trim().toLowerCase();
  let type=String(url.searchParams.get('type')||'').trim();
  let limit=Math.min(200,Math.max(1,Number(url.searchParams.get('limit'))||20));
  let offset=Math.max(0,Number(url.searchParams.get('offset'))||0);
  let where=[],params=[];
  /* 班级管理员只看本班：操作者限定为本人与本班学生 */
  let actorScope=auditActorScope(u);
  if(actorScope){where.push('actor IN ('+actorScope.map(()=>'?').join(',')+')');params.push(...actorScope)}
  if(q){where.push('(instr(lower(actor),?)>0 OR instr(lower(action),?)>0)');params.push(q,q)}
  if(type){where.push('instr(action,?)=1');params.push(type)}
  let sqlWhere=where.length?' WHERE '+where.join(' AND '):'';
  let total=db.prepare('SELECT count(*) AS n FROM audit'+sqlWhere).get(...params).n;
  let rows=db.prepare('SELECT time,actor,action FROM audit'+sqlWhere+' ORDER BY id DESC LIMIT ? OFFSET ?').all(...params,limit,offset);
  return json(res,200,{rows,total,limit,offset});
 }
 if(req.method==='GET'&&url.pathname==='/api/audit-stats'){
  if(!admin(u))return deny(res,u,'学院管理员或班级管理员');
  let logs=db.prepare('SELECT time,actor,action FROM audit ORDER BY id DESC LIMIT 500').all();
  let statsScope=auditActorScope(u);
  if(statsScope)logs=logs.filter(l=>statsScope.includes(l.actor));
  let stats={byType:{},byUser:{},total:logs.length,recent24h:0};
  let now=Date.now(),day24h=24*3600*1000;
  logs.forEach(log=>{
   let type=log.action.split(/\s+/)[0].replace(/[:：]+$/,'');
   if(!stats.byType[type])stats.byType[type]=0;
   stats.byType[type]++;
   if(!stats.byUser[log.actor])stats.byUser[log.actor]={count:0,actions:[]};
   stats.byUser[log.actor].count++;
   if(!stats.byUser[log.actor].actions.includes(type))stats.byUser[log.actor].actions.push(type);
   if(new Date(log.time).getTime()>now-day24h)stats.recent24h++;
  });
  return json(res,200,stats);
 }
 // ===== 改进6：自动备份接口 =====
 if(req.method==='POST'&&url.pathname==='/api/auto-backup'){
  if(u.role!=='学院管理员')return json(res,403,{error:'仅管理员可触发'});
  try{
   let items=db.prepare('SELECT id,kind,owner,body FROM items').all().map(x=>({...x,body:JSON.parse(x.body)}));
   let backup={
    format:'talent-demo-v2',
    exported:new Date().toISOString(),
    version:'2.0',
    items,
    stats:{total:items.length,kinds:new Set(items.map(x=>x.kind)).size}
   };
   let filename=`备份-${new Date().toISOString().slice(0,10)}-${Math.random().toString(36).slice(2,8)}.json`;
   let dir=path.join(ROOT,'backups');
   fs.mkdirSync(dir,{recursive:true});
   fs.writeFileSync(path.join(dir,filename),JSON.stringify(backup,null,2));
   audit(u,'自动备份 '+items.length+' 条记录');
   return json(res,200,{ok:true,filename,count:items.length});
  }catch(e){
   console.error('Backup failed',e);
   return json(res,500,{error:'备份失败'});
  }
 }
 if(url.pathname==='/api/settings'){if(req.method==='GET')return json(res,200,getSettings());if(req.method!=='POST')return json(res,405,{error:'请求不支持'});if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可修改填报设置'});let v=await read(req),st=getSettings();if(v.currentTerm!==undefined){if(badTerm(v.currentTerm))return json(res,400,{error:'学期格式应为 2026-2027-1'});st.currentTerm=String(v.currentTerm)}if(v.allowStudentSubmit!==undefined)st.allowStudentSubmit=!!v.allowStudentSubmit;if(v.allowClassSubmit!==undefined)st.allowClassSubmit=!!v.allowClassSubmit;if(Array.isArray(v.archivedTerms))st.archivedTerms=[...new Set(v.archivedTerms.map(String).filter(t=>!badTerm(t)))];saveSettings(st);audit(u,'更新档案填报设置');return json(res,200,st)}
 if(req.method==='POST'&&url.pathname==='/api/attachment'){let v=await readRaw(req,8e6),owner=String(v.owner||u.id);if(!uploadAllowed(u.id))return json(res,429,{error:'上传过于频繁，请稍后再试'});if(!allowed(u,owner,'attachments'))return json(res,403,{error:'无权为该学生上传凭证'});let mime=String(v.mime||''),ext=AT_MIME[mime];if(!ext)return json(res,400,{error:'仅支持 JPG、PNG、WebP、GIF、SVG 图片'});let b64=String(v.data||'').replace(/^data:[^,]*,/,''),buf;try{buf=Buffer.from(b64,'base64')}catch{buf=null}if(!buf||!buf.length)return json(res,400,{error:'图片内容为空'});if(buf.length>4e6)return json(res,400,{error:'单张图片不能超过 4 MB，请压缩后重试'});fs.mkdirSync(AT_DIR,{recursive:true});let id='AT-'+uid(),stored=id+ext;fs.writeFileSync(path.join(AT_DIR,stored),buf);let name=String(v.name||('凭证'+ext)).slice(0,120);put('attachments',owner,{id,name,mime,size:buf.length,stored,uploader:u.id,createdAt:new Date().toISOString()},id);audit(u,'上传获奖凭证');return json(res,201,{id,name,mime,size:buf.length,url:'/api/attachment/'+id})}
 let atMatch=url.pathname.match(/^\/api\/attachment\/([A-Za-z0-9_-]+)$/);
 if(req.method==='GET'&&atMatch){let row=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('attachments',atMatch[1]);if(!row||!allowed(u,row.owner,'attachments'))return json(res,404,{error:'附件不存在'});let b=JSON.parse(row.body),f=path.join(AT_DIR,String(b.stored||''));if(!b.stored||!fs.existsSync(f))return json(res,404,{error:'附件文件已丢失'});let content=fs.readFileSync(f);res.writeHead(200,{'Content-Type':b.mime||'application/octet-stream','Content-Length':content.length,'X-Content-Type-Options':'nosniff','Content-Disposition':'inline','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",'Cache-Control':'private, max-age=86400'});return res.end(content)}
 if(req.method==='POST'&&url.pathname==='/api/archive-action'){let v=await read(req),st=getSettings(),today=localDate();
  if(v.action==='submit'){let studentId=String(v.studentId||'').trim(),section=String(v.section||''),term=String(v.term||st.currentTerm);if(!studentId)return json(res,400,{error:'缺少学号'});if(!SECTIONS.includes(section))return json(res,400,{error:'档案分块无效'});if(!allowed(u,studentId,'archives'))return json(res,403,{error:'无权提交该学生档案'});if(badTerm(term))return json(res,400,{error:'学期格式应为 2026-2027-1'});if(st.archivedTerms.includes(term))return json(res,409,{error:'该学期已封存，不可再提交或修改'});if(u.role==='学生'&&!st.allowStudentSubmit)return json(res,403,{error:'学生填报通道已关闭，请联系管理员'});if(u.role==='班级管理员'&&!st.allowClassSubmit)return json(res,403,{error:'班级填报通道已关闭'});let title=String(v.title||'').trim();if(!title)return json(res,400,{error:'名称必填'});let data=v.data&&typeof v.data==='object'?{...v.data}:{};if(section==='grade'){let sc=Number(data.score);if(!Number.isFinite(sc)||sc<0||sc>100)return json(res,400,{error:'成绩应为 0 至 100'});data.score=sc;data.credit=Number(data.credit)||0;data.gpa=gradePoint(sc)}let atts=Array.isArray(v.attachments)?v.attachments.filter(x=>x&&x.id).map(x=>({id:String(x.id),name:String(x.name||''),mime:String(x.mime||''),size:Number(x.size)||0})):[];if(section==='award'&&!atts.length)return json(res,400,{error:'竞赛获奖需上传获奖凭证'});
  /* 修改后重提：允许沿用该学生这条已退回条目里原有的凭证（seed 凭证 owner 为 public） */
  let redoAtts=new Set();
  if(v.redoId){let r0=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('archives',String(v.redoId));if(r0){let b0={};try{b0=JSON.parse(r0.body)}catch{}
    if(b0.status==='已退回'&&String(b0.studentId||r0.owner)===studentId&&allowed(u,r0.owner,'archives'))(Array.isArray(b0.attachments)?b0.attachments:[]).forEach(x=>redoAtts.add(String(x.id)))}}
  for(let a of atts){let ar=attachmentRow(a.id);if(!ar||(String(ar.owner)!==studentId&&!redoAtts.has(String(a.id))))return json(res,400,{error:'凭证不存在或不属于该学生，请重新上传'})}
  if(v.redoId){let rr=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('archives',String(v.redoId));if(rr){let rb={};try{rb=JSON.parse(rr.body)}catch{}if(rb.status==='已退回'&&String(rb.studentId||rr.owner)===studentId&&allowed(u,rr.owner,'archives')){let keep=new Set(atts.map(x=>String(x.id)));dropAttachments((Array.isArray(rb.attachments)?rb.attachments:[]).filter(x=>!keep.has(String(x.id))));db.prepare('DELETE FROM items WHERE id=?').run(rr.id)}}}
  let dup=dupArchive(studentId,section,term,title);
  if(dup){let prev={};try{prev=JSON.parse(dup.body)}catch{}
   if(prev.status==='已退回'){dropAttachments(prev.attachments);db.prepare('DELETE FROM items WHERE id=?').run(dup.id)}
   else return json(res,409,{error:prev.status==='已通过'?'该学期已存在同名条目「'+title+'」且已审核通过，需管理员在档案审核中退回后才能重新填报':'该学期已存在同名条目「'+title+'」，请先撤回该待审核条目再重新提交'})}
  let source=u.role==='学生'?'学生填报':u.role==='班级管理员'?'班级填报':'管理员录入',status=u.role==='学院管理员'?'已通过':'待审核';let body={studentId,section,term,title,date:String(v.date||today),data,attachments:atts,status,source,reviewer:status==='已通过'?u.name:'',reviewNote:status==='已通过'?'管理员录入，直接生效':'',history:[{action:'提交',operator:u.name,date:today,note:''}],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};let id=put('archives',studentId,body);audit(u,'提交档案条目 '+section);return json(res,201,{id,status})}
  if(v.action==='review'||v.action==='batch-review'){if(!admin(u))return json(res,403,{error:'仅管理员可审核档案'});let ids=v.action==='batch-review'?(Array.isArray(v.ids)?v.ids:[]):[String(v.id||'')],status=String(v.status||'');if(!['已通过','已退回'].includes(status))return json(res,400,{error:'审核状态无效'});if(!ids.length||ids.length>500)return json(res,400,{error:'请选择要审核的条目'});let done=0,skipped=0,locked=0;db.exec('BEGIN');try{for(let id of ids){let row=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('archives',String(id));if(!row||!allowed(u,row.owner,'archives')){skipped++;continue}let b=JSON.parse(row.body);if(st.archivedTerms.includes(String(b.term))){locked++;continue}b.status=status;b.reviewer=u.name;b.reviewNote=String(v.note||'');b.updatedAt=new Date().toISOString();b.history=[...(Array.isArray(b.history)?b.history:[]),{action:status,operator:u.name,date:today,note:String(v.note||'')}];db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(b),row.id);done++}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}audit(u,'审核档案条目 '+done+' 条');if(v.action==='review'&&locked)return json(res,409,{error:'该学期已封存，不可再审核'});return json(res,200,{done,skipped,locked})}
  if(v.action==='delete'){let row=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get('archives',String(v.id||''));if(!row||!allowed(u,row.owner,'archives'))return json(res,404,{error:'条目不存在'});let b=JSON.parse(row.body);if(st.archivedTerms.includes(String(b.term)))return json(res,409,{error:'该学期已封存，不可修改或删除'});if(u.role==='班级管理员'&&b.status!=='待审核')return json(res,403,{error:'班级管理员只能删除本班待审核条目'});if(!admin(u)){if(b.status!=='待审核')return json(res,403,{error:'仅待审核条目可撤回'});if(b.history?.[0]?.operator!==u.name&&row.owner!==u.id)return json(res,403,{error:'只能撤回本人提交的条目'})}dropAttachments(b.attachments);db.prepare('DELETE FROM items WHERE id=?').run(row.id);audit(u,'删除档案条目'+(v.note?'：'+String(v.note).slice(0,60):''));return json(res,200,{ok:true})}
  if(v.action==='term-archive'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可封存学期'});let term=String(v.term||'');if(badTerm(term))return json(res,400,{error:'学期格式应为 2026-2027-1'});let set=new Set(st.archivedTerms);if(v.archived)set.add(term);else set.delete(term);st.archivedTerms=[...set];saveSettings(st);audit(u,(v.archived?'封存学期 ':'解封学期 ')+term);return json(res,200,{term,archived:!!v.archived,archivedTerms:st.archivedTerms})}
  if(v.action==='seed'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可生成演示档案'});let r=require('./scripts/archive-seed.cjs').seed({db,put,list,admin:u,AT_DIR,force:!!v.force});audit(u,'生成演示详细档案');return json(res,200,r)}
  if(v.action==='gc-attachments'){if(u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可清理凭证'});let r=gcAttachments(!!v.force);audit(u,'清理未引用凭证 '+r.removed+' 个');return json(res,200,r)}
  if(v.action==='stats'){if(!admin(u))return deny(res,u,'学院管理员或班级管理员');let rows=list(u,'archives'),pend=rows.filter(a=>a.status==='待审核'&&String(a.term)===String(st.currentTerm)).length,orph=0,used=referencedAttachmentIds();db.prepare('SELECT id FROM items WHERE kind=?').all('attachments').forEach(r=>{if(!used.has(r.id))orph++});return json(res,200,{pending:pend,orphan:orph,total:rows.length})}
  return json(res,400,{error:'操作无效'})}
 if(req.method==='POST'&&url.pathname==='/api/archive-import'){if(!importRateOk(u))return json(res,429,{error:'导入过于频繁，请稍后再试'});let v=await read(req),r=runImport(u,v);return json(res,r.status,r.body)}
 if(req.method==='POST'&&url.pathname==='/api/import'){if(!importRateOk(u))return json(res,429,{error:'导入过于频繁，请稍后再试'});let v=await read(req),r=runImport(u,v);return json(res,r.status,r.body)}
 if(req.method==='GET'&&url.pathname==='/api/import-batches'){return json(res,200,{batches:importBatchList(u)})}
 if(req.method==='POST'&&url.pathname==='/api/import-undo'){let v=await read(req),r=undoImport(u,v.batchId);return json(res,r.status,r.body)}

 let match=url.pathname.match(/^\/api\/items\/([a-z]+)(?:\/([^/]+))?$/);if(match){let kind=match[1],id=match[2];if(!kinds.includes(kind))return json(res,404,{error:'类型不存在'});if(['batches','surveys','students'].includes(kind)&&req.method!=='GET')return json(res,403,{error:'请使用选拔管理接口'});if(req.method==='GET'){let all=list(u,kind),q=String(url.searchParams.get('q')||'').trim().toLowerCase();if(q)all=all.filter(x=>JSON.stringify(x).toLowerCase().includes(q));let total=all.length,lim=Number(url.searchParams.get('limit'))||0,off=Math.max(0,Number(url.searchParams.get('offset'))||0);res.setHeader('X-Total-Count',String(total));return json(res,200,lim>0?all.slice(off,off+Math.min(lim,500)):all)}if(req.method==='POST'){if(['documents','plans'].includes(kind)&&u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可维护培养方案与知识资料'});let v=await read(req),owner=String(v.owner||u.id);let allowedWrite=admin(u)||(u.role==='导师'&&['guidance','tasks','records'].includes(kind)&&allowed(u,owner,kind))||(u.role==='学生'&&['records','tasks'].includes(kind)&&owner===u.id);if(!allowedWrite||(!['documents','plans'].includes(kind)&&!allowed(u,owner,kind)))return json(res,403,{error:'无权操作'});if(['documents','plans'].includes(kind))owner='public';/* 学生相关条目：名称必填、学号必须存在、日期格式统一，避免脏数据进库 */if(['records','guidance','tasks'].includes(kind)){if(!String(v.title||'').trim())return json(res,400,{error:'请填写名称'});if(!db.prepare('SELECT id FROM items WHERE kind=? AND id=?').get('students',owner))return json(res,400,{error:(owner===u.id&&u.role!=='学生')?'请选择该记录所属的学生':'该学号不在学生名册中，请先在「学生档案」中创建学生'});for(const f of ['date','due'])if(v[f]&&!/^\d{4}-\d{2}-\d{2}$/.test(String(v[f])))return json(res,400,{error:'日期格式应为 YYYY-MM-DD'});}if(kind==='records'){if(v.score!==''&&v.score!=null&&(!Number.isFinite(Number(v.score))||Number(v.score)<0||Number(v.score)>100))return json(res,400,{error:'评分应为 0 至 100'});v.studentId=owner;v.status='待审核';v.history=[{action:'提交',operator:u.name,date:localDate()}]}delete v.owner;let newId=put(kind,owner,v);audit(u,`新增 ${kind}`);return json(res,201,{id:newId})}if(req.method==='PATCH'&&id){if(['documents','plans'].includes(kind)&&u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可维护培养方案与知识资料'});let old=db.prepare('SELECT * FROM items WHERE kind=? AND id=?').get(kind,id);if(!old||!allowed(u,old.owner,kind))return json(res,404,{error:'记录不存在'});if(!admin(u)&&!(u.role==='导师'&&['tasks','guidance'].includes(kind))&&!(u.role==='学生'&&old.owner===u.id&&['records','tasks'].includes(kind)))return json(res,403,{error:'无权操作'});let v=await read(req);if(kind==='records'){delete v.studentId;let previous=JSON.parse(old.body);if(!admin(u)&&previous.status==='已通过')return json(res,403,{error:'该记录已审核通过，需联系管理员更正'});if(!admin(u)){v.status='待审核';delete v.reviewer;delete v.reviewNote}else if(v.status&&!['已通过','已退回','待审核'].includes(v.status))return json(res,400,{error:'审核状态无效'});v.history=[...(Array.isArray(previous.history)?previous.history:[]),{action:v.status||'修改',operator:u.name,date:localDate(),note:String(v.reviewNote||'')}];if(admin(u)&&v.status)v.reviewer=u.name}delete v.owner;let body={...JSON.parse(old.body),...v};db.prepare('UPDATE items SET body=? WHERE id=?').run(JSON.stringify(body),id);audit(u,`修改 ${kind}`);return json(res,200,{ok:true})}}
 // ===== 新增接口：拔尖人才选拔 =====
 if(req.method==='GET'&&url.pathname==='/api/talent-standards'){if(!u)return json(res,401,{error:'未登录'});if(u.role!=='学院管理员')return json(res,403,{error:'选拔标准仅学院管理员可查看'});let standards=db.prepare(`SELECT id, body FROM items WHERE kind='talent-standards' LIMIT 20`).all()||[];return json(res,200,{standards:standards.map(s=>({id:s.id,...JSON.parse(s.body)}))})}
 if(req.method==='POST'&&url.pathname==='/api/talent-standards'){if(!u||u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可创建标准'});let v=await read(req),{name,type,criteria,description}=v;if(!name||!type||!criteria)return json(res,400,{error:'标准信息不完整'});let standardId=`TS-${uid().slice(0,8)}`,standardBody={name,type,criteria,description:description||'',created:new Date().toISOString()};put('talent-standards','public',standardBody,standardId);audit(u,`创建拔尖人才标准: ${name}`);return json(res,201,{id:standardId,message:'标准已创建'})}
 if(req.method==='POST'&&url.pathname==='/api/talent-select'){if(!u||u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可选拔'});let v=await read(req),{standardId,term,action}=v;if(!standardId||!term)return json(res,400,{error:'标准和学期不能为空'});let standardRow=db.prepare(`SELECT body FROM items WHERE id=? AND kind='talent-standards'`).get(standardId);if(!standardRow)return json(res,404,{error:'标准不存在'});let students=db.prepare(`SELECT id, body FROM items WHERE kind='students'`).all()||[];let candidates=[];for(let student of students){let studentData=JSON.parse(student.body);let records=db.prepare(`SELECT body FROM items WHERE kind='records' AND (owner=? OR json_extract(body,'$.studentId')=?)`).all(student.id,student.id)||[];let scores={学术能力:0,创新意识:0,实践能力:0,领导力:0,综合素质:0};let counts={学术能力:0,创新意识:0,实践能力:0,领导力:0,综合素质:0};let count=0;for(let rec of records){let body=JSON.parse(rec.body);if(body.status&&body.status!=='已通过')continue;let score=Number(body.score||0);if(!Number.isFinite(score)||score<=0)continue;let category=body.category||'';if(category.includes('竞赛')||category.includes('创新')){scores.创新意识+=score;counts.创新意识++}if(category.includes('学业')||category.includes('成绩')){scores.学术能力+=score;counts.学术能力++}if(category.includes('项目')||category.includes('实践')){scores.实践能力+=score;counts.实践能力++}if(category.includes('荣誉')||category.includes('职位')){scores.领导力+=score;counts.领导力++}scores.综合素质+=score;counts.综合素质++;count++}for(let key in scores)scores[key]=counts[key]?Math.round(scores[key]/counts[key]):0;let criteria=JSON.parse(standardRow.body).criteria;let minScores=criteria?.minScores||{};let matches=true;for(let [dim,minScore] of Object.entries(minScores)){if(!scores[dim]||scores[dim]<minScore){matches=false;break}}if(matches){candidates.push({id:student.id,name:studentData.name,scores,overallScore:Object.values(scores).reduce((a,b)=>a+b,0)/5})}}candidates.sort((a,b)=>b.overallScore-a.overallScore);if(action==='confirm'&&candidates.length>0){let sBody=JSON.parse(standardRow.body),selectionBody={name:`${sBody.name}选拔-${term}`,term,standard_id:standardId,students:candidates.map(c=>({id:c.id,name:c.name,type:sBody.type,score:c.overallScore,scores:c.scores,confirmedAt:new Date().toISOString(),confirmedBy:u.id})),status:'confirmed',standardName:sBody.name,type:sBody.type,criteria:sBody.criteria,created:new Date().toISOString()};let selectionId=`TSL-${uid().slice(0,8)}`;put('talent-selections','public',selectionBody,selectionId);audit(u,`确认拔尖人才选拔: ${candidates.length}人`);return json(res,200,{message:'选拔已确认',selectionId,candidates})}return json(res,200,{action:'preview',candidates,message:`找到 ${candidates.length} 名符合条件的学生`})}
 if(req.method==='GET'&&url.pathname==='/api/talent-selections'){if(!u)return json(res,401,{error:'未登录'});if(u.role!=='学院管理员')return deny(res,u,'学院管理员');let selections=db.prepare(`SELECT id, body FROM items WHERE kind='talent-selections' LIMIT 20`).all()||[];return json(res,200,{selections:selections.map(s=>({id:s.id,...JSON.parse(s.body)}))})}
 // ===== 新增接口：培养目标管理 =====
 if(req.method==='GET'&&url.pathname==='/api/goals'){if(!u)return json(res,401,{error:'未登录'});let term=url.searchParams.get('term');let query=`SELECT id, body FROM items WHERE kind='goals'`;let params=[];if(term){query+=` AND json_extract(body, '$.term') = ?`;params.push(term)}let goals=db.prepare(query).all(...params)||[];return json(res,200,{goals:goals.map(g=>({id:g.id,...JSON.parse(g.body)}))})}
 if(req.method==='POST'&&url.pathname==='/api/goals'){if(!u||u.role!=='学院管理员')return json(res,403,{error:'仅学院管理员可管理目标'});let v=await read(req),{id,title,term,description,dimensions,requiredActions}=v;if(!title||!term)return json(res,400,{error:'标题和学期不能为空'});let goalId=id||`GOAL-${uid().slice(0,8)}`;let goalBody={title,term,description,dimensions:Array.isArray(dimensions)?dimensions:[],requiredActions:Array.isArray(requiredActions)?requiredActions:[],status:'active',created:new Date().toISOString()};if(id){db.prepare(`DELETE FROM items WHERE id=? AND kind='goals'`).run(id)}put('goals','public',goalBody,goalId);audit(u,`创建培养目标: ${title}`);return json(res,201,{id:goalId,message:'培养目标已创建'})}
 if(req.method==='GET'&&url.pathname.startsWith('/api/student-progress/')){if(!u)return json(res,401,{error:'未登录'});let studentId=url.pathname.split('/').pop();let goals=db.prepare(`SELECT id, body FROM items WHERE kind='goals' AND json_extract(body, '$.status') = 'active' LIMIT 10`).all()||[];let progress=[];for(let goal of goals){try{let goalData=JSON.parse(goal.body);let term=goalData.term;let archives=db.prepare(`SELECT body FROM items WHERE kind='archives' AND owner=? AND json_extract(body, '$.term') = ? LIMIT 50`).all(studentId,term)||[];let completed=0;let details=[];if(goalData.requiredActions){for(let action of goalData.requiredActions){let count=(archives||[]).reduce((sum,a)=>{let aBody=JSON.parse(a.body);return sum+(aBody.section===action.type?1:0)},0);let isCompleted=count>=action.count;if(isCompleted)completed++;details.push({type:action.type,description:action.description,required:action.count,completed:count,done:isCompleted})}}let totalRequired=goalData.requiredActions?goalData.requiredActions.length:0;let percentage=totalRequired>0?Math.round((completed/totalRequired)*100):0;progress.push({goalId:goal.id,goalTitle:goalData.title,term,percentage,completed,total:totalRequired,details})}catch(e){console.error('解析目标失败:',e.message)}}return json(res,200,{progress})}
 // ===== 新增接口：RAG生成式回答 =====
 if(req.method==='POST'&&url.pathname==='/api/qa-generate'){if(!u)return json(res,401,{error:'未登录'});let v=await read(req),q=String(v.question||'').trim();if(!q)return json(res,400,{error:'问题不能为空'});if(q.length>1000)return json(res,400,{error:'问题长度应为 1 至 1000 字'});/* 与 /api/ask 同一套检索：整篇资料 + 文档切片，避免两个入口口径不一致 */let r=await ask(q,u);if(!r.sources.length)r.answer='未在知识库中检索到相关依据。可以换一种说法，或确认资料已上传并在「知识库管理」中显示为已入库。';let top=r.sources.length?Math.max(...r.sources.map(x=>x.score||0)):0;return json(res,200,{answer:r.answer,sources:r.sources.map(x=>({...x,similarity:x.score})),mode:r.mode,confidence:r.sources.length?Math.min(0.95,0.5+0.08*top):0,hasLLM:!!process.env.LLM_BASE_URL,timestamp:new Date().toISOString()})}
 if(req.method==='GET'&&url.pathname==='/api/llm-status'){return json(res,200,{enabled:!!process.env.LLM_BASE_URL,model:process.env.LLM_MODEL||'未配置'})}
 return json(res,404,{error:'接口不存在'})}
 if(req.method!=='GET')return json(res,405,{error:'请求不支持'});if(url.pathname==='/favicon.ico'){res.writeHead(204);return res.end()}let file=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!['index.html','style.css','design-v2.css','app.js','accounts.js','legacy-features.js','visual-legacy.css','integration.js','charts.js','archive.js','archive.css','xlsx.full.min.js','talent-selection.js','talent-selection.css','goals-management.js','goals-management.css','rag-generation.js','rag-generation.css','simplify.js','simplify.css','detail.js'].includes(file))return json(res,404,{error:'资源不存在'});let content=fs.readFileSync(path.join(ROOT,'public',file));res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'application/javascript; charset=utf-8','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'"});res.end(content);
 }catch(e){console.error(e);if(!res.headersSent){res.setHeader('Connection','close');json(res,(e&&e.statusCode)||500,{error:e.message||'服务器处理失败'})}else res.end()}});
server.listen(PORT,HOST,()=>console.log(`演示服务监听 ${HOST}:${PORT}${HOST==='0.0.0.0'?'（公网/容器模式）':` → http://127.0.0.1:${PORT}`}`));
