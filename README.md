<p align="center">
  <a href="#安装">安装</a> · <a href="./docs/QUICKSTART.md">快速上手</a> · <a href="#ob-命令速查">命令速查</a> · <a href="./docs/README.md">文档索引</a> · <a href="./CHANGELOG.md">更新记录</a>
</p>

<h1 align="center"><img src="./docs/assets/observatory.svg" width="100%" alt="观测站 · Observatory — 在对话旁整理资料，沿着时间线追踪变化。"></h1>

**观测站是 [DeepSeek Harness（DSH）](https://www.deepseek.com/zh/harness/) 的本地资料画板插件。** 把一个长期关注的问题建成工程，相关的网页、文档、摘录和笔记就有了共同的去处。看资料时，在对话右栏选一句原文提问；需要比较时，把画板展开到主区。下次有了新消息，回到原工程就能接着查。

## 安装

在 DSH 打开 **插件 → 添加插件**，把下面一行粘贴到「包名或地址」输入框，安装 **0.5.0** 正式版。核对来源后安装并启用，按提示决定是否重启。已附构建好的客户端，无需自行编译。

```text
github:jiebro0721/Observatory#v0.5.0
```

**从旧版升级前，请先[备份工程库](./docs/COMPATIBILITY.md#数据与备份)**：首次加载会把 v1 库升级为 v2，仅支持 v1 的旧版无法直接打开新库。

<details>
<summary>从本地目录、开发分支或固定提交安装</summary>

- **本地目录**：[下载 v0.5.0 ZIP](https://github.com/jiebro0721/Observatory/archive/refs/tags/v0.5.0.zip) 并完整解压。在相同输入框填入包含 `package.json`、`cordis.patch.yml`、`index.js` 和 `client.js` 的文件夹绝对路径。安装后保留该目录。不要填 ZIP 路径或包名 `@local/observatory`。
- **开发分支**：`github:jiebro0721/Observatory#main` 或 [main ZIP](https://github.com/jiebro0721/Observatory/archive/refs/heads/main.zip) 随提交变化，可能与正式版不同。
- **其他版本**：从[提交记录](https://github.com/jiebro0721/Observatory/commits/main/)复制完整提交号，或从[版本标签](https://github.com/jiebro0721/Observatory/tags)选择已有标签，替换上方 `#` 后面的 `v0.5.0`。
- **检查环境**：查看[兼容范围、升级与排错](./docs/COMPATIBILITY.md)。只想试用时，无需安装构建工具或单独启动数据库。

</details>

## 第一次使用

- **手头已有资料**：从左栏打开「观测站」，输入工程目标，点「创建并编辑」。在空资料卡里点「添加资料」，填入标题、原件链接和摘记，保存后就能在画板上阅读。全程不调用模型。
- **想让 Agent 帮忙找**：在 DSH 普通对话里先发送 `/ob on`。等命令说明出现，再单独发送 `/ob new` 加上你的目标。如果工程已经建好，用 `/ob use` 加工程名或六位编号，再提交任务。

[从第一条资料开始](./docs/QUICKSTART.md#手动保存第一条资料) · [从对话开始搜集](./docs/QUICKSTART.md#让-agent-搜集资料) · [使用已有工程](./docs/GUIDE.md#使用已有工程)

## 一张画板，几种读法

同一条资料可以同时出现在时间线、资料卡和对照表里。要找某次发布，沿时间线看日期；要弄清这次改了什么，读卡片上的资料说明，再点「查看原件」核对。修改一条摘记，各处展示都会跟着更新。

<p align="center">
  <img src="./docs/assets/watch-board.png" width="940" alt="DeepSeek 全公开动向画板：顶部是 2023 至 2026 年概览，左侧为版本与产品时间线，右侧为研究与开源工具资料卡、论文与系统证据索引。">
</p>

<p align="center"><sub>实机画板「DeepSeek 全公开动向」 · 60 条公开资料 · <a href="./docs/QUICKSTART.md#同一批资料排版前后">查看排版前后</a> · <a href="./docs/TESTING.md#实机验收记录">查看运行记录</a></sub></p>

### 只把需要的原文带进对话

在正文里划选一句话，或勾选几条资料的日期和链接，点「带入对话」。引用先进入草稿，核对后再写问题并发送。**普通引用不需要 `/ob on`**，也不会授权 Agent 读取整个工程。[引用范围与有效期](./docs/GUIDE.md#发送只读的精确引用)

### 分开整理内容和调整版面

想知道每篇在说什么，用 `/ob organize` 给选定资料写说明，原文和布局保持不变。只想把卡片对齐，用 `/ob layout 只排版，把现有卡片对齐`。也可以手动拖动、编组和锁定组件，或把常用布局存成模板。[整理指定资料](./docs/GUIDE.md#只整理指定资料) · [限制排版范围](./docs/GUIDE.md#限制画板排版) · [复用模板](./docs/GUIDE.md#保存与应用模板)

### 跟进一个主题，保留每次变化

先在工程里选常用网站。默认「优先参考」**不限制搜索、网页访问或收录其他来源**；「只收指定信源」只限制 AI 自动收录的原件网址。要补资料用 `/ob search`，要核对新旧变化用 `/ob update`。也可以设定单次、每天或每周跟进，在运行记录里查新增、更新和跳过的条目。[信源设置](./docs/GUIDE.md#全局信源与工程信源) · [搜索预算](./docs/GUIDE.md#搜索预算与续搜) · [自动跟进](./docs/GUIDE.md#自动跟进)

## /ob 命令速查

在**普通对话行首**输入 `/ob` 查看候选。选择候选只补全草稿，发送才会执行。方括号表示可选参数，不用输入括号。开启、关联和提交任务是三个不同操作。

| 命令 | 参数 | 用途 |
| --- | --- | --- |
| `/ob on` | `[需求]` | 开启当前对话并列出命令；有需求时给出建议，不建工程、不检索。 |
| `/ob new` | `目标` | 新建并关联工程，按目标初搜、写说明、安排画板。 |
| `/ob search` | `[要求]` | 补充并去重收录资料，不写说明、不改排版。 |
| `/ob review` | `[问题]` | 只读已有资料，回答问题或总结。 |
| `/ob compare` | `[比较要求]` | 只读比较，列出差异、依据和缺项。 |
| `/ob organize` | `范围` | 为指定资料写说明，也可从菜单选定范围。 |
| `/ob layout` | `[排版要求]` | 调整获准且未锁定的组件，按需重组它们展示的资料。 |
| `/ob component` | `[设计要求]` | 设计组件。试用并存入个人库需工程许可，默认关闭。 |
| `/ob update` | `[跟进要求]` | 核对变化，增量更新资料、说明和画板。 |

<details>
<summary>工程切换、状态、续搜和关闭（另外 8 条）</summary>

| 命令 | 参数 | 用途 |
| --- | --- | --- |
| `/ob list` | `[关键词]` | 列出或查找工程。 |
| `/ob preview` | `名称或编号` | 只读预览，不切换当前工程。 |
| `/ob use` | `名称或编号` | 将当前对话关联到已有工程。重名时用六位编号。 |
| `/ob panel` | — | 在对话右栏打开当前工程。 |
| `/ob status` | — | 在已开启的对话中核对关联工程和最近的任务状态。 |
| `/ob detach` | — | 解除关联，保留工程和资料。 |
| `/ob extend` | `[查询数 原文数 分钟数]` | 在原对话追加预算并续搜，省略参数追加原档一整份。 |
| `/ob off` | — | 关闭当前对话的观测站，撤销执行中和排队中的任务权限。 |

</details>

开关、工程管理和续搜命令请单独发送。已有工程需要初搜时，在任务菜单选「启动工程」；再次发送 `/ob new` 会另建工程。[分步提交与授权](./docs/GUIDE.md#分步提交与授权)

## 文档导航

| 你想做什么 | 从这里开始 |
| --- | --- |
| 开始使用 | [快速上手](./docs/QUICKSTART.md) · [五分钟本地试用](./docs/TESTING.md#先试这五步) · [常见问题](./docs/COMPATIBILITY.md#常见问题) |
| 查找具体操作 | [文档索引](./docs/README.md) · [使用手册](./docs/GUIDE.md) · [快捷键](./docs/GUIDE.md#快捷键速查) · [文件格式](./docs/GUIDE.md#文件和数据限制) |
| 维护工程 | [版本与回收站](./docs/GUIDE.md#版本历史与回收站) · [备份与回退](./docs/COMPATIBILITY.md#数据与备份) · [更新记录](./CHANGELOG.md) |
| 验证与开发 | [实机验收](./docs/TESTING.md#实机验收记录) · [贡献指南](./CONTRIBUTING.md) · [参考与声明](./docs/REFERENCES.md) |

## 数据、隐私与费用

- 工程和备份按 DSH 配置在本机明文保存。打开外链或加载远程图片会访问外站。
- 发送引用或提交任务可能把相关资料交给模型服务商并产生费用。已发送的只读副本随对话保留，删除原资料无法撤回。搜索预算不是账单上限。
- `/ob off` 不会取消自动跟进。停用插件前，请到 DSH「自动化」核对计划。

## 反馈

[报告故障](https://github.com/jiebro0721/Observatory/issues/new?template=bug.yml) · [反馈体验](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml) · [查看已有问题](https://github.com/jiebro0721/Observatory/issues)。请注明 DSH 版本和插件提交号，公开截图前遮住账号、工程编号、对话和本机路径。

## 致谢

感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 提供插件运行环境。[dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI/blob/main/README_ZH.md) 启发了首页和文档导航的编排；[ClueArk](https://github.com/lqomg/ClueArk) 和 [dsh-follow](https://github.com/zaki-zeyi/dsh-follow) 启发了长期跟进的设计；[Hypothesis](https://github.com/hypothesis/client) 和 [BiliNote](https://github.com/JefferyHcool/BiliNote) 展示了怎样从摘录回到原文或原片。

<details>
<summary>运行依赖、示例来源与完整参考项目</summary>

- **运行与构建**：[DSH 插件与工作区](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L198-L265) · [React](https://github.com/facebook/react) · [Node.js](https://github.com/nodejs/node) · [esbuild](https://github.com/evanw/esbuild)。[依赖与许可](./docs/REFERENCES.md#依赖与许可)
- **资料与定位示例**：[DeepSeek-Coder](https://github.com/deepseek-ai/DeepSeek-Coder) · [DeepSeek-LLM](https://github.com/deepseek-ai/DeepSeek-LLM) · [DeepSeek-V2](https://github.com/deepseek-ai/DeepSeek-V2) · [Janus](https://github.com/deepseek-ai/Janus) · [DeepEP](https://github.com/deepseek-ai/DeepEP) · [FlashMLA](https://github.com/deepseek-ai/FlashMLA) · [uv](https://github.com/astral-sh/uv) · [Ian Devlin 的 MDN 字幕示例](https://github.com/iandevlin/iandevlin.github.io)。[演示工程的原件与引用范围](./docs/REFERENCES.md#演示工程与文档)
- **工作台与长期跟进**：[Syntopica](https://github.com/ZanebonoAlter/Syntopica) · [trendsonar](https://github.com/aicezam/trendsonar) · [boardstate](https://github.com/100yenadmin/boardstate) · [glance](https://github.com/acfranzen/glance) · [infinite-monitor](https://github.com/homanp/infinite-monitor) · [AniSignal](https://github.com/tianyin231/AniSignal) · [skrya](https://github.com/Arcadia822/skrya) · [open-scouts](https://github.com/firecrawl/open-scouts) · [TrendRadar](https://github.com/sansan0/TrendRadar) · [local-deep-research](https://github.com/LearningCircuit/local-deep-research)
- **阅读与导入**：[PDF.js](https://github.com/mozilla/pdf.js) · [GROBID](https://github.com/grobidOrg/grobid) · [Zotero Translators](https://github.com/zotero/translators) · [Readability](https://github.com/mozilla/readability) · [trafilatura](https://github.com/adbar/trafilatura) · [Obsidian Web Clipper](https://github.com/obsidianmd/obsidian-clipper) · [markdown-download](https://github.com/kscript/markdown-download) · [feedparser](https://github.com/kurtmckee/feedparser) · [RSSHub](https://github.com/DIYgod/RSSHub) · [RSSHub Radar](https://github.com/DIYgod/RSSHub-Radar)
- **视频与片段回看**：[dsh-video-understand](https://github.com/ilps2/dsh-video-understand) · [dsh-vision-complete](https://github.com/Yts1919/dsh-vision-complete) · [video-annotation](https://github.com/Yinuo-524629/video-annotation) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [WhisperX](https://github.com/m-bain/whisperX) · [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) · [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) · [Qwen3-VL](https://github.com/QwenLM/Qwen3-VL) · [UniVTG](https://github.com/showlab/UniVTG) · [VideoChat3](https://github.com/MCG-NJU/VideoChat3)
- **平台工具**：[dsh-bili-scroll](https://github.com/c1overzz/dsh-bili-scroll) · [bianka](https://github.com/VTB-LINK/bianka) · [dsh-zhihu-search](https://github.com/dsh-plugin-lab/dsh-zhihu-search) · [zhihu-search](https://github.com/klarkxy/zhihu-search) · [wechatmp2markdown](https://github.com/fengxxc/wechatmp2markdown) · [WxJava](https://github.com/binarywang/WxJava) · [wechatpy](https://github.com/wechatpy/wechatpy) · [xdk-typescript](https://github.com/xdevplatform/xdk-typescript) · [xdk](https://github.com/xdevplatform/xdk)
- **其他产品对照**：[bb-plugin-dashboards](https://github.com/ahsan7162/bb-plugin-dashboards) · [last30days-skill](https://github.com/mvanhorn/last30days-skill) · [Crucix](https://github.com/calesthio/Crucix) · [worldmonitor](https://github.com/koala73/worldmonitor) · [AgentArk](https://github.com/agentark-ai/AgentArk) · [CodePilot](https://github.com/op7418/CodePilot)
- **历史案例**：[bilibili-api](https://github.com/Nemo2011/bilibili-api) · [wechat-article-exporter](https://github.com/wechat-article/wechat-article-exporter) · [dom-anchor-text-quote](https://github.com/hypothesis/dom-anchor-text-quote)

除运行与构建依赖外，上述项目用于调研、对照或举例，不代表观测站已集成这些服务。详见[设计参考与本项目实现](./docs/REFERENCES.md#设计参考与本项目实现)。

</details>

## 许可

观测站采用 [MIT 许可](./LICENSE)。公开资料、商标和第三方素材的权利归各自权利人所有。
