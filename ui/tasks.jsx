import { Icon } from './icons.jsx'
import { SourceStatus } from './sources.jsx'
import { sourceOverview } from './source-model.js'
import { restrictions } from '../server/task-scope.js'
import { taskTarget,taskAccess,taskBlock,ordinarySession,organizeSelection,organizeDefault } from './view-state.js'

const tasks=[
  ['new','启动工程','初次搜集、写资料说明并安排画板','spark'],
  ['search','搜集','查找并保存相关原件','search'],
  ['review','阅读','只读现有资料并给出摘要','book'],
  ['organize','整理资料','为指定资料写说明，保留原文和画板','stack'],
  ['layout','排版画板','调整组件布局和分组，改善可读性','grid'],
  ['compare','比较资料','只读资料并对比差异','columns'],
  ['component','设计组件','在本工程试用并存入个人库','card'],
  ['update','更新画板','跟进资料变化，更新说明和画板','refresh']
]

export const taskName=id=>tasks.find(x=>x[0]===id)?.[1]||id
const mayCollect=task=>['search','new','update'].includes(task)
export const reportsCounts=task=>!task||mayCollect(task)

export function TaskMenu({t,project:p,library,sessionId,host,sessions=[],busy,readOnly,submitTask,choose,projects=[],open,initial,refs}){
  const [task,setTask]=React.useState(initial?.task||''),[body,setBody]=React.useState(initial?.body??'')
  const [selection,setSelection]=React.useState(initial?.selection)
  const available=React.useMemo(()=>task==='organize'&&p?organizeSelection(p,refs):null,[task,p,refs])
  const scoped=!!available&&!!selection?.length
  // A reload or a trip through Settings must not silently change a checked scope.
  const stale=scoped&&JSON.stringify(selection)!==JSON.stringify(available.items)
  const tooMany=available?.items.length>100
  const current=ordinarySession(p,sessionId)
  const [sid,setSid]=React.useState(()=>taskTarget(current,initial,sessions))
  const [status,setStatus]=React.useState(null),[attempt,retry]=React.useState(0)
  const [switching,setSwitching]=React.useState('')
  const {mode:access,enabled,ready}=taskAccess(sid,status?.project===p?status:null)
  const accessRead=React.useRef(0)
  const accessInfo=React.useId(),scopeInfo=React.useId()
  const [query,setQuery]=React.useState('')
  const input=React.useRef(null)
  const chosen=tasks.find(x=>x[0]===task)
  const sources=React.useMemo(()=>p&&sourceOverview(library,p),[library,p])
  const sourceBlock=React.useMemo(()=>{
    if(!sources?.problem||!mayCollect(task))return ''
    try{return restrictions(task,body).offline?'':sources.problem}
    catch(error){return error.message}
  },[sources,task,body])
  const block=stale?'所选资料已变化，请重新选择资料':taskBlock(chosen?.[0],body,p?.allowAgentComponents,scoped?selection:undefined)||sourceBlock
  const switchBlock=access==='off'&&taskBlock('on',body)
  const canSubmit=enabled&&!busy&&!switching&&!readOnly&&!block
  const onSession=id=>{++accessRead.current;setStatus(null);setSid(id)}
  const recheck=()=>{++accessRead.current;setStatus(null);retry(n=>n+1)}
  const pick=id=>{
    if(id!=='organize')setSelection(undefined)
    setTask(id)
    requestAnimationFrame(()=>{
      const fields=input.current?.closest('.ob-task-input')
      const first=fields?.querySelector('input:enabled')||input.current
      first?.focus({preventScroll:true})
      fields?.scrollIntoView({block:'nearest'})
    })
  }
  React.useEffect(()=>{
    if(!sid||!p||busy)return
    const read=++accessRead.current
    const accept=mode=>{if(read===accessRead.current)setStatus({sid,project:p,mode})}
    host.access(sid).then(a=>{
      accept(typeof a?.on!=='boolean'?'failed':a.project!==p.id?'unbound':a.opening?'opening':a.on?'on':'off')
    }).catch(()=>accept('failed'))
    window.addEventListener('focus',recheck)
    return ()=>{++accessRead.current;window.removeEventListener('focus',recheck)}
  },[sid,p,host,attempt,busy])
  React.useEffect(()=>{
    if(access!=='opening'||busy)return
    const timer=setTimeout(()=>retry(n=>n+1),1200)
    return ()=>clearTimeout(timer)
  },[access,busy,attempt,sid,p?.id])
  async function send(command){
    const toggle=command==='on'||command==='off'
    if(toggle)setSwitching(command)
    const linked=await submitTask({task:command,sid,body:command==='off'?'':body,onSession,
      ...(command==='organize'&&scoped?{selection}:{})})
    // Neither a successful switch receipt nor a lost one proves the current
    // state. Leave the instructions in the form for a separate submission.
    if(linked&&!toggle)return
    setSwitching('')
    if(linked)setSid(linked)
    recheck()
  }
  if(!p){
    const matches=projects.filter(x=>!x.archived&&`${x.title} ${x.code}`.toLowerCase().includes(query.trim().toLowerCase()))
    return <div className="ob-stack">
    <p>{t('选择或创建工程只会关联对话，不会开启观测站或执行任务。')}</p>
    <button className="ob-btn ob-primary" onClick={()=>open('manual')}><Icon name="plus"/>{t('新建工程')}</button>
    <input className="ob-field" type="search" aria-label={t('选择工程')} placeholder={t('搜索工程或编号')} value={query} onChange={e=>setQuery(e.target.value)}/>
    {matches.map(x=><button key={x.id} className="ob-btn ob-chat-link" disabled={busy} onClick={()=>choose(x.id,false,true)}><span className="ob-grow">{x.title}</span><code>{x.code}</code></button>)}
    {!matches.length&&query.trim()&&<div className="ob-flex"><span className="ob-grow ob-meta" role="status">{t('没有匹配的工程')}</span><button type="button" className="ob-btn" onClick={()=>setQuery('')}>{t('清除搜索')}</button></div>}
  </div>}
  const label=t(current?'当前对话的观测站':sid?'所选对话的观测站':'新建对话并开启')
  const mode=readOnly?'unavailable':switching==='on'?'opening':switching==='off'?'closing':access
  const state=({on:'已开启',off:'已关闭',opening:'开启中',closing:'关闭中',loading:'读取中'})[mode]||'不可用'
  const hint=readOnly?'只读预览':switchBlock||({
    on:'任务需要单独提交。关闭开关会撤销当前和排队中任务的权限。',
    opening:'开启说明正在排队，请等待送达后再单独提交任务。',
    off:body.trim()?'开启时会发送填写的文字要求供 Agent 推荐命令，不会发送选择范围或执行任务。':'开启后，Agent 会在对话中列出全部命令，不执行任务。',
    failed:'暂时无法核对对话状态',loading:'正在核对对话状态…',unbound:'对话关联已变更，请重新选择'
  })[access]
  const scopeHint=stale?'所选资料已变化，请重新选择资料':tooMany?'一次最多整理 100 条已选资料，请缩小选择范围。':
    !available?.items.length?'可先在画板或资料库选中资料，也可直接填写整理范围。':'按资料编号去重。选中字段或片段也会整理整条资料，不会发送聊天引用。'
  return <form className="ob-stack ob-task-menu" aria-busy={busy} data-modified={!!body.trim()||scoped} onSubmit={event=>{
    event.preventDefault()
    if(canSubmit)return send(task)
  }}>
    <div className="ob-flex"><strong className="ob-grow">{p.title}</strong><code className="ob-meta">{p.code}</code></div>
    <SourceStatus {...{t,library,project:p,sources}} showProblem={!task||sourceBlock===sources.problem} disabled={busy||!!switching} onOpen={()=>open('sources',{task,sid,body,selection})}/>
    <div className="ob-stack ob-task-access" data-mode={mode}>
      {!!sessionId&&!current&&<div className="ob-meta">{t('这是专用定时对话，请在普通对话中提交任务。')}</div>}
      {!current&&<label className="ob-flex"><span className="ob-meta">{t('选择对话')}</span><select className="ob-field ob-grow" value={sid} onChange={e=>onSession(e.target.value)} disabled={busy}>
        <option value="">{t('新建观测站对话')}</option>{sid&&!sessions.includes(sid)&&<option value={sid} disabled>{t('对话关联已变更，请重新选择')}</option>}{sessions.map(s=><option key={s} value={s}>{host.sessionTitle(s)}</option>)}</select></label>}
      <button className="ob-task-switch" type="button" role="switch" aria-label={label} aria-checked={enabled} aria-describedby={accessInfo}
        disabled={!ready||busy||!!switching||readOnly||!!switchBlock} onClick={()=>send(enabled?'off':'on')}>
        <Icon name="chat" size={18}/><strong className="ob-grow">{label}</strong><span>{t(state)}</span>
        <span className="ob-switch-track" aria-hidden="true"/>
      </button>
      <div className="ob-flex"><span className="ob-grow ob-meta" role="status" id={accessInfo}>{t(hint)}</span>
        {access==='opening'?<button type="button" className="ob-btn" disabled={busy||readOnly} onClick={()=>send('off')}>{t('取消开启')}</button>:
          !ready&&access!=='loading'&&<button type="button" className="ob-btn" disabled={busy} onClick={recheck}><Icon name="refresh"/>{t('重新读取')}</button>}</div>
    </div>
    <div className="ob-task-list">{tasks.map(([id,title,detail,icon])=><button key={id} type="button" className="ob-btn" aria-pressed={task===id}
      disabled={busy||(id==='component'&&!p.allowAgentComponents)} title={t(detail)} onClick={()=>pick(id)}>
      <Icon name={icon}/><span>{t(title)}</span><code>{id}</code><small>{t(detail)}</small></button>)}</div>
    {!p.allowAgentComponents&&<button type="button" className="ob-btn ob-quiet ob-meta" disabled={busy} onClick={()=>open('settings',{task,sid,body,selection})}><Icon name="settings" size={14}/>{t('在工程设置中允许 Agent 创建新组件')}</button>}
    {task==='new'&&<div className="ob-meta">{t('这里会启动当前工程。直接在对话发送 /ob new 则会另建工程并切换关联。')}</div>}
    {chosen&&<div className="ob-stack ob-task-input">
      {available&&<div className="ob-task-scope">
        <label className="ob-flex"><input type="checkbox" checked={scoped} aria-describedby={scopeInfo}
          disabled={busy||readOnly||(!scoped&&(!available.items.length||tooMany))}
          onChange={e=>setSelection(e.target.checked?available.items:undefined)}/>
          <strong>{t('仅整理已选资料')}</strong><span className="ob-meta">{available.items.length} {t('条资料')}</span></label>
        <div id={scopeInfo} className="ob-meta">{t(scopeHint)}
          {!!available.skipped&&<> {available.skipped} {t('个失效引用未计入')}</>}</div>
      </div>}
      <label className="ob-stack"><span><strong>{t('本次任务要求')}</strong>{scoped&&<small className="ob-meta"> · {t('选填')}</small>}</span>
        <textarea ref={input} className="ob-field" aria-label={t('本次任务要求')} rows={3} maxLength={16000} required={!scoped} disabled={busy}
          placeholder={t(scoped?organizeDefault:available?'可按标题、组件或时间指定资料。整理全部资料请明确说明。':'这次想让 Agent 做什么？')}
          value={body} onChange={e=>setBody(e.target.value)}/></label>
    </div>}
    <div className="ob-flex ob-task-bottom"><span className="ob-grow ob-meta" role="status">{!busy&&!readOnly&&ready&&t(enabled?block||'将在所选对话中排队':'请先用上方开关开启观测站，再单独提交任务。')}</span>
      <button type="submit" className="ob-btn ob-primary" disabled={!canSubmit}><Icon name="send"/>{t(busy&&!switching?'处理中…':'提交任务')}</button></div>
  </form>
}
