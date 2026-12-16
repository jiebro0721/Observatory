import { Icon } from './icons.jsx'
import { taskTarget,taskAccess,taskBlock,ordinarySession } from './view-state.js'

const tasks=[
  ['new','启动工程','第一次搜集资料并安排画板','spark'],
  ['search','搜集','查找并保存相关原件','search'],
  ['review','阅读','只读现有资料并给出摘要','book'],
  ['organize','整理','按主题组织资料与组件','stack'],
  ['compare','比较资料','只读资料并对比差异','columns'],
  ['layout','排版','调整画板上组件的位置和大小','grid'],
  ['component','设计组件','在本工程试用并存入个人库','card'],
  ['update','更新画板','搜集新内容并更新画板','refresh']
]

export const taskName=id=>tasks.find(x=>x[0]===id)?.[1]||id
export const reportsCounts=task=>!task||['search','new','update'].includes(task)

export function TaskMenu({t,project:p,sessionId,host,sessions=[],busy,submitTask,choose,projects=[],open,close,initial}){
  const [task,setTask]=React.useState(initial?.task||''),[body,setBody]=React.useState(initial?.body??'')
  const current=ordinarySession(p,sessionId)
  const [sid,setSid]=React.useState(()=>taskTarget(current,initial,sessions))
  const [status,setStatus]=React.useState(null),[attempt,retry]=React.useState(0)
  const {mode:access,continuous,ready}=taskAccess(sid,status)
  const accessRead=React.useRef(0)
  const [query,setQuery]=React.useState('')
  const input=React.useRef(null)
  const chosen=tasks.find(x=>x[0]===task)
  const block=taskBlock(chosen?.[0],body,p?.allowAgentComponents)
  const canSubmit=ready&&!busy&&!block
  const onSession=id=>{setStatus(null);setSid(id)}
  const pick=id=>{setTask(id);requestAnimationFrame(()=>input.current?.focus({preventScroll:true}))}
  React.useEffect(()=>{
    const read=++accessRead.current
    if(sid&&p)host.access(sid).then(a=>{
      if(read===accessRead.current)setStatus({sid,mode:a.project!==p.id?'unbound':a.on?'on':'off'})
    }).catch(()=>{if(read===accessRead.current)setStatus({sid,mode:'failed'})})
    return ()=>{++accessRead.current}
  },[sid,p?.id,host,attempt])
  async function changeAccess(){
    const next=!continuous
    const linked=await submitTask({task:next?'on':'off',sid,body:'',onSession})
    if(linked){++accessRead.current;setSid(linked);setStatus({sid:linked,mode:next?'on':'off'})}
    else{++accessRead.current;setStatus(null);retry(n=>n+1)}
  }
  if(!p){
    const matches=projects.filter(x=>!x.archived&&`${x.title} ${x.code}`.toLowerCase().includes(query.trim().toLowerCase()))
    return <div className="ob-stack">
    <p>{t('先选择或创建工程。只有提交任务后才会调用 Agent。')}</p>
    <button className="ob-btn ob-primary" onClick={()=>open('manual')}><Icon name="plus"/>{t('新建工程')}</button>
    <input className="ob-field" type="search" aria-label={t('选择工程')} placeholder={t('搜索工程或编号')} value={query} onChange={e=>setQuery(e.target.value)}/>
    {matches.map(x=><button key={x.id} className="ob-btn ob-chat-link" disabled={busy} onClick={()=>choose(x.id,false,true)}><span className="ob-grow">{x.title}</span><code>{x.code}</code></button>)}
    {!matches.length&&query.trim()&&<div className="ob-flex"><span className="ob-grow ob-meta" role="status">{t('没有匹配的工程')}</span><button type="button" className="ob-btn" onClick={()=>setQuery('')}>{t('清除搜索')}</button></div>}
  </div>}
  return <form className="ob-stack ob-task-menu" aria-busy={busy} data-modified={!!body.trim()} onSubmit={event=>{
    event.preventDefault()
    if(canSubmit)submitTask({task,sid,body,onSession})
  }}>
    <div className="ob-flex"><strong className="ob-grow">{p.title}</strong><code className="ob-meta">{p.code}</code></div>
    <div className="ob-task-list">{tasks.map(([id,title,detail,icon])=><button key={id} type="button" className="ob-btn" aria-pressed={task===id}
      disabled={busy||(id==='component'&&!p.allowAgentComponents)} title={t(detail)} onClick={()=>pick(id)}>
      <Icon name={icon}/><span>{t(title)}</span><code>{id}</code><small>{t(detail)}</small></button>)}</div>
    {!p.allowAgentComponents&&<button type="button" className="ob-btn ob-quiet ob-meta" disabled={busy} onClick={()=>open('settings',{task,sid,body})}><Icon name="settings" size={14}/>{t('在工程设置中允许 Agent 创建新组件')}</button>}
    {chosen&&<div className="ob-stack ob-task-input"><div className="ob-flex"><strong className="ob-grow">{t('本次任务要求')}</strong>
      {!!p.goal&&!body.trim()&&<button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={()=>{setBody(p.goal);input.current?.focus()}}>{t('填入工程目标')}</button>}</div>
      <textarea ref={input} className="ob-field" aria-label={t('本次任务要求')} placeholder={t('这次想让 Agent 做什么？')} rows={3} maxLength={16000} required disabled={busy} value={body} onChange={e=>setBody(e.target.value)}/></div>}
    {!!sessionId&&!current&&<div className="ob-meta">{t('这是专用定时对话，请在普通对话中提交任务。')}</div>}
    {!current&&<label className="ob-flex"><span className="ob-meta">{t('在哪个对话中执行')}</span><select className="ob-field ob-grow" value={sid} onChange={e=>onSession(e.target.value)} disabled={busy}>
      <option value="">{t('新建观测站对话')}</option>{sid&&!sessions.includes(sid)&&<option value={sid} disabled>{t('对话关联已变更，请重新选择')}</option>}{sessions.map(s=><option key={s} value={s}>{host.sessionTitle(s)}</option>)}</select></label>}
    <div className="ob-flex"><span className="ob-grow ob-meta" role="status">{t(({on:'这个对话中的后续消息也可以操作工程。',off:'Agent 只在本次任务中访问工程。',failed:'暂时无法核对连续模式',loading:'读取中',unbound:'对话关联已变更，请重新选择'})[access])}</span>
      {ready?<button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={changeAccess}>{continuous?'/ob off':'/ob on'} · {t(continuous?'立即关闭':sid?'开启连续模式':'新建对话并开启连续模式')}</button>:
        access!=='loading'&&<button type="button" className="ob-btn" onClick={()=>{setStatus(null);retry(n=>n+1)}}>{t('重新读取')}</button>}</div>
    <div className="ob-flex ob-task-bottom"><button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={close}>{t('取消')}</button><span className="ob-grow ob-meta" role="status">{!busy&&ready&&t(block||(!sid?'提交时将新建对话':'将在所选对话中排队'))}</span>
      <button type="submit" className="ob-btn ob-primary" disabled={!canSubmit}><Icon name="send"/>{t(busy?'处理中…':'提交任务')}</button></div>
  </form>
}
