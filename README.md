# 观测站 Observatory

**在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 里，把值得跟进的资料留在一张画板上。**

[五分钟试用](./docs/TESTING.md) · [使用手册](./docs/GUIDE.md) · [更新记录](./CHANGELOG.md) · [安装 v0.3.0](#安装) · [反馈问题](https://github.com/jiebro0721/Observatory/issues/new/choose)

> **当前源码是未发布的开发版。** 本页操作示例和仓库内的手册、试用清单对应开发版。[安装](#安装)一节提供的是已发布的 `v0.3.0`，请配合该版本的[手册](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/GUIDE.md)和[试用清单](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/TESTING.md)使用。

今天摘一段原文，明天补一组数据，下周换个对话继续比较。观测站把原件、字段、便签和排版保存在同一个本地工程里。打开对话右栏就能接着看，不必翻聊天记录找上次的链接。

![「月相观察手记」示例：左侧是月相图册，右侧是同一组记录的观察时间线](./docs/assets/moon-journal.png)

| 想做什么 | 从这里开始 |
| --- | --- |
| 比较几款相机的重量、续航和价格 | 在[资料库](./docs/GUIDE.md#整理和恢复资料)加自定义字段，选中资料放成表格。改一个值，卡片和表格一起更新。 |
| 梳理一件事的来龙去脉 | 在[路径图](./docs/GUIDE.md#路径图与便签)上延伸、分叉，拖「节点链接」到便签里写下判断。主区和对话右栏共用一张画板。 |
| 在窄栏读长文 | 点[画板](./docs/GUIDE.md#在画板和右栏工作)工具栏的「阅读模式」，在原处滚动阅读。拖空白处平移，用 `Ctrl + 滚轮` 缩放，按 `Esc` 回到原视野。 |
| 只问原文里的一句话 | 在资料详情划选文字，点「仅引用片段」。核对[引用范围](./docs/GUIDE.md#发送只读的精确引用)，自己补问题、发送。 |
| 让 Agent 参与 | 在普通对话发送 `/ob on 追踪星舰` 查看命令和建议。核对后另发 `/ob new 追踪星舰` 才会新建工程并提交任务。已有工程可从[任务菜单](./docs/GUIDE.md#用-ob-提交工程任务)选「整理与排版」。 |
| 到时再查一次 | 在[自动跟进](./docs/GUIDE.md#自动跟进)里选「单次执行」、每天或每周。首次投递会新建专用对话，使用投递时的 DSH 默认模型。 |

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

## 第一次试用开发版

**只想看看**　点示例图册里「上弦月」的日期，再从时间线返回同一晚的图卡。四条记录都是虚构示例，不会保存到你的资料库，也不会调用模型。

**用自己的资料**　首页已选「默认面板」。输入工程名，按回车，左侧是资料卡，右侧是资料概览和时间线。添加资料后，点概览里的未读数、收藏数或渠道名筛选画板。也可以用自己的模板新建工程。

**从空白画布开始**　回到首页，输入「观察校园里的树」，改选「空白画布」，点「创建并编辑」。点「添加资料」，填好标题和正文，保存后点「放入画板 → 放在画板中央 → 独立卡片」。在卡片中划选一句话，点底部的引用数量查看选中了什么。

**帮忙测试**　按[五分钟试用清单](./docs/TESTING.md)走一遍，告诉我们第一处没看懂的地方。遇到故障请[报告问题](https://github.com/jiebro0721/Observatory/issues/new?template=bug.yml)。功能能用但不顺手，也欢迎[提交体验反馈](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml)。Issues 公开可见，请只用虚构资料复现。

## 开发版的数据、权限与费用

- **本地使用**　查看示例、手动创建工程、录入和排版不调用模型。工程库按 DSH profile 保存，含明文资料和附件。首页「数据与备份」可查看目录、创建本地备份。打开外链或加载远程图片会访问外站。
- **发送引用**　「带入对话」只插入草稿，不自动发送。发送普通消息后，本轮只提供选中范围的只读快照。快照会随对话留存，删除原资料不能撤回它。
- **工程任务**　只用 `/ob` 前缀。`/ob on` 在当前对话开启并说明命令，关联工程或普通追问都不授权。七种任务按次授权；`/ob off` 关闭并撤销本对话的任务权限。
- **费用**　命令说明、任务、发送引用和自动跟进可能调用模型并产生费用。[搜索预算](./docs/GUIDE.md#搜索预算与续搜)按任务限制查询、原文访问和时长，不限制模型账单。需要续搜时，在原对话单独发 `/ob extend`。停用插件不会删除本机数据，计划请在 DSH「自动化」中单独管理。

## 文档与开发

[全部命令与操作](./docs/GUIDE.md) · [文件与容量限制](./docs/GUIDE.md#文件和数据限制) · [兼容性与排错](./docs/COMPATIBILITY.md) · [参与贡献](./CONTRIBUTING.md) · [版本对比](https://github.com/jiebro0721/Observatory/compare/v0.2.1...v0.3.0)

只有修改源码才需要 Node.js 24 或更新版本。克隆仓库后运行 `npm ci`、`npm run check`。发布标签固定在对应版本，不会自动跟随 `main` 更新。

## 致谢

感谢以下项目的作者和贡献者。[ClueArk](https://github.com/lqomg/ClueArk) 和 [dsh-follow](https://github.com/zaki-zeyi/dsh-follow) 启发了目标跟进、历史回看和增量更新。[Hypothesis](https://github.com/hypothesis/client) 和 [BiliNote](https://github.com/JefferyHcool/BiliNote) 启发了从引文回到原文、从时间码回到原片的设计。观测站未复制下列参考项目的代码。详见[设计参考与本项目实现](./PROJECT.md#设计参考与本项目实现)。

<details>
<summary>依赖、演示来源与完整参考列表</summary>

### 依赖与演示来源

- 感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/5cbf6b8d614020bb10f4c1343b0f26c61a40767f) 维护者以 [MIT 许可](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/LICENSE) 公开实现。目标工程的设计参考了 [自动化任务模块](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L198-L265) 的双入口、对话预填和工作区选择方式。[DSH 集成](./PROJECT.md#dsh-集成) 列出源码位置和拟采用的改动。早期桌面版方案也参考过模型适配、会话存储和 Agent 循环。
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
