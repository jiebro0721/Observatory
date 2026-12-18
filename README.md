# 观测站 Observatory

**在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 里，把值得跟进的资料留在一张画板上。**

[下载开发版 ZIP](https://github.com/jiebro0721/Observatory/archive/refs/heads/main.zip) · [安装与试用](#第一次试用开发版) · [五分钟试用清单](./docs/TESTING.md) · [安装发布版 v0.3.0](#安装) · [反馈问题](https://github.com/jiebro0721/Observatory/issues/new/choose)

> **受邀审阅？请选择未发布的 `main` 开发版，不要下载 `v0.3.0`。** 两者在 DSH 中都显示 `0.3.0`。请只在独立的测试 profile 安装，加载插件就可能升级旧工程库，升级后不能直接降级。[备份与回退](./docs/COMPATIBILITY.md#数据与备份)

今天摘一段原文，明天补一组数据，下周换个对话继续比较。观测站把原件、字段、便签和排版保存在同一个本地工程里。你可以在主区铺开资料，也可以在对话右栏接着看。

![「月相观察手记」示例：左侧是月相图册，右侧是同一组记录的观察时间线](./docs/assets/moon-journal.png)

图中是内置的「月相观察手记」，不是新工程的默认布局。点图册里的日期，时间线会定位到同一晚。四条记录都是虚构示例，不会写入你的资料库，也不调用模型。

## 第一次试用开发版

开发版包含共享画板、阅读模式、任务范围修正、中断恢复和附件去重。[查看更新记录](./CHANGELOG.md)

**请使用虚构资料。** 新建对话或工程不能隔离旧库。插件加载时就会打开当前 profile 的工程库，遇到 v1 会先保存独立快照，再升级到 v2。旧插件不能直接打开 v2，也不保证迁移旧版多画板或右栏独立排版。

### 下载与安装

1. **下载。** 有人发给你固定版本的 ZIP 链接时，请用那个链接；否则[下载最新 `main` ZIP](https://github.com/jiebro0721/Observatory/archive/refs/heads/main.zip)。压缩包已包含构建好的客户端，不需要 Git，也不用运行 npm 命令。
2. **解压。** 完整解压到固定位置，找到同时含有 `package.json`、`client.js` 和 `cordis.patch.yml` 的文件夹，复制它的绝对路径。不要选 ZIP 文件或外层目录。
3. **安装。** 在 DSH 的 **插件 → 添加插件 → 包名或地址** 中粘贴文件夹路径，核对来源后安装并按提示启用。DSH 会链接这个目录，安装后不要移动或删除它。如果提示版本不兼容，请先[核对宿主版本](./docs/COMPATIBILITY.md)，不要跳过检查。

### 五分钟试用

从 DSH 左栏打开「观测站」。下面三步不需要发送消息、调用模型或开启自动跟进。

1. **建工程。** 输入「观察校园里的树」，保留「默认面板」，按回车。左边是资料卡，右上是资料概览，右下是时间线。
2. **放资料。** 在空资料卡点「添加资料」，记下「校门口的树，夏天树荫最浓」。收藏这条资料，点概览里的「已收藏」筛选画板，再点一次取消。
3. **换个视野。** 拖画板空白处平移，按住 `Shift` 拖动可框选组件。点「阅读模式」原位只读浏览，按 `Esc` 恢复视野。

想再试一步？用一份虚构文档加标签、替换原件，再从历史版本下载旧文件。也可以按[试用清单](./docs/TESTING.md)检查片段引用、撤销删除和窄栏排版。**反馈时请告诉我们：哪一步让你停下来想了想，原本以为会发生什么？** [反馈体验](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml)

[开发版手册](./docs/GUIDE.md) · [从源码构建与测试](./CONTRIBUTING.md#从源码开发) · [常见问题](./docs/COMPATIBILITY.md#常见问题)

## 安装

**以下仅适用于发布版 `v0.3.0`。** 这是第三方插件。该版本实测宿主为 Windows 桌面版 DSH `0.3.0-rc.2`，声明范围 `^0.3.0-rc.2`。版本不匹配时请先核对完整版本号，不要跳过兼容性检查。[发布版兼容性记录](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/COMPATIBILITY.md)

打开 DSH 左栏 **插件 → 添加插件**，将下面这行粘贴到「包名或地址」。

```text
github:jiebro0721/Observatory#v0.3.0
```

1. 确认来源是本仓库，点「安装」。客户端已随版本提供，不需要手动构建。
2. 按提示启用或重启 DSH。在已安装列表中核对 **观测站 `0.3.0`**，包名为 `@local/observatory`。不要把这个包名单独填成 npm 安装地址。
3. 从左栏打开「观测站」，点「查看示例」或「示例面板」。看到 **月相观察手记** 就可以开始了。

**没有 Git 或仓库拉取失败？** [下载 v0.3.0 ZIP](https://github.com/jiebro0721/Observatory/archive/refs/tags/v0.3.0.zip)，完整解压到固定位置。把同时包含 `package.json`、`client.js` 和 `cordis.patch.yml` 的**文件夹绝对路径**填入「添加插件」。不要填 ZIP 文件名。DSH 会链接这个目录，安装后别移动或删除它。两种方式选一种即可。

[发布版手册](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/GUIDE.md) · [发布版试用清单](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/TESTING.md)

## 开发版的数据、权限与费用

- **本地使用**　查看示例、手动创建工程、录入和排版不调用模型。工程库按 DSH profile 保存，含明文资料和附件。首页「数据与备份」可查看目录、创建本地备份。打开外链或加载远程图片会访问外站。
- **发送引用**　「带入对话」只插入草稿，不自动发送。发送普通消息后，本轮只提供选中范围的只读快照。快照会随对话留存，删除原资料不能撤回它。
- **工程任务**　在普通对话发送 `/ob on 追踪星舰` 只会开启、说明命令并给出建议。核对后另发 `/ob new 追踪星舰` 才会新建工程并提交任务。[七种任务](./docs/GUIDE.md#七种工程任务)按次授权，关联工程和普通追问都不授权。`/ob off` 关闭并撤销本对话的任务权限。
- **费用**　命令说明、任务、发送引用和自动跟进可能调用模型并产生费用。[搜索预算](./docs/GUIDE.md#搜索预算与续搜)限制查询、原文访问和时长，不限制模型账单。需要续搜时，在原对话单独发 `/ob extend`。
- **自动跟进**　可选[单次执行、每天或每周](./docs/GUIDE.md#自动跟进)。首次投递会用当时的 DSH 默认模型新建专用对话。停用插件不会删除本机数据，计划请在 DSH「自动化」中单独管理。

## 反馈与开发

遇到故障可以[报告问题](https://github.com/jiebro0721/Observatory/issues/new?template=bug.yml)，操作不顺手也欢迎[反馈体验](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml)。请附上 **DSH 完整版本、操作系统、下载链接或提交号、复现步骤、预期和实际结果**。若下载的是滚动更新的 `main`，请注明下载时间。Issues 公开可见，请只用虚构资料复现，截图记得遮掉个人路径和真实对话。

[参与开发](./CONTRIBUTING.md) · [阶段变化与发布记录](./CHANGELOG.md) · [历史文档](./CONTRIBUTING.md#历史文档) · [设计参考与第三方声明](./docs/REFERENCES.md)

## 许可

观测站采用 [MIT 许可](./LICENSE)。第三方项目和素材的来源及许可见[参考与声明](./docs/REFERENCES.md)。

## 致谢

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
