# 开发说明

本文档汇总开发命令、目录结构、技术实现与验收信息。面向读者的项目介绍与本地运行步骤见根目录 `README.md`。

## 开发命令

```bash
npm install
npm run dev             # 本地开发；首次会自动生成 public/data
npm run build           # 生产构建；prebuild 会按需重建数据包
npm test                # 单元测试与 DOM 冒烟测试；pretest 会按需重建数据包
npm run data:check      # 仅当 src/data 变化时重建，并执行 R01 到 R25 校验
npm run data:force      # 强制重建 public/data 与 scripts/output
npm run data:rules      # 查看全部数据校验规则说明
npm run deploy          # 构建并部署到 Cloudflare Workers
npm run deploy:dry-run  # 构建并本地校验 Worker 配置，不上传
npm run preview:worker  # 构建并用 wrangler dev 本地预览
```

`public/data/` 与 `scripts/output/` 都是生成物，已在 `.gitignore` 中忽略、不入库。`npm run dev`、`npm test`、`npm run build` 会通过 `predev`、`pretest`、`prebuild` 调用 `scripts/ensure-data.mjs`：它比对 `public/data/meta.json` 记录的源文件 SHA-256，只有 `src/data` 变化或生成物缺失时才执行 `scripts/build-data.mjs`，否则直接跳过。

## 目录

```text
docs/                  需求与验收清单
wrangler.jsonc         Cloudflare Workers 静态资源配置
src/data/              数据源（运行时只读），禁止直接 import
public/data/           浏览器实际 fetch 的五个数据包（生成物，不入库）
public/og-preview.jpg  1200×630 社交预览图（当前为占位图）
scripts/               数据构建、按需重建与校验脚本
scripts/output/        构建报告与数据快照（生成物，不入库）
src/components/        图表、索引区与通用 UI
src/hooks/             数据加载、URL 深链、键盘电梯、尺寸观察
src/lib/               几何、分组、排序、高亮与 URL 工具
src/store/             单一 useAnalectsStore
src/types/             数据契约类型
```

## 技术要点

- D3 v7 的 `d3-chord` ribbon 与 `d3-shape` arc 驱动几何，React 负责 SVG DOM。
- Tab1 使用自定义有向弦图几何：源端贴外圈，目标端内缩 6px，支持 `log1p` 弧长与平滑补间；关系为互斥单选，人物使用稳定独立颜色。对数弧长由 `TAB1_LOG_ARC` 常量控制，界面不显示开关。
- 弦图支持滚轮/双指缩放与拖拽平移，不在界面放置缩放按钮。
- 筛选器在所有断点默认收缩为左下角单字按钮，点击打开底部筛选抽屉；抽屉内选择为草稿，选择后保持打开；关闭时仅在草稿与打开前不同时提交，否则弦图保持打开前状态。点击外部、关闭按钮或 Esc 关闭；桌面抽屉限宽约 18rem，移动端贴齐左右边距。
- 底部索引桌面端左右两栏独立滚动；1024px 以下改为单栏页签。右侧按关系与方向分组，主动、被动、对立、共现依次排列，并提供吸顶快捷跳转。
- 每个关系分组默认 15 项并可分批展开；当查原文结果不在视窗内时显示可点击的底部色带提示。
- 章句原文与四类注疏字段均按 Markdown 解析渲染，原文中的关系双方关键词高亮保持不变。
- 底部索引保留胶囊双热区、章句卡片与最长匹配高亮；每个关系分组与出处列表均分批渲染。
- 历史栏固定“论语 · 典籍”入口；桌面端最右侧提供“关系图”按钮（与清空历史以分隔线隔开），用于回到顶部关系图；`work-lunyu` 的 `source_refs` 覆盖全部章句，全文索引按篇分组。
- 历史栏自动居中只滚动自身横向容器，不使用 `scrollIntoView`，避免从首屏点击节点时打断滚到底部面板的平滑动画。
- 底部面板内容区在桌面端占满可用宽度，与首屏画布一致；顶部栏不再显示“人物关系网络”徽标，画布左上角保留名称与统计行。
- 首屏 Tooltip 为非交互驻留浮层：高亮即时，浮层 600ms 驻留、10px 移动容差、120ms 隐藏；节点显示名称、别名与 72 字释义摘要（超出加省略号），边显示 `<源> · <关系> · <目标>` 与“涉及 N 条章句”；不提供内部链接，直接点击节点/关系跳转。位置通过 requestAnimationFrame 合并并直接写入 transform，边缘翻转带迟滞且不覆盖指针；浮层 `pointer-events-none`，页面滚动、图表缩放/拖拽或点击时清除。
- 右侧索引节点胶囊使用驻留式 gloss 浮层：600ms 显示、10px 移动容差、120ms 隐藏延迟；滚动、离开、点击或 Esc 取消，浮层 portal 到 body 且不拦截指针；键盘聚焦 150ms 后显示。
- `public/favicon.ico` 为弦图抽象图形，提供 16/32/48/64 四种尺寸，并在 `index.html` 中声明。
- 桌面左栏在关系/章句语境下进入详情模式，隐藏节点档案并直接显示章句考据；详情态不提供返回档案/返回关系语境按钮，主要位置入口为顶部历史栏与右侧索引，键盘用户可按 Esc 退出；章句考据区头部吸顶；右侧索引跳转使用动态底部余量，保证目标贴到吸顶区域下方。
- 小屏单章句自动切页后，按历史栏、页签与章句头部高度计算偏移，直接滚到章句内容起点；桌面端继续滚到章句考据区顶部。
- 全文索引篇目跳转时展开对应章；左侧单条出处默认展开注疏。
- URL 只同步锚点、目标、关系与方向，不写入历史、筛选或对数常量。

## 数据与验收

- 数据源（运行时只读）：`src/data/{nodes,edges,verses}.json`。
- 构建产物（不入库）：`public/data/{core-graph,node-details,co-edges,verses,meta}.json` 与 `scripts/output/`。
- `scripts/ensure-data.mjs` 以 `meta.source.*Sha256` 判断是否需要重建；`npm run data:check` 负责按需重建并执行 R01 到 R25 全量校验。
- CI 见 `.github/workflows/ci.yml`：`npm ci` 后依次执行 `data:check`、`npm test`、`npm run build`。
- 数据统计不硬编码，统一查看 `scripts/output/data-snapshot.md` 与 `scripts/output/data-snapshot.json`。
- 验收清单见 `docs/acceptance.md`。

## 部署

线上地址：<https://analects.bxshcn.online>

构建时通过 `VITE_SITE_URL` 注入 OG/Twitter 的绝对地址；未设置时回退到当前 workers.dev 域名。自定义域名部署示例：

```bash
VITE_SITE_URL=https://your-domain.example npm run build
```

- `npm run deploy`：构建并部署到 Cloudflare Workers。
- `npm run deploy:dry-run`：构建并校验 Worker 配置，不上传。
- `npm run preview:worker`：构建并用 `wrangler dev` 本地预览。

首次部署需要先运行 `npx wrangler login`，并在 Cloudflare 账户中注册 `workers.dev` 子域。

## 待确认事项

`public/og-preview.jpg` 为 1200×630 占位图，正式发布前需替换为正式视觉稿。

## 无障碍与响应式

支持 SVG 键盘焦点、Enter 触发、Esc 清除锁定、j 与 k 快速跳转、`prefers-reduced-motion`、移动端 `100svh` 与 1024px 断点布局；筛选抽屉打开时 Esc 优先关闭抽屉。
