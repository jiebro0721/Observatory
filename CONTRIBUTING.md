# 参与观测站

## 试用与反馈

不用搭建开发环境也可以参与。先看[五分钟试用清单](./docs/TESTING.md)，遇到问题可以[报告故障](https://github.com/jiebro0721/Observatory/issues/new?template=bug.yml)或[反馈使用体验](https://github.com/jiebro0721/Observatory/issues/new?template=feedback.yml)。请标明观测站和 DSH 两个版本，尽量用虚构资料复现。公开讨论中不要附工程库、完整日志、密钥、附件或真实对话。

## 从源码开发

准备 Git、Node.js 24 或更新版本与 npm。`main` 是开发基线。要复现特定试用版本，请从对应标签开始。

```sh
git clone https://github.com/jiebro0721/Observatory.git
cd Observatory
npm ci
npm run check
npm run check:package
```

`npm run check` 从 `ui/` 重新生成 `client.js`，检查客户端与服务端入口语法，运行 `test/` 下的自动化测试。`npm run check:package` 用 `npm pack --dry-run` 检查安装包的完整性，不发布到 npm。仅修改界面时也可先用 `npm run build` 构建。

需要实机验证时，在 DSH「插件 → 添加插件」填入构建目录的绝对路径。使用单独的测试工程，安装前先核对[宿主兼容性和升级备份](./docs/COMPATIBILITY.md)。本地链接目录要保留。不要在日常工程或已有草稿上试删除、自动化和真实模型投递。

## 改动放在哪里

| 路径 | 用途 |
| --- | --- |
| `index.js`、`cordis.patch.yml`、`locale/` | DSH 服务端入口、插件注册与语言资源 |
| `server/`、`skills/` | 工程库、资料、排版、命令权限和 8 种任务指引 |
| `ui/`、`scripts/build.js` | 客户端源码和构建脚本。请勿手改生成的 `client.js` |
| `test/` | 临时工程库、模拟宿主和界面交互测试 |
| `docs/` | [操作手册](./docs/GUIDE.md)、[交互与权限约定](./docs/V0.3.0.md)、[验证记录](./docs/COMPATIBILITY.md) |

## 提交 Pull Request

1. 从最新 `main` 创建分支，一次解决一个可描述的问题。修复故障时尽量附能重现问题的测试。
2. 修改客户端后提交重新构建的 `client.js`，以便按 Git 标签安装时直接使用。新增运行时文件时同步检查 `package.json` 的 `files`、导出和分发清单。
3. 运行上面的两个检查和 `git diff --check`。说明系统、宿主版本、复现步骤与未测范围，分开记录自动化结果和真实 DSH 操作。
4. 影响入口、权限或升级行为时，更新手册和[版本记录](./CHANGELOG.md)。请保留已有参考来源和第三方声明。
