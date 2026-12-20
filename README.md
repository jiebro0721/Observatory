<h1 align="center"><img src="./icon.svg" width="38" alt=""> 观测站 · Observatory</h1>

<p align="center">
  <a href="#安装">安装</a> · <a href="./docs/QUICKSTART.md">快速上手</a> · <a href="./docs/GUIDE.md#全局信源与工程信源">信源设置</a> · <a href="#ob-命令速查">/ob 命令</a> · <a href="./docs/README.md">文档索引</a> · <a href="./CHANGELOG.md">更新记录</a>
</p>

**观测站是 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的本地资料画板插件。** 围绕一个问题建工程，把原文、摘录和笔记留在一起。在对话右栏核对出处，展开到主区排版；下次有新消息，回到同一个工程继续跟进。

![观测站 0.5.0 实机：DeepSeek 全公开动向，60 条原件按四年展开的年度研究地图](./docs/assets/watch-after.png)

**60 条原件，2023–2026 四个年份，全部由一次 `/ob` 新对话实际搜集、整理和排版。** 实测版本 **0.5.0**。2026-12-20，在 Windows 桌面 DSH `0.3.0-rc.4` 中新建普通对话，选 **DeepSeek 账号下的 DeepSeek-V4.1-Flash（1214，Max 推理等级）**，按真实用户流程依次发送 `/ob on`、`/ob new`、三次 `/ob search`、`/ob organize 全部资料` 和两次 `/ob layout`。

四轮收录共 **53 次搜索查询、107 次原文访问**，得到 60 条不同原件，**手工录入 0 条**。其中 2023 年 2 条、2024 年 14 条、2025 年 27 条、2026 年 17 条；来源包括 DeepSeek 官方 API 文档 20 条、官方 GitHub 23 条、arXiv 15 条和官方 HuggingFace 模型卡 2 条。随后模型为全部 60 条写入中文资料说明，再按四年概览、版本主线、研究工程卡和证据索引重排画板。

> 这是网页内容与模型输出随时间变化的真实案例，不是预先做好的静态原型，也不声称穷尽 DeepSeek 的全部公开信息。本轮的原始资料、提示要求、每次收录数和未测范围见[快速上手](./docs/QUICKSTART.md)与[实机记录](./docs/TESTING.md#实机验收记录)。

## 同一批资料，排版前后

**之前：默认面板。** 资料卡、资料概览、时间线都读取全部 60 条。整理后的正文和资料说明堆在一张不断滚动的卡片里，右栏的小概览只能重复显示总量。这不是“信息不足”，而是缺少层次。

<p align="center"><img src="./docs/assets/watch-before.png" width="834" alt="排版前实机：默认资料卡、概览、时间线挤在右栏，60 条资料和说明堆叠"></p>

调用 `/ob layout` 后，模型在实际工程里新增并绑定了年度概览、精选时间线、研究工程卡和对照表，隐藏了旧三件套，但没有删除任何资料。第一次排完后发现四张年度卡太窄、两边空得多，又实际调用 `/ob layout` 精修：四卡从 210 加宽到 **308×176**，两列拉宽到 **624** 和 **632**，留 16–24 的间距并底部对齐。

**之后：年度研究地图。** 顶部四张卡片一眼显示 2 / 14 / 27 / 17 = 60；左侧从 Coder 到 V4.1-Flash-1214 串起 14 个版本与产品节点；右侧从研究与工程角度给 12 条代表记录，下方 8 条证据索引把论文与系统放在一起。

<p align="center"><img src="./docs/assets/watch-after-detail.png" width="1030" alt="/ob layout 后实机：四张年度概览、14 条版本主线、研究工程卡和证据索引，全用真实原件绑定"></p>

向下平移同一块画板，还能看到时间线尾部、工程卡和证据表：

<p align="center"><img src="./docs/assets/watch-after-bottom.png" width="1030" alt="同一画板下半部：版本主线后段、DeepEP 工程卡与论文和系统对照表"></p>

## 信什么，由官网文档说话

官方资料已经足够覆盖主线，因此这次没有把微信作为必需来源，也没有启用公众号核验入口。工程里选择了 **DeepSeek 研究与动态、DeepSeek API 文档、DeepSeek Harness、DeepSeek 开源项目、arXiv** 五项；`github.com/deepseek-ai`、`api-docs.deepseek.com`、arXiv 与 HuggingFace 的读者读到的都是可点开的原件。

<p align="center"><img src="./docs/assets/watch-sources.png" width="370" alt="本工程的五项信源：官方文档、官方开源仓库和 arXiv。公众号未启用。默认优先参考不限制联网访问。"></p>

**默认模式下，选定信源只是参考，不限制 `web_search` 或 `web_fetch`。** 工程内没有设置联网防火墙；切到「只收指定信源」也只限制 AI 自动收录的原件网址，仍可检索、访问候选并手工录入。需要公众号时再用它是核验入口，不是文章目录。

[查看工程运行记录](./docs/assets/watch-runs.png)：从 `/ob` 搜集、写 60 条说明到两次排版，完整任务、查询量、原文访问与新增数量都在里面，可随工程复查。

## 还能做什么

| 功能 | 用法 |
| --- | --- |
| [资料库](./docs/GUIDE.md#整理和恢复资料) | 保存文本、链接、图片、文档、表格和 JSON，按来源、日期或标签筛选，按自定义字段排序，回看版本历史。 |
| [自由画板](./docs/GUIDE.md#在画板和右栏工作) | 同一条资料可进入资料卡、概览、时间线、对照表或路径图。`/ob layout` 可按主题重排、调尺寸与绑定。 |
| [真实搜集与整理](./docs/GUIDE.md#八种工程任务) | `/ob new`、`search`、`update` 联网并去重收录；`organize` 写包含具体事实的中文资料说明。 |
| [可核对引用](./docs/GUIDE.md#发送只读的精确引用) | 选一句话、几个字段或整条资料带入草稿，发送前看清范围。 |
| [两级信源](./docs/GUIDE.md#全局信源与工程信源) | 全局设默认、工程可继承或独立调整。填一个公开网址就能添加，例如 `https://oi-wiki.org/`。 |
| [持续跟进](./docs/GUIDE.md#自动跟进) | 手动更新，或按单次、每天、每周设置跟进；可限制查询、原文访问、时长和每渠道新增数。 |
| [个人库](./docs/GUIDE.md#复用组件和面板预设) | 自己设计资料卡、对照表与交互组件，保存常用布局供其他工程复用。 |

## 安装

> **升级前先[备份工程库](./docs/COMPATIBILITY.md#数据与备份)。** 加载插件时会为 v1 库保留快照并升级到 v2。仅支持 v1 的旧版不能直接打开新库，旧工程的多画板和右栏独立布局不保证完整保留。

打开 [DeepSeek Harness](https://www.deepseek.com/zh/harness/)，进入 **插件 → 添加插件 → 包名或地址**，直接粘贴下面一行安装 `main` 滚动版，无需编译：

```text
github:jiebro0721/Observatory#main
```

`main` 会随提交变化。也可以改用以下方式，任选一种即可：

- **本地安装**：[下载 main 的 ZIP](https://github.com/jiebro0721/Observatory/archive/refs/heads/main.zip)，完整解压。在同一输入框填入同时包含 `package.json`、`client.js` 和 `cordis.patch.yml` 的文件夹绝对路径，不要填压缩包路径。安装后保留该目录。
- **固定提交**：从 [main 提交记录](https://github.com/jiebro0721/Observatory/commits/main/)复制完整提交号，用它替换安装地址中 `#` 后面的 `main`，不需要标签。
- **已发布标签**：到[版本列表](https://github.com/jiebro0721/Observatory/tags)选取已有的标签，替换 `#` 后面的 `main`，或在列表里下载对应的 ZIP。0.5.0 使用上面的滚动版或固定提交安装，无需等待标签。

核对第三方插件来源后点「安装」，按提示启用或重启。从左栏打开 **观测站**，看到工程目标输入框就可以开始。`@local/observatory` 是插件包名，不是 npm 安装地址。[兼容性与排错](./docs/COMPATIBILITY.md)

## 从新普通对话跑出这张板

本次实际流程是 `/ob on` → `/ob new` → 三次 `/ob search` → `/ob organize` → 两次 `/ob layout`。开始前只新建了普通对话，确认选择 DeepSeek 账号下的 Flash；没有先导入一个手工工程再补截图。**开启只是一条对话权限，不是工程授权；应用 `/ob` 命令也必须单独发送。**

想要复现同样的主线，可从下面这种要求开始；年份、重点和条数限制都放在任务要求里：

```text
/ob on 我想做一份 DeepSeek 全公开动向的长期观察档案，覆盖 2023 年至今的模型、研究、产品与开源工程，优先官方文档、官方仓库和作者论文。
```

等开启说明送达后，再单独发送 `/ob new DeepSeek 全公开动向` 和你这一轮的搜集范围；新工程出现后，后续增量用 `/ob search`。本次四轮分别是 2023–2024 奠基、2025 模型与产品、2026 年发展、开源基础设施，每轮先实际查原件再分批收录。完整步骤、可复制的示例和实测统计在[《从零跑出 DeepSeek 全公开动向》](./docs/QUICKSTART.md)。

> `/ob on` 的回复、任务菜单预览或工作区打开都不会替代新工程创建和后续任务。执行 `/ob` 与发送引用可能调用模型并产生费用，按实际账号与服务商计费；测试时请使用独立的演示工程。

## /ob 命令速查

在**普通对话行首**输入 `/ob`，先别按空格。选择候选只补全草稿，也可以手动输入完整命令。`[ ]` 表示可省略，输入时不用写括号。开关、工程管理和续搜命令请单独发送。

| 命令 | 参数 | 作用 |
| --- | --- | --- |
| `/ob on` | `[需求]` | 开启当前对话，列出命令。有需求时推荐命令，不执行任务。 |
| `/ob off` | — | 关闭当前对话的观测站，撤销执行中和排队中的任务权限。 |
| `/ob new` | `目标` | **另建工程并切换关联**，按目标初搜、写说明、安排画板。 |
| `/ob list` | `[关键词]` | 列出或查找工程。 |
| `/ob preview` | `名称或编号` | 只读预览，不改变当前关联。 |
| `/ob use` | `名称或编号` | 将当前对话关联到已有工程。重名时用六位编号。 |
| `/ob panel` | — | 在对话右栏打开当前工程。 |
| `/ob status` | — | 查看关联工程、对话开关和最近一轮任务状态。 |
| `/ob detach` | — | 解除关联，保留工程和资料。 |
| `/ob search` | `[要求]` | 搜集、去重、收录原件，不写资料说明，不改排版。 |
| `/ob review` | `[问题]` | 只读已有资料，回答问题或做摘要。 |
| `/ob compare` | `[比较要求]` | 只读比较已有资料，指出差异、证据和缺项。 |
| `/ob organize` | `范围` | 给指定资料写说明，保留原文和排版。也可在菜单里选定资料。 |
| `/ob layout` | `[排版要求]` | 调整获准且未锁定的组件。写明「只排版」可保留现有组件和绑定。 |
| `/ob component` | `[设计要求]` | 设计组件。试用并保存到个人库需要工程许可，默认关闭。 |
| `/ob update` | `[跟进要求]` | 核对变化，增量更新资料、说明和画板。 |
| `/ob extend` | `[查询数 原文数 分钟数]` | 在原对话追加搜索预算并续搜。省略数字追加原档一整份。 |

对话关联工程后，仍要**单独提交任务**才会授权。菜单里的「启动工程」在当前工程内初搜，不会像 `/ob new` 一样另建工程。[分步执行与授权](./docs/GUIDE.md#分步提交与授权) · [续搜条件](./docs/GUIDE.md#搜索预算与续搜)

## 文档导航

| 我想了解 | 从这里开始 |
| --- | --- |
| 第一次使用 | [快速上手：DeepSeek 全公开动向](./docs/QUICKSTART.md) · [兼容性与排错](./docs/COMPATIBILITY.md) |
| 查某项操作 | [完整文档索引](./docs/README.md) · [使用手册](./docs/GUIDE.md) · [快捷键](./docs/GUIDE.md#快捷键速查) |
| 让 AI 协助 | [八种工程任务](./docs/GUIDE.md#八种工程任务) · [只整理指定资料](./docs/GUIDE.md#只整理指定资料) · [自动跟进](./docs/GUIDE.md#自动跟进) |
| 升级和参与开发 | [备份与回退](./docs/COMPATIBILITY.md#数据与备份) · [更新记录](./CHANGELOG.md) · [验收清单](./docs/TESTING.md) · [参与开发](./CONTRIBUTING.md) |

## 数据、隐私与费用

- **本地保存**：工程、附件和备份按 DSH 配置分开存放，未加密。打开外链或加载远程图片会访问外站。
- **发给模型前**：确认引用范围和服务商。发出的只读副本随对话保留，删除原资料不能撤回。工程任务可读取获准的资料；允许搜集的任务还会读取生效信源。请勿在网址或说明里填密钥。「只收指定信源」限制自动收录，不限制联网访问。
- **定时任务单独管理**：搜索预算不限制模型账单。`/ob off` 不会取消自动跟进，停用插件前请到 DSH「自动化」核对计划。

## 反馈

[报告故障](https://github.com/jiebro0721/Observatory/issues/new?template=bug.yml) · [反馈体验](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml) · [实测范围](./docs/TESTING.md#实机验收记录)。`main` 是开发分支，反馈请注明版本或提交号。公开截图请遮住工程编号、对话、账号和本机路径。

## 许可

观测站采用 [MIT 许可](./LICENSE)。第三方项目和素材的来源及许可见[参考与声明](./docs/REFERENCES.md)。

## 致谢

首页的实机演示和分层文档导航参考了 [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI)。首页工程来自模型实际搜集的 GitHub、DeepSeek API 文档、arXiv 和 HuggingFace 公开原件，资料说明与布局为模型生成；来源与引用边界见[演示工程说明](./docs/REFERENCES.md#演示工程与文档)。

感谢以下项目的作者和贡献者。[ClueArk](https://github.com/lqomg/ClueArk) 和 [dsh-follow](https://github.com/zaki-zeyi/dsh-follow) 启发了目标跟进、历史回看和增量更新。[Hypothesis](https://github.com/hypothesis/client) 和 [BiliNote](https://github.com/JefferyHcool/BiliNote) 启发了从引文回到原文、从时间码回到原片的设计。观测站未复制下列参考项目的代码。详见[设计参考与本项目实现](./docs/REFERENCES.md#设计参考与本项目实现)。

<details>
<summary>依赖、演示来源与完整参考列表</summary>

### 依赖与演示来源

- 感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/5cbf6b8d614020bb10f4c1343b0f26c61a40767f) 维护者以 [MIT 许可](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/LICENSE) 公开实现。目标工程的设计参考了 [自动化任务模块](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L198-L265) 的双入口、对话预填和工作区选择方式。相关资料见 [DSH 宿主能力](./docs/REFERENCES.md#dsh-宿主能力)。早期桌面版方案也参考过模型适配、会话存储和 Agent 循环。
- 首页实测把以下 DeepSeek 官方公开项目作为原件入口，仅链接和引用其公开说明，不复制仓库代码进插件：[DeepSeek-Coder](https://github.com/deepseek-ai/DeepSeek-Coder)、[DeepSeek-LLM](https://github.com/deepseek-ai/DeepSeek-LLM)、[DeepSeek-V2](https://github.com/deepseek-ai/DeepSeek-V2)、[Janus](https://github.com/deepseek-ai/Janus)、[DeepEP](https://github.com/deepseek-ai/DeepEP)、[FlashMLA](https://github.com/deepseek-ai/FlashMLA)。其作品与代码权利属于原发布者；这里是实机工程的数据出处，不是插件运行依赖。
- 感谢 [astral-sh/uv](https://github.com/astral-sh/uv) 维护者公开版本记录和变更日志，便于核对增量更新、重复链接和按提交定位的原文。
- [esbuild](https://github.com/evanw/esbuild) 0.28.2（MIT）构建工作台界面。[React](https://github.com/facebook/react)（MIT）由 DSH 提供，插件不打包 React。工程、资料和个人库通过 [Node.js](https://github.com/nodejs/node) 内置的 [`node:sqlite`](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) 保存在本机。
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

</details>
