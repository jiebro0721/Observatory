# 设计参考与第三方声明

[文档索引](./README.md) · [首页致谢](../README.md#致谢) · [依赖与许可](#依赖与许可) · [仓库与致谢清单](#仓库与致谢清单) · [官方资料](#官方资料)

这里汇总设计调研、实际依赖及演示素材的来源。列出某项服务不表示插件已接入它；宿主信息以调研时的版本为准。当前功能见[使用手册](./GUIDE.md)，早期方案见[历史文档](../CONTRIBUTING.md#历史文档)。

## 演示工程与文档

项目首页和[快速上手](./QUICKSTART.md)使用 **2026-12-20** 在 Windows 桌面 DSH `0.3.0-rc.4` 中从新普通对话完成的实机工程「DeepSeek 全公开动向」。模型为 DeepSeek 账号下的 DeepSeek-V4.1-Flash（1214，Max 推理等级）。它通过 `/ob` 实际检索并收录 **2023–2026 共 60 条不同原件**：DeepSeek 官方 API 文档 20 条、官方 GitHub 23 条、arXiv 15 条、官方 HuggingFace 模型卡 2 条；每条均关联相应运行，资料说明全部由 `/ob organize` 写入。截图仅取自该次实机，裁去无关的侧栏、对话、账号、窗口边框和工程编号，没有重绘产品界面，也没有使用个人账单或私密资料。在线页面与搜索内容会更新，计数和具体措辞只是当日记录；请点原件核对最新内容。

本次进入画板的主要原件入口：

| 原件类别 | 从哪里核对 |
| --- | --- |
| 2023–2024 开源起点与技术报告 | [DeepSeek-Coder](https://github.com/deepseek-ai/DeepSeek-Coder)、[DeepSeek-LLM](https://github.com/deepseek-ai/DeepSeek-LLM)、[DeepSeek-V2](https://github.com/deepseek-ai/DeepSeek-V2)、[V3 公告](https://api-docs.deepseek.com/zh-cn/news/news1226/) |
| 2025 推理、模型与多模态 | [R1 公告](https://api-docs.deepseek.com/zh-cn/news/news250120/)、[R1 技术报告](https://arxiv.org/abs/2501.12948)、[V3.2-Exp](https://api-docs.deepseek.com/zh-cn/news/news250929/)、[Janus](https://github.com/deepseek-ai/Janus) |
| 2025–2026 接口、推理系统与开源工具 | [API 更新日志](https://api-docs.deepseek.com/zh-cn/updates/)、[官方仓库](https://github.com/deepseek-ai/)、[DeepEP](https://github.com/deepseek-ai/DeepEP)、[FlashMLA](https://github.com/deepseek-ai/FlashMLA) |
| 2026 模型与产品 | [V4 预览公告](https://api-docs.deepseek.com/zh-cn/news/news260424/)、[V4 技术报告](https://arxiv.org/abs/2606.19348)、[Harness](https://github.com/deepseek-ai/deepseek-harness)、[2026-08-13 公告](https://api-docs.deepseek.com/zh-cn/news/news260813/) |

以上只是入口索引；完整 60 条原件、日期、摘记和资料说明属于本次展示工程的本机数据，不随源码安装包分发，以免把个人库当固定演示文件。想看全量解析结果，请按[快速上手](./QUICKSTART.md)用 `/ob` 自己搜集，或在本次演示环境里查看。公开原件的著作权与商标权属于发布者；这里只保留链接、短摘和事实性核对，不重新分发全文。

**公众号按需核验，不是本案必需来源。** 本次官网、官方文档、官方仓库和论文已经足够，工程没有启用公众号入口。若确有文章线索，可从 [DeepSeek 官网](https://www.deepseek.com/zh/)页脚「扫码关注公众号」打开[二维码](https://www.deepseek.com/images/qr-wechat.png)核对账号 `DeepSeek`；页面打不开时标「待微信核对」，不推断没有更新，也不能把二维码当作某篇文章的发布证据。需要时在工程信源添加已确认的公开文章直链并核对原文；它不是自动访问微信文章的工具。[OI Wiki](https://oi-wiki.org/) 只用于演示如何自行添加一个网站信源。

中文首页的图文结构、命令速查以及索引与手册的分工参考了 [dsh-TUI 中文首页](https://github.com/ccch1mneyyy/dsh-TUI/blob/main/README_ZH.md)、[文档索引](https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/README.md)和[使用说明](https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/user-guide.md)。截图、命令和操作说明均对应观测站自身。

## 参考项目

### 设计参考与本项目实现

感谢下列项目公开设计文档、源码和问题报告。下表说明工程设计参考，未复制第三方参考项目的代码。实际使用的软件包见[依赖与许可](#依赖与许可)。

| 设计参考 | 观测站如何处理 |
| --- | --- |
| [ClueArk 的历史整理](https://github.com/lqomg/ClueArk/blob/ef7c53433037a3413524445e8488c824c0998a2f/backend/src/modules/intel-agent/alert/creation-baseline.service.ts) | 创建工程时保存目标，后续每轮分别记录新增、更新和跳过的数量。 |
| [dsh-follow 的专题合并与重试](https://github.com/zaki-zeyi/dsh-follow/blob/dd054ef78f13d07d57cb469594110650a5e3de5b/server/topics.mjs#L185-L199) | `server/records.js` 识别相同原件并保存修订记录，手动编辑的内容优先保留。 |
| [Boardstate 的撤销操作](https://github.com/100yenadmin/boardstate/blob/22b2151304f07cfb9eb6cb87c564d010f9e8aa36/packages/server/src/tools.ts#L1020-L1026) | `server/layout.js` 保存最近 30 次排版历史。撤销时保留工程资料和手写笔记。 |
| [Glance 的缓存读取](https://github.com/acfranzen/glance/blob/976e11b23c9c000165cffde80f80c32ab6f408e0/src/app/api/widgets/%5Bslug%5D/cache/route.ts) | `server/catalog.js` 跟踪当前连接和其他连接的版本，无变化时直接返回，减少重复读取。 |
| [TrendRadar 问题报告 #1254](https://github.com/sansan0/TrendRadar/issues/1254) | 工程保留每轮的执行状态和结果摘要，未完成的任务单独显示。 |
| [Hypothesis 的网页引文校验](https://github.com/hypothesis/client/blob/1c9d82c8beed244d42cb2f685ae17fdf4824ad70/src/annotator/anchoring/html.ts#L65-L103) | 资料保留原件地址、摘要和修订历史，阅读时可返回原文核对。 |
| [BiliNote 的原片时间链接](https://github.com/JefferyHcool/BiliNote/blob/90940fde4d224d0f69ad99674f4af0a1ea52d3c4/BillNote_frontend/src/pages/HomePage/components/MarkdownViewer.tsx#L96-L116) | `server/links.js` 识别视频分 P，`server/records.js` 保留原始跳转链接。 |
| [dsh-zhihu-search 的结构化来源](https://github.com/dsh-plugin-lab/dsh-zhihu-search/blob/1ab861bb3928d0aa18f0d02edd1a94c1799d5cc8/src/present/search.ts#L195-L206) | 收录时按渠道识别原件，执行每轮新增上限。 |

### 依赖与许可

版本取自 `package.json` 和 `package-lock.json`。工作台使用 [esbuild](https://github.com/evanw/esbuild) 构建，运行时由 DSH 提供 [React](https://github.com/facebook/react)。

| 用途 | 软件包与版本 | 许可与署名 | 使用位置或引入关系 |
| --- | --- | --- | --- |
| 构建 | `esbuild` 0.28.2 | [MIT](https://unpkg.com/esbuild@0.28.2/LICENSE.md) · Evan Wallace | `scripts/build.js` 从 `ui/index.jsx` 构建 `client.js`，将 CSS 作为文本载入。 |
| 构建 | `@esbuild/*` 0.28.2 | [MIT](https://unpkg.com/@esbuild/win32-x64@0.28.2/package.json) · esbuild 平台包 | 锁文件列出 26 个可选平台包。本机 Windows x64 使用 `@esbuild/win32-x64`，其他平台按系统和架构选择。 |

分发依赖时应保留相应的版权声明和许可文本。

[astral-sh/uv](https://github.com/astral-sh/uv) 的发布记录用于核对 GitHub 原件链接的识别。

### 仓库与致谢清单

以下清单收录设计参考、备选工具与历史案例。许可为调研时的初查结果，“包声明”表示依据包元数据。未见明确许可的项目仅供了解设计。后续若要复用代码、模型、数据或素材，需按所用版本核对授权，记录使用位置并保留适用的版权、许可与 NOTICE 声明。

#### 工作台与长期追踪

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) | MIT | 插件宿主。新版参考其自动化任务、工作区、会话预填、命令和右栏页签。见 [DSH 宿主能力](#dsh-宿主能力)。 |
| [lqomg/ClueArk](https://github.com/lqomg/ClueArk) | MIT | 与目标最接近。重点看对话定题、绑定信源、整理历史基线、筛选进展与提醒。可借鉴其[专题形成过程](https://github.com/lqomg/ClueArk/blob/main/docs/architecture.md)，历史跨度按主题定。 |
| [zaki-zeyi/dsh-follow](https://github.com/zaki-zeyi/dsh-follow) | 未见明确许可 | DSH 内的专题日报和持续总报。看[同一专题如何合并更新](https://github.com/zaki-zeyi/dsh-follow/blob/dd054ef78f13d07d57cb469594110650a5e3de5b/server/topics.mjs#L185-L199)，避免重试生成多个副本。 |
| [ZanebonoAlter/Syntopica](https://github.com/ZanebonoAlter/Syntopica) | GPL-3.0 | 跨日聚合同一条线索，用户确认值得保留的事件，相关内容可从多个主题进入。 |
| [aicezam/trendsonar](https://github.com/aicezam/trendsonar) | MIT | 专题时间轴、相关新闻、趋势仪表盘与连续追问，适合参考详情页信息组织。 |
| [100yenadmin/boardstate](https://github.com/100yenadmin/boardstate) | MIT | 看人和 Agent 如何共同编辑面板、绑定数据和撤销修改，保护用户手调布局。 |
| [acfranzen/glance](https://github.com/acfranzen/glance) | MIT | 参考[刷新约定](https://github.com/acfranzen/glance/blob/main/SKILL.md)，分开定时取得数据和快速展示缓存。 |
| [homanp/infinite-monitor](https://github.com/homanp/infinite-monitor) | MIT | 用自然语言创建和修改组件，适合研究用户如何表达想要的视图。 |
| [tianyin231/AniSignal](https://github.com/tianyin231/AniSignal) | AGPL-3.0 | 从官方公告追到实际到货，按材料区分样本来源。看[如何依事件阶段调频](https://github.com/tianyin231/AniSignal/blob/2ed48cbef7565022f0ade3467408ad1135b644c9/server/app/services/product_monitoring.py#L124-L151)。 |
| [Arcadia822/skrya](https://github.com/Arcadia822/skrya) | MIT | 专题范围、信源分层、简报和反馈如何一起长期保留。 |
| [firecrawl/open-scouts](https://github.com/firecrawl/open-scouts) | MIT，包声明 | 按自然语言条件反复查找，结合历史执行记录决定是否通知。 |
| [sansan0/TrendRadar](https://github.com/sansan0/TrendRadar) | GPL-3.0 | 多路榜单与订阅的筛选、推送。把[解析失败被记作零命中的问题报告](https://github.com/sansan0/TrendRadar/issues/1254)作为回归场景。 |
| [LearningCircuit/local-deep-research](https://github.com/LearningCircuit/local-deep-research) | MIT | [研究订阅](https://github.com/LearningCircuit/local-deep-research/blob/main/docs/news-subscriptions.md)与多种检索入口，适合理解长期研究型专题。 |

#### 原文定位、阅读和资料导入

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [hypothesis/client](https://github.com/hypothesis/client) | BSD-2-Clause，含第三方条款 | 重点读[网页定位](https://github.com/hypothesis/client/blob/main/src/annotator/anchoring/html.ts)和[PDF 定位](https://github.com/hypothesis/client/blob/main/src/annotator/anchoring/pdf.ts)。依次尝试原位置与引文匹配，并核对命中的文字。 |
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | Apache-2.0 | 按[阅读器选项](https://github.com/mozilla/pdf.js/wiki/Viewer-options)跳转到指定页或命名位置，在允许内嵌时查看 PDF 原件。 |
| [grobidOrg/grobid](https://github.com/grobidOrg/grobid) | Apache-2.0 | 论文结构、参考文献与版面坐标，适合将定理、表格和引文带回原页。 |
| [zotero/translators](https://github.com/zotero/translators) | 按具体转换器复核 | 参考不同站点如何识别同一文献的题名、作者、标识符和版本，见[转换器说明](https://www.zotero.org/support/dev/translators)。 |
| [mozilla/readability](https://github.com/mozilla/readability) | Apache-2.0 | 提取正文与署名。清理后的文本仍需保留与原页的定位关系。 |
| [adbar/trafilatura](https://github.com/adbar/trafilatura) | Apache-2.0 | 对比网页正文和元数据的抽取结果，尤其是日期、导航噪声和格式保留。 |
| [obsidianmd/obsidian-clipper](https://github.com/obsidianmd/obsidian-clipper) | MIT | 用户主动选取、标注和保存网页，可参考“把这段加入专题”的交互。 |
| [kscript/markdown-download](https://github.com/kscript/markdown-download) | MIT | 知乎专栏、微信文章等站点的单篇内容转换，适用于用户主动导入的流程。 |
| [kurtmckee/feedparser](https://github.com/kurtmckee/feedparser) | BSD-2-Clause，主体 | RSS 与 Atom 的条目读取和字段统一，保留条目身份及原文链接。 |
| [DIYgod/RSSHub](https://github.com/DIYgod/RSSHub) | AGPL-3.0 | 不同平台如何统一为订阅源。每条路由要单独核对可用性、授权和覆盖范围。 |
| [DIYgod/RSSHub-Radar](https://github.com/DIYgod/RSSHub-Radar) | AGPL-3.0 | 当用户粘贴网址时，发现可订阅入口并让用户选择。 |

#### 视频理解与片段回看

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [JefferyHcool/BiliNote](https://github.com/JefferyHcool/BiliNote) | MIT | 优先看笔记里的截图、回到原片和围绕视频问答。只借鉴体验，媒体取得方式单独评估。 |
| [ilps2/dsh-video-understand](https://github.com/ilps2/dsh-video-understand) | MIT，包声明 | 直接面向 DSH 的例子。观察本地转写、场景信息、选定窗口加密分析、费用上限与降级。 |
| [Yts1919/dsh-vision-complete](https://github.com/Yts1919/dsh-vision-complete) | MIT | 在 DSH 中按需调用视觉、转写和事件定位。可借鉴能力选择与外部模型配置提示。 |
| [Yinuo-524629/video-annotation](https://github.com/Yinuo-524629/video-annotation) | 未见明确许可 | 对照 B 站与 YouTube 的片段起止标记、点击时间码回看和用户批注。 |
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | MIT | 本地语音转写、分段和可选词时间戳，适合有权处理的音频。 |
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | BSD-2-Clause | 转写后对齐词时间和区分说话人。语言支持、额外模型许可和人物身份需另外确认。 |
| [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) | BSD-3-Clause | 检测镜头切换和时间区间，帮助选帧。镜头边界本身不能证明事件发生。 |
| [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | Apache-2.0 | 读取演示画面、图表和幻灯片中的文字数字，结果关联到原帧供复核。 |
| [QwenLM/Qwen3-VL](https://github.com/QwenLM/Qwen3-VL) | Apache-2.0，仓库 | 视频问答与时间定位。模型给出的候选区间需回看验证，权重和服务条款另查。 |
| [showlab/UniVTG](https://github.com/showlab/UniVTG) | MIT，仓库 | 研究用文字问题检索视频中的相关区间，适合比较片段级命中效果。 |
| [MCG-NJU/VideoChat3](https://github.com/MCG-NJU/VideoChat3) | 未见明确许可 | 对照长视频推理、动作理解和时间定位，作为研究参考。 |

#### 平台专用工具

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [c1overzz/dsh-bili-scroll](https://github.com/c1overzz/dsh-bili-scroll) | MIT | B 站。参考从候选视频到字幕筛选、演示类抽帧和日报的交互。只取阅读场景，排除公开互动。 |
| [VTB-LINK/bianka](https://github.com/VTB-LINK/bianka) | MIT | B 站。第三方开放平台 SDK，参考已授权能力查询和创作者稿件管理，当前接口范围须向平台确认。 |
| [dsh-plugin-lab/dsh-zhihu-search](https://github.com/dsh-plugin-lab/dsh-zhihu-search) | MIT | 知乎。优先研究 DSH 内已有的检索工具，尤其是结构化来源、回答链接、返回范围与插件设置。搜索摘要不代表读过全文。 |
| [klarkxy/zhihu-search](https://github.com/klarkxy/zhihu-search) | SATA 2.0 | 知乎。看[能力表](https://github.com/klarkxy/zhihu-search/blob/main/docs/API_COVERAGE.md)如何区分搜索、直答和额度。复用前读[特别署名与致谢条款](https://github.com/klarkxy/zhihu-search/blob/main/LICENSE)。 |
| [fengxxc/wechatmp2markdown](https://github.com/fengxxc/wechatmp2markdown) | MIT | 公众号。单篇文章与图片如何转换成用户可保存的材料，导入时需要额外保留原文链接。 |
| [binarywang/WxJava](https://github.com/binarywang/WxJava) | Apache-2.0 | 公众号。参考服务端 SDK 中公众账号、多账号和开放平台功能的分工。 |
| [wechatpy/wechatpy](https://github.com/wechatpy/wechatpy) | MIT | 公众号。从另一种 SDK 对照运营者权限、授权代调用和普通读者能力的差异。 |
| [xdevplatform/xdk-typescript](https://github.com/xdevplatform/xdk-typescript) | MIT，包声明 | X 官方 TypeScript SDK。查看帖子、分页、书签、应用身份与用户身份的区别。 |
| [xdevplatform/xdk](https://github.com/xdevplatform/xdk) | MIT | X 官方多语言 SDK 生成项目。方便核对客户端能力与接口规范的关系，实际访问受平台套餐与权限限制。 |

#### 其他产品对照

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [ahsan7162/bb-plugin-dashboards](https://github.com/ahsan7162/bb-plugin-dashboards) | MIT | 让 Agent 在侧栏建立能自行更新的交互面板，供工作台入口设计对照。 |
| [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) | MIT | 用同一研究问题比较多种社区和视频来源，明确各自的时间范围。 |
| [calesthio/Crucix](https://github.com/calesthio/Crucix) | AGPL-3.0 | 多来源概览、变化提醒和详情层次，供高频事件专题参考。 |
| [koala73/worldmonitor](https://github.com/koala73/worldmonitor) | AGPL-3.0 | 地图、图层和事件概览，适用于确实需要空间关系的专题。 |
| [agentark-ai/AgentArk](https://github.com/agentark-ai/AgentArk) | Apache-2.0 与 MIT | 从一次对话延伸到可持续跟进、可查看的自动任务。 |
| [op7418/CodePilot](https://github.com/op7418/CodePilot) | BSL 1.1，另有使用限制 | 观察多模型桌面应用如何呈现用户已有的服务商与技能配置，只作产品对照。 |

#### 历史案例与接入风险

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [Nemo2011/bilibili-api](https://github.com/Nemo2011/bilibili-api) | 已归档 | 仓库在 2026 年 7 月宣布停止维护。用来说明依赖非官方接口的风险，不作为可用接入方案。 |
| [wechat-article/wechat-article-exporter](https://github.com/wechat-article/wechat-article-exporter) | MIT，已停更 | 作者在 2026 年 7 月宣布上游接口关闭，见[停更说明](https://github.com/wechat-article/wechat-article-exporter/issues/200)。要保留单篇原文及用户导入的独立路径。 |
| [hypothesis/dom-anchor-text-quote](https://github.com/hypothesis/dom-anchor-text-quote) | MIT，已归档 | 历史引文匹配库。优先看仍在使用的 Hypothesis 客户端及 W3C 定位规范。 |

## 官方资料

### 宿主与本地存储

- [DSH 的 React 模块](https://unpkg.com/@deepseek-ai/dsh-client-ui-react@0.3.0-rc.2/package.json)向客户端提供 React。`scripts/build.js` 让插件在运行时调用 `require('react')`，不将 React 打入 `client.js`。本次核对的 DSH 桌面版 `0.3.0-rc.2` 提供 [React 19.3.1](https://unpkg.com/@deepseek-ai/dsh-client-ui-react@0.3.0-rc.2/lib/client.react.js)，版权归 Meta Platforms, Inc. 及其关联公司，采用 [MIT 许可](https://unpkg.com/react@19.3.1/LICENSE)。
- `server/catalog.js` 使用 Node.js 内置的 [`node:sqlite` 与 `DatabaseSync`](https://nodejs.org/docs/latest-v24.x/api/sqlite.html#class-databasesync)，保存工程、资料、对话关联和个人库。本机 DSH 运行时为 Node.js 24.22.3，内置 SQLite 3.54.1。参见 [Node.js 的 MIT 许可及所含组件声明](https://github.com/nodejs/node/blob/v24.22.3/LICENSE)和 [SQLite 公有领域声明](https://www.sqlite.org/copyright.html)。这些版本随宿主变化。

### 订阅与字幕

- [W3C WebVTT](https://www.w3.org/TR/webvtt1/) 定义字幕段及时间码。字幕只说明该时段对应的文字，画面内容需另行核对。
- [MDN 字幕教程](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Audio_and_video_delivery/Adding_captions_and_subtitles_to_HTML5_video)和 Ian Devlin 的[在线演示](https://iandevlin.github.io/mdn/video-player-with-captions/)使用 Blender Foundation 制作的《Sintel》片段。演示仓库 [iandevlin/iandevlin.github.io](https://github.com/iandevlin/iandevlin.github.io) 的[页面源码](https://github.com/iandevlin/iandevlin.github.io/blob/master/mdn/video-player-with-captions/index.html)列出英语、德语和西班牙语 WebVTT 字幕轨。插件不随附演示视频、字幕或播放器代码。

### 原件定位与信源权限

| 需要核对的能力 | 一手资料与适用范围 |
| --- | --- |
| 网页引文与多媒体时间段 | W3C 的[引文及前后文](https://www.w3.org/TR/annotation-model/#text-quote-selector)、[字符位置](https://www.w3.org/TR/annotation-model/#text-position-selector)、[媒体时间区间](https://www.w3.org/TR/media-frags/#naming-time)与 MDN 的[浏览器文本片段](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments)。保存定位依据与浏览器实际支持的跳转方式要分别处理 |
| B 站 | [官方站外播放器](https://player.bilibili.com/)列有分 P 和起播秒数，指定分集标识时还要注意其优先级。该说明只覆盖站外播放器。另查[开放平台稿件能力](https://open.bilibili.com/doc/4/a24030b7-6b8f-b36c-32d8-a4aae67fcc35)，需在浏览器中核对当前授权场景 |
| 知乎 | [知乎数据开放平台](https://developer.zhihu.com/docs)核对搜索、直答、账户权限与额度。具体支持哪些字段以当前文档和获准的实际返回为准 |
| 微信公众号 | 对照[获取已发布的消息列表](https://developers.weixin.qq.com/doc/subscription/api/public/api_freepublish_batchget.html)与[网页授权](https://developers.weixin.qq.com/doc/service/api/webdev/access/api_snsaccesstoken.html)，区分公众号运营方和读者身份 |
| X | [帖子检索](https://docs.x.com/x-api/posts/search/introduction)区分近期与完整历史。[用户授权](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code)和[书签](https://docs.x.com/x-api/posts/bookmarks/introduction)涉及个人范围。上线前核对[定价](https://docs.x.com/x-api/getting-started/pricing)及[展示、修改和删除要求](https://docs.x.com/developer-terms/policy) |
| YouTube | [播放器参数](https://developers.google.com/youtube/player_parameters)与[字幕下载权限](https://developers.google.com/youtube/data/reference/rest/v3/captions/download)分属不同能力。官方字幕下载方法要求有权编辑相应字幕 |
| 软件发布与研究材料 | [GitHub Releases](https://docs.github.com/en/rest/releases/releases)可用于对照版本记录和原始发布页。[OpenAlex](https://help.openalex.org/)可用于发现论文与文献关系，具体结论仍回到对应版本的原文 |

### DSH 宿主能力

下面是调研时 `0.3.0-rc.2` 的版本快照。新会话应先对照[当前官方文档](https://deepseek-harness.github.io/deepseek-harness/)和实际安装版本。

- [官方调度插件界面示例](https://unpkg.com/@deepseek-ai/dsh-client-ui-schedule@0.3.0-rc.2/src/client/index.ts)展示了侧栏入口、主区和右侧详情页的组合。
- [默认模型](https://unpkg.com/@deepseek-ai/dsh-agent-default-model@0.3.0-rc.2/README.zh.md)、[Agent 预设](https://unpkg.com/@deepseek-ai/dsh-agent-preset-registry@0.3.0-rc.2/README.zh.md)与[工作区指令](https://unpkg.com/@deepseek-ai/dsh-agent-instructions@0.3.0-rc.2/README.zh.md)分别决定模型选择、技能及提示词组合、项目指令适用范围。
- [调度说明](https://unpkg.com/@deepseek-ai/dsh-schedule@0.3.0-rc.2/README.zh.md)介绍 DSH 会话任务的投递和补投。`server/routines.js` 对照原工程和专用会话核对投递目标。
- [语音转写结果类型](https://unpkg.com/@deepseek-ai/dsh-experimental-speech-to-text@0.3.0-rc.2/src/types.ts)包含文本、音频时长与推理耗时，没有承诺逐段时间码。需要回到原片时要核实实际媒体处理能力。

---

后续新增、移除或实际复用参考项目时，同步更新本文的出处和 [README 致谢](../README.md#致谢)。
