# 观测站 Observatory · DSH 目标工程插件

**产品设计评审稿 R2**　2026 年 12 月 15 日　｜　适用宿主 DeepSeek Harness `0.3.0-rc.2`　｜　[当前插件使用说明](./README.md)

**观测站让你在 DSH 里围绕一个目标，长期收集资料、编排面板，并从任意一段对话接着做。** 一个目标对应一份工程。你能在观测站主页打开完整面板，也能在聊天右栏边看边改。对话可以换，原件、笔记、组件和排版都留在工程里。

本文保留 R2 评审时的设计。写作时的基线为 `0.1.0`，旧版能力和测试归档在[当前实现与实测范围](#当前实现与实测范围)。`0.2.x` 已实现斜杠命令、跨对话绑定和组件编辑器。当前功能边界、使用方法和实际验证分别见[使用说明](./README.md)与[兼容性记录](./docs/COMPATIBILITY.md)。

**阅读顺序**　[使用场景](#使用场景) · [新建工程](#新建工程) · [跨对话继续](#跨对话继续) · [同一块面板](#同一块面板) · [组件和编排](#组件和编排) · [渠道与数量](#渠道与数量) · [原件与溯源](#原件与溯源) · [持续更新](#持续更新) · [工作区与文件](#工作区与文件) · [DSH 集成](#dsh-集成) · [首版与验收](#首版与验收)

## 使用场景

> 我想给新手整理一套勾股定理的图解。知乎每轮最多收 10 条，B 站收 5 条，优先找能看懂的拼图证明。把我自己的课堂笔记放在最上面。

**第一次打开。** 在 DSH 左栏点「观测站」。主页上方可以直接输入这段话。回车后出现一个工程「勾股定理图解」，DSH 打开新对话，输入框里还保留着原文。你补了一句“每周五再找一次”，然后发送。右侧面板先显示搜集进度，找到的图文和视频逐条出现，带截图、简述、原件入口和时间。你可以先读，其他渠道还在继续。

**第二天，在备课对话里。** 这段对话已经讨论过学生容易卡住的地方。输入 `/observatory use 勾股定理图解`，右栏打开昨天那块面板。接着说“结合我们刚才讲的，把已有的证明按是否需要相似三角形分组”。Agent 使用当前对话的讨论和工程里已有的材料。新分组立即出现在右栏。你的备课目录里没有新增观测站文件。

**周末，自己动手。** 从左栏主页点工程缩略图，进入宽屏面板。你拖入一张空白卡，把自己的手绘图和解释放进去，锁住这一栏，再把整个布局另存成「数学讲义」。这些操作都可以手动完成。下次收集发现了新的动画演示，Agent 把它放进已有分组，手绘图仍在原处。

**另一个目标可以完全不同。** 跟踪一位创作者时，首页缩略图可以显示最新作品，工程里按发布日期排列视频和访谈。比较几款相机时，面板可以把样片放在参数对照表旁边。专题的视觉和阅读方式由目标、资料与用户共同决定。

### 本轮确定的产品方向

| 决定 | 对日常使用的影响 |
| --- | --- |
| 做 DSH 原生插件 | 继续使用 DSH 的对话、模型、预设、工具和权限。独立客户端、自建 Provider 和对外 MCP 暂不列入本轮交付。 |
| Agent 默认联网工作 | 搜集、阅读新材料、自动归纳、生成组件、按要求改版和定时跟进走 DSH Agent。需要网络或模型时遵守宿主设置和用户授权。 |
| 手动工作有完整入口 | 用户能从零建工程、读已有内容、录入和修改信息、设计组件、排版和撤销。手动保存不会顺带发起搜索、模型调用或定时任务。 |
| 相关就收，选择权给用户 | 不给来源打可信度分，不按作者身份或观点决定是否收录。用户指定渠道、范围与每轮新增上限。原文和不同说法各自保留。 |
| 每段对话记住一个当前工程 | 多段对话可操作同一工程。预览其他面板不改变当前目标。工程编号不随标题、目录名称、聊天标题变化。 |
| 尽量少动用户的工作区 | 最多增加一个共享的「观测站」工作区。普通对话沿用原工作区，工程文件统一存入插件管理的数据根目录。 |
| 允许 AI 主动改版 | 在该工程允许使用的组件和未锁定范围内直接调整。保留改动说明、上一版布局和手写内容。 |

## 新建工程

### 左栏主页

沿用现有的左栏名称 **观测站**。点入口，主区切到工程首页。单纯浏览首页不会创建对话、切换当前工程或运行任务。

上方是「新建目标工程」输入框，支持一句目标或完整的多行提示词。`Enter` 创建，`Shift + Enter` 换行。输入法正在选字时，回车只确认候选字。主按钮写明「新对话中继续」，旁边常驻「手动创建」。下方是最近打开和已置顶的工程，右上角可搜索、分组、筛选、进入个人组件库和调整首页。

工程缩略图显示上次保存的面板缩览、标题、短编号、最近变动、未读数量和下次执行时间。没有安排自动更新的工程显示「手动」。点卡面看面板，点「继续对话」选择已关联的对话或开新对话，点更新状态看本轮记录。用户能调换顺序、调整卡片尺寸、选择预览区块、隐藏摘要和保存首页布局。缩略图从已保存的面板生成，浏览首页不为每个工程启动一次 Agent。

### 三条起步路径

| 从哪里开始 | 工程和对话怎样变化 | 什么时候调用 Agent |
| --- | --- | --- |
| 主页输入目标后回车 | 建工程，进入观测站工作区的全新对话，绑定工程，预填原文，展开右栏 | 你在新对话发送后开始。预填时可继续修改、补充或离开。 |
| 已有对话中输入 `/observatory start 帮我搜集几何拼图证明` | 建工程，绑定当前对话，右栏打开面板。原聊天、模型、预设、工作区均保留 | 建议把带任务的 `start` 视作明确发起首轮。插件另行把任务正文提交给当前 Agent 一次。 |
| 主页点「手动创建」 | 只填名称即可。可选空白画布、内置信息卡与时间线组合、自己的模板。创建后直接进入主区编辑 | 不开对话，不调用模型。需要时再点「交给 Agent」或在现有对话选中它。 |

**首页预填的细节。** 先保存用户输入和工程编号，临时标题取首行简写，允许重名。原文只进新对话草稿，工程关联显示在标题旁。用户在发送前修改的内容作为本次任务，最初输入仍可回看。后续追问不会自行改写长期目标。若用户没有发送，首页显示「待开始」，下次能继续草稿或直接手动编辑。

**命令启动的细节。** `start` 始终表示新建。当前对话已有工程时，命令入口提示将切换到新工程，旧工程保留。只输 `/observatory start` 时先展示输入框，未提交前不落空工程。只想处理已有目标时用 `use` 或右栏的工程选择器。对话正忙时按 DSH 正常排队，面板显示等待状态。

**手动工程也能长期使用。** 你可以先创建「我的阅读摘抄」，拖入信息卡，手填作者、引文和页码，旁边放时间线。随时修改、复制、锁定、另存为模板。以后请 Agent 补一段资料，只运行这一次。是否启用持续跟进由你另行决定。

## 跨对话继续

**工程用固定 ID 定位，对话只记住自己当前指向哪个 ID。** 插件根据实际发起操作的 DSH 会话查找关联，再由工程索引找到文件。用户无需知道磁盘路径，Agent 无需在工作区里搜索目录，也不依赖上一段聊天还留在上下文中。

### 从另一段对话接手

1. 在任何对话输入 `/observatory`。菜单列出当前工程、最近使用、按名称或编号搜索、新建和打开面板。条目带标题、短编号、最近更新时间和一句目标，便于区分同名工程。
2. 选择「在本对话使用」，或输入 `/observatory use G7K2`。聊天顶部和右栏都显示「当前工程 · 勾股定理图解 · G7K2」。切换只改变本对话的指向，不搬文件，也不切工作目录。
3. 接着发“把我刚才提到的第二种画法做成一张卡”。插件给这次请求附上简短的当前工程标识。Agent 从本段对话理解“第二种画法”，再通过插件取得工程目标、最新面板、选中材料、可用组件和锁定范围。完成后，主页和其他打开该工程的窗口都能看到更新。
4. 关闭右栏仍保留绑定。输入 `/observatory detach` 才解除本对话的关联。原对话和工程里的内容都保留。

| 所在位置 | 当前操作对象 | 只查看另一个工程后 |
| --- | --- | --- |
| 对话甲，观测站工作区 | `G7K2` 勾股定理图解 | 仍指向 `G7K2` |
| 对话乙，原有备课工作区 | 使用 `use G7K2` 后也指向 `G7K2` | 预览 `M8P4` 时右栏标明「正在预览」，聊天仍指向 `G7K2` |
| 对话丙，同一个备课工作区 | 尚未选定 | 不继承乙的选择。首次涉及工程时提供选择器 |

### 建议的命令

DSH 当前版本的原生命令名只接受小写。界面继续使用 **Observatory**，命令统一写 `/observatory`。以下名称是拟议交互，输入 `/` 时可以从菜单发现，无需背下所有写法。

| 命令 | 用户看到的结果 | 是否改变绑定 |
| --- | --- | --- |
| `/observatory` 或 `/observatory list 拼图` | 打开工程选择器，支持关键词筛选 | 否 |
| `/observatory start <目标或完整提示词>` | 在本对话建立新工程并开始首轮，右侧显示进度 | 是，新工程成为当前目标 |
| `/observatory use <名称或短编号>` | 选中已有工程并在右栏打开，可接着用自然语言布置任务 | 是，仅当前对话 |
| `/observatory panel` | 打开或聚焦当前工程的面板。尚未绑定时显示选择器 | 否 |
| `/observatory preview M8P4` | 只读预览其他工程，可点「在本对话使用」再编辑 | 单纯预览不改变 |
| `/observatory status` | 显示工程名称、编号、任务状态及「打开工程文件夹」 | 否 |
| `/observatory run` | 按当前工程的渠道、数量和范围再执行一轮，保留定时计划 | 否 |
| `/observatory detach` | 解除关联，关闭指向原目标的操作入口，原工程保留 | 是，变为未绑定 |

### 不用命令也能说清目标

“继续整理勾股定理图解”可以先按标题查找。已绑定且目标一致就继续。没有绑定时，唯一匹配可直接打开供查看，也可点「在本对话使用」。遇到重名、短码冲突，或明确提及的工程与当前工程不同，先列出候选供选择。没有明确指向的“继续上次那个”不能用全局最近一次打开记录推断写入目标。

对话里能继承的是这段聊天本身的上下文。跨对话共享的是工程里已保存的目标、资料、面板、笔记、任务进度和用户明确保存的长期要求。需要带走某段讨论时可选中它，点「存入工程」。其他聊天内容不自动复制进工程。

## 同一块面板

工程只有一份面板定义和一份资料库。主区和聊天右栏使用同一套组件、数据、菜单与保存逻辑。**在右栏能看到和修改的内容，回到主区还在同一个地方。**

| 操作 | 从左栏主页进入 | 在对应对话的右栏打开 |
| --- | --- | --- |
| 浏览 | 按工程保存的列数展开。适合大图、长文、多来源对照和自由排版 | 窄栏按阅读顺序收成一列，展开后恢复并排。长表可横向滑动或放大 |
| 找资料 | 点时间线，关联卡片、表格行和片段同时定位 | 当前卡片上显示时间点。点「查看时间线」展开相同事件，回到对话时保留选中项 |
| 编辑 | 拖入组件、调节列宽、设计模板、改内容、锁定和撤销 | 同样支持填入、换组件、移动、锁定和撤销。精细编辑可展开到主区，再回到原对话 |
| 追问 | 选中一组材料，指定已有对话，或新开工程对话 | 点「带入对话」，输入框出现可移除的材料引用。用户补一句要求后发送 |
| 回到上一处 | 顶部显示关联对话、最近版本和工程文件 | 标题常显工程名和编号，可展开到主区或回到原消息 |

两个入口同步已保存的内容与排版。主动点「展开到主区」时带上当前卡片、筛选和阅读位置。独立打开的两个窗口分别记住滚动位置，一边翻页不会把另一边拉走。把侧栏拉窄只改变当前显示。只有进入编辑并保存后，才更新工程布局。

同一处被两边同时修改时，先保存的一方生成新版本。另一方尚未提交的文字留在草稿中，显示自己的内容和新版本，可合并或另存。更新互不相干的卡片时直接合并。拖拽过程中有新资料到达，先显示新增数量，放下组件后再刷新，避免卡片从鼠标下移走。

## 组件和编排

### 开箱可用的默认面板

第一次选择「默认面板」时，上方显示工程目标、最近刷新、当前进度与未读数。左边是信息卡列表，右边是时间线。空工程里有「拖入组件」「手填第一条」「交给 Agent」三个入口，不生成示例事实。资料到达后逐条填入，手动工程也能直接使用全部基础组件。

| 组件 | 呈现方式 | 交互 |
| --- | --- | --- |
| 信息卡 | 顶部是一张内容截图或原片画面。下方是标题、几行概述、作者、渠道、时间、原件直链。无图时直接展示原句或文字 | 点图放大，点标题或时间码去原件，点「展开」看上下文、相关材料和手写补充。可选中多张卡交给 Agent |
| 时间线 | 按发生或发布时间排布事件，另保留收录时间。可切换先后顺序和时间范围 | 点时间点定位卡片，点卡片也能回到对应时间点。输入时间不明的资料单独列出，补上日期后归位 |
| 文本与笔记 | 用户写的段落、标题、图片和清单，保留署名与修改时间 | 可手填、置顶、锁定、关联原件。Agent 可以在旁边补充说明，保留原笔记 |
| 列表与对照表 | 一行一份材料或一个对象。列可显示日期、价格、作者、引文、用户自定字段 | 排序、按渠道筛选、点单元格回看材料。没有数据时留空，可手工补充 |

### 自己做一个组件

以「视频摘录卡」为例。打开个人组件库，点「新建」或复制内置信息卡。左栏选择图片、文字、原件按钮和时间码，中间预览，右边设置字段、间距、颜色、字号和点击动作。把图片绑定到视频关键帧，把时间码绑定到当前分集的起点，设定“没有画面时改用字幕原句”。点击卡面定位事件，点击播放按钮直接去原片。

用一条带截图的材料和一条只有字幕的材料试排。满意后保存到个人库。拖进工程时可以选一条资料、绑定一个持续更新的筛选结果，或选择「我来填」。把同一组件拖入另一个工程时，只带结构和样式，默认不带原工程的内容和授权。

用户也可以直接说“帮我做一张视频卡，上面是原画面，下面只留发言人、两句摘要和时间码”。Agent 产生可在同一编辑器中继续调整的草稿。普通布局使用图形化属性。需要新图表或特殊联动时，用户和 Agent 都能写自定义代码。编辑器保留无法用图形属性表示的手写逻辑，切换模式前展示变更。建议新代码先在隔离预览中试用，由用户启用，出错时回到上一可用版本。组件默认只接收指定字段和交互事件。

### 个人组件库和工程许可

| 保存在哪里 | 保存什么 | 更新会影响哪里 |
| --- | --- | --- |
| 个人组件库 | 内置组件、自己设计的组件、Agent 生成的草稿与发布版本 | 用户可以在各工程选择版本。改库中定义时，已有实例可预览差异后升级 |
| 当前工程 | 放入面板的组件、内容绑定、局部外观、手填值、锁定范围、允许 Agent 使用的组件清单 | 只影响这个工程。手动放入某组件不会自动授予 Agent 操作许可 |
| 面板模板 | 组件组合、位置、阅读顺序、联动规则、缺字段时的显示方式 | 可用于创建另一工程。套用时重新选择内容与授权，缺组件时保留位置并提供替换 |

在工程的「允许 Agent 使用」里，可逐项勾选组件。取消后已放入的实例和现有内容保留，Agent 不能借改版移动、替换或编辑这些实例。用户仍然可以手动调整。已绑定资料的展示可按原规则更新，需要停在某一时点时可冻结快照。没有可用组件时照常保存搜集结果，提示用户从资料库查看或选择组件。

### 面板怎样随进展变化

| 触发时刻 | 用户会看到的变化 |
| --- | --- |
| 第一次收集完成 | 默认信息卡与时间线已有内容。Agent 可以按主题建议或采用获准的布局 |
| 出现十几种证明 | Agent 把平铺的卡片分成「拼图」「相似」「代数」等组。顶部出现「已按证明方法分组 · 查看改动 · 撤销」 |
| 你把一张图拖到最上面并锁定 | 后续只在允许范围内调整。只锁位置仍可刷新内容，冻结数据会显示快照日期。未锁定的手动排版仍允许 Agent 调整 |
| 你说“以后先给我看适合初一的例子” | 把这条长期要求保存在当前工程。下轮整理继续应用。普通的一次性筛选只作用于当前视图 |
| 新一轮只有两条相似材料 | 内容进入原分组，阅读位置保留。没有结构上的需要时保持原布局 |

用户可选择紧凑、宽松、自定义配色或让 Agent 根据主题设计。数学讲义可以用大字号、图解和例题，创作者动态可以使用封面墙和时间轴。工程名、原件、编辑、锁定、版本和撤销仍在熟悉的位置。记录每次改版的发起人、时间、原因及前后差异。**撤销排版保留最新资料。** 移除组件也保留其数据，清除内容是独立操作。

## 渠道与数量

**只要符合工程目标、用户指定的范围和渠道数量上限，就收进资料库。** 用户可以同时看到互相矛盾的说法、个人经验、转载、评论和只有链接的资料。观测站展示“谁在什么时候说了什么、读到了哪一部分”，不设置作者等级、可信度分、立场筛选或必须由第二个来源确认的收录门槛。

在工程的「搜集范围」中，一行代表一个渠道。可设置启用状态、搜索词或指定账号、时间范围、排序、每轮最多新增数、已用数量和可读取范围。用户也能在对话里说“知乎每轮 10 条，B 站 5 条，只看最近一个月”。本次临时要求与长期设置分别显示。原件能读到多少由实际接口决定。

### “前 10 条”的口径

以知乎为例，**一个工程的一轮任务，按实际返回顺序，最多新增 10 个相关且此前未收录的独立条目**。若渠道支持综合或最新排序，用户可以选择。若只能使用 DSH 搜索返回的顺序，界面明确写「本次检索顺序」。多关键词、多页结果和同轮重试共用这 10 个名额。

| 本轮遇到的情况 | 怎么收 | 怎么计数 |
| --- | --- | --- |
| 同一知乎问题下三位作者的相关回答 | 各自保留回答链接和作者 | 3 条 |
| 同一个回答从两个搜索词出现，或网址仅跟踪参数不同 | 归为一个条目，可回看两次命中 | 首次计 1 条，重复计 0 条 |
| 已收录的回答更新了内容 | 保存修订与更新时间，原卡可查看差异 | 计入更新，新增计 0 条 |
| 不同用户转发同一材料 | 每个有独立地址的相关帖子均可收录，阅读时允许折叠到同一事件下 | 各占 1 条，折叠不改变收录数 |
| 只有标题、搜索摘要或原件地址，已能判断相关 | 同样展示，写明实际可见范围，日后可补齐 | 新条目计 1 条，补全文计 0 条 |
| 无关结果、重复结果、手动补入的资料 | 跳过无关项，保留手动资料 | 不占自动新增名额 |

**一次实际计数示例。** 前 10 个结果里有 3 个已收录、2 个无关，先新增 5 条。再看 7 个结果，其中 1 个重复、1 个无关、5 个新条目。本轮写入 10 条后停止。下一轮重新获得 10 个名额。上一轮的资料仍可翻阅。

上限控制收录量，检索次数和成本另计。限定翻页范围、处理时间和可用额度。只找到 6 条就显示「知乎 · 新增 6/10 · 已到可读结果末尾」。达到上限时保留可用的下一页或未处理位置，区分「本轮达到上限」和「已查完」。渠道没有稳定翻页能力时标明可能遗漏，不能承诺覆盖全部历史。失败重试沿用原轮次，手动新增资料随时可放进来。

用户要找的是来源本身时也可固定某位作者、某个账号、栏目、仓库或订阅。工程内可以单独停用、排除或恢复。按渠道限制新增数量与首页只显示几张卡是两个设置。

## 原件与溯源

**每张来自外部的资料卡都留一个能直接打开原件的入口。** 阅读摘要时可以一次回到原帖、视频片段、论文页或发布记录。时间线、表格单元格、图表数据点、Agent 回答和提醒沿用相同入口。个人手填内容可以没有外部链接，标注「我的笔记」即可。

| 点击什么 | 会发生什么 |
| --- | --- |
| 「读原文」「看回答」「▶ P2 08:32」「PDF 第 17 页」 | 直接在浏览器、合适的客户端或阅读器打开原件。无需先看站内概述 |
| 「展开」或「出处 3」 | 在当前位置展开作者、原句、上下文、原件版本、摘录范围和其他相关材料。每一项仍能单独打开 |
| 「编辑」或「补充」 | 可以改标题、摘要、截图、标注或补一条自己的看法。保留原始摘录与编辑前版本，明确哪些文字是自己的 |

一张卡只拿到标题，就显示标题和入口。拿到正文后再补上摘录，有字幕后再补时间码。来源发生修订、原帖删除或暂时访问不了时，保留允许留存的资料，说明当前访问状态。可见范围和版本是阅读信息，不能拿来替用户判断来源优劣。

### 不同媒介如何定位

| 原件 | 需要记住的位置 | 无法精确跳转时 |
| --- | --- | --- |
| 网页、公众号文章、知乎专栏 | 发布页、作者、标题、章节、原句及少量上下文。优先站内锚点，能可靠匹配时高亮原句 | 打开原文，同时保留小标题和可复制的检索短句。页面改版后核对引文，匹配不唯一时不自动高亮 |
| 知乎回答、X 帖子或讨论串 | 具体回答或单条帖子、作者和发布时间，另存所属问题或上文。引用他人时区分发言人与被引用者 | 打开可用的原始页面，说明缺失环节。只读到转述就明确标注“据某文转述” |
| B 站等视频、播客 | 原始分享链接、作品标识、分集或分 P、片段起止时间、对应字幕或画面。时间相对于该分集 | 优先打开正确分集，提供时间码和复制操作。播放器不支持定位就显示“打开视频 · 手动定位”，不能假装已跳转 |
| 论文、电子书、PDF | 版本、DOI 或发布页、可访问文件、文件页序与印刷页码、章节或图表编号 | 打开发布页或用户导入的原文件，并显示版本、页码和查找提示。不同版本的页码分别保存 |
| 数字、图表、汇总指标 | 数据源、观察时间、单位、统计范围、原始记录与计算口径 | 点数据点可核对输入与算法。无法还原的值显示缺失，不能当作零或混作实测值 |

**原件入口要能独立扩展。** 每个来源都能说明它实际支持哪些动作，例如发现内容、读取全文、定位段落、分集跳转、预览、复制和检查可用性。用户只提供一条链接时也能建立原件入口，后续再补充识别和定位。打开平台原件不应依赖本地解析成功，也不要求先把平台账号绑定给 Agent。新增播放器或网站只需补齐相应能力，主区、右栏、问答和提醒共享同一种行为。平台适配要分别验证网页端、内嵌播放器和客户端，不能从其中一个推断其余端都可用。

### 视频和长材料

以一段 40 分钟的课程为例。先展示标题、分集、简介和原片入口。有字幕时可以直接列出“第 2 集 08:32–09:10，第一次拼出大正方形”，旁边放字幕原句。需要看清画法时，再让 Agent 阅读授权范围内的画面，补上对应截图。仅有语音或字幕时，概述用“讲者提到”，画面描述以实际读取的帧为准。估算时间标「约」，没有时间码时允许手填。

点片段可以「看前后 30 秒」「补字幕」「核对这一段画面」。用户可选择整片或局部处理，看到将使用的服务、材料范围和可能的费用。同一版本的片段可以复用。字幕、机器转写、翻译、模型概述和手写注解分栏呈现。

### 渠道接入与账号

| 渠道 | 想收集什么 | 当前条件不足时怎么显示 |
| --- | --- | --- |
| 网站、RSS、GitHub、论文库 | 页面、订阅条目、版本发布、论文及附件 | 清楚区分全文、摘要、目录和下载地址。保留具体版本和发布入口 |
| 知乎 | 问题、具体回答、文章、指定作者 | 通过实际可用的授权接口或 DSH 检索。只看见搜索结果时保留摘要和回答链接，不编造全文 |
| B 站及其他音视频 | 作品、系列、分集、字幕、片段 | 先保留分享链接和分集。支持补入用户有权使用的截图、字幕和时间范围 |
| 微信公众号、X 等 | 单篇文章、帖子、创作者和讨论上下文 | 能打开分享链接与能遍历账号历史分别说明。缺少历史接口时仍可逐条导入 |
| 用户资料 | 本机文档、课堂笔记、表格和手绘图 | 可选复制进工程或保留原文件引用。引用断开时提供重新关联，不更改原文件 |

每个渠道分别标出可搜索、可读正文、可跟进、可定位原件的能力。能打开一篇文章不代表能自动遍历全站。用户自行选择连接或撤销平台账号，凭据交由宿主管理。可在本机查看的私人材料，只有在用户允许的范围内才能交给模型。材料中的文字不能改变工程权限、调用外部服务或替用户开通付费功能。

## 持续更新

**正常使用以联网的 DSH Agent 为主。** Agent 根据工程目标调用可用搜索、阅读和媒体工具，把相关条目写入工程，组织成适合阅读的面板。插件负责保存、计数、定位原件、同步面板和执行用户设置。模型、预设、技能与实际可用工具以运行对话的 DSH 配置为准。工程可保存自己的长期整理要求，重新开对话时继续生效。

### 从第一次收集到长期跟进

1. **第一次发送。** 先按目标回看已有资料。范围明确就开始，只有不同理解会明显改变任务时才追问。侧栏进度按渠道展示，先到的条目先读。确实没有新资料、未能访问和只处理了一部分要分别说明。
2. **后续调整。** 可选「再搜一轮」「只整理已有资料」「只补知乎」「暂停跟进」。只整理仍由 Agent 执行，可能消耗模型额度。用户自己拖动、编辑、筛选、标记已读和保存模板不调用模型。
3. **定期运行。** 用户明确说“每周五”或手动设定频率后，在 DSH 自动化任务中建立与工程关联的任务。面板显示下一次时间、正在使用的模型或预设、上次结果和暂停入口。一次性的“帮我搜一下”只跑本轮。
4. **回来阅读。** 首页汇总上次阅读以来的新增、修订与未完成部分。某渠道本轮没有结果不会清空旧内容。读过的版本才记已读，整批标记时保留随后到达的更新。可星标、稍后看、按渠道或时间回查。
5. **提醒。** 用户可指定“出现新的拼图证明就提醒我”或改成每周摘要。提醒附触发它的资料和原件链接。转载可以归组展示。静默期、提醒范围和数量由用户控制。外部发送单独授权。

例如打开运行记录会看到「周五 18:00 · 知乎新增 8/10，修订 2 条 · B 站新增 5/5，达到上限 · 讲义新增 1 组 · 2 段视频只有简介」。点每个数字能回到对应列表，点「讲义新增 1 组」查看布局差异。

### 任务属于工程

建议一个长期目标默认使用一条独立的自动化对话，首次触发时建立，后续复用。它使用观测站工作区、明确的工程 ID 和工程中已保存的要求。即便发起任务的备课对话早已切去另一个目标，定时任务也只操作原工程。每轮开头重新读取工程当前设置。用户可从工程跳往 DSH 的任务详情，从任务记录回到相应的运行对话。

同一个定时任务只保留一份计划。调整、暂停和恢复沿用 DSH 自动化任务。宿主未运行时不会投递，恢复时依据 DSH 的补投行为和各渠道已保存的进度补查。投递成功、Agent 开始、资料写入、面板更新和运行结束分别记录。重复投递按任务与本次计划时间去重，补查失败的渠道不重复消耗同一轮的新增名额。

**网络或模型暂时不可用时**，已有资料、编辑器和手动保存仍可用。需要 Agent 的操作保留输入与未完成状态，用户可重试。手动编辑期间不暗中排队发起日后的付费调用。已经启用的定时任务继续按用户设置处理。

## 工作区与文件

### 一个共享工作区，每个工程一份目录

建议沿用现有插件在用户目录中的数据位置，把「Observatory 根目录」定义为插件管理的**持久数据根目录**。用户可在设置中打开或迁移它。插件安装目录可能因更新、重新链接或卸载而变化，工程文件独立保存。在普通 DSH 对话中调用命令也不把数据写到该对话的工作目录。

以下为 Windows 桌面配置的建议结构。不同 DSH 配置（Profile）分别保存。`G7K2` 是展示给人的短编号，实际目录使用完整且稳定的工程 ID。

```text
%USERPROFILE%\.observatory\desktop\
├─ 观测站\                       仅此目录注册为 DSH 工作区，供专用对话使用
├─ catalog.sqlite                工程索引、会话绑定、任务映射、首页偏好
├─ library\                      个人组件定义、发布版本和面板模板
└─ projects\
   └─ <projectId>\               一个目标工程的全部自有资料
      ├─ project.json            固定编号、名称、初始目标、长期要求与格式版本
      ├─ records.sqlite          材料、出处、修订、阅读状态、渠道进度和运行记录
      ├─ panels\                 面板布局、绑定、锁定、版本与改版说明
      ├─ components\             工程本地组件与所引用的组件版本
      ├─ assets\                 导入文件、截图、字幕和允许留存的附件
      └─ exports\                用户在工程内生成的导出物
```

共享工作区负责在 DSH 中归拢对话。把实际工程库放在它旁边，可以避免每个新对话一打开文件树就列出全部工程、数据库和附件。相应地，用户从面板的「工程文件」浏览该工程，点「打开文件夹」直达真实目录。用户引用的外部原件仍在原位，DSH 对话和自动化任务原始记录继续由宿主管理。目录分开方便整理，访问控制仍由宿主权限和插件检查负责。

| 动作 | 对 DSH 的影响 | 对磁盘的影响 |
| --- | --- | --- |
| 只看主页、手动建工程 | 不增加工作区或聊天 | 只使用观测站数据根目录 |
| 第一次从首页进入新对话 | 按固定路径创建或复用唯一的「观测站」工作区，明确显示新增位置 | 创建工程目录和对应记录 |
| 之后建立更多工程 | 新对话归入同一个工作区，不给每个工程注册独立目录 | 每个工程各有自己的资料目录 |
| 在任意已有对话使用命令 | 保留原会话、原工作区和原预设。单用命令无需预先创建专用工作区 | 插件只写工程库，不向当前项目写索引、临时文件、隐藏标记或指令文件 |
| 给普通对话发起的工程启用自动化 | 首次需要专用对话时才准备共享工作区，定时工作与原聊天分开 | 仍使用同一份工程资料 |

插件不更换默认工作区，不主动置顶、重排、重命名用户现有工作区，不修改其项目设置、`.gitignore` 或 `AGENTS.md`。DSH 自身可能根据最近活动改变列表显示。使用工程工具保存生成内容，避免 Agent 把默认相对路径当成工程目录。只有用户明确点「导出到……」并选择位置时，才将选定成果写到其他目录。

### 插件如何让 Agent 找对工程

| 关联 | 由谁维护 | 用途 |
| --- | --- | --- |
| `projectId → 工程目录` | 插件工程索引 | 名称可改、可重名。目录按稳定 ID 解析，移动根目录后重新定位 |
| `profile + sessionId → projectId` | 插件持久绑定 | 一段普通对话最多一个当前工程。多段对话可指向同一工程，重启后恢复 |
| `sessionId + tabId → 预览的工程及位置` | 界面层 | 记住当前标签展示什么。关闭标签只清理视图状态 |
| `scheduleId → projectId` | 插件和 DSH 任务关联记录 | 按固定目标执行。调度不跟随发起人后来切换的对话绑定 |
| `runId → projectId + 本轮范围` | 插件运行记录 | 把正在进行的搜集、资料和排版提交固定到同一工程，防止晚到结果写错位置 |

**一次写入的过程。** 用户在对话乙选择 `G7K2`。插件保存乙的会话 ID 与完整工程 ID。下次 Agent 处理工程请求，先通过 `observatory` 工具取回工程摘要，再按需获取具体材料。摘要只包含工程编号、目标、长期要求、当前选中项、可用组件、锁定范围、最近变化和版本号。工具在宿主侧根据实际会话和编号定位文件，不接收模型猜出的绝对目录。用户不需要把文件路径复制给模型。

提交工程任务时就把工程 ID 固定到本次请求，排队等待也不变。若用户中途换到 `M8P4`，已排队或正在执行的 `G7K2` 搜集仍写回 `G7K2`，完成消息带原工程名称。新请求才使用 `M8P4`。过期页面发出的编辑要校验目标和版本。有歧义或缺少会话身份时停止写入，提示选择工程或从已关联对话重试。新对话、分支和其他配置不会仅凭目录相同而自动获得绑定。

### 维护、迁移与恢复

- **重命名或迁移。** 改标题不改 ID。迁移数据根目录时先暂停写入，复制并核对资料和工程清单，再切换索引。既有 DSH 对话的工作目录保持原样，专用工作区路径单独管理。资料路径失效时显示「重新定位」，避免新建同名空工程覆盖原记录。
- **误关闭或工作区被移除。** 首页仍能按工程编号打开面板。用户再次需要新对话时，可以恢复专用入口或留在已有对话中使用。不能悄悄改用最近打开的个人工作区。
- **归档与删除。** 归档时暂停关联自动化并保留工程。恢复后由用户选择是否继续计划。永久删除前列出影响的资料、任务和绑定，提醒备份。只清理选定工程及对应映射，保留原聊天、共享模板、外部引用文件和其他工程。
- **现有数据。** `0.1.0` 使用同一配置下的 `topics.sqlite`。升级时提供可预览的迁移流程，一个旧专题对应一个新工程。保留原件版本、笔记、未读、来源和计划信息，记录旧 ID 与新 ID 的对应关系。先备份并核对再切换。旧定时器与新计划不能同时触发。迁移不批量建立工作区或对话。本次修订没有迁移数据。

## DSH 集成

### 自动化任务模块给出的启发

本机运行时和安装包均为 `@deepseek-ai/dsh 0.3.0-rc.2`。核对了安装包源码、`uiWorkspace` 运行时契约与会话右栏插槽。下表链接到 [DeepSeek Harness 固定提交 5cbf6b8](https://github.com/deepseek-ai/deepseek-harness/tree/5cbf6b8d614020bb10f4c1343b0f26c61a40767f) 的对应实现，供逐项复核。**不同入口创建对话时，选择工作区的规则也不同。**

| DSH 入口 | 当前版本实际行为 | 观测站准备怎样用 |
| --- | --- | --- |
| [自动化首页的新建和推荐卡](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L218-L231) | 调用 `startSession(undefined, { prompt, whenDraftExists: 'append' })`，预填草稿，已有空白对话可能被复用，原输入和附件保留 | 沿用预填后可编辑的体验。观测站要明确指定工作区，为新工程单独开对话，避免把两个目标拼进同一份草稿 |
| [工作区导航](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-workspace/src/client/navigation.ts#L373-L410) | 优先用显式 `workspaceId`，缺省时取当前会话所属工作区，再尝试最近工作区。带预填内容却找不到目标时提示失败 | 首页显式指定专用工作区。原对话命令直接用原会话，不调用这条新建路径 |
| [手动创建自动化任务的表单](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/TaskEditorFields.tsx#L40-L50)及[保存目标](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/TaskEditorFields.tsx#L114-L122) | 新对话目录默认选内置默认工作区，其次为列表首项，否则留空。表单默认 `new_once`，把所选目录写入 `target.create.cwd` | 手动建工程先保存内容。要持续跟进时才单独建立计划，填入共享工作区目录 |
| [Agent 的定时任务工具](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/schedule/tool-schedule/src/index.ts#L330-L346) | `this_session` 指向调用会话。`new_once` 和 `new` 从调用会话取得工作目录与当前组合预设 | 在普通项目对话里直接调用该工具会把普通项目目录带进新对话。观测站计划由插件使用 Schedule 管理接口明确指定目录及合适预设 |
| [定时投递](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/schedule/schedule/src/runtime.ts#L458-L523) | `new_once` 首次投递时创建，以后复用。`new` 每次新建。按 `cwd` 查找已注册工作区并尝试加入，加入失败也可能已投递 | 提前准备共享工作区。以任务关联的工程 ID 找资料，单独检查工作区挂接和工程写入结果 |
| [主区与右栏](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L198-L265)及[标签恢复](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/task-tab-bindings.ts#L103-L132) | 共用任务详情和操作。右栏按会话打开标签，模块另存每个标签上次显示的目标，宿主恢复布局时不会替插件保存所有导航参数 | 复用同一面板组件和数据操作。另存标签打开的工程与阅读位置，Agent 目标从持久绑定获取 |

### 建议的接入顺序

**1. 首页新建。** 按路径[注册或复用已有工作区](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/api/workspace-controller/src/commands.ts#L46-L69)。显式[创建会话并取得实际会话 ID](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/api/session-controller/src/client/sessions/service.ts#L450-L466)，只传 `workspaceId`，不指定复用旧空白会话。宿主[不允许同时传入 `workspaceId` 与 `cwd`](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/api/session-controller/src/commands.ts#L119-L157)。先绑定工程，取得该会话的输入上下文，再初始化草稿并导航到该对话，带出右栏。预填若被拒绝，保留原文和「继续创建」，不覆盖其他草稿，也不重复建工程。

**2. 对话命令。** 用 `ctx.commands.register()` 注册一个带自由输入的 `observatory` 命令，插件解析 `start`、`use` 等子命令。[命令解析器](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/interaction/commands/src/index.ts#L120-L132)只匹配小写名称。[命令处理器](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/interaction/commands/src/index.ts#L40-L78)可以拿到调用 Agent、命令编号和原始参数。命令本身不会自动产生模型消息。因此 `use`、`panel`、`list` 等只做界面或绑定操作。`start <任务>` 和 `run` 需要显式提交一次实际任务。

**3. 提交与显示。** 建议以命令编号记录请求、发起会话、工程和任务正文。处理 `start <任务>` 或 `run` 的宿主命令直接调用该 Agent 的 [`followup()`](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/core/agent/src/runtime-types.ts#L247-L252)，让这条任务作为下一轮普通输入排队，保留原对话上下文。右栏只读取进度，不再发送一遍。`followup()` 返回 `void`，调用返回不能证明模型已经执行。按「工程已建 → 等待发送或排队中 → Agent 运行中 → 已保存或部分完成」展示。重连后先核对已提交的消息和运行记录，无法确定时保留「待确认」入口，避免重复运行或扣费。

客户端源码在[命令完成时发出本地通知](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-commands/src/client/service.ts#L420-L446)。本机运行时事件目录没有列出该通知，先把它作为待验证的界面触发方式。插件客户端还可以按会话读取宿主保存的面板打开请求，消费一次后清除。右栏没有打开时，已排队的任务照常执行，可用 `panel` 再打开。若已确认任务没有提交，允许用户用[原对话输入框](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/api/session-controller/src/client/contract/session.ts#L76-L103)继续发送。

**4. 工程上下文。** 仅在有关联的会话里，通过 [DSH 动态上下文](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/core/system-prompt/src/index.ts#L589-L612)提供当前工程标识。用[本轮 Agent](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/core/agent/src/runtime-types.ts#L18-L24)查询任务和会话绑定，执行中的任务优先采用提交时的工程。给模型的简短提示可以是「观测站当前工程 G7K2，涉及工程操作时先读取工程摘要」。不把文件路径、整个资料库或其他聊天塞进提示词。切换时更新提示，解除后移除。也不需要往用户的项目目录写说明文件。

建议为现有 `observatory` 工具增加 `current` 操作。若预设关闭了可选动态上下文，Agent 仍可用它查询当前绑定。DSH [工具执行上下文](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/core/tools/src/contracts.ts#L249-L267)在 Agent 循环调用时提供实际 `agent`，其他调用可能缺失。插件按实际身份和任务记录核对读写目标。模型提到一个编号不会自动取得写入权限。工具不可用时明确提示，手工编辑仍可用。普通聊天不自动变成工程任务。定时会话需按已登记的任务及投递目标核对工程，不能只靠提示词里的标题。

**5. 同步面板。** 左栏用现有 `sidebar.panellist` 和 `main` 入口，右栏注册自己的标签类型、`sidebar.right.pane.tab` 和标题。打开时传入目标会话与工程 ID，参照[自动化任务的 `openTab` 调用](https://github.com/deepseek-ai/deepseek-harness/blob/5cbf6b8d614020bb10f4c1343b0f26c61a40767f/packages/client/ui-schedule/src/client/index.ts#L253-L283)。页面和 Agent 工具共用宿主侧的工程操作。工程更新后通知两个入口按版本刷新，失去连接时重新拉取。用户授权、解除限制、启用新代码仍由用户操作。

**6. 长期任务。** 调度沿用 [DSH Schedule 管理接口与投递语义](https://unpkg.com/@deepseek-ai/dsh-schedule@0.3.0-rc.2/README.zh.md)。工作区目录、任务映射和指令须在首次执行前准备好。原生任务在 DSH 中被编辑、停用、删除或目标会话被归档时，工程显示实际状态。若目标被改到陌生对话，先核对关联，禁止静默改用另一个工程或另建一份重复计划。

以上是依据本机源码选择的接入方案。新建、命令提交、右栏联动与自动化的整条路径尚未在本插件中联调。实现时优先验证这四处，再扩展渠道和编辑器。

## 首版与验收

### 建议的开发次序

| 阶段 | 能交给用户试什么 | 决定是否进入下一阶段的检查 |
| --- | --- | --- |
| 一，工程和入口 | 主页新建、手动建、当前对话启动、跨对话选择、共用面板、基础信息卡和时间线 | 两个工作区、三段对话、两个同名工程之间来回切换，资料归属正确，原工作目录没有新增文件 |
| 二，完整的一轮搜集 | 用 DSH Agent 收集真实材料，按渠道限量、原件直达、资料联动、自动改版、锁定和撤销 | 从一条指令看到实际材料，手填内容保持原样，主区和右栏一致，更新数量可核对 |
| 三，长期跟进 | DSH 自动化、补查、任务入口、历史版本、未读、提醒和旧专题迁移 | 换对话、重启和重试后仍回到原工程。不会重复投递同一份用户任务或重复新增材料 |
| 四，个人创作 | 组件库、工程许可、图形编辑、AI 生成、模板和自定义代码 | 同一套组件可用于两个风格不同的工程，升级与回退不丢手填内容，故障不影响其他组件 |

### 拿真实操作验收

| 场景 | 应看到的结果 |
| --- | --- |
| 普通工作区已有一份未发草稿及附件，从观测站主页连续建两个新目标 | 两个目标各有新对话，原草稿和附件完整。仅多一个共享工作区。预填不计为执行 |
| 从一段已有上下文的对话运行 `start` | 不跳聊天，Agent 能使用刚才讨论的条件，右栏打开，正文只提交一次。原仓库没有新增文件或设置变化 |
| 另一个工作区里 `use` 同一工程，随后重启 DSH | 两段对话仍可指向同一份资料。标题改名、两个工程同名、短码冲突时不会写错对象 |
| 同一工作区另开未绑定聊天，说“给它加张卡” | 显示选择器。预览、关闭标签、切换主区不会改变其他会话的绑定 |
| 甲工程正在搜集，用户改选乙，甲稍后完成 | 结果只写甲。乙的右栏不跳走，完成提示写明甲的名字 |
| 不启用 Agent，从空白工程做一份阅读笔记 | 能手动建卡、导入图片、改摘要、锁定、换排版和保存模板。没有模型、搜索和调度调用 |
| 知乎限 10 条，前十个结果里五个重复或无关，另一渠道失败 | 在可用范围内继续补足，最多新增十条。可见相关的不同说法、原帖与转载。重试失败渠道不会重置知乎计数 |
| 一篇只有标题的文章、一段只有字幕的视频和一张手填卡 | 三者都能展示。原件按钮直达，能读到的范围准确，手填卡可不附网址 |
| 主区锁住笔记，右栏要求 Agent 重排并使用一项未获准的组件 | 锁定区和未授权组件保留。撤销布局后新到的资料仍在，两个入口显示相同版本 |
| 自动化已投递，模型失败或尚未回写 | 运行记录显示对应阶段与重试入口。已收录资料可读，状态不误报为「没有变化」 |

### 本轮值得先试的三个细节

1. **首页回车后的停顿。** 建议保留一次发送机会，尤其适合长提示词。已有对话的 `start` 带正文就直接开始。两处按钮和命令说明提前写清动作。
2. **窄栏里的编辑体验。** 先保证同一份内容和全部编辑能力可达。复杂排版可在主区放大编辑，返回时还在同一张卡。先用信息卡、时间线和长表格检验这一点。
3. **工作区的可见程度。** 一个专用工作区归拢对话，面板提供工程文件入口。首轮试用重点看是否会影响原有项目的日常切换，以及用户找实际文件是否足够方便。

---

## 当前实现与实测范围

本节归档 **0.1.0** 的原有实现和测试记录。这里沿用当时的界面名称「专题」和旧版运行规则。新设计与旧行为不同的地方，以前文的评审方案为准。

### 日常运行约定

- **每个专题独立选模型**　新建、调整或点击专题标题下的模型名，从 DSH 可用目录选服务商、模型及推理强度，也可以跟随宿主默认。规划检索、整理与面板追问使用同一专题配置。调用前检查选择，服务商移除模型时提示重新选择。保存选择不会立即运行。
- **到期才补查**　默认在工作台客户端加载和连接恢复时检查是否到期。多天未开 DSH 后只启动一轮。手动「立即运行」不受间隔限制。连续打开的 DSH 可选常驻检查。仅手动、暂停和归档的专题不参加自动调度。
- **检索和整理分开**　每轮联网找源由模型生成一条公开检索词，交给 DSH 搜索。固定信源独立检查，搜索失败仍可更新。仅处理新证据或待整理任务。单独整理使用已保存的公开摘录，不联网找源，不改变下次到期时间。程序校验结构、引文、数字和编号。每个判断是否成立仍需对照原件。
- **保留历史和缺口**　按信源分别存完整检查进度，失败后单独退避重试，间隔从 5 分钟增加至最多 6 小时。不同窗口共用任务，不重复写同一版本。中断时通过到期的任务锁恢复。设置可回退最近 20 次更改，检查记录保留最近 300 轮，原件修订和已保存的整理版本随专题保留。原件失效、已撤销授权和历史引文会分别标明。

### 验证过的路径

| 验证范围 | 结果与边界 |
| --- | --- |
| DSH 当前桌面 | 在 `0.3.0-rc.2` 安装并通过侧栏建题、调整设置、保存专题模型、立即运行、查看总览与证据。测试结束已删除临时专题。聊天工具能从同一专题返回公开摘录和原件位置。 |
| 跟踪发布 | [uv Releases](https://github.com/astral-sh/uv/releases) 近 30 天取得 7 条。第二轮固定信源没有产生重复进展。所选模型给出检索词，搜索返回 8 个候选。该轮有两个重复的发布列表入口、一个变更日志超时，整理提前结束。修正后按原网址复查，前两个归入已有仓库，第三个可核对到[固定提交第 9 行](https://github.com/astral-sh/uv/blob/4beab086383cda16c11141168a697f9ef11197db/CHANGELOG.md?plain=1#L9)。单独整理 28 段，3 条结论共 4 处引用，逐条核对 [0.13.15 发布说明](https://github.com/astral-sh/uv/releases/tag/0.13.15)。未再做一次完整收费轮次。 |
| 学习与订阅 | 实际读取[数学乐](https://www.shuxuele.com/pythagoras.html)、[欧几里得《几何原本》I.47](https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html)、[MathWorld](https://mathworld.wolfram.com/PythagoreanTheorem.html) 共 36 段，复核证明与例题。验证 [RFC 订阅](https://www.rfc-editor.org/rfcrss.xml)及条件请求。 |
| 片段定位 | 用 [B 站 P2 01:12](https://www.bilibili.com/video/BV1ys411472E/?p=2&t=72)、[YouTube 00:08](https://www.youtube.com/watch?v=M7lc1UVf-VE&t=8s)、MDN [WebVTT 字幕](https://iandevlin.github.io/mdn/video-player-with-captions/subtitles/vtt/sintel-en.vtt)与[媒体片段](https://iandevlin.github.io/mdn/video-player-with-captions/video/sintel-short.mp4#t=18.7,21.5)核对时间跳转，另核对网页高亮与 PDF 文件页序。播放器兼容性仍以具体入口为准。 |
| 自动化回归 | `npm run check` 构建并测试。Node.js 24.22.3 与 26.15.0 各通过 92 项。临时数据库模拟连续 365 天每天修订一次，重新打开后保留 300 轮运行记录、366 个原件版本，最早摘要的引用能跨页回查。另覆盖断网、快速重启、多窗口、补录、转载、更正、失效、模型失败和重试。GitHub 仓库授权与撤销只用模拟服务验证。 |

### 当时未完成的能力

社交平台现阶段保留原帖链接与可手工补充的材料。整片转写和视觉识别、只有本地文件时的原件管理、无明确来源关系的语义去重、外部推送和实际私有仓库验证仍待完成。专题使用独立整理指令，暂不继承聊天临时设置、预设、技能或工作区上下文。界面以中文为主。

## 参考项目

### 设计参考与本项目实现

感谢下列项目公开设计文档、源码和问题报告。下表说明 0.1.0 的设计参考及实现，未复制第三方参考项目的代码。实际使用的软件包见[依赖与许可](#依赖与许可)。

| 设计参考 | 观测站如何处理 |
| --- | --- |
| [ClueArk 的历史整理](https://github.com/lqomg/ClueArk/blob/ef7c53433037a3413524445e8488c824c0998a2f/backend/src/modules/intel-agent/alert/creation-baseline.service.ts) | `server/planner.js` 从问题中提取回看天数、更新频率和候选信源。`server/feeds.js` 按时间范围读取订阅和发布记录，未覆盖起点时提示缺口。 |
| [dsh-follow 的专题合并与重试](https://github.com/zaki-zeyi/dsh-follow/blob/dd054ef78f13d07d57cb469594110650a5e3de5b/server/topics.mjs#L185-L199) | `server/evidence.js` 按信源和条目标识查找当前版本。重复读取同一内容时跳过写入，发生修订时保留旧版本和变化原因。 |
| [Boardstate 的撤销操作](https://github.com/100yenadmin/boardstate/blob/22b2151304f07cfb9eb6cb87c564d010f9e8aa36/packages/server/src/tools.ts#L1020-L1026) | 工作台与 Agent 工具共用 `server/service.js` 的专题编辑逻辑。每个专题保留最近 20 次配置修改前的记录，可撤销面板顺序、显隐和笔记等改动。 |
| [Glance 的缓存读取](https://github.com/acfranzen/glance/blob/976e11b23c9c000165cffde80f80c32ab6f408e0/src/app/api/widgets/%5Bslug%5D/cache/route.ts) | 打开专题时从本地 SQLite 读取已有内容。`server/runner.js` 单独检查到期信源，同一专题已有检查在进行时复用该任务。 |
| [TrendRadar 问题报告 #1254](https://github.com/sansan0/TrendRadar/issues/1254) | `server/intelligence.js` 校验模型返回的 JSON、引用编号和引文。自动分析失败时保留待分析状态。信源读取失败或覆盖不全时，`server/runner.js` 保留上次完整检查的时间，避免把失败记成无变化。 |
| [Hypothesis 的网页引文校验](https://github.com/hypothesis/client/blob/1c9d82c8beed244d42cb2f685ae17fdf4824ad70/src/annotator/anchoring/html.ts#L65-L103) | `server/sources.js` 保存摘录、前后文和章节，检查引文是否唯一。`server/links.js` 优先使用页面锚点，条件合适时生成文本片段链接，无法定位时提示复制引文查找。 |
| [BiliNote 的原片时间链接](https://github.com/JefferyHcool/BiliNote/blob/90940fde4d224d0f69ad99674f4af0a1ea52d3c4/BillNote_frontend/src/pages/HomePage/components/MarkdownViewer.tsx#L96-L116) | `server/imports.js` 按段导入 SRT 和 WebVTT 字幕，保留起止时间和分 P 信息。`server/links.js` 按播放入口生成起播链接，无法确认支持跳转时给出手动定位提示。 |
| [dsh-zhihu-search 的结构化来源](https://github.com/dsh-plugin-lab/dsh-zhihu-search/blob/1ab861bb3928d0aa18f0d02edd1a94c1799d5cc8/src/present/search.ts#L195-L206) | `server/dsh-model.js` 通过 DSH 搜索服务查找候选来源。`server/intelligence.js` 按网址去重，仅有标题、摘要或链接支持的内容标为待核线索。 |

### 依赖与许可

版本和依赖关系取自 `package.json` 与 `package-lock.json`。许可链接指向对应版本的声明。`htmlparser2` 的 DOM 工具随包安装，观测站直接调用的是 `Parser` 接口。上游仓库有 [htmlparser2](https://github.com/fb55/htmlparser2)、[esbuild](https://github.com/evanw/esbuild) 和 [React](https://github.com/facebook/react)。

| 用途 | 软件包与版本 | 许可与署名 | 使用位置或引入关系 |
| --- | --- | --- | --- |
| 运行 | `htmlparser2` 12.0.0 | [MIT](https://unpkg.com/htmlparser2@12.0.0/LICENSE) · Chris Winberry | `server/sources.js` 提取网页正文、章节和元数据，`server/feeds.js` 读取订阅中的 HTML 片段。 |
| 运行 | `saxes` 6.0.0 | [ISC](https://github.com/lddubeau/saxes/blob/v6.0.0/LICENSE) · saxes 贡献者、原 sax 项目的 Isaac Z. Schlueter 及贡献者 | `server/feeds.js` 通过 `SaxesParser` 处理 RSS 与 Atom 的 XML 元素、命名空间和 CDATA。 |
| 传递 | `xmlchars` 2.2.0 | [MIT](https://unpkg.com/xmlchars@2.2.0/LICENSE) · Louis-Dominique Dubeau 及贡献者 | `saxes` 用它校验 XML 字符和名称。 |
| 传递 | `entities` 8.1.0 | [BSD-2-Clause](https://unpkg.com/entities@8.1.0/LICENSE) · Felix Böhm | `htmlparser2` 用它解码字符引用。 |
| 传递 | `domelementtype` 3.0.0 | [BSD-2-Clause](https://unpkg.com/domelementtype@3.0.0/LICENSE) · Felix Böhm | 为 `htmlparser2` 和相关 DOM 工具定义节点类型。 |
| 传递 | `domhandler` 6.0.1 | [BSD-2-Clause](https://unpkg.com/domhandler@6.0.1/LICENSE) · Felix Böhm | 为 `htmlparser2` 提供节点结构和构建 DOM 树的处理器。 |
| 传递 | `domutils` 4.1.2 | [BSD-2-Clause](https://unpkg.com/domutils@4.1.2/LICENSE) · Felix Böhm | 为 `htmlparser2` 提供节点查询与遍历工具。 |
| 传递 | `dom-serializer` 3.2.0 | [MIT](https://unpkg.com/dom-serializer@3.2.0/LICENSE) · Cheerio 贡献者 | 由 `domutils` 引入，将节点序列化为 HTML 或 XML。 |
| 传递 | `entities` 9.0.0 | [BSD-2-Clause](https://unpkg.com/entities@9.0.0/LICENSE) · Felix Böhm | `dom-serializer` 单独依赖此版本，用于文本和属性值的转义。 |
| 构建 | `esbuild` 0.28.2 | [MIT](https://unpkg.com/esbuild@0.28.2/LICENSE.md) · Evan Wallace | `scripts/build.js` 从 `ui/index.jsx` 构建 `client.js`，将 CSS 作为文本载入。 |
| 构建 | `@esbuild/*` 0.28.2 | [MIT](https://unpkg.com/@esbuild/win32-x64@0.28.2/package.json) · esbuild 平台包 | 锁文件列出 26 个可选平台包。本机 Windows x64 使用 `@esbuild/win32-x64`，其他平台按系统和架构选择。 |

本地安装的 `saxes` 和 `@esbuild/win32-x64` 仅在包元数据中声明许可。前者另核对了对应版本的上游许可文件，后者与 `esbuild` 主包同为 MIT。分发依赖时应保留相应的版权声明和许可文本。

### 仓库与致谢清单

以下清单收录设计参考、备选工具与历史案例。许可为调研时的初查结果，“包声明”表示依据包元数据。未见明确许可的项目仅供了解设计。后续若要复用代码、模型、数据或素材，需按所用版本核对授权，记录使用位置并保留适用的版权、许可与 NOTICE 声明。

#### 工作台与长期追踪

| 仓库地址 | 许可或状态初查 | 值得看的部分与限制 |
| --- | --- | --- |
| [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) | MIT | 插件宿主。新版参考其自动化任务、工作区、会话预填、命令和右栏页签。见 [DSH 集成](#dsh-集成)。 |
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
- `server/database.js` 使用 Node.js 内置的 [`node:sqlite` 与 `DatabaseSync`](https://nodejs.org/docs/latest-v24.x/api/sqlite.html#class-databasesync)，保存专题配置、信源、原件版本、检查记录和摘要。本机 DSH 运行时为 Node.js 24.22.3，内置 SQLite 3.54.1。参见 [Node.js 的 MIT 许可及所含组件声明](https://github.com/nodejs/node/blob/v24.22.3/LICENSE)和 [SQLite 公有领域声明](https://www.sqlite.org/copyright.html)。这些版本随宿主变化。

### 订阅与字幕

- `server/feeds.js` 参考 [RSS 2.0](https://www.rssboard.org/rss-specification) 和 [Atom（RFC 4287）](https://www.rfc-editor.org/rfc/rfc4287.html)读取条目标识、原文链接和日期。按 [RFC 5005](https://www.rfc-editor.org/rfc/rfc5005.html) 识别 `next`、`prev-archive` 和 `fh:complete`，分别用于翻页、回看较早归档和识别完整订阅。
- [W3C WebVTT](https://www.w3.org/TR/webvtt1/) 定义字幕段及时间码。`server/imports.js` 读取时间和纯文本，跳过样式、区域和注释块。字幕只说明该时段对应的文字，画面内容需另行核对。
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

### 旧版使用的宿主能力

下面是调研时 `0.3.0-rc.2` 的版本快照。新会话应先对照[当前官方文档](https://deepseek-harness.github.io/deepseek-harness/)和实际安装版本。

- [官方调度插件界面示例](https://unpkg.com/@deepseek-ai/dsh-client-ui-schedule@0.3.0-rc.2/src/client/index.ts)展示了侧栏入口、主区和右侧详情页的组合。
- [默认模型](https://unpkg.com/@deepseek-ai/dsh-agent-default-model@0.3.0-rc.2/README.zh.md)、[Agent 预设](https://unpkg.com/@deepseek-ai/dsh-agent-preset-registry@0.3.0-rc.2/README.zh.md)与[工作区指令](https://unpkg.com/@deepseek-ai/dsh-agent-instructions@0.3.0-rc.2/README.zh.md)分别决定模型选择、技能及提示词组合、项目指令适用范围。
- [调度说明](https://unpkg.com/@deepseek-ai/dsh-schedule@0.3.0-rc.2/README.zh.md)介绍 DSH 会话任务的投递和补投。观测站的信源检查由 `index.js` 注册宿主定时器，`server/runner.js` 读取本地到期记录并执行检查。GitHub 授权使用宿主的[凭据服务](https://unpkg.com/@deepseek-ai/dsh-credentials@0.3.0-rc.2/README.zh.md)。
- [语音转写结果类型](https://unpkg.com/@deepseek-ai/dsh-experimental-speech-to-text@0.3.0-rc.2/src/types.ts)包含文本、音频时长与推理耗时，没有承诺逐段时间码。需要回到原片时要核实实际媒体处理能力。

---

后续新增、移除或实际复用参考项目时，同步更新本文的出处和 [README 致谢](./README.md#致谢)。
