<div align="center">

# 🎨 Artistic-PPT Universal Workflow Studio (v3.2 Master Edition)

**跨模型、跨 Agent 通用的殿堂级艺术演示双擎编译系统**  
*Compile semantic `SlideDeck IR` into 100% Offline Web Cinema (`.html`) & 5-Layer True-Native Editable Morph PowerPoint (`.pptx`)*

[![Version](https://img.shields.io/badge/Version-v3.2.0_Master-6366f1?style=flat-square)](https://github.com/tian-yu200/artistic-ppt-studio)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square&logo=typescript&logoColor=white)](tsconfig.json)
[![Web Cinema](https://img.shields.io/badge/Web_Cinema-100%25_Offline_Zero--CDN-f59e0b?style=flat-square)](#双擎编译架构)
[![Native PPTX](https://img.shields.io/badge/PowerPoint-5--Layer_Native_Morph_%26_OMML-d946ef?style=flat-square)](#五层全栈真原生-morph-pptx-架构)
[![Competition Ready](https://img.shields.io/badge/Competition_QA-Evidence_Audit_%2B_2490_Icons-22c55e?style=flat-square)](#睁眼级视觉与数据溯源质检门禁)
[![Agent Skill](https://img.shields.io/badge/Agent_Ready-SKILL.md_%7C_Claude_%7C_Cursor_%7C_Codex-0ea5e9?style=flat-square)](SKILL.md)
[![Afdian](https://img.shields.io/badge/爱发电_Sponsor-Artistic--PPT_视觉工坊-946ce6?style=flat-square)](https://afdian.com/a/artisticppt)

[核心特性](#-为什么选择-artistic-ppt-studio) •
[12 大艺术流派](#-12-大殿堂级视觉风格宇宙) •
[旗舰实战样板库](#visual-showcase) •
[五层原生 PPTX 架构](#-五层全栈真原生-morph-pptx-架构) •
[25 种版式原语](#-25-种高定版式原语-archetypes) •
[快速开始](#-命令行快速开始-cli) •
[跨 Agent 接入](#-跨-agent-与跨模型接入) •
[支持作者](#-支持作者)

</div>

---

## 🌟 12 大殿堂级视觉风格宇宙 (`Show, Don't Tell`)

> 任何大模型（Claude / GPT / Gemini / Qwen / DeepSeek）只需输出一份轻量语义化的 `SlideDeck IR` JSON，即可在 **12 套独立美学宇宙**、**18 张内置 60%+ 负空间高定艺术真图** 与 **2,490 个离线开源矢量图标** 之间一键编译，或在网页放映厅按 `T` 键实时无损换肤（亦支持 `--theme` 导入自定义配色与字体）：

![12 Styles Discovery Gallery](showcase/00-all-12-styles-gallery/style-discovery-gallery.png)

---

## 💡 为什么选择 Artistic-PPT Studio？

传统 AI 生成 PPT 长期困在**“好看的 HTML 转成 PPT 就是一张死图”**、**“能编辑的 PPTX 满屏 SaaS 圆角框套娃 + 文字重叠出框”**与**“AI 随口编造无出处竞赛数据”**的三重困境中。Artistic-PPT Studio v3.2 从编译器底层彻底终结这些痛点：

| 维度 | 传统 AI HTML 幻灯片 | 普通 PptxGenJS 脚本方案 | **Artistic-PPT Studio v3.2** |
| :--- | :--- | :--- | :--- |
| **视觉美学** | 依赖外部 Tailwind/Google Fonts，断网即崩 | 机械堆砌圆角矩形框（Box-in-Box 套娃） | **流派克制美学 (`StylePack.decor`) + 18 张高定负空间真图 + `--theme` 色板覆盖** |
| **中文排印** | 浏览器默认断行，标题常见末尾孤字 | 文本框宽度估算失准，频繁掉字或折行错位 | **`Intl.Segmenter` 中文语义分词 + 不断词保护 + 字号阶梯自愈** |
| **PPTX 可编辑性** | ❌ 整页截图贴入 PPT，完全无法改字 | ⚠️ 仅普通文字可改，图表/公式/SVG 全靠死图 | ✅ **五层全栈真原生 OpenXML：原生文本 + 矢量拓扑 + Excel 图表 + OMML 公式 + 三线表** |
| **科创竞赛证据** | 试图重绘 CAD/数据图导致严重失真 | 无法兼顾 SVG 矢量编辑与 MP4 视频嵌入 | ✅ **`evidence-figure` 原文件无损嵌入：KeyShot 渲染/MP4 视频 + Datawrapper 双层可转形状 SVG** |
| **防编造数据门禁** | 无溯源机制，极易混入无出处幻觉数字 | 无数据校验 | ✅ **`strict_data` 严格出处门禁 + `audit-numbers` 逐项数字复核清单 + `polish-pptx` 交付终检** |
| **丝滑转场与多模态** | 仅网页端 CSS 动画 | ❌ 翻页生硬切换 | ✅ **自动注入 `!!` 锚点与 `<p159:morph/>`，可选桥接 `PPT-Master` 合成配音、动画与 1080p MP4** |

---

<a id="visual-showcase"></a>

## 🖼️ 旗舰实战样板库 (Visual Showcase)

所有样板均由同一套 `SlideDeck IR` **一键同源编译**产出纯离线 `.html`、全栈原生可编辑 `.pptx` 与高清审片矩阵 `.contact-sheet.png`。

### 1. 官方发布会级深色光场门面样板 (`stage-cyber-spotlight` · 8 Slides)
- **源码与成品**：[IR JSON](demo/artistic-ppt-demo.ir.json) ｜ [Web Cinema (.html)](demo/artistic-ppt-demo.html) ｜ [Native Morph (.pptx)](demo/artistic-ppt-demo.pptx)
- **涵盖版式**：`cover-cinematic`、`editorial-magazine`、`architecture-flow`、`hero-metric`、`quadrant-matrix`、`chart-spotlight`、`code-architecture`、`closing-beacon`

![Artistic-PPT Official Demo Contact Sheet](demo/artistic-ppt-demo.contact-sheet.png)

### 2. 12 页科创竞赛答辩与证据溯源标准样板 (`innovation-competition` · 12 Slides · v3.2 新增)
- **源码与成品**：[IR JSON](demo/innovation-competition/demo.ir.json) ｜ [Web Cinema (.html)](demo/innovation-competition/out/innovation-demo.html) ｜ [Native Morph (.pptx)](demo/innovation-competition/out/innovation-demo.pptx) ｜ [数字复核清单 (.md)](demo/innovation-competition/out/innovation-demo.numbers-checklist.md)
- **亮点验证**：完整示范双创/挑战杯答辩叙事节拍、`evidence-figure` 四层爆炸结构示意渲染图、双层可编辑 SVG 数据图、H.264 MP4 动态装配视频嵌入、Lucide 离线矢量图标与 `strict_data` 逐项数据溯源门禁（注：样板内数据均为公开占位演示）。

![Innovation Competition 12-Slide Demo Contact Sheet](demo/innovation-competition/out/innovation-demo.contact-sheet.png)

### 3. 14 页全量学术答辩与车规级系统工程实战长卷 (`executive-consulting` · 14 Slides)
- **源码与成品**：[IR JSON](demo/project-management-final.ir.json) ｜ [Web Cinema (.html)](demo/project-management-final.html) ｜ [Native Morph (.pptx)](demo/project-management-final.pptx)
- **亮点验证**：覆盖 5 阶段跨层回环门径拓扑图、WBS 非对称 Bento 矩阵、PERT 贝塔分布原生 OMML 公式推导、CPM 关键路径、EVM 三序列分组柱状图、P-I 风险象限矩阵与顶刊三线表。

![Project Management 14-Slide Full Deck Contact Sheet](demo/project-management-final.contact-sheet.png)

### 4. 六大艺术流派专项样板矩阵 (`showcase/01..06`)

| 01 · 苹果暗夜光场 (`apple-keynote-dark`) | 02 · 高定杂志画册 (`editorial-vogue`) |
| :---: | :---: |
| ![01 Apple Keynote Dark](showcase/01-apple-keynote-dark/01-apple-keynote-dark.contact-sheet.png) | ![02 Editorial Vogue](showcase/02-editorial-vogue/02-editorial-vogue.contact-sheet.png) |
| [IR JSON](showcase/01-apple-keynote-dark/01-apple-keynote-dark.ir.json) · [HTML](showcase/01-apple-keynote-dark/01-apple-keynote-dark.html) · [PPTX](showcase/01-apple-keynote-dark/01-apple-keynote-dark.pptx) | [IR JSON](showcase/02-editorial-vogue/02-editorial-vogue.ir.json) · [HTML](showcase/02-editorial-vogue/02-editorial-vogue.html) · [PPTX](showcase/02-editorial-vogue/02-editorial-vogue.pptx) |
| **03 · 东方水墨留白 (`oriental-ink-zen`)** | **04 · 晨雾极光路演 (`aurora-glass-pitch`)** |
| ![03 Oriental Ink Zen](showcase/03-oriental-ink-zen/03-oriental-ink-zen.contact-sheet.png) | ![04 Aurora Glass Pitch](showcase/04-aurora-glass-pitch/04-aurora-glass-pitch.contact-sheet.png) |
| [IR JSON](showcase/03-oriental-ink-zen/03-oriental-ink-zen.ir.json) · [HTML](showcase/03-oriental-ink-zen/03-oriental-ink-zen.html) · [PPTX](showcase/03-oriental-ink-zen/03-oriental-ink-zen.pptx) | [IR JSON](showcase/04-aurora-glass-pitch/04-aurora-glass-pitch.ir.json) · [HTML](showcase/04-aurora-glass-pitch/04-aurora-glass-pitch.html) · [PPTX](showcase/04-aurora-glass-pitch/04-aurora-glass-pitch.pptx) |
| **05 · 麦肯锡高管咨询 (`executive-consulting`)** | **06 · Nature 顶刊科研 (`nature-academic`)** |
| ![05 Executive Consulting](showcase/05-executive-consulting/05-executive-consulting.contact-sheet.png) | ![06 Nature Academic](showcase/06-nature-academic/06-nature-academic.contact-sheet.png) |
| [IR JSON](showcase/05-executive-consulting/05-executive-consulting.ir.json) · [HTML](showcase/05-executive-consulting/05-executive-consulting.html) · [PPTX](showcase/05-executive-consulting/05-executive-consulting.pptx) | [IR JSON](showcase/06-nature-academic/06-nature-academic.ir.json) · [HTML](showcase/06-nature-academic/06-nature-academic.html) · [PPTX](showcase/06-nature-academic/06-nature-academic.pptx) |

---

## 🏗️ 五层全栈真原生 Morph PPTX 架构

```mermaid
flowchart LR
    IR["SlideDeck IR (JSON v2.0 / v3.0)<br/>语义分镜 + 视觉流派 + 数据溯源"] --> Validate["AJV Schema + 证据门禁<br/>出处核验 & 语义分词自愈"]
    Validate --> HTML["Web Cinema Compiler<br/>100% 离线单文件 .html (内联 KaTeX/媒体)"]
    HTML --> QA["Headless Chromium 几何门禁<br/>DOM + SVG BoundingClientRect 碰撞审计"]
    QA --> PPTX["5-Layer OpenXML PPTX Compiler<br/>真实 DOM 坐标采样 -> 原生对象映射"]
    PPTX --> Enhancer["OpenXML 深度后处理与终检<br/>Morph 注入 + OMML 公式 + SVG 双嵌 + ID 去重"]
```

我们在 `.pptx` 编译器中摒弃了粗暴的整页截图，构建了工业级 **五层全栈原生 OpenXML 映射管线**：

| 层级 | 名称 | OpenXML 底层实现 | 用户在 PowerPoint 中的二次编辑体验 |
| :---: | :--- | :--- | :--- |
| **Layer 0** | **纯净光影基底** | 隐藏全部文字、矢量线、卡片与前景图后仅采样环境光影与宣纸肌理 | 增删任何文字、移动任何卡片绝不露出残影或假死线 |
| **Layer 1** | **动态艺术画窗与证据图** | `!!cinema-bg` 画窗注入 `<p159:morph/>`；证据图支持原图、`asvg:svgBlip` 双嵌 SVG 与原生视频 | 翻页触发平滑视差穿梭；外部 SVG 图表可右键**“转换为形状”**改色改字 |
| **Layer 2** | **原生矢量几何与图标 (`<p:sp>`)** | Bento 卡片、切口衬板、架构图节点、2,490 个 Lucide 图标 (`<a:custGeom>`) 与连线箭头均为原生形状 | 每一个节点卡片、分割线、矢量图标均可独立拖拽、改色、缩放 |
| **Layer 3** | **原生 Excel 图表与 OMML 公式** | 柱状/折线/环形图写入 `ppt/charts/chart*.xml`；LaTeX 公式编译为原生 Office Math (`<a14:m>`) | 右键图表直接**“编辑 Excel 数据”**；公式可直接在公式编辑器中改符号 |
| **Layer 4** | **精细行内富文本与顶刊三线表** | 独立保留行内单位字号/斜体/颜色；三线表精准控制顶底粗线与表头细线 | 100% 原生文本框（支持中文避头尾断行与中式竖排 `eaVert`） |

---

## 🎭 12 套艺术风格与 18 张内置高定真图速查

| `style_id` | 风格名称 | 调性 | 核心色彩特征 | 绑定内置高定艺术资产 (`assets/art-library/`) |
| :--- | :--- | :---: | :--- | :--- |
| `apple-keynote-dark` | 苹果暗夜光场 · Bento | 暗色 | 深空 OLED 炭黑 + 电光蓝/紫微光 | `silicon-photonic-macro.jpg` / `apple-titanium-cavity.jpg` |
| `linear-precision` | 极客暗夜 · 精密刻度 | 暗色 | 曜石黑 + `1px` 渐变精密边框 | `monolith-chiaroscuro.jpg` / `apple-titanium-cavity.jpg` |
| `stage-cyber-spotlight` | 大屏剧场 · 聚光体积光 | 暗色 | 舞台体积聚光束 + 电光青橙对比 | `cyber-stage-laser.jpg` / `neo-brutal-chrome.jpg` |
| `config-neo-brutal` | 先锋粗野 · 撞色张力 | 暗色 | 高饱和酸性黄绿 + `2px` 实线硬边阴影 | `neo-brutal-chrome.jpg` |
| `aurora-glass-light` | 晨雾极光 · 冰晶玻璃 | 亮色 | 珍珠雾白 + 磨砂石英色散棱镜 | `aurora-crystal-prism.jpg` / `aurora-tactile-ripples.jpg` |
| `editorial-vogue` | 高定画册 · 杂志策展 | 亮色 | 典藏暖棉纸 + 高对比现代衬线 | `travertine-linen-sculpture.jpg` / `vogue-spiral-stair.jpg` |
| `oriental-ink-zen` | 东方留白 · 水墨青黛 | 亮色 | 徽宣纸白 + 远山青黛 + 朱砂闲章 | `oriental-ink-cliff.jpg` / `oriental-water-pavilion.jpg` |
| `swiss-grid-modern` | 瑞士网格 · 国际主义 | 亮色 | 正交模数网格 + 黑白对比 + 瑞士信号红 | `swiss-architectural-grid.jpg` |
| `executive-consulting` | 战略咨询 · 麦肯锡高管 | 亮色 | 深海藏蓝 + 冷静岩灰 + 结论先行结构 | `executive-cobalt-horizon.jpg` / `executive-green-port.jpg` |
| `nature-academic` | 顶刊科研 · 严谨答辩 | 亮色 | 学术衬线 + 顶刊三线表 + Okabe-Ito 科研色盘 | `nature-pendulum-trace.jpg` / `nature-manifold-light.jpg` |
| `warm-humanist` | 人文暖陶 · 思想工坊 | 亮色 | 燕麦手作纸 + 赤陶土 + 鼠尾草绿 | `warm-humanist-craft.jpg` |
| `bauhaus-industrial` | 包豪斯工业 · 机械参数 | 亮色 | 阳极氧化铝暖灰 + 机械信号橙旋钮 | `brutalist-bauhaus-concrete.jpg` |

---

## 🧩 25 种高定版式原语 (Archetypes)

严禁连续两页使用相同 `archetype`，整套演示建议混搭 5 种以上版式（与 [`src/types/ir.ts`](src/types/ir.ts) 及 JSON Schema 一一对应）：

- **封面与收尾 (4)**：`cover-cinematic`（电影画窗封面）、`cover-editorial-split`（杂志双栏分割封面）、`cover-swiss-grid`（瑞士网格封面）、`closing-beacon`（愿景收尾灯塔）
- **章节、画报与金句 (5)**：`section-chapter`（章节过场页）、`statement-impact`（高张力核心主张页）、`editorial-magazine`（建筑切口跨界画报）、`quote-manifesto`（宣言金句页）、`focus-zoom-detail`（微距推镜特写页）
- **图文分屏、Bento 与卡片 (5)**：`split-media-50`（对半图文分屏）、`split-golden-ratio`（黄金比例图文分屏）、`bento-asymmetric-4`（4 格左大右三非对称 Bento）、`bento-showcase-5`（5 格旗舰展示 Bento）、`cards-3-staggered`（3 卡错落矩阵）
- **核心冲击、对比与路线 (5)**：`hero-metric`（巨物核心指标页）、`comparison-versus`（双轨正面对决）、`process-timeline`（里程碑流程轴）、`roadmap-milestones`（阶段路线图）、`code-architecture`（代码与架构双栏）
- **拓扑、科研与竞赛证据 (6)**：`architecture-flow`（多模系统拓扑图：`layered` / `pipeline` / `hub-spoke`）、`chart-spotlight`（左结论右原生 Excel 图表）、`quadrant-matrix`（战略四象限矩阵）、`three-line-table`（顶刊标准三线表）、`academic-paper-2col`（双栏原生 OMML 公式推导）、`evidence-figure`（**v3.2 新增**：原样嵌入渲染图 / 矢量 SVG / 演示视频）

---

## 🛡️ 睁眼级视觉与数据溯源质检门禁

每次执行 `compile` 或 `lint` 时，系统自动运行无头 Chromium、数据可信度审计器与 OpenXML 解包核验器执行 **Zero-Defect 门禁**：

1. **真实几何碰撞检测 (`src/qa/linter.ts`)**：
   - 遍历全页 SVG `<text>` 与 HTML 语义节点的真实 `BoundingClientRect`，两两检测文字重叠 (`TEXT_COLLISION`) 与视口溢出 (`VIEWPORT_OVERFLOW`)；
   - 检测拓扑架构图卡片文字出框与连线胶囊碰撞、单图重复使用 ≥3 次 (`REPEATED_MEDIA_ASSET`) 与框套框滥用 (`ANTI_BOXIFICATION`)。
2. **竞赛证据与数据可信度审计 (`src/qa/evidence-audit.ts`)**：
   - 在 `innovation-competition` 剧本或 `strict_data: true` 模式下，强制审计每个结构化数字组件的 `data_source` 与 `data_status`；未替换的 `XX%` / `TODO` 占位符或缺失出处直接触发门禁阻断，并同步生成 `.numbers-checklist.md` 人工核对表。
3. **OpenXML 零缺陷与 iSlide 式交付终检 (`src/qa/pptx-visual-qa.ts` & `src/qa/pptx-polish.ts`)**：
   - **0 处** `U+2060` 换行符泄漏、**0 处** `line:{width:0}` 默认黑边、**0 处**假三线表竖线、**0 处**裸 `General` 图表格式、**0 处**同页重复对象 `cNvPr@id`；
   - `polish-pptx` 支持交付前一键盘点并统一非规范字体（`--fix-fonts`）、检测过小字号、越界形状与缺失图片 `altText`。

---

## ⚡ 命令行快速开始 (CLI)

### 环境准备与依赖说明

```bash
git clone https://github.com/tian-yu200/artistic-ppt-studio.git
cd artistic-ppt-studio
npm ci
npm run build
```

- **核心编译必需**：Node.js 20+，以及本机已安装的 **Google Chrome 或 Microsoft Edge**（也可通过环境变量 `CHROME_PATH` 指定浏览器可执行文件）。
- **可选增强组件**（未安装时完全不影响核心 HTML/PPTX 编译与质检）：
  - `ffmpeg`：当 `evidence-figure` 嵌入 `.mp4` 视频且未显式指定 `figure.poster` 时，用于自动抽取首帧封面；
  - [`ppt-master`](https://github.com/hugohe3/ppt-master) + Python 3.10+（克隆至同级 `../ppt-master` 或设置 `PPT_MASTER_DIR`）：解锁 `ingest` 文档转 Markdown、`narrate` AI 语音旁白/入场动画/音效增强、`check-pptx` OPC 双引擎体检；
  - Windows PowerPoint 桌面版（COM 接口）：配合 `export-video` 原生编码导出 1080p MP4 视频。

### 核心命令

```bash
# 1. 查看 12 大艺术风格、9 大行业剧本与搜索内置 2,490 个 Lucide 图标
node bin/artistic-ppt.mjs list-assets
node bin/artistic-ppt.mjs list-assets --icons battery

# 2. 编译科创竞赛答辩样板（自动执行严格数据门禁并导出逐数字复核清单）
node bin/artistic-ppt.mjs compile demo/innovation-competition/demo.ir.json --out-dir ./demo/innovation-competition/out --name innovation-demo

# 3. 交付前终检（盘点字体/字号/用色/越界，加 --fix-fonts 可按风格一键统一字体）
node bin/artistic-ppt.mjs polish-pptx demo/innovation-competition/out/innovation-demo.pptx --ir demo/innovation-competition/demo.ir.json

# 4. 导出逐项数字论断与图表/表格数据点的人工复核清单
node bin/artistic-ppt.mjs audit-numbers demo/innovation-competition/demo.ir.json -o ./out/numbers-check.md

# 5. 一键渲染全量 12 套艺术风格一对一真图预览画廊（亦可在 compile 时传 --theme custom-theme.json 覆盖色板）
node bin/artistic-ppt.mjs preview-styles --title "重塑视觉叙事的空间与张力" --all --out-dir ./previews

# 6. 全量重铸画廊 + 全部样板并执行 OpenXML 与严格数据门禁终极核验
npm run build && npm run showcase && npm run verify
```

### Web Cinema 放映厅快捷键

在浏览器打开编译出的任意 `.html` 文件，即刻进入 **100% 离线 Web Cinema 放映厅**：
- <kbd>←</kbd> / <kbd>→</kbd> / <kbd>Space</kbd>：前后平滑翻页
- <kbd>T</kbd>：**12 套殿堂级艺术风格实时无损换肤**（背景氛围、动态画窗真图、图表配色同步切换）
- <kbd>O</kbd>：开启全屏分镜鸟瞰矩阵 (Overview Grid)
- <kbd>S</kbd>：开启演讲者提词器与计时控制台 (Speaker Console)
- <kbd>L</kbd>：开启光学激光笔 (Laser Pointer)
- <kbd>F</kbd>：切换全屏沉浸放映

---

## 🤖 跨 Agent 与跨模型接入

Artistic-PPT Studio 采用 **100% 模型无关 (Model-Agnostic)** 设计，支持三种零门槛接入方式：

1. **本地 Coding Agents（Antigravity / Claude Code / Cursor / Codex / Windsurf / Gemini CLI）**：
   - 直接将本仓库根目录 [SKILL.md](SKILL.md) 暴露给 Agent，或将便携技能包 [`skills/artistic-ppt/`](skills/artistic-ppt/SKILL.md) 复制到全局 `~/.claude/skills/` 或 `~/.gemini/config/skills/` 目录。
2. **多智能体工作流与 API 编排（LangGraph / Dify / AutoGen / CrewAI）**：
   - 将 [`prompts/universal-ir-architect.md`](prompts/universal-ir-architect.md) 作为 System Prompt 注入任意 LLM，校验输出的 JSON 符合 [`schemas/slide-ir.schema.json`](schemas/slide-ir.schema.json) 后调用 CLI `compile`。
3. **纯网页对话框（无本地代码执行环境）**：
   - 复制 [`prompts/standalone-chat-html.md`](prompts/standalone-chat-html.md) 到网页端 Claude Artifacts / ChatGPT Canvas / Gemini / DeepSeek，即可直接生成单文件 Web Cinema HTML。

---

## 📁 仓库目录结构

```text
artistic-ppt-studio/
├── assets/
│   ├── art-library/             # 18 张内置 60%+ 负空间高定艺术真图 (12 风格一对一绑定)
│   ├── icon-libs/lucide/        # 2,490 个随仓内置 Lucide 开源线性 SVG 图标与许可证
│   └── project-management/      # 14 页工程与项目管理实战长卷专属配图
├── bin/
│   └── artistic-ppt.mjs         # CLI 可执行入口（含未构建友好提示）
├── demo/
│   ├── artistic-ppt-demo.*      # 8 页官方发布会级深色光场门面样板
│   ├── innovation-competition/  # 12 页科创竞赛答辩样板（含爆炸渲染图/SVG/H.264 视频与复核清单）
│   └── project-management-final.* # 14 页学术与车规研发全量实战长卷
├── docs/                        # 架构蓝图、视觉质检报告与规范锁定文档
├── prompts/                     # 跨模型通用 IR 架构师 Prompt 与纯网页直出 Prompt
├── schemas/
│   └── slide-ir.schema.json     # SlideDeck IR 严格 JSON Schema
├── scripts/
│   └── ppt_master_bridge.py     # 可选 PPT-Master 语音旁白/动画/音效/OPC 体检 Python 桥接器
├── showcase/                    # 12 风格总览画廊 + 6 套不同流派旗舰样板及验证报告
├── skills/
│   └── artistic-ppt/            # 便携式 Agent Skill 标准包 (含 references 速查手册)
├── src/
│   ├── bridge/                  # PPT-Master 跨语言桥接封装层 (ingest/narrate/check/video)
│   ├── compilers/               # Web Cinema HTML 编译器、5 层原生 PPTX 编译器、Morph/OMML 增强器
│   ├── engine/                  # 25 种版式原语、证据图解析器、SVG 图表拓扑与离线图标引擎
│   ├── playbooks/               # 9 大行业与科创竞赛叙事剧本
│   ├── qa/                      # 几何碰撞门禁、防编造数据溯源审计、OpenXML 审计与 polish 终检
│   ├── scripts/                 # 全量样板构建与自动化硬核验收脚本
│   └── styles/                  # 12 套美学流派预设与外部主题色板融合器
├── SKILL.md                     # 根目录主 Agent Skill 声明文件
└── LICENSE                      # MIT 开源许可证
```

---

## ❤️ 支持作者

如果这个项目帮到了你，可以在爱发电支持我：  
👉 **[Artistic-PPT 视觉工坊 · afdian.com/a/artisticppt](https://afdian.com/a/artisticppt)** —— 真原生全可编辑 PPT：Excel 图表、OMML 公式，竞赛答辩。

---

## 📄 开源许可 (License)

本项目基于 [MIT License](LICENSE) 开源；内置图标集 [`assets/icon-libs/lucide/`](assets/icon-libs/lucide/LICENSE.txt) 遵循 ISC / MIT 开源许可。
