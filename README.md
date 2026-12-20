<h1 align="center"><img src="./icon.svg" width="38" alt=""> 观测站 · Observatory</h1>

<p align="center">
  <a href="#安装">安装</a> · <a href="./docs/QUICKSTART.md">快速上手</a> · <a href="./docs/GUIDE.md#全局信源与工程信源">信源设置</a> · <a href="#ob-命令速查">/ob 命令</a> · <a href="./docs/README.md">文档索引</a> · <a href="./CHANGELOG.md">更新记录</a>
</p>

**观测站是 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的本地资料画板插件。** 围绕一个问题建工程，把原文、摘录和笔记留在一起。在对话右栏核对出处，展开到主区排版；下次有新消息，回到同一个工程继续跟进。

![观测站 0.5.0 实机：DeepSeek 全公开动向，八条公开资料、一条收藏，左侧是资料卡，右侧是来源分布和时间线](./docs/assets/watch-board.png)

**「百万上下文」，就是一次能输出一百万个汉字吗？** [技术报告](https://arxiv.org/abs/2606.19348)讲的是上下文长度，[接口文档](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)还单列了最大输出。两者都按 token 计量，不能直接换成汉字数。

这是 **0.5.0** 的[实机工程「DeepSeek 全公开动向」](./docs/QUICKSTART.md)。从官方公众号的身份核验开始，用八条公开原件对照研究、产品、开源与计费。工程名里的「全」是关注范围，不表示已经收齐每条消息。

## 能做什么

| 功能 | 用法 |
| --- | --- |
| [资料库](./docs/GUIDE.md#整理和恢复资料) | 保存文本、链接、图片、文档、表格和 JSON。按来源、日期或标签筛选，按自定义字段排序，回看历史版本、恢复误删资料。 |
| [自由画板](./docs/GUIDE.md#在画板和右栏工作) | 把同一条资料放进卡片、表格或时间线。用路径图串起事件，在便签里引用节点。主区和对话右栏共用一张画板。 |
| [对话引用](./docs/GUIDE.md#发送只读的精确引用) | 选一句话、几个字段或整条资料带入草稿。发送前核对范围，无需让模型读取整个工程。 |
| [工程任务](./docs/GUIDE.md#八种工程任务) | 用 `/ob` 搜集原件、回答问题、比较差异、写资料说明或排版。可以只整理选区，也可以要求保留手动布局。 |
| [全局信源与工程信源](./docs/GUIDE.md#全局信源与工程信源) | 填一个公开网址就能添加信源，例如 `https://oi-wiki.org/`。常用网站设为全局默认，单个工程可另选。默认选定信源仅供参考，不限制 `web_search` 或 `web_fetch`，AI 仍可查找、访问和收录其他公开原件。 |
| [持续跟进](./docs/GUIDE.md#自动跟进) | 手动更新，或按单次、每天、每周跟进。设置搜索预算和各渠道收录上限，从运行记录查看变化。 |
| [个人库](./docs/GUIDE.md#复用组件和面板预设) | 设计自己的资料卡、对照表和交互组件，把常用布局存成模板，给下一个工程复用。 |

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

## 快速上手

**自己动手**：在观测站首页输入 `DeepSeek 全公开动向`，保留「默认面板」，点「创建并编辑」。[教程附八条资料和原件](./docs/QUICKSTART.md#3-保存八条公开资料)。只试几分钟？先存技术报告和接口文档，就能核对上面的问题。手动录入不调用模型。

**指定优先查哪里**：点工程标题旁的「信源」，启用 **DeepSeek 官方微信公众号**、研究动态和 API 文档，点「保存信源」。公众号 `DeepSeek` 请从[官网](https://www.deepseek.com/zh/)页脚「扫码关注公众号」的[二维码](https://www.deepseek.com/images/qr-wechat.png)核验。它不是文章列表；遇到验证页就标记「待微信核对」，[手动补入公开原文](./docs/QUICKSTART.md#核对-deepseek-官方微信公众号)。只有切换到「只收指定信源」才限定 AI 自动收录的原件网址，不限制网页访问。

<p align="center"><img src="./docs/assets/watch-sources.png" width="485" alt="实机工程信源：优先参考，不限制 web_search 和 web_fetch。公众号仅供核验，已启用六项，可收录五项。"></p>

**想让 AI 搜集**：在 DSH 普通对话里逐条发送以下消息，每次等上一步完成。第一条只开启当前对话、列出命令，不建工程。开启和执行任务会调用模型，可能产生费用。

```text
/ob on
```

**已经手动建好工程？** 关联它，就能沿用刚选好的信源。重名时请用工程编号。

```text
/ob use DeepSeek 全公开动向
```

再单独发送：

```text
/ob search 核对 DeepSeek 的研究、产品与开源动态。优先找公众号和官网原文，保留日期和链接。微信正文不可读时标注待微信核对。
```

还没建工程，可以改用 `/ob new` 加上工程目标，一次新建并初搜。它不会复用同名工程。只想看现有资料的差异，用 `/ob compare`。

### 只引用技术报告的摘记和出处

在「百万上下文指的是什么？」的资料详情里分别勾选 **正文** 和 **原件链接**。回画板核对「2 个引用 · 1 条资料」，再决定要不要带入对话。带入只写草稿，普通引用不需要 `/ob on`。

<p align="center"><img src="./docs/assets/watch-detail.png" width="405" alt="实机技术报告详情：已加星，选中正文和原件链接两个字段"></p>

回到资料库，切到网格，还可以查清「App 首次上线」和「向开发者开放」是不是同一件事，以及开放模型权重、桌面软件开源和 API 计费分别指什么。[逐条核对](./docs/QUICKSTART.md#再核对三个容易混淆的说法)

![八条公开摘记在同一资料库中，按标题、来源和标签查找原件](./docs/assets/watch-materials.png)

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

首页的实机演示和分层文档导航参考了 [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI)。演示工程使用 [DeepSeek API 官方公开资料](./docs/REFERENCES.md#演示工程与文档)，用量为教学假设。

感谢以下项目的作者和贡献者。[ClueArk](https://github.com/lqomg/ClueArk) 和 [dsh-follow](https://github.com/zaki-zeyi/dsh-follow) 启发了目标跟进、历史回看和增量更新。[Hypothesis](https://github.com/hypothesis/client) 和 [BiliNote](https://github.com/JefferyHcool/BiliNote) 启发了从引文回到原文、从时间码回到原片的设计。观测站未复制下列参考项目的代码。详见[设计参考与本项目实现](./docs/REFERENCES.md#设计参考与本项目实现)。

<details>
<summary>依赖、演示来源与完整参考列表</summary>

### 依赖与演示来源

- 感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/5cbf6b8d614020bb10f4c1343b0f26c61a40767f) 维护者以 [MIT 许可](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/LICENSE) 公开实现。目标工程的设计参考了 [自动化任务模块](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L198-L265) 的双入口、对话预填和工作区选择方式。相关资料见 [DSH 宿主能力](./docs/REFERENCES.md#dsh-宿主能力)。早期桌面版方案也参考过模型适配、会话存储和 Agent 循环。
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
