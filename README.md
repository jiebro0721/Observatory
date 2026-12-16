# 观测站 Observatory

**0.2.1 · DeepSeek Harness 目标工程插件**

把一个长期目标存成一份工程。比如准备一堂几何课，你可以在主区并排看资料卡与时间线，在对话右栏补笔记、核对原件。下次换一段对话，选中同一工程就能接着整理。

**先试一分钟**　从左栏打开「观测站」，点「查看示例」或「示例面板」。在「月相观察手记」里点一张图卡的日期，再从时间线点回另一晚。四条记录和插图仅供演示，试用不建工程、不访问外站，也不调用模型。「用此布局新建」会打开空白表单，确认后才建工程。

**从 0.2.0 升级**　沿用原工程、组件与模板。升级前请[备份数据](#数据与备份)。更新后若 DSH 提示需要重启，保存手头的编辑并完全退出、重开 DSH，使客户端和本机服务使用同一版本。

**从 0.1.0 升级**　先[备份数据](#数据与备份)。升级后在观测站首页点「旧专题」，原有资料和检查设置保留，不会自动迁移到工程。旧版代码保留在 Git 标签 `archive/v0.1.0`，旧文档见 [docs/archive/](./docs/archive/)。

## 安装

适配基线为 DSH `0.3.0-rc.2`，构建需要 Node.js 24 或更新版本。

1. 从 [项目仓库](https://github.com/jiebro0721/Observatory) 获取源码，在项目根目录运行 `npm ci && npm run check`。这会安装依赖、构建 `client.js`、检查语法并运行测试。
2. 检查通过后，在 DSH 的「插件 → 添加插件」中填入**已构建的项目根目录绝对路径**。目录里应有 `package.json`、`cordis.patch.yml` 和 `client.js`。核对包名 `@local/observatory`，点「安装」，完成后点「立即启用」。
3. 从左栏打开「观测站」。本地安装链接到该目录，请保留目录及依赖。已安装同名包或准备升级 DSH 时，先看[版本兼容与升级检查清单](./docs/COMPATIBILITY.md)。无需手动修改 DSH 配置。

## 第一个工程

| 想怎样开始 | 操作 | 何时调用 Agent |
| --- | --- | --- |
| 自己整理 | 首页点「手动创建」，填写「勾股定理图解」，选择默认面板、空白画布或自己的模板，点「创建工程」。 | 直接进入面板。手动录入、排版和保存模板都不调用模型。 |
| 在新对话里补充要求 | 首页输入「收集适合初一学生的勾股定理拼图证明，保留原文链接」，按回车或点「新对话中继续」。`Shift + Enter` 换行。 | 工程先保存，DSH 在共享的「观测站」工作区新开对话并预填草稿。你可以修改，发送后才开始。 |
| 沿用当前对话 | 在普通对话提交 `/observatory start 结合刚才的教案，收集三种拼图证明`。 | 新建工程，关联本对话并将首轮任务交给 Agent 排队。保留当前工作区，无需再发一遍。 |

### 在主区和右栏编辑同一块画布

首页「我的工程」可按名称、短编号和最近资料标题查找，按分组、置顶或未读筛选。进入工程再返回会保留筛选。若只剩归档工程，点示例下方的「查看已归档工程」。在尚未关联工程的对话里，点观测站图标，从右栏选择「在本对话使用」。需要更宽的画布时，点「展开到主区」。

1. 在默认面板的资料卡里点「手填第一条」，写下摘录或粘贴公开原件链接，点「保存资料」。补上发布日期后，就能按时间线回看。点「原件」打开来源，点「更多操作 → 资料详情」查看正文和已有修订。
2. 点星标收藏资料。工程顶部的关键词搜索可叠加「未读」或「已收藏」。用「跳到组件」在较长的面板中切换位置。选择一条资料后，图卡、时间线和对照表会同步标记它。
3. 点「编辑面板」，点按或拖入「笔记」写下课堂提问，用「保存笔记」或 `Ctrl / ⌘ + Enter` 保存，再锁定位置。需要比较作者和日期时，插入「对照表」。双栏布局在窄右栏会自动排成单列，展开仍保留双栏。
4. 想请 Agent 接手，点「交给 Agent」。只想追问某条资料时，先选中它，再点底部「带入对话」。在对话中核对草稿，补上问题后发送。

### 把面板留给下次使用

从「组件与模板」新建组件，选择字段、顺序、每页条数和间距。已插入的组件保留当时的版本。在「编辑面板 → 面板模板」中把当前布局存成「数学备课」，下次手动创建时即可选用。**模板只带布局和组件快照**，不复制资料、笔记正文、锁定状态或工程授权。

已有工程也能点「应用模板」，先预览哪些组件会新增、移出或保留。「追加到末尾」会把新组件放到现有面板末尾。「替换未锁定区域」会保留锁定位置和有正文的手写笔记。若锁定位置无法保留或总数超过 32，会在确认前显示原因。应用后可用「撤销排版」回退，资料仍保留。

首页目标和笔记草稿暂存在当前窗口。不同工程、对话右栏和主区的笔记草稿分开保存。离开窗口前请保存重要笔记，草稿不进工程备份。其他窗口改过同一份内容时，先对照新版，再合并保存。

### 换一段对话继续

每段普通对话最多关联一个当前工程，多段对话可以共用同一工程。关联不会复制其他对话的聊天记录。示例中的 `A1B2C3` 请换成首页显示的六位短编号。

| 对话中输入 | 结果 |
| --- | --- |
| `/observatory` 或 `/observatory list 拼图` | 选择工程或按关键词查找。重名时用短编号区分。 |
| `/observatory use A1B2C3` | 在本对话使用已有工程，打开右栏。接着可以说「只用已有资料，加一张对照表，保留课堂笔记的位置」。 |
| `/observatory preview A1B2C3` | 只读预览，保持本对话原来的关联。 |
| `/observatory panel` 或 `/observatory status` | 重新打开面板或核对当前工程与最近一轮状态。 |
| `/observatory run 只补两条新的拼图证明` | 在当前工程排队执行一轮。省略本轮要求时使用已保存的目标和上限。 |
| `/observatory detach` | 解除本对话的关联。已提交的轮次仍指向原工程，关闭右栏也不会取消任务。 |

## 让 Agent 跟进

- **限制收录数量**　在工程设置中点「添加渠道」，例如把知乎的「每轮新增上限」设为 5。每个渠道可设 1–1000 条，未设置的渠道不限量。重复命中、修订和手填资料不占名额。上限只约束新增记录，无法限制检索次数或费用。每轮都要遵守的偏好可写入「长期要求」。
- **控制排版**　在「允许 Agent 使用」中勾选当前工程可用的组件。已锁定或未授权的组件保留位置。手动编辑过的资料不会被后续自动收录覆盖。
- **定期更新**　在「自动跟进」中按天或按周选择时间和时区，点「创建计划」。DSH 自动化使用专用对话，可暂停、恢复或移除计划。归档工程前先移除计划。
- **核对结果**　「已排队」或「已投递」只说明任务已提交。点工程标题下的运行状态，核对新增和更新数量，避免重复提交。「停止收录」只关闭本轮写入，需要中止 Agent 时请回到对应对话停止运行。

## 使用限制

- 工程由 DSH Agent 通过 `observatory_project` 工具读写。模型、联网检索和定时执行取决于宿主的服务、预设与权限，可能计费。关联对话中的 Agent 可以读取工程资料，包括手填条目。请勿录入密钥或不宜交给模型的内容。
- 自动收录需要公开原件网址。能打开链接不代表已读到全文。图片按需从外站加载，链接或图片可能失效。请回到原件核对摘要和日期。
- [PROJECT.md](./PROJECT.md) 包含后续设计。工程目前不提供本地附件归档、整片视频转写、自定义代码组件或旧专题自动迁移。旧专题继续使用原有的 `observatory` 工具和检查设置。若另建了同目标的工程计划，记得核对旧专题是否还需要定期运行。

## 数据与备份

数据按 DSH profile 分开保存。Windows 路径为 `%USERPROFILE%\.observatory\<profile>`，桌面默认使用 `desktop`。笔记和摘录以明文保存，请妥善保管备份。

- **日常备份**　在首页点「数据与备份 → 创建本地备份」。`backups/` 下会生成 `catalog.sqlite` 的快照，包含工程、资料、个人库和对话关联。旧专题另存于 `topics.sqlite`。
- **带走个人库**　在「数据与备份」勾选组件或模板，点「导出 JSON」。文件只含名称、样式、布局和组件定义，分享前请核对名称。「选择文件导入」会先列出新增、跳过和改名的项目，确认后才写入，已有条目保留。文件使用 UTF-8，按两空格缩进计算不超过 1 MiB，组件和模板各不超过 200 个。
- **升级前备份**　完全退出 DSH，再把整个 profile 数据目录复制到另一处。对话正文、自动化任务和凭据由 DSH 管理，不包含在工程库快照里。详见[版本兼容与升级检查清单](./docs/COMPATIBILITY.md)。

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
