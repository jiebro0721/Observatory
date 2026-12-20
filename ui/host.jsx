// DSH 0.3.0-rc.2. The module loader supplies React. The optional services below
// are looked up on demand so the main workbench can run without a conversation.
// The native slash source lives in the input-trigger service and is scoped to
// ordinary Sessions. Declare both services at the plugin root so the runtime
// can execute the source registration before a composer starts tracking text.
export const clientInject = ['slots', 'locale', 'inputTriggers', 'sessions']
export const clientModules = [
  '@deepseek-ai/dsh-api-session-controller',
  '@deepseek-ai/dsh-api-workspace-controller',
  '@deepseek-ai/dsh-client-connection',
  '@deepseek-ai/dsh-client-locale',
  '@deepseek-ai/dsh-client-ui-commands',
  '@deepseek-ai/dsh-client-ui-conversation',
  '@deepseek-ai/dsh-client-ui-input-trigger',
  '@deepseek-ai/dsh-client-ui-layout',
  '@deepseek-ai/dsh-client-ui-sidebar',
  '@deepseek-ai/dsh-client-ui-sidebar-right',
  '@deepseek-ai/dsh-client-ui-workspace',
]

export const hostMessages = {
  '观测站': 'Observatory',
  '当前工程': 'Current project',
  '正在预览': 'Previewing',
  '选择工程': 'Choose a project',
  '工程编号无效': 'Invalid project ID',
  '无法打开观测站工作区': 'Could not open the Observatory workspace',
  '对话不可用或已归档': 'This conversation is unavailable or archived',
  'DSH 对话服务暂不可用': 'The DSH conversation service is currently unavailable',
  '输入框正在处理其他操作，原草稿已保留': 'The composer is busy. Your draft was preserved.',
  '未能提交命令，请检查对话和任务': 'Check the conversation and task before resubmitting.',
  '任务服务尚未连接，请稍后重试。': 'The command service is not connected. Try again in a moment.',
  '未收到开关回执。请核对所选对话的状态，本次未提交任务。':'No confirmation for this change. Check the selected chat’s status. No task was submitted.',
  '暂时没收到提交结果。可原样重试，系统会核对这次任务，避免重复排队。':'No receipt yet. Retry with the same details to check the existing request and avoid an extra run.',
}

const name = 'observatory'
const tabId = '@local/observatory/project'
const tabKind = 'observatoryProject'
const empty = Object.freeze({})
const isId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)
const hasSession = id => typeof id === 'string' && id.length > 0

function validRequest(request) {
  return ['list', 'panel', 'preview', 'menu'].includes(request?.mode)
    && (request.project === undefined ? request.mode !== 'preview' : isId(request.project))
    && (request.query === undefined || typeof request.query === 'string')
}

// DSH persists a page's tab id, but drops its navigation params on reload.
// Persist only the read-only preview target. The current project always comes
// from the server binding. Never persist a prompt, title or search query here.
function previewKey(sessionId, tab) {
  return `observatory.preview.v1.${encodeURIComponent(sessionId)}.${encodeURIComponent(tab.id)}`
}

function rememberPreview(sessionId, tab, project) {
  try {
    const key = previewKey(sessionId, tab)
    if (isId(project)) localStorage.setItem(key, project)
    else localStorage.removeItem(key)
  } catch { /* Browser storage may be disabled. Live navigation still works. */ }
}

function useTabRequest({ sessionId, useTabInfo }) {
  const { tab } = useTabInfo()
  const { params, revision } = tab.navigation
  const request = React.useMemo(() => {
    if (params !== undefined) {
      if (params?.sessionId !== sessionId || !validRequest(params)) return empty
      const { sessionId: owner, ...target } = params
      return target
    }
    try {
      const project = localStorage.getItem(previewKey(sessionId, tab))
      if (isId(project)) return { mode: 'preview', project }
    } catch { /* Fall back to the current binding. */ }
    return empty
  }, [sessionId, tab.id, revision, params])
  React.useEffect(() => {
    if (params?.sessionId === sessionId) {
      rememberPreview(sessionId, tab, request.mode === 'preview' ? request.project : undefined)
    }
  }, [sessionId, tab.id, request, params])
  return request
}

export function mount(ctx, { App, Icon, call, t }) {
  const lifetime = new AbortController()
  const label = () => t('观测站')
  let sequence = 0
  let sidebar
  let delayedOpen
  let pendingMenu
  let lastIntent
  let executeCommand
  let mainRequest = empty
  const mainListeners = new Set()
  const bindings = new Map()

  // Cordis only allows a remote namespace to be accessed from the injected
  // scope. Keep the manual workbench available while DSH reconnects.
  ctx.inject(['remote','remote.commands'], scope=>{
    const execute=(sid,line)=>scope.remote.commands.execute(sid,line,[])
    scope.effect(()=>{
      executeCommand=execute
      return ()=>{if(executeCommand===execute)executeCommand=undefined}
    })
  })

  function taskService(){
    if(!executeCommand||lifetime.signal.aborted)throw new Error(t('任务服务尚未连接，请稍后重试。'))
    return executeCommand
  }

  function service(key) {
    const value = ctx.get(key)
    if (!value || lifetime.signal.aborted) throw new Error(t('DSH 对话服务暂不可用'))
    return value
  }

  // Share one binding read between the title and header. A late read must not
  // undo a newer bind/detach, or update a newly mounted session generation.
  async function refreshBinding(sessionId) {
    const entry = bindings.get(sessionId)
    if (!entry) return
    const read = ++entry.read
    let project
    try { project = await call({ action: 'binding', sessionId }) } catch { return }
    if (bindings.get(sessionId) !== entry || read !== entry.read) return
    entry.project = isId(project?.id) ? project : undefined
    for (const notify of entry.listeners) notify()
  }

  function useBinding(sessionId) {
    const subscribe = React.useCallback(notify => {
      let entry = bindings.get(sessionId)
      if (!entry) {
        entry = { listeners: new Set(), read: 0 }
        bindings.set(sessionId, entry)
        void refreshBinding(sessionId)
      }
      entry.listeners.add(notify)
      return () => {
        entry.listeners.delete(notify)
        if (!entry.listeners.size) bindings.delete(sessionId)
      }
    }, [sessionId])
    return React.useSyncExternalStore(subscribe, () => bindings.get(sessionId)?.project)
  }

  function cancelPanel() {
    sequence++
    pendingMenu = undefined
    clearTimeout(delayedOpen)
  }

  function visible(sessionId) {
    return hasSession(sessionId) && !lifetime.signal.aborted && sidebar?.mounted?.getSnapshot() === sessionId
  }

  function show(sessionId, request) {
    if (!visible(sessionId) || !validRequest(request)) return false
    cancelPanel()
    const serial = sequence
    const params = { nonce: `ui-${serial}`, ...request, sessionId }
    if (params.mode === 'menu') pendingMenu = params
    void refreshBinding(sessionId)
    function open(attempt) {
      if (serial !== sequence || !visible(sessionId)) return false
      try {
        sidebar.openTab(tabKind, { params })
        return true
      } catch (error) {
        // mounted changes synchronously, but a fresh session's sidebar store
        // only becomes addressable during the following React commit.
        if (attempt < 6 && error?.message?.includes('no session surface is mounted')) {
          delayedOpen = setTimeout(() => open(attempt + 1), 16 * 2 ** attempt)
          return true
        }
        ctx.logger?.warn?.('Observatory sidebar', error)
        return false
      }
    }
    return open(0)
  }

  function openPanel(sessionId, project, mode = 'panel', editing = false) {
    return show(sessionId, project == null ? { mode } : { mode, project, ...(editing?{editing:true}:{}) })
  }

  function checkLink(sessionId) {
    const sessions = service('sessions').list.getSnapshot()
    const workspaces = service('workspaces').list.getSnapshot()
    if (!hasSession(sessionId) || sessions.phase !== 'ready' || workspaces.phase !== 'ready'
        || workspaces.state === 'error' || workspaces.archivedSessionIds.includes(sessionId)
        || !sessions.ids.includes(sessionId)) throw new Error(t('对话不可用或已归档'))
  }

  function openSession(sessionId, project, mode='panel') {
    checkLink(sessionId)
    if (project != null && !isId(project)) throw new Error(t('工程编号无效'))
    service('uiWorkspace').openSession(sessionId)
    openPanel(sessionId, project, mode)
    return sessionId
  }

  function retain(sessionId, fn) {
    const options = { source: name, facets: { conversation: true }, signal: lifetime.signal }
    return service('sessions').using(sessionId, options, ({ binding }) => {
      const state = binding.session.getSnapshot()
      if (binding.sessionId !== sessionId || state.removed || state.openState === 'error') {
        throw new Error(t('对话不可用或已归档'))
      }
      return fn(binding)
    })
  }

  async function prepareSession(project, existing) {
    if (!isId(project?.id)) throw new Error(t('工程编号无效'))
    const { id } = project
    service('conversation')
    if(existing){
      checkLink(existing)
      const binding=await call({action:'binding',sessionId:existing})
      if(binding?.id!==id)throw new Error(t('对话关联已变更，请重新选择'))
      return existing
    }
    const workspaces = service('workspaces')
    const sessions = service('sessions')
    const { path } = await call({ action: 'workspace' }) ?? {}
    lifetime.signal.throwIfAborted()
    if (typeof path !== 'string' || !/^(?:\/|[a-z]:[\\/]|\\\\)/i.test(path)) throw new Error(t('无法打开观测站工作区'))
    // workspaces.create resolves an already registered path idempotently.
    const { workspaceId } = await workspaces.create({ path })
    lifetime.signal.throwIfAborted()
    if (!workspaceId) throw new Error(t('无法打开观测站工作区'))
    const sessionId = await sessions.create({ workspaceId })
    lifetime.signal.throwIfAborted()
    if (!hasSession(sessionId)) throw new Error(t('对话不可用或已归档'))
    await call({ action: 'bind', sessionId, project: id })
    lifetime.signal.throwIfAborted()
    return sessionId
  }

  async function introduce(project,existing,refs) {
    const navigation=service('layout').beginNavigation()
    if(!existing&&refs?.length){
      await call({action:'citations.check',project:project.id,refs})
      if(navigation.aborted||lifetime.signal.aborted)return
    }
    const sessionId=await prepareSession(project,existing)
    const quotes=refs?.length ? await call({action:'citations',sessionId,project:project.id,refs}) : null
    return retain(sessionId,binding=>{
      if(navigation.aborted)return sessionId
      if(quotes){
        const input=service('conversation').input.for(binding.ctx)
        for(const {text,summary} of quotes)if(!input.insertQuote(text,summary))throw new Error(t('输入框正在处理其他操作，原草稿已保留'))
      }
      if(!visible(sessionId))service('uiWorkspace').openSession(sessionId)
      openPanel(sessionId,project.id,quotes?'panel':'menu')
      return sessionId
    })
  }

  // The host owns command admission and logging. Do not touch the draft, its
  // attachments or the current workspace while a workbench task is running.
  async function runTask(sessionId,project,task,requestId,body='',selection=[]){
    if(!isId(project))throw new Error(t('工程编号无效'))
    if(!['new','search','review','organize','layout','compare','component','update','on','off'].includes(task))throw new Error(t('未能提交命令，请检查对话和任务'))
    if(!Array.isArray(selection)||selection.length>100||(selection.length&&task!=='organize'))throw new Error(t('请选择有效的资料范围'))
    const ids=new Set()
    for(const item of selection){
      if(typeof item?.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(item.id)||ids.has(item.id)||
          !Number.isSafeInteger(item.version)||item.version<1)throw new Error(t('请选择有效的资料范围'))
      ids.add(item.id)
    }
    const range=selection.length?' --selection '+selection.map(({id,version})=>`${id}:${version}`).join(','):''
    const line=`/ob ${task} --project ${project} --request ${requestId}${range}\n${body.trim()}`
    return retain(sessionId,async()=>{
      const execute=taskService()
      let reply
      try{reply=await execute(sessionId,line)}catch{
        if(task==='on'||task==='off')throw new Error(t('未收到开关回执。请核对所选对话的状态，本次未提交任务。'))
        throw new Error(t('暂时没收到提交结果。可原样重试，系统会核对这次任务，避免重复排队。'))
      }
      if(!reply?.ok)throw new Error(reply?.error?.message||t('未能提交命令，请检查对话和任务'))
      const result=reply.value?.result
      if(result?.kind!=='success'){
        const error=new Error(result?.text||t('未能提交命令，请检查对话和任务'))
        if(result?.kind==='error')error.rejected=true
        throw error
      }
      return result.text
    })
  }

  function openMain(project, view) {
    if (project != null && !isId(project)) throw new Error(t('工程编号无效'))
    mainRequest = project ? { project, mode: view?.preview?'preview':'panel', nonce: `ui-${++sequence}`, ...(view ? {view} : {}) } : empty
    service('layout').selectPanel(name)
    for (const notify of mainListeners) notify()
  }

  function sessionTitle(id) {
    const title=ctx.get('sessions')?.list?.getSnapshot()?.byId?.[id]?.title?.trim()
    return title||`${t('对话')} · ${id.replace(/^session-/,'').slice(0,8)}`
  }
  function updateBinding(sessionId,project){
    const entry=bindings.get(sessionId)
    if(!entry)return
    ++entry.read
    if(entry.project?.id===project?.id&&entry.project?.title===project?.title)return
    entry.project=isId(project?.id)?project:undefined
    for(const fn of entry.listeners)fn()
  }
  const host = { prepareSession, introduce, taskService, runTask, openSession, openMain, openPanel, sessionTitle, updateBinding,
    access:sessionId=>call({action:'access',sessionId}) }
  function Main() {
    const request = React.useSyncExternalStore(notify => {
      mainListeners.add(notify)
      return () => mainListeners.delete(notify)
    }, () => mainRequest)
    return <App host={host} side={false} request={request} />
  }

  function Side(props) {
    const navigation = useTabRequest(props)
    // DSH reuses the tab's last navigation when returning to its session. A
    // menu is a one-shot intent, not the resting state of that sidebar.
    const request = React.useMemo(() => navigation.mode !== 'menu' ||
      (pendingMenu?.sessionId === props.sessionId && pendingMenu.nonce === navigation.nonce) ? navigation : empty,
    [navigation, props.sessionId])
    React.useEffect(() => {
      if (request.mode === 'menu' && pendingMenu?.nonce === request.nonce) pendingMenu = undefined
    }, [request])
    return <App key={props.sessionId} host={host} sessionId={props.sessionId} side request={request} />
  }

  function Title(props) {
    const request = useTabRequest(props)
    const current = useBinding(props.sessionId)
    const title = request.mode === 'list' ? t('选择工程')
      : request.mode === 'preview' ? `${t('正在预览')} · ${request.project.slice(0, 6)}`
      : current ? `${current.title} · ${current.code}` : label()
    return <><Icon size={16} />{title}</>
  }

  function Header({ sessionId }) {
    const project = useBinding(sessionId)
    const title = project ? `${t('当前工程')} · ${project.title} · ${project.code}` : label()
    return <button type="button" aria-label={title} title={title} onClick={() => openPanel(sessionId)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: 5, border: 0,
        background: 'transparent', cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
      <Icon size={16} />
      {project && <span style={{ maxWidth: 'min(14vw, 165px)', overflow: 'hidden',
        textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }}>{project.title} · {project.code}</span>}
    </button>
  }

  function slot(scope, key, options, component) {
    scope.slots.inject(key, () => scope.slots.register({ name: key, locale: name, ...options }, component))
  }
  slot(ctx, 'sidebar.panellist', { id: name, order: 20, label }, ({ size }) => <Icon size={size} />)
  slot(ctx, 'main', { key: name }, Main)
  ctx.effect(() => () => {
    lifetime.abort()
    cancelPanel()
    mainListeners.clear()
    bindings.clear()
  })
  ctx.inject(['layout'], scope => {
    const { panelInfo } = scope.layout
    scope.effect(() => panelInfo.subscribe(() => {
      if (panelInfo.getSnapshot().activePanelId !== name) mainRequest = empty
    }))
  })
  ctx.inject(['sidebarRightTabs', 'sidebarRight', 'slots'], scope => {
    sidebar = scope.sidebarRight
    scope.effect(() => scope.sidebarRightTabs.register({
      id: tabId, kind: tabKind, title: label, priority: 'extension',
      guide: [{ id: name, title: label, icon: Icon, order: 30 }],
    }))
    scope.effect(() => {
      const unsubscribe = sidebar.mounted.subscribe(cancelPanel)
      const unregister = sidebar.registerCloseHandler?.(tabKind, (sessionId, tab) => rememberPreview(sessionId, tab))
      return () => {
        unsubscribe()
        unregister?.()
        cancelPanel()
        sidebar = undefined
      }
    })
    slot(scope, 'sidebar.right.pane.tab', { key: tabId }, Side)
    slot(scope, 'sidebar.right.pane.tab.title', { key: tabId }, Title)
    slot(scope, 'conversation.session.header.utilities', { id: name, order: -6 }, Header)
    scope.on('connection/reset', () => {
      cancelPanel()
      for (const id of bindings.keys()) void refreshBinding(id)
    })
    scope.on('command/executed', async (sessionId, command, result) => {
      if (command !== 'ob' || result?.kind !== 'success' || !visible(sessionId)) return
      cancelPanel()
      const serial = sequence
      let intent
      try { intent = await call({ action: 'intent', sessionId }) } catch { return }
      // Only a workbench action can open its task menu. Leave slash-command
      // selection and argument entry to DSH.
      if (serial !== sequence || !visible(sessionId) || !validRequest(intent) || intent.mode === 'menu'
          || typeof intent.nonce !== 'string' || !intent.nonce
          || (intent.sessionId !== undefined && intent.sessionId !== sessionId)
          || (lastIntent?.sessionId === sessionId && lastIntent.nonce === intent.nonce)) return
      if (show(sessionId, intent)) lastIntent = { sessionId, nonce: intent.nonce }
    })
  })
}
