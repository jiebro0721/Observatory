# 参与观测站

## 试用与反馈

不写代码也可以参与。先用[五分钟试用清单](./docs/TESTING.md#先试这五步)检查本地功能，或按[快速上手](./docs/QUICKSTART.md)走一遍搜集、整理和排版。旧版请用对应的[历史清单](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/TESTING.md)。

[报告故障](https://github.com/jiebro0721/Observatory/issues/new?template=bug.yml)或[反馈使用体验](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml)时，写清 DSH 完整版本、观测站标签或提交号、操作步骤和实际结果。请用虚构资料复现，公开讨论中不要附工程库、完整日志、密钥、附件或真实对话。

## 从源码开发

准备 Git、Node.js 24 或更新版本与 npm。以下命令使用 `main`。要复现以前的版本，请在 `npm ci` 前切换到对应的标签或[历史提交](#历史文档)。只想使用插件可以[直接安装](./README.md#安装)。

```sh
git clone https://github.com/jiebro0721/Observatory.git
cd Observatory
npm ci
npm run check
npm run check:package
```

`npm run check` 先运行 `npm run lint`（用 esbuild 逐文件解析源码、测试、样式与语言包，警告也会报错），再从 `ui/` 重新生成压缩的 `client.js`，检查入口语法并运行 `test/` 下的自动化测试。`npm run check:package` 用 `npm pack --dry-run` 检查安装包和文档链接，不发布到 npm。在 Git 工作区内还会检查误跟踪的忽略文件和漏加的分发文件；新增分发文件请先暂存。仅修改界面时也可先用 `npm run build` 构建。CI 在 Windows 与 Ubuntu 上分别检查 Node.js 24 和 26。

实机试用前先核对[宿主兼容性和备份](./docs/COMPATIBILITY.md)。**加载服务端时就会检查和升级旧工程库**。使用独立的 DSH 测试 profile，在「插件 → 添加插件」填入仓库根目录的绝对路径，安装后保留这个目录。用 `git rev-parse --short HEAD` 记录实际提交号，不能仅凭包版本判断安装来源。

[实机记录](./docs/TESTING.md#实机验收记录)只覆盖所列版本和操作。验证模型、联网或计划投递前，先确认服务商、模型、费用和授权。用独立的测试工程，不带入日常资料或草稿。首次投递使用投递时的 DSH 默认模型，无法确认时请跳过。完成后按[试用清单](./docs/TESTING.md#可选涉及模型或联网的验收)清理自己创建的测试计划与工程。

## 改动放在哪里

| 路径 | 用途 |
| --- | --- |
| `index.js`、`cordis.patch.yml`、`locale/` | DSH 服务端入口、插件注册与语言资源 |
| `server/`、`skills/` | 工程库、资料、排版、命令权限和[八种任务](./docs/GUIDE.md#八种工程任务)的简短指引及共用操作说明 |
| `ui/`、`scripts/build.js` | 客户端源码和构建脚本。请勿手改生成的 `client.js` |
| `test/` | 临时工程库、模拟宿主和界面交互测试 |
| `docs/` | [文档索引](./docs/README.md)、[快速上手](./docs/QUICKSTART.md)、[操作与权限](./docs/GUIDE.md)、[试用步骤](./docs/TESTING.md)、[版本验证与排错](./docs/COMPATIBILITY.md)、[参考来源与许可](./docs/REFERENCES.md) |

## 修改任务时

- 每个任务入口写明常规步骤、何时额外读取和何时停止。查重、写说明、排版与设计等共用操作按需加载，普通聊天不加载。写入、联网和工程权限由宿主校验。
- 修改[信源规则](./docs/GUIDE.md#全局信源与工程信源)时，分别测试全局继承、工程覆盖、仅核验项、严格模式空列表、网址边界、运行中修改和续搜。只向允许搜集的任务提供生效配置，确认只读和离线任务看不到配置，手工编辑与渠道上限不受影响。
- 修改 `/ob organize` 时测试选区去重、跨工程隔离、版本冲突和说明过期。修改 `/ob layout` 时检查绑定重组、锁定和未授权组件、手写便签及个人组件限制。`new` 和 `update` 复用这些规则，核对新增、变化和未变资料的处理。
- 对照[适配清单](./docs/COMPATIBILITY.md#适配新版-dsh-的检查清单)核对原生 `/` 候选、带参命令和菜单状态。同步中英文文案，检查八份任务入口和共用指引都随包分发。开发计划不随包发布，用户文档中的本地链接须指向包内文件。

## 提交 Pull Request

截图原件、临时导出和本地打包结果放在 `.check/`。只将裁去侧栏、账号、工程编号、对话与本机路径且已检查元数据的成图放在 `docs/assets/`，逐张登记到 `.gitignore`、`package.json` 和 `scripts/check-package.js` 的公开清单。提交前用 `git status --short --untracked-files=all` 和 `git diff --cached --stat` 分别核对未跟踪文件和暂存内容；忽略规则不会移除已跟踪文件。

1. 从最新 `main` 创建分支，一次解决一个可描述的问题。修复故障时尽量附能重现问题的测试。
2. 修改客户端后提交重新构建的 `client.js`，以便按 `main` 或 Git 标签安装时直接使用。新增运行时文件时同步检查 `package.json` 的 `files`、导出和分发清单。
3. 运行上面的两个检查和 `git diff --check`。说明系统、宿主版本、复现步骤与未测范围，分开记录自动化结果和真实 DSH 操作。
4. 影响入口、权限或升级行为时，更新手册和[版本记录](./CHANGELOG.md)。请保留已有参考来源和第三方声明。

## 历史文档

按版本查阅：[0.4.0 的四条资料示例](https://github.com/jiebro0721/Observatory/blob/bc9c41024d9cea2cbda2120e0bed60b1eef02572/docs/QUICKSTART.md) · [0.3.0 使用手册](https://github.com/jiebro0721/Observatory/blob/v0.3.0/docs/GUIDE.md)。

旧稿固定在阶段性提交 `0920874`，不随 `main` 改写。早期命令、独立画板和任务数量不代表当前实现。查现行行为请用[使用手册](./docs/GUIDE.md)，查版本差异请看[更新记录](./CHANGELOG.md)。

- [R2 产品评审稿与宿主接入调研](https://github.com/jiebro0721/Observatory/blob/09208744a8da1d45e7b44782f5bc88ba0b32548e/PROJECT.md) · [0.3.0 交互和权限设计](https://github.com/jiebro0721/Observatory/blob/09208744a8da1d45e7b44782f5bc88ba0b32548e/docs/V0.3.0.md)
- [逐轮开发清单与验证进度](https://github.com/jiebro0721/Observatory/blob/09208744a8da1d45e7b44782f5bc88ba0b32548e/TASKS.md) · [历史桌面实测和适配清单](https://github.com/jiebro0721/Observatory/blob/09208744a8da1d45e7b44782f5bc88ba0b32548e/docs/COMPATIBILITY.md)
