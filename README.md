# 观测站 Observatory

> **下一版继续做 DSH 插件。** [项目文稿 R2](./PROJECT.md) 说明从首页或当前对话建立目标工程、跨对话继续、手动编排和主区与右栏共用面板的设计。`/observatory` 等命令仍在设计中。下文为已安装的 `0.1.0` 使用说明。

**0.1.0 · DeepSeek Harness 工作台插件**　把一个想长期跟进的问题保存为专题。下次打开 DSH，先看未读和变化。每条摘录或整理结果旁都有原件入口，点「证据」可核对上下文、采集时间和历史版本。

[阅读完整项目说明](./PROJECT.md) · [原件与溯源](./PROJECT.md#原件与溯源) · [验收场景](./PROJECT.md#首版与验收) · [参考项目与许可初查](./PROJECT.md#参考项目)

## 第一个专题

1. 在 DSH 侧栏打开 **观测站 → 新建专题**。输入「跟踪 astral-sh/uv 的发布，每天一次」或「学习勾股定理的证明和例题」。也可以粘贴网页、RSS、Atom 或 GitHub 仓库地址。
2. 点 **生成计划（免费）**，在本机预览名称、信源、回看天数与频率。需要更多候选时，**DSH 联网找源（本次）** 会把问题发给 DSH 的检索服务，可能计费。核对勾选的信源，也可以逐行补充网址。
3. 从 **专题模型** 选择 DSH 已配置的服务商、模型和可用的推理强度，或跟随 DSH 默认值。修改已有专题时，直接点标题下方的模型名，再点 **保存选择**。保存本身不调用模型，不修改全局设置。指定模型失效时会报告原因，保留已有摘录。
4. 确认是否开启自动整理、每轮联网找源，再点 **创建并立即运行**。有可读正文后，跟踪专题按进展展示，学习专题优先给出条件、证明、例子。若搜索或整理未完成，先从原件摘录阅读，具体缺口见 **信源与任务**。

也能请 DSH 助手用 `observatory` 工具建题、调整频率、查阅公开证据或立即运行。聊天工具建题默认仅检查指定的公开信源。要启用自动整理、联网找源、常驻检查或平台授权，请在工作台里设置。对已启用自动整理的专题说「把这个专题立即运行一轮」会按现有配置运行，可能计费。

## 日常操作

| 想做什么 | 从哪里开始 |
| --- | --- |
| 看上次阅读以来的变化 | 首页筛选「未读」。从「最近变化」进入资料，查看修订前后和对应原件。单条或整批标为已读后，新到的版本仍会保留未读状态。 |
| 核对结论 | 点「看发布说明」「读原文」或时间码直接打开原件。点「证据」看匹配的摘录、前后文、署名、历史版本和可用的定位提示。不能唯一定位时可复制摘录查找。 |
| 只问选中的资料 | 在「资料」点「选入追问」。在「追问」选「证据检索」做本机匹配，或「用模型回答」发送筛选出的公开正文。仅有摘要和链接的条目留作线索。 |
| 立即查一次 | 首页或专题顶部点「立即运行」。只需要重新整理已有正文时点总览的「智能整理」。只补某个信源时从「信源与任务」单独重试。 |
| 调整和保存 | 「调整专题」可改目标、回看期、关键词、分组和专题整理指令。「布局与笔记」可移动或隐藏区块、保存笔记并撤销最近的配置更改。 |
| 补一段视频或文件 | 从「信源与任务」添加原件网址，选择补充资料。可导入 SRT、WebVTT、文字稿、带分集和起止时间的画面记录，或为 PDF 手动填写文件页序。 |
| 停止自动更新 | 暂停会停止正在运行的专题检查，仍可手动运行。只想收起来可归档。永久删除要先归档，再从「布局与笔记」输入专题名确认。 |

## 时间、费用与数据范围

- 默认在 **打开或重连 DSH** 时核对是否到期。到期只补一轮，各信源从自己的成功进度接着读。可选「DSH 在线期间也按频率运行」。间隔为 15 分钟到 365 天，也可选仅手动。宿主退出期间不会运行。手动完整检查会重新计算下次到期时间。
- 开启「每轮联网找源」时，模型拟定检索词，DSH 搜索一次，最多纳入 3 个公开候选。候选可固定为长期信源。开启自动整理后，首次有可用材料、新证据或存在待整理任务时再调用一次模型。**每轮最多两次模型调用、一次检索**，均可能计费。关闭这两项后仍可检查指定信源、比较版本和查阅原件。单源补查不触发模型。
- 模型接收专题问题、整理指令和有限的公开摘录，规划检索时只需要问题、指令与回看天数。专题使用独立指令，不沿用会话临时模型、工作区指令、预设、工具权限或聊天记录。请勿把秘密或私有资料写进问题和整理指令。关键词提醒按原文匹配，出现关键词不能证明条件已满足。
- 正文读取支持公开网页、RSS / Atom、GitHub Releases 和按提交固定的 GitHub Markdown 文档。部分站点只能保留链接及手动导入的材料。B 站、YouTube、知乎、微信公众号和 X 的可读范围依平台而定。当前不做自动登录、整片转写、画面识别或外部推送。导入字幕和手工摘录可在本机检索。定位受播放器、页面改版、浏览器和权限影响。
- 可在单个 GitHub 仓库信源中连接只读授权。凭据由 DSH 凭据服务管理。授权读到的内容和手工导入的正文留在本机，不交给模型或聊天工具。撤销会停止授权访问，本机历史保留到删除专题。真实私有仓库授权尚待实测。
- 默认桌面数据在 `%USERPROFILE%\.observatory\desktop\topics.sqlite`，其他配置文件使用各自的子目录。SQLite 文件包含明文摘录和笔记，请保护好本机账户。备份时先完全退出 DSH，再复制整个数据目录。卸载插件会保留本机数据。

## 开发与安装

验证环境为 Windows、DSH `0.3.0-rc.2` 和 Node.js `24.22.3`。使用 Node.js 24 或更新版本，在项目根目录运行以下命令。

```powershell
npm ci
npm run check
```

通过 DSH 的插件管理安装本地目录，选择含 `package.json` 和 `cordis.patch.yml` 的项目根目录。本地链接安装后请保留项目目录。开发时修改 `ui/` 后执行 `npm run build`，再通过插件管理重新加载观测站。`client.js` 由构建生成。`npm test` 使用隔离的临时数据库和模拟服务，无需模型或平台账号。新增或复用参考项目时，在 `PROJECT.md` 和下方致谢同步记录出处。`test/credits.test.js` 会检查两处 GitHub 仓库清单是否一致。

| 代码 | 用途 |
| --- | --- |
| `index.js`、`server/service.js`、`server/tool.js` | 注册宿主入口和聊天工具，校验工作台与聊天操作范围 |
| `server/runner.js`、`server/database.js` | 到期、补查、并发控制、崩溃恢复与 SQLite 持久化 |
| `server/sources.js`、`server/feeds.js`、`server/imports.js` | 抽取公开正文、读取发布记录与订阅、导入字幕和手工材料 |
| `server/evidence.js`、`server/links.js` | 版本、未读、转载关系、引用回查与原件定位 |
| `server/dsh-model.js`、`server/intelligence.js` | 模型目录和推理强度、搜索、整理、逐条校验引文与数字 |
| `ui/` | 首页、专题面板、证据抽屉、模型选择和信源编辑 |

## 致谢

感谢以下项目的作者和贡献者。[ClueArk](https://github.com/lqomg/ClueArk) 和 [dsh-follow](https://github.com/zaki-zeyi/dsh-follow) 启发了专题创建、历史回看和增量更新。[Hypothesis](https://github.com/hypothesis/client) 和 [BiliNote](https://github.com/JefferyHcool/BiliNote) 启发了从引文回到原文、从时间码回到原片的设计。观测站独立实现了这些功能，未复制下列参考项目的代码。详见[设计参考与本项目实现](./PROJECT.md#设计参考与本项目实现)。

### 依赖与演示来源

- 感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/5cbf6b8d614020bb10f4c1343b0f26c61a40767f) 维护者以 [MIT 许可](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/LICENSE) 公开实现。目标工程的设计参考了 [自动化任务模块](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L198-L265) 的双入口、对话预填和工作区选择方式。[DSH 集成](./PROJECT.md#dsh-集成) 列出源码位置和拟采用的改动。早期桌面版方案也参考过模型适配、会话存储和 Agent 循环。
- 感谢 [astral-sh/uv](https://github.com/astral-sh/uv) 维护者公开版本记录和变更日志，便于核对增量更新、重复链接和按提交定位的原文。学习专题测试还使用了[数学乐](https://www.shuxuele.com/pythagoras.html)、[David E. Joyce 的欧几里得《几何原本》](https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html)和 [Wolfram MathWorld](https://mathworld.wolfram.com/PythagoreanTheorem.html) 的公开页面。
- 服务端用 [htmlparser2](https://github.com/fb55/htmlparser2) 12.0.0（MIT）解析网页和订阅条目中的 HTML，用 [saxes](https://github.com/lddubeau/saxes) 6.0.0（ISC）读取 RSS 与 Atom。各包的传递依赖、版本、署名和许可原文链接见[依赖与许可](./PROJECT.md#依赖与许可)。
- [esbuild](https://github.com/evanw/esbuild) 0.28.2（MIT）构建工作台界面。[React](https://github.com/facebook/react)（MIT）由 DSH 提供，插件不打包 React。专题、原件版本和检查记录通过 [Node.js](https://github.com/nodejs/node) 内置的 [`node:sqlite`](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) 保存在本机。
- Ian Devlin 的 [MDN 字幕演示](https://iandevlin.github.io/mdn/video-player-with-captions/)可用于对照字幕时间和原片位置，源码见 [iandevlin/iandevlin.github.io](https://github.com/iandevlin/iandevlin.github.io)。演示中的《Sintel》片段由 Blender Foundation 制作。插件不附带演示视频、字幕或播放器代码。

### 工作台与长期追踪

- [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) · [lqomg/ClueArk](https://github.com/lqomg/ClueArk) · [zaki-zeyi/dsh-follow](https://github.com/zaki-zeyi/dsh-follow)
- [ZanebonoAlter/Syntopica](https://github.com/ZanebonoAlter/Syntopica) · [aicezam/trendsonar](https://github.com/aicezam/trendsonar) · [100yenadmin/boardstate](https://github.com/100yenadmin/boardstate)
- [acfranzen/glance](https://github.com/acfranzen/glance) · [homanp/infinite-monitor](https://github.com/homanp/infinite-monitor) · [tianyin231/AniSignal](https://github.com/tianyin231/AniSignal)
- [Arcadia822/skrya](https://github.com/Arcadia822/skrya) · [firecrawl/open-scouts](https://github.com/firecrawl/open-scouts) · [sansan0/TrendRadar](https://github.com/sansan0/TrendRadar)
- [LearningCircuit/local-deep-research](https://github.com/LearningCircuit/local-deep-research)

### 原文定位、阅读和资料导入

- [hypothesis/client](https://github.com/hypothesis/client) · [mozilla/pdf.js](https://github.com/mozilla/pdf.js) · [grobidOrg/grobid](https://github.com/grobidOrg/grobid)
- [zotero/translators](https://github.com/zotero/translators) · [mozilla/readability](https://github.com/mozilla/readability) · [adbar/trafilatura](https://github.com/adbar/trafilatura)
- [obsidianmd/obsidian-clipper](https://github.com/obsidianmd/obsidian-clipper) · [kscript/markdown-download](https://github.com/kscript/markdown-download) · [kurtmckee/feedparser](https://github.com/kurtmckee/feedparser)
- [DIYgod/RSSHub](https://github.com/DIYgod/RSSHub) · [DIYgod/RSSHub-Radar](https://github.com/DIYgod/RSSHub-Radar)

### 视频理解与片段回看

- [JefferyHcool/BiliNote](https://github.com/JefferyHcool/BiliNote) · [ilps2/dsh-video-understand](https://github.com/ilps2/dsh-video-understand) · [Yts1919/dsh-vision-complete](https://github.com/Yts1919/dsh-vision-complete)
- [Yinuo-524629/video-annotation](https://github.com/Yinuo-524629/video-annotation) · [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [m-bain/whisperX](https://github.com/m-bain/whisperX)
- [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) · [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) · [QwenLM/Qwen3-VL](https://github.com/QwenLM/Qwen3-VL)
- [showlab/UniVTG](https://github.com/showlab/UniVTG) · [MCG-NJU/VideoChat3](https://github.com/MCG-NJU/VideoChat3)

### 平台专用工具

- [c1overzz/dsh-bili-scroll](https://github.com/c1overzz/dsh-bili-scroll) · [VTB-LINK/bianka](https://github.com/VTB-LINK/bianka) · [dsh-plugin-lab/dsh-zhihu-search](https://github.com/dsh-plugin-lab/dsh-zhihu-search)
- [klarkxy/zhihu-search](https://github.com/klarkxy/zhihu-search) · [fengxxc/wechatmp2markdown](https://github.com/fengxxc/wechatmp2markdown) · [binarywang/WxJava](https://github.com/binarywang/WxJava)
- [wechatpy/wechatpy](https://github.com/wechatpy/wechatpy) · [xdevplatform/xdk-typescript](https://github.com/xdevplatform/xdk-typescript) · [xdevplatform/xdk](https://github.com/xdevplatform/xdk)

### 其他产品对照

- [ahsan7162/bb-plugin-dashboards](https://github.com/ahsan7162/bb-plugin-dashboards) · [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) · [calesthio/Crucix](https://github.com/calesthio/Crucix)
- [koala73/worldmonitor](https://github.com/koala73/worldmonitor) · [agentark-ai/AgentArk](https://github.com/agentark-ai/AgentArk) · [op7418/CodePilot](https://github.com/op7418/CodePilot)

### 历史案例与接入风险

感谢这些项目留下的文档与维护说明。它们帮助我们理解原件定位和外部服务变化带来的风险，仅作历史参考。

- [Nemo2011/bilibili-api](https://github.com/Nemo2011/bilibili-api) · [wechat-article/wechat-article-exporter](https://github.com/wechat-article/wechat-article-exporter) · [hypothesis/dom-anchor-text-quote](https://github.com/hypothesis/dom-anchor-text-quote)
