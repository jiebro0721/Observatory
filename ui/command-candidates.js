// Only completion text and its translation belong here. DSH owns the menu,
// selection, editor history, command submission and command/run lifecycle.
const entries = {
  on: ['开启本对话，列出命令并按需推荐', 'Enable this chat and suggest commands'],
  off: ['关闭观测站，撤销本对话的任务权限', 'Turn off and revoke task access for this chat'],
  new: ['新建工程，按目标搜集资料并排版', 'Create a project, research its goal and lay out the board'],
  use: ['按名称或编号关联工程', 'Link a project by name or code'],
  search: ['为当前工程搜集新资料', 'Find new sources for this project'],
  review: ['阅读已有资料，回答问题', 'Answer questions from existing sources'],
  organize: ['给指定资料写说明，保留原文和排版', 'Annotate selected sources without changing the board'],
  layout: ['排版画板，调整组件和资料分组', 'Arrange widgets and group sources on the board'],
  compare: ['比较已有资料的证据和差异', 'Compare evidence from existing sources'],
  component: ['设计组件，保存需工程许可', 'Design a widget with project permission to save'],
  update: ['追踪变化，更新资料和画板', 'Track changes and update sources and board'],
  extend: ['追加搜索预算并续搜', 'Extend the search budget and resume'],
  list: ['查看或查找工程', 'Browse or find projects'],
  preview: ['只读预览工程，保留当前关联', 'Preview a project without changing the linked project'],
  panel: ['打开当前工程工作台', 'Open the current project'],
  status: ['查看当前关联和任务状态', 'Check the linked project and task status'],
  detach: ['解除关联，保留工程', 'Unlink this chat and keep the project'],
}

export const commandEnglish = Object.fromEntries(Object.values(entries))

export function mountCommandCandidates(ctx, t) {
  ctx.inject(['inputTriggers', 'sessions'], scope => {
    scope.effect(() => scope.inputTriggers.registerSource({
      name: 'observatory', trigger: '/', order: 1, showGroupTitle: false,
      async candidates({ sessionId }, { position, query, signal }) {
        if (query !== 'ob' || position !== 'leading' || signal.aborted || scope.sessions.subagentAddress(sessionId) !== undefined) return []
        return Object.entries(entries).map(([key, [description]]) => ({
          name: `/ob ${key}`, description: t(description),
        }))
      },
      onPick({ candidate }) { return { text: candidate.name + ' ' } },
    }))
  })
}
