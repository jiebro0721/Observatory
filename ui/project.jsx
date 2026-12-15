import { Canvas } from './canvas.jsx'
import { Icon } from './icons.jsx'

const names={cards:'资料卡',timeline:'时间线',table:'对照表',notes:'笔记'}
const glyphs={cards:'card',timeline:'clock',table:'table',notes:'note'}
export const statuses={running:'收集中',completed:'已完成',failed:'未完成',cancelled:'已停止'}
export const stamp=time=>new Date(time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
export function Action({name,label,children,quiet=true,...props}){
  return <button type="button" title={label} aria-label={label} className={'ob-btn'+(quiet?' ob-quiet':'')} {...props}>
    {name&&<Icon name={name}/>}{children}</button>
}

export function Project({t,project,side,host,preview,editing,setEditing,selected,onSelect,filter,setFilter,open,act,visit,choose,ask,library,dirty,drafts,setDraftFor}){
  const p=project,run=p.runs[0],readonly=preview||p.archived,unread=p.records.filter(r=>r.unread).length
  const active=p.runs.filter(r=>r.status==='running'),columns=p.layout.columns
  const current=p.records.find(x=>x.id===selected)
  const perform=payload=>act(payload).catch(()=>{})
  const switchBack=()=>visit(null,'list')
  return <div className="ob-page ob-project">
    <header className="ob-flex ob-crumb">
      <Action name="back" label={t(side?'切换工程':'我的工程')} onClick={switchBack}>{t(side?'切换工程':'我的工程')}</Action>
      <span className="ob-meta ob-grow"><code>{p.code}</code>{!side&&p.group?' · '+p.group:''}</span>
      {!readonly&&<Action name="clock" label={t('自动跟进')} aria-pressed={!!p.routine?.active} onClick={()=>open('routine')}><span className="ob-wide">{p.routine?.active?`${t('下次')} ${stamp(p.routine.scheduledAt)}`:t('自动跟进')}</span></Action>}
      {!readonly&&<Action name="settings" label={t('工程设置')} onClick={()=>open('settings')}/>}
      {side&&<Action name="expand" label={t('展开到主区')} onClick={()=>host.openMain(p.id,{selected,filter,preview})}/>}
      <Action name="more" label={t('工程操作')} onClick={()=>open('more')}/>
    </header>
    {preview&&<div className="ob-strip ob-flex"><span className="ob-grow">{t('只读预览')}</span><button className="ob-btn" onClick={()=>side?choose(p.id):host.openMain(p.id,{selected,filter})}>{t(side?'在本对话使用':'进入编辑')}</button></div>}
    {p.archived&&<div className="ob-strip ob-flex"><span className="ob-grow">{t('已归档')}</span><button className="ob-btn" onClick={()=>perform({action:'archive'})}>{t('恢复工程')}</button></div>}
    <div className="ob-title-row"><div className="ob-grow"><h1>{p.title}</h1>
      {p.title!==p.goal&&<details className="ob-goal"><summary>{p.goal.split('\n')[0]}</summary><div>{p.goal}</div></details>}
      <div className="ob-flex ob-info"><button className="ob-btn ob-quiet" onClick={()=>open('records')}><Icon name="book" size={14}/>{p.records.length} {t('条资料')}{unread>0&&<span className="ob-badge">{unread} {t('未读')}</span>}</button>
        <button className="ob-btn ob-quiet" onClick={()=>open('history')}><span className={'ob-dot'+(active.length?' ob-live':'')}/>{t(active.length?'收集中':statuses[run?.status]||(p.origin==='home'?'待开始':'手动'))} · {stamp(p.updated)}</button></div>
    </div>
      {!readonly&&<div className="ob-flex ob-controls"><button className="ob-btn" onClick={()=>open('record')}><Icon name="plus"/>{t('添加资料')}</button>
        <button className="ob-btn ob-primary" onClick={()=>side?ask(current):open('chat',current)}><Icon name={current?'chat':'spark'}/>{t(current?'带入对话':'交给 Agent')}</button></div>}
    </div>
    {(run?.summary||active.length>0)&&<details className="ob-brief"><summary>{active.length>0?t('本轮进展'):t('最近一轮')}<span>{t('新增')} {active[0]?.added??run.added} · {t('更新')} {active[0]?.updated??run.updated}</span></summary>
      {active.length>0?Object.entries(active[0].counts).map(([k,n])=><span key={k}>{k} {n} / {active[0].limits[k]??'∞'}　</span>):<p>{run.summary}</p>}
      <button type="button" className="ob-btn ob-quiet" onClick={()=>open('history')}>{t('查看记录')}<Icon name="arrow"/></button></details>}
    <div className="ob-flex ob-toolbar">
      <label className="ob-flex ob-search ob-grow"><Icon name="search" size={15}/><input type="search" value={filter} onChange={e=>setFilter(e.target.value)} placeholder={t('搜索工程资料')} aria-label={t('搜索工程资料')}/></label>
      {!readonly&&<><Action name="stack" label={t('组件与模板')} onClick={()=>open('widgets')}><span className="ob-wide">{t('组件与模板')}</span></Action>
        <Action name={editing?'check':'edit'} label={t(editing?'完成':'编辑面板')} aria-pressed={editing} onClick={()=>setEditing(!editing)}>{t(editing?'完成':'编辑面板')}</Action></>}
    </div>
    {editing&&!readonly&&<div className="ob-editor">
      <div className="ob-flex">
        <Action name="columns" label={t(columns===2?'改为单栏':'改为双栏')} onClick={()=>perform({action:'layout',layout:{...p.layout,columns:columns===2?1:2}})}>{t(columns===2?'改为单栏':'改为双栏')}</Action>
        <Action name="undo" label={t(dirty?'先保存或取消笔记修改':'撤销排版')} disabled={dirty||!p.history.length} onClick={()=>perform({action:'undo'})}>{t('撤销排版')}</Action>
        <Action name="grid" label={t('保存模板')} onClick={()=>open('templates')}>{t('保存模板')}</Action>
      </div>
      <div className="ob-flex ob-palette">{[...Object.keys(names).map(id=>({id,title:t(names[id]),kind:id})),...library.components].map(({id,title,kind})=>
        <button key={id} type="button" className="ob-btn" draggable title={t('点按添加或拖入面板')} onClick={()=>perform({action:'widget.add',type:id})} onDragStart={e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-observatory-widget',id)}}><Icon name={glyphs[kind]}/>{title}</button>)}</div>
    </div>}
    {current&&<div className="ob-flex ob-selection"><Icon name="check"/><span className="ob-grow">{current.title}</span><Action label={t('取消选中')} name="close" onClick={()=>onSelect(null)}/></div>}
    {!preview&&Object.entries(drafts).filter(([id,d])=>d.value&&(!p.layout.widgets.some(w=>w.id===id&&!w.locked)||p.archived)).map(([id,d])=><div key={id} className="ob-stack ob-log">
      <strong>{t('原笔记已移除或锁定，请保留这份草稿。')}</strong><textarea readOnly className="ob-field" value={d.value}/>
      {!p.archived&&<button className="ob-btn" onClick={()=>act({action:'layout',layout:{...p.layout,widgets:[...p.layout.widgets,{type:'notes',content:d.value}]}}).then(()=>setDraftFor(id,null)).catch(()=>{})}>{t('另存为新笔记')}</button>}
      <button className="ob-btn ob-quiet" onClick={()=>setDraftFor(id,null)}>{t('放弃草稿')}</button></div>)}
    <Canvas key={p.id} {...{project,editing:editing&&!readonly,readOnly:readonly,t,act,open,selected,onSelect,filter,drafts,setDraftFor}}/>
  </div>
}
