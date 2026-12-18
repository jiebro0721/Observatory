import { Icon } from './icons.jsx'
import { taskTarget,taskAccess,taskBlock,ordinarySession } from './view-state.js'

const tasks=[
  ['new','启动工程','第一次搜集资料并安排画板','spark'],
  ['search','搜集','查找并保存相关原件','search'],
  ['review','阅读','只读现有资料并给出摘要','book'],
  ['organize','整理与排版','按主题整理已有资料，重排未锁定组件','stack'],
  ['compare','比较资料','只读资料并对比差异','columns'],
  ['component','设计组件','在本工程试用并存入个人库','card'],
  ['update','更新画板','搜集新内容并更新画板','refresh']
]

export const taskName=id=>tasks.find(x=>x[0]===id)?.[1]||id
export const reportsCounts=task=>!task||['search','new','update'].includes(task)

export function TaskMenu({t,project:p,sessionId,host,sessions=[],busy,readOnly,submitTask,choose,projects=[],open,close,initial}){
  const [task,setTask]=React.useState(initial?.task||''),[body,setBody]=React.useState(initial?.body??'')
  const current=ordinarySession(p,sessionId)
  const [sid,setSid]=React.useState(()=>taskTarget(current,initial,sessions))
  const [status,setStatus]=React.useState(null),[attempt,retry]=React.useState(0)
  const {mode:access,enabled,ready}=taskAccess(sid,status?.project===p?.id?status:null)
  const accessRead=React.useRef(0)
  const [query,setQuery]=React.useState('')
  const input=React.useRef(null)
  const chosen=tasks.find(x=>x[0]===task)
  const block=taskBlock(enabled?chosen?.[0]:'on',body,p?.allowAgentComponents)
  const canSubmit=enabled&&!busy&&!readOnly&&!block
  const onSession=id=>{++accessRead.current;setStatus(null);setSid(id)}
  const recheck=()=>{++accessRead.current;setStatus(null);retry(n=>n+1)}
  const pick=id=>{setTask(id);requestAnimationFrame(()=>input.current?.focus({preventScroll:true}))}
  React.useEffect(()=>{
    if(!sid||!p||busy)return
    const read=++accessRead.current
    const accept=mode=>{if(read===accessRead.current)setStatus({sid,project:p.id,mode})}
    host.access(sid).then(a=>{
      accept(typeof a?.on!=='boolean'?'failed':a.project!==p.id?'unbound':a.opening?'opening':a.on?'on':'off')
    }).catch(()=>accept('failed'))
    return ()=>{++accessRead.current}
  },[sid,p?.id,host,attempt,busy])
  React.useEffect(()=>{
    if(access!=='opening'||busy)return
    const timer=setTimeout(()=>retry(n=>n+1),1200)
    return ()=>clearTimeout(timer)
  },[access,busy,attempt,sid,p?.id])
  async function send(command){
    const linked=await submitTask({task:command,sid,body:command==='off'?'':body,onSession})
    // Neither a successful switch receipt nor a lost one proves the current
    // state. Leave the instructions in the form for a separate submission.
    if(linked&&command!=='on'&&command!=='off')return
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
  return <form className="ob-stack ob-task-menu" aria-busy={busy} data-modified={!!body.trim()} onSubmit={event=>{
    event.preventDefault()
    if(canSubmit)return send(task)
  }}>
    <div className="ob-flex"><strong className="ob-grow">{p.title}</strong><code className="ob-meta">{p.code}</code></div>
    <div className="ob-task-list">{tasks.map(([id,title,detail,icon])=><button key={id} type="button" className="ob-btn" aria-pressed={task===id}
      disabled={busy||(id==='component'&&!p.allowAgentComponents)} title={t(detail)} onClick={()=>pick(id)}>
      <Icon name={icon}/><span>{t(title)}</span><code>{id}</code><small>{t(detail)}</small></button>)}</div>
    {!p.allowAgentComponents&&<button type="button" className="ob-btn ob-quiet ob-meta" disabled={busy} onClick={()=>open('settings',{task,sid,body})}><Icon name="settings" size={14}/>{t('在工程设置中允许 Agent 创建新组件')}</button>}
    {task==='new'&&<div className="ob-meta">{t('这里会启动当前工程。直接在对话发送 /ob new 则会另建工程并切换关联。')}</div>}
    {chosen&&<div className="ob-stack ob-task-input"><div className="ob-flex"><strong className="ob-grow">{t('本次任务要求')}</strong>
      {!!p.goal&&!body.trim()&&<button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={()=>{setBody(p.goal);input.current?.focus()}}>{t('填入工程目标')}</button>}</div>
      <textarea ref={input} className="ob-field" aria-label={t('本次任务要求')} placeholder={t('这次想让 Agent 做什么？')} rows={3} maxLength={16000} required disabled={busy} value={body} onChange={e=>setBody(e.target.value)}/></div>}
    {!!sessionId&&!current&&<div className="ob-meta">{t('这是专用定时对话，请在普通对话中提交任务。')}</div>}
    {!current&&<label className="ob-flex"><span className="ob-meta">{t('选择对话')}</span><select className="ob-field ob-grow" value={sid} onChange={e=>onSession(e.target.value)} disabled={busy}>
      <option value="">{t('新建观测站对话')}</option>{sid&&!sessions.includes(sid)&&<option value={sid} disabled>{t('对话关联已变更，请重新选择')}</option>}{sessions.map(s=><option key={s} value={s}>{host.sessionTitle(s)}</option>)}</select></label>}
    <div className="ob-flex"><span className="ob-grow ob-meta" role="status">{t(({
      on:'所选对话已开启观测站。只有单独提交的任务才能使用相应工具。',
      opening:'开启说明正在排队，请等待送达后再单独提交任务。',
      off:body.trim()?'开启时会一并发送上述要求。Agent 会列出命令并按需推荐，不执行任务。':'开启后，Agent 会在对话中列出全部命令，不执行任务。',
      failed:'暂时无法核对对话状态',loading:'读取中',unbound:'对话关联已变更，请重新选择'})[access])}</span>
      {access==='opening'?<button type="button" className="ob-btn ob-quiet" disabled={busy||readOnly} onClick={()=>send('off')}>/ob off · {t('取消开启')}</button>:
        ready?<button type="button" className="ob-btn ob-quiet" disabled={busy||readOnly||(!enabled&&!!block)} onClick={()=>send(enabled?'off':'on')}>{enabled?'/ob off':'/ob on'} · {t(enabled?'关闭观测站':sid?'在此对话开启':'新建对话并开启')}</button>:
        access!=='loading'&&<button type="button" className="ob-btn" disabled={busy} onClick={recheck}>{t('重新读取')}</button>}</div>
    <div className="ob-flex ob-task-bottom"><button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={close}>{t('取消')}</button><span className="ob-grow ob-meta" role="status">{!busy&&ready&&t(block||(enabled?'将在所选对话中排队':'请先在所选对话发送 /ob on，再单独提交任务。'))}</span>
      <button type="submit" className="ob-btn ob-primary" disabled={!canSubmit}><Icon name="send"/>{t(busy?'处理中…':'提交任务')}</button></div>
  </form>
}
