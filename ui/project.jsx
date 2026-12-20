import { Icon } from './icons.jsx'
import { channelFilter,matchingRecords } from './record-view.js'
import { checkSelection,referenceKey } from './references.js'
import { FreeBoard } from './free-board.jsx'
import { composing,recordIdsOf } from './board-math.js'
import { capturePositions,restorePositions } from './reading-position.js'
import { taskSession } from './view-state.js'
import { RunBudget } from './budget.jsx'
import { taskName,reportsCounts } from './tasks.jsx'
import { runSources } from './source-model.js'
import { WidgetBody } from './widget.jsx'
import { Materials } from './materials.jsx'

export const statuses={running:'收集中',completed:'已完成',failed:'未完成',cancelled:'已停止'}
export const stamp=time=>new Date(time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
export function Action({name,label,children,quiet=true,...props}){
  return <button type="button" title={label} aria-label={label} className={'ob-btn'+(quiet?' ob-quiet':'')} {...props}>
    {name&&<Icon name={name}/>}{children}</button>
}

function Selection({refs,t,selectMany,act,bring,place,project:p,open,readOnly,mayLeaveField}){
  const [tag,setTag]=React.useState(''),[menu,setMenu]=React.useState('')
  const {ids,records,problem,valid,info}=React.useMemo(()=>checkSelection(p,refs),[p,refs])
  const deleting=menu?.refs===refs&&menu.revision===p.revision
  const confirmDelete=()=>setMenu(deleting?'':{refs,revision:p.revision,ids,titles:ids.slice(0,3).map(id=>records.get(id)?.title).filter(Boolean)})
  const clear=()=>selectMany([])
  function run(operation){
    if((operation==='delete'&&!deleting)||!mayLeaveField())return
    act({action:'materials.batch',ids:operation==='delete'?menu.ids:ids,operation,...(operation==='tag'?{tag}: {})}).then(()=>{setMenu('');setTag('');if(operation!=='delete')clear()}).catch(()=>{})
  }
  return <div className="ob-flex ob-selection ow-selection" role="group" aria-label={t('选中的资料')}>
    <button type="button" className="ob-btn ob-quiet ob-grow" aria-expanded={menu==='list'} title={t('核对选中内容')} onClick={()=>setMenu(menu==='list'?'':'list')}>
      <Icon name="list" size={15}/><span aria-live="polite">{refs.length} {t('个引用')} · {ids.length} {t('条资料')} {menu==='list'?'▴':'▾'}</span></button>
    {!readOnly&&<><Action name="plus" label={t('放入画板')} draggable onDragStart={e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-observatory-records',JSON.stringify(ids))}} onClick={()=>place(ids)}/>
      <Action name="eye" label={t('标为已读')} onClick={()=>run('read')}/>
      <Action name="star" label={t('收藏')} onClick={()=>run('star')}/>
      <Action name="edit" label={t('添加标签')} onClick={()=>setMenu(menu==='tag'?'':'tag')}/>
      <Action name="trash" label={t('删除资料')} disabled={valid.length!==refs.length} onClick={confirmDelete}/>
      <button type="button" className="ob-btn ob-primary" disabled={!!problem} onClick={()=>bring(refs)}><Icon name="chat" size={15}/>{t('带入对话')}</button></>}
    <Action label={t('取消选中')} name="close" onClick={clear}/>
    {problem&&<div className="ob-flex ob-meta ow-extra" role="status"><span className="ob-grow">{t(problem)}</span>{valid.length<refs.length&&<button className="ob-btn" onClick={()=>selectMany(valid)}>{t('清除失效引用')} · {refs.length-valid.length}</button>}</div>}
    {menu==='list'&&<div className="ow-extra ow-ref-list">{refs.map((ref,i)=>{
      const {title,source,excerpt,invalid}=info(ref,t)
      return <div className="ob-flex" key={referenceKey(ref)}>
        <button type="button" disabled={invalid} className="ob-btn ob-quiet ob-grow ow-ref-item" onClick={()=>open('detail',records.get(ref.recordId),ref)}>
          <strong>{title}</strong> · {source}{excerpt&&<div className="ow-excerpt">{excerpt}</div>}</button>
        <Action name="close" label={`${t('移除此引用')} · ${i+1}`} onClick={()=>selectMany(refs.filter(x=>x!==ref))}/></div>
    })}</div>}
    {menu==='tag'&&<form className="ob-flex ow-extra" onSubmit={e=>{e.preventDefault();if(tag.trim())run('tag')}}><input autoFocus className="ob-field ob-grow" aria-label={t('标签')} placeholder={t('标签')} value={tag} maxLength={64} onChange={e=>setTag(e.target.value)}/><button className="ob-btn">{t('添加标签')}</button></form>}
    {deleting&&<div className="ob-flex ow-extra"><span className="ob-grow ob-meta">{t('将从工程中移除整条资料。')} {menu.titles.map(title=>title.length>36?title.slice(0,36)+'…':title).join('、')}{menu.ids.length>3?'…':''}</span><button className="ob-btn" onClick={()=>run('delete')}>{t('移到回收站')} · {menu.ids.length}</button><button className="ob-btn ob-quiet" onClick={()=>setMenu('')}>{t('取消')}</button></div>}
  </div>
}

function DraftRecovery({drafts,project:p,setDraftFor,t,act,preview}){
  const [discard,setDiscard]=React.useState(null)
  if(preview)return null
  return Object.entries(drafts).filter(([id])=>!p.layout.widgets.some(w=>w.id===id&&!w.locked)||p.archived).map(([id,d])=><div key={id} className="ob-stack ob-log">
    <strong>{t('原笔记已移除或锁定，请保留这份草稿。')}</strong><textarea readOnly className="ob-field" value={d.value}/>
    {!p.archived&&<button className="ob-btn" onClick={()=>act({action:'layout',layout:{...p.layout,widgets:[...p.layout.widgets,{type:'notes',content:d.value,noteStyle:d.noteStyle}]}}).then(()=>setDraftFor(id,null)).catch(()=>{})}>{t('另存为新笔记')}</button>}
    {discard===id?<div role="alert" className="ob-flex"><span className="ob-grow">{t('放弃当前草稿？')}</span>
      <button className="ob-btn" onClick={()=>setDiscard(null)}>{t('保留草稿')}</button>
      <button className="ob-btn" onClick={()=>{setDiscard(null);setDraftFor(id,null)}}>{t('放弃草稿')}</button></div>:
      <button className="ob-btn ob-quiet" onClick={()=>setDiscard(id)}>{t('放弃草稿')}</button>}</div>)
}

export function runOwner(run,sessionId,host,t){
  if(run.routine)return t('自动跟进')
  if(!run.sessionId)return ''
  if(run.sessionId===sessionId)return t('本对话')
  const title=host.sessionTitle(run.sessionId)
  return sessionId?`${t('其他对话')} · ${title}`:`${t('执行对话')} · ${title}`
}

function RunSummary({project:p,open,t,recentSession,host,side,sessionId,sessions=[],mayLeaveField}){
  const running=p.runs.filter(r=>r.status==='running')
  const run=running.find(r=>r.sessionId===sessionId)||running[0]||p.runs[0],active=run?.status==='running'
  const sid=taskSession(run,sessions,recentSession)
  return <>
    {run&&<details className="ow-run" data-status={run.status}><summary>
      {active?<progress aria-label={t('本轮进展')}/>:<span className="ob-dot"/>}
      {t(active?'本轮进展':statuses[run.status])}{run.task&&` · ${t(taskName(run.task))}`}<RunBudget run={run} t={t} compact/><Icon name="down" size={12}/></summary>
      <div className="ow-pop">
        <div className="ob-flex ob-meta"><span>{stamp(run.started)}</span>{run.sessionId&&<span>{runOwner(run,sessionId,host,t)}</span>}</div>
        {(reportsCounts(run.task)||!!(run.added||run.updated))&&<div>{t('新增')} {run.added??0} · {t('更新')} {run.updated??0}</div>}
        {run.explained!=null&&<div>{t('已更新资料说明')} · {run.explained} {t('条资料')}</div>}
        {(run.sourcePolicy||run.budget||run.outOfScope!=null)&&<div className="ob-meta">{runSources(run,t)}</div>}
        <RunBudget run={run} t={t}/>
        {active&&!!Object.keys(run.counts||{}).length&&<div>{Object.entries(run.counts).map(([k,n])=><span key={k}>{k} {n} / {run.limits?.[k]??'∞'}　</span>)}</div>}
        <div className="ow-prose">{run.interrupted?t(run.summary):run.summary||run.prompt}</div>
        <button type="button" className="ob-btn ob-quiet" onClick={()=>open('history')}>{t('查看记录')}<Icon name="arrow"/></button>
      </div></details>}
    {sid&&!side&&<button type="button" className="ob-btn ob-quiet ow-linked" title={t('打开关联对话')} aria-label={t('打开关联对话')} onClick={()=>{if(!mayLeaveField())return;try{host.openSession(sid,p.id)}catch{open('chat')}}}><Icon name="chat" size={14}/><span>{t('打开关联对话')}</span></button>}
  </>
}

export function Project(props){
  const {t,project:p,side,host,preview,readOnly,filter,setFilter,facet,setFacet,open,act,visit,choose,library,dirty,refs,view,setView,placing,setPlacing,sessions=[],ask}=props
  const [drawer,showDrawer]=React.useState(false),[tray,setTray]=React.useState(false)
  const materials=view.tab==='materials',reading=!!view.reading,canvasShown=!materials
  const nodeEditor=React.useRef(null)
  const header=React.useRef(null),readButton=React.useRef(null)
  const root=React.useRef(null),positions=React.useRef(null)
  React.useLayoutEffect(()=>{
    if(!positions.current)return
    restorePositions(root.current,positions.current,reading)
    if(!reading)positions.current=null
  },[reading])
  React.useEffect(()=>{
    const root=header.current
    if(!root)return
    const closeOthers=event=>{
      for(const item of root.querySelectorAll('details[open]'))if(!item.contains(event.target))item.open=false
    }
    const doc=root.ownerDocument
    doc.addEventListener('pointerdown',closeOthers,true)
    doc.addEventListener('focusin',closeOthers,true)
    return ()=>{doc.removeEventListener('pointerdown',closeOthers,true);doc.removeEventListener('focusin',closeOthers,true)}
  },[reading])
  const {mayLeaveField}=props
  const patch=change=>{
    if(!mayLeaveField())return
    if(change.reading)positions.current=capturePositions(root.current)
    if(change.reading||change.tab==='materials')setPlacing([])
    setView(v=>({...v,...change}))
  }
  const exitReading=()=>{
    setView(v=>({...v,reading:false}))
    requestAnimationFrame(()=>readButton.current?.focus({preventScroll:true}))
  }
  const rows=React.useMemo(()=>matchingRecords(p.records,filter,facet),[p.records,filter,facet])
  const channel=channelFilter(facet)
  const unread=p.records.filter(r=>r.unread).length
  const handoff=()=>{
    if(sessions.length!==1)return open('chat')
    return ask(null,sessions[0])
  }
  const {canvas}=view
  const resetFilters=()=>{if(!mayLeaveField())return;setFilter('');setFacet('all');showDrawer(false)}
  const renderWidget=(widget,scale=1)=><WidgetBody {...props} {...{widget,rows,reading,resetFilters,nodeEditor,scale}} refs={reading?[]:refs} readOnly={reading||readOnly}/>
  const canvasView=React.useCallback(canvas=>setView(old=>({...old,canvas})),[setView])
  // Keep the destination's camera: the sidebar and main tab have unrelated sizes.
  const handover={refs,filter,facet,preview,tab:view.tab}
  const modes=<div className="ob-segments ow-modes" role="group" aria-label={t('显示方式')}>
    <button className="ob-btn ob-quiet" aria-pressed={canvasShown} onClick={()=>patch({tab:'board'})}
      onDragOver={e=>{if(!readOnly&&e.dataTransfer.types.includes('application/x-observatory-records')){e.preventDefault();e.dataTransfer.dropEffect='copy'}}}
      onDrop={e=>{if(readOnly)return;const ids=recordIdsOf(e.dataTransfer.getData('application/x-observatory-records'),p.records);if(ids.length){e.preventDefault();props.place(ids)}}}>
      <Icon name="grid" size={15}/>{t('画板')}</button>
    <button className="ob-btn ob-quiet" aria-pressed={materials} onClick={()=>patch({tab:'materials'})}><Icon name="stack" size={15}/>{t('资料库')}<span className="ow-total">{p.records.length}</span>{!!unread&&<span className="ob-badge" title={`${unread} ${t('未读')}`}>{unread}<span className="ob-wide"> {t('未读')}</span></span>}</button>
  </div>
  const viewTools=canvasShown&&!reading&&<>
    {!readOnly&&canvasShown&&<Action name="insert" label={t('从资料库拖入')} aria-pressed={tray} onClick={()=>setTray(!tray)}/>}
    <Action name="search" label={t('搜索工程资料')} aria-pressed={!!(drawer||filter||facet!=='all')} onClick={()=>showDrawer(!drawer)}/>
  </>
  return <div className="ob-page ob-project ow-project" ref={root} data-canvas={canvasShown} data-reading={reading} onKeyDownCapture={e=>{
    if(reading&&e.key==='Escape'&&!e.defaultPrevented&&!composing(e)){
      e.preventDefault();e.stopPropagation();exitReading()
    }
  }}>
    {!reading&&<>
    <header ref={header} className="ow-header" onKeyDown={e=>{
      if(e.key!=='Escape'||e.defaultPrevented||composing(e))return
      const item=e.currentTarget.querySelector('details[open]')
      if(item){e.preventDefault();item.open=false;item.querySelector('summary').focus()}
    }}>
      <Action name="back" label={t(side?'切换工程':'我的工程')} onClick={()=>visit(null,'list')}/>
      <h1 title={p.title}>{p.title}</h1>
      <div className="ow-meta">
        <details className="ow-goal"><summary title={t('工程目标')}><code>{p.code}</code>{!!p.group&&<span>{p.group}</span>}<Icon name="down" size={12}/></summary>
          <div className="ow-pop"><strong>{p.title}</strong><div className="ob-meta">{p.code}{p.group&&' · '+p.group}</div>{p.title!==p.goal&&p.goal&&<div className="ow-prose">{p.goal}</div>}</div></details>
        <Action name="link" label={t('工程信源')} className="ob-btn ob-quiet ow-linked" onClick={()=>open('sources')}>{t('信源')}</Action>
        <RunSummary {...props}/>
      </div>
      <div className="ow-actions">
        {!readOnly&&<>
          <Action name="clock" label={p.routine?.active?`${t('自动跟进')} · ${t('下次')} ${stamp(p.routine.scheduledAt)}`:t('自动跟进')} aria-pressed={!!p.routine?.active} onClick={()=>open('routine')}/>
          <Action name="settings" className="ob-btn ob-quiet ow-settings-link" label={t('工程设置')} onClick={()=>open('settings')}/>
        </>}
        {side&&<Action name="external" label={t('展开到主区')} onClick={()=>mayLeaveField()&&host.openMain(p.id,handover)}/>}
        <Action name="more" label={t('工程操作')} onClick={()=>open('more')}/>
        {!readOnly&&<>
          {!side&&<button type="button" className="ob-btn ow-chat" title={t('打开对话及 /ob 菜单，保留当前草稿。')} onClick={handoff}><Icon name="chat" size={15}/>{t('交给 Agent')}</button>}
          <button type="button" className="ob-btn ob-primary ow-task" title={t('任务菜单')} aria-label={t('任务菜单')} onClick={()=>open('menu')}><Icon name="spark" size={15}/><span>/ob</span>{t('任务菜单')}</button>
        </>}
      </div>
    </header>
    {preview&&!p.archived&&<div className="ob-strip ob-flex"><span className="ob-grow">{t('只读预览')}</span><button className="ob-btn" onClick={()=>side?choose(p.id):host.openMain(p.id,{...handover,preview:false})}>{t(side?'在本对话使用':'进入编辑')}</button></div>}
    {p.archived&&<div className="ob-strip ob-flex"><span className="ob-grow">{t('已归档')}</span>{!preview&&<button className="ob-btn" onClick={()=>act({action:'archive'}).catch(()=>{})}>{t('恢复工程')}</button>}</div>}
    {!canvasShown&&<div className="ob-flex ow-tabs">{modes}<span className="ob-grow"/>
      {!readOnly&&<Action name="plus" label={t('添加资料')} quiet={false} onClick={()=>open('record')}>{t('添加资料')}</Action>}{viewTools}
    </div>}
    <DraftRecovery {...props}/>
    </>}
    {materials?<Materials {...props} selected={refs}/>:<>
      {!reading&&(drawer||filter||facet!=='all')&&<div className="ob-flex ow-filters"><label className="ob-flex ob-search ob-grow"><Icon name="search" size={15}/><input type="search" value={filter} onChange={e=>mayLeaveField()&&setFilter(e.target.value)} placeholder={t('搜索工程资料')} aria-label={t('搜索工程资料')}/></label>
        {[['all','全部'],['unread','未读'],['star','已收藏']].map(([id,label])=><button key={id} className="ob-btn ob-quiet" aria-pressed={facet===id} onClick={()=>mayLeaveField()&&setFacet(id)}>{t(label)}</button>)}
        {channel!==null&&<button type="button" className="ob-btn ob-quiet ow-channel-filter" aria-pressed="true" title={channel||t('未标注渠道')} onClick={()=>mayLeaveField()&&setFacet('all')}><span>{channel||t('未标注渠道')}</span><Icon name="close" size={13}/></button>}
        <span className="ob-meta" role="status">{rows.length} / {p.records.length}</span><Action name="close" label={t('清除筛选')} onClick={resetFilters}/></div>}
      {!reading&&tray&&!readOnly&&<div className="ow-tray">
        {!rows.length&&(p.records.length?<button className="ob-btn" onClick={resetFilters}>{t('没有匹配的资料')} · {t('清除筛选')}</button>:<button className="ob-btn" onClick={()=>open('record')}>{t('添加资料')}</button>)}
        {rows.map(r=><button key={r.id} className="ob-btn" draggable onClick={()=>props.place([r.id])} title={r.title}
          onDragStart={e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-observatory-records',JSON.stringify([r.id]))}}>
          <Icon name="grip" size={13}/><span>{r.title}</span></button>)}
      </div>}
      <FreeBoard {...{t,project:p,library,reading,renderWidget,act,open,dirty,placing,viewTools}} readOnly={reading||readOnly} view={canvas} onView={canvasView} onCancelPlace={()=>setPlacing([])} onDropRecords={()=>setPlacing([])}>
        {!reading&&<div className="ow-view-switch">{modes}
          <button ref={readButton} type="button" className="ob-btn ob-quiet ow-read-mode" aria-label={t('阅读模式')}
            title={t('隐藏工具，只看画板内容')} onClick={()=>patch({reading:true})}><Icon name="book" size={15}/>{t('阅读模式')}</button>
        </div>}
      </FreeBoard>
      {reading&&<button type="button" className="ob-btn ow-exit-reading" aria-label={t('退出阅读')} aria-keyshortcuts="Escape" onClick={exitReading}>
        <Icon name="close" size={14}/>{t('退出阅读')}<kbd>Esc</kbd></button>}
      {!reading&&!!refs.length&&<Selection {...props}/>}
    </>}
  </div>
}
