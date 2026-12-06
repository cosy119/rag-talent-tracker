# rag-talent-tracker

融合 RAG 知识问答的拔尖人才培养跟踪管理系统 · 开发中演示版

> A single-file Node.js demo for tracking talent-development records, with per-semester student archives, block-level review workflow, and a five-dimension radar profile.

本项目是大学生创新创业训练计划（大创）的配套演示系统。它把「学生培养记录 → 分块审核 → 按学期归档 → 画像与对比」串成一条可跑通的链路，并用一个检索式知识问答模块（RAG）承接培养方案类文档的查阅。

**当前定位是演示系统**：内置账号密码公开、数据全部虚构、无生产级防护。可以给人试用、可以答辩演示，也提供了公网演示实例（见下文「公网演示」，HTTPS 由托管平台提供）；但**不能**装真实师生数据，或不加限制地长期对校外开放。

---

## 功能

**培养过程**
- 学生培养记录提交与审核，导师指导、任务、活动、阶段目标的录入
- 培养方案与知识资料录入；按中文片段检索并显示原文出处
- 可选接入兼容 OpenAI Chat Completions 的模型做检索增强回答；未配置时只返回检索片段，不会把片段伪装成生成答案

**学生详细档案**（本项目的重点）
- 七类信息：教务基本信息、住宿、课表、成绩与绩点/综测、竞赛获奖（带凭证图片）、活动参与、班级荣誉
- **按学期归档**，可切换学期查看；学期可「封存」为只读
- **分块独立审核**：成绩、获奖、活动、荣誉各自审核，退回一条不影响其他块
- 三种录入路径：学生自填、班级管理员代填、学院管理员直录（直录立即生效），另支持 CSV/XLSX 批量导入
- 全局填报开关：关闭后对应角色的提交被服务端拒绝

**画像与分析**
- 五方向雷达图（培养记录口径），维度明细与横向对比条
- 多人叠加雷达对比、多方向/单方向柱状图
- 档案页独立的学期指标：加权绩点、加权均分、已获学分、综测排名

**数据管理**
- 表格导入（学生名单、培养记录）、JSON 备份导出与恢复（可选内联附件图片）
- 操作审计记录（账号、时间、操作类型）

---

## 快速开始

**环境要求**：Node.js **22.13+**（用到内置 `node:sqlite`，22.13 起免实验标志），实测于 22.23.4 / 24.16.0。**零第三方依赖**，不需要 `npm install`。

```bash
git clone https://github.com/cosy119/rag-talent-tracker.git
cd rag-talent-tracker
node server.js
```

浏览器打开 <http://127.0.0.1:3100>。Windows 也可以直接双击 `启动演示.bat`。若设置了 `PORT` 环境变量（容器/云平台），服务自动改为监听 `0.0.0.0`。

预期输出：

```
演示服务监听 127.0.0.1:3100 → http://127.0.0.1:3100
```

### 演示账号

仓库自带的 `demo.sqlite` 已是完整演示基线（5 账号、14 名学生、71 条培养记录、338 条档案），**密码统一为 `Init@123456`**：

| 账号 | 角色 | 数据范围 |
| --- | --- | --- |
| `admin` | 学院管理员 | 全部学生 |
| `C1001` | 班级管理员 | 图灵 2501 班 |
| `T1001` | 导师 | 名下学生（S001） |
| `S001` / `S002` | 学生 | 仅本人 |

> 密码写在源码里且公开，只用于演示。本项目没有密码修改流程。

### 造一份完整演示数据

空库只有 2 名学生和几份示例文档，多数页面看着是空的。按下面两步铺满，**建议用完整版**——演示效果差别很大。

#### 完整版：14 名学生 + 332 条档案

1. `admin` 登录 → 左侧「**数据与账号**」→ 找到「导入旧版 JSON 备份」→ 选仓库里的 `模拟数据与测试/虚构模拟数据.json` → 点「检查备份」→ 确认「确认导入」
   导入 12 名学生与 59 条培养记录（加上初始 2 名，共 14 名）
2. 左侧「**档案填报与审核**」→ 右上角「**生成演示档案**」
   生成 332 条档案（成绩/获奖/活动/荣誉，覆盖两个学期）、16 张课表、43 张凭证图

#### 快速版：3 名学生

只想看界面长什么样，跳过第 1 步，直接在「数据与账号」点「**导入旧版示例数据**」，再点「生成演示档案」。这个按钮只补 S003 一名学生和 15 条培养记录。

> 两种方式都会跳过已存在的编号，重复点不会造成重复数据。

#### 命令行方式

```bash
node scripts/archive-seed.cjs              # 已有演示数据则跳过
node scripts/archive-seed.cjs "" --force   # 清掉 SEED- 前缀记录后重建
```

脚本为每名学生生成教务信息、宿舍、两个学期课表、成绩、带凭证的获奖、活动与班级荣誉；凭证是脚本绘制的 SVG 证书占位图（纯属性绘制、无脚本），文件名与内容跟着学生和竞赛走。

### 想恢复干净状态

停掉服务，删除 `demo.sqlite`、`demo.sqlite-wal`、`demo.sqlite-shm` 三个文件，重新 `node server.js` 即可回到初始状态（4 个账号 + 2 名学生）。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3100` | 监听端口 |
| `HOST` | `127.0.0.1` | 监听地址；改成 `0.0.0.0` 才对局域网开放 |
| `DEMO_DB` | `./demo.sqlite` | 数据库路径 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 空 | 兼容 Chat Completions 的模型服务，用于知识问答生成 |

---

## 技术栈与架构

- **后端**：单文件 `server.js`（约 115 行、高度压缩写法），只用 Node 标准库 —— `node:http` + `node:sqlite` + `node:crypto`。没有框架、没有构建步骤、没有依赖树。
- **存储**：单表 `items(id, kind, owner, body)`，`body` 存 JSON。所有业务实体（学生、记录、档案条目、课表、设置）都走这一张表，靠 `kind` 区分。
- **会话**：`sessions` 表 + HttpOnly Cookie，`scrypt` 加盐散列口令。
- **前端**：`public/` 下的原生 HTML/CSS/JS 多页，无打包器。脚本按 `app.js → legacy-features.js → integration.js → charts.js → archive.js` 顺序加载，后一个保存并包装前一个的函数（如 `show` / `renderProfiles`），**加载顺序不可随意调整**。
- **样式**：四层叠加 `style.css → visual-legacy.css → design-v2.css → archive.css`，越靠后优先级越高。
- **安全策略**：CSP 为 `default-src 'self'; style-src 'self'`，因此页面里**不能写行内 style**，动态尺寸与颜色一律通过 `data-w` / `data-bg` 属性由 CSSOM 赋值（`qtPaint()`）。

### 三个值得说明的设计取舍

**1. 事实数据与条目数据分离**
教务信息、宿舍、课表属于「事实数据」：不分学期、管理员直接改、改完即生效。成绩、获奖、活动、荣誉是「条目」：带学期、要走审核、可被退回。这样审核粒度贴近真实教务流程，改一个宿舍号不会触发一次审核。

**2. 档案条目不写入培养记录**
五方向画像只认 `records`（培养记录）里的已审核评分。档案条目独立存放，因此雷达图不会被无评分的档案条目污染，也不会打乱记录页「每条都有评分条」的逻辑。档案页的绩点、综测、学分都是实时计算，不回写数据库。

**3. 附件接口按可替换设计**
前端只依赖 `POST /api/attachment` 的返回值和 `GET /api/attachment/<id>`。当前实现是本地目录 + SQLite 元数据，将来换成对象存储或签名 URL 时只改服务端，前端不用动。

---

## 目录结构

```
.
├── server.js                 # 全部后端逻辑（HTTP 路由 + SQLite + 会话 + 权限）
├── public/
│   ├── index.html            # 单页入口，按顺序加载脚本与样式
│   ├── app.js                # 路由、导航、登录、通用渲染
│   ├── legacy-features.js    # 现有业务页面
│   ├── integration.js        # 数据整合与对比页
│   ├── charts.js             # SVG 图表（雷达 / 柱状 / 环形 / 图标 / CSSOM 绘制）
│   ├── archive.js            # 学生详细档案：七类信息、Tab、审核队列、导入
│   ├── style.css             # 骨架
│   ├── visual-legacy.css     # 旧版可视化
│   ├── design-v2.css         # 当前设计层「学术档案室 × 精密仪表」
│   └── archive.css           # 档案页专用
├── scripts/archive-seed.cjs  # 演示档案生成器（含 SVG 证书绘制）
├── 模拟数据与测试/            # 虚构样例数据与生成脚本
├── verify-*.cjs              # 回归测试（Playwright）
├── audit.cjs                 # 全站扫描：溢出 / 重复 ID / 可访问名称 / 对比度 / 控制台错误
├── shot_v2.cjs / shot_archive.cjs  # 截图脚本
├── 使用说明.md                # 详细使用与实现说明（推荐先读）
├── 测试指南.md                # 给他人试用时的分步引导
└── 界面与功能审查报告.md       # 一次完整审查的问题清单与修复状态
```

---

## 测试

测试脚本用 Playwright 驱动 Chrome，每个脚本自己拉起临时服务与临时数据库，**互不干扰**，不会动你的 `demo.sqlite`。

```bash
node verify-fixes.cjs        # 41 项：数据正确性、权限、附件生命周期、交互细节
node verify-archive.cjs      # 13 组：档案填报、分块审核、封存、凭证鉴权、窄屏
node verify-visual-v2.cjs    # 设计令牌、雷达结构、对比度、窄屏折行
node audit.cjs               # 全站扫描 12 页 × 6 Tab × 390px，输出截图与报告
```

> `verify-batch.cjs` 与 `verify-visual-v2.cjs` 都用 3198 端口，必须串行运行。

**换机器要改三处**（这些是作者本机的绝对路径，不是项目依赖）：

1. 每个脚本顶部的 `require('.../playwright')` 路径
2. `chromium.launch({ executablePath: '...chrome.exe' })` —— 改成你自己的 Chrome，或直接删掉这个参数用 Playwright 自带的 Chromium
3. 部分脚本的端口号，避免和你本机已占用的端口撞车

准备环境：

```bash
npm i playwright && npx playwright install chromium
```

然后批量把脚本里的 Playwright 绝对路径换成本地模块：

```bash
# macOS / Linux
sed -i "s#require('C:/Users/Lijh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')#require('playwright')#" verify-*.cjs audit.cjs shot_*.cjs
```

Windows 用 PowerShell 或直接编辑器改也行，一共 4 个位置。

---

## 已知限制

- 无密码修改、无注册、无找回；账号由管理员在「数据与账号」新增
- 本地运行时无 HTTPS（公网实例由托管平台终止 TLS）；无限流（仅附件上传有每小时 60 次限制）、无 CSRF token
- 课表「导入什么显示什么」，不解析周次与节次语义
- 知识问答是**关键词检索**（按中文字符片段匹配），不是向量检索；接模型后才有生成式回答
- 附件存本地目录，非对象存储；单张限 4 MB，仅图片类型
- 无报告导出（Word/PDF）、无文档解析

## 公网演示

两条路都可用：

**A. 直接访问已发布实例**（WorkBuddy 托管，HTTPS，单端口）

<https://rag-talent-tracker.app.workbuddy.host/?sharecode=UZGL636LH4>

**B. 自己部署到 Render**（仓库已带 `render.yaml`，新加坡免费实例）

1. 注册/登录 Render，选择 **New → Blueprint**，关联本仓库的 `main` 分支；
2. Render 自动读取 `render.yaml`：`node server.js` 启动、`NODE_VERSION=22.22.0`、`COOKIE_SECURE=1`；
3. 首次构建约 1–2 分钟，完成后得到 `https://<service>.onrender.com`。

其他平台（Railway / Fly / 自建 VPS）同理：只要满足「注入 `PORT` + 允许写当前目录 + Node ≥ 22.13」即可，无需数据库服务。

**公网形态下的数据行为（演示用途特意如此）**

- `demo.sqlite` 随仓库发布，容器每次重新部署/重启都会回到这份基线，**演示数据自动复位**，不会留下上一次演示产生的脏数据；
- 运行中的增删改只存在于该实例的生命周期内，不做持久化承诺；
- 演示密码公开、无注册与找回，链接一经分享即任何人可登录 —— 不要放入真实师生数据。

## 声明

- 仓库内所有学生姓名、成绩、竞赛、证书均为**虚构数据**，与任何真实个人或学校无关。
- 演示密码 `Init@123456` 是公开的，**不构成任何安全承诺**。
- 用于真实院系数据前，须补齐 HTTPS、认证加固、限流、审计留存与数据授权等前置条件。

## 许可

MIT，详见 [LICENSE](LICENSE)。
