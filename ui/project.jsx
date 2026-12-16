import { Icon } from './icons.jsx'
import { matchingRecords } from './record-view.js'
import { recordIds,referenceProblem,referenceInfo,referenceKey } from './references.js'
import { FreeBoard } from './free-board.jsx'
import { readingFrames,recordIdsOf,sideLayout } from './board-math.js'
import { cameraKey,taskSession } from './view-state.js'
import { taskName,reportsCounts } from './tasks.jsx'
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
  const ids=recordIds(refs)
  const problem=referenceProblem(p,refs)
  const valid=problem?refs.filter(ref=>!referenceProblem(p,[ref])):refs
  const deleting=menu?.refs===refs&&menu.revision===p.revision
  const confirmDelete=()=>setMenu(deleting?'':{refs,revision:p.revision,ids,titles:ids.slice(0,3).map(id=>p.records.find(x=>x.id===id)?.title).filter(Boolean)})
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
      const {title,source,excerpt,invalid}=referenceInfo(p,ref,t)
      return <div className="ob-flex" key={referenceKey(ref)}>
        <button type="button" disabled={invalid} className="ob-btn ob-quiet ob-grow ow-ref-item" onClick={()=>open('detail',p.records.find(r=>r.id===ref.recordId),ref)}>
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

function RunSummary({project:p,open,t,recentSession,host,side,sessions=[],mayLeaveField}){
  const active=p.runs.filter(r=>r.status==='running'),run=active[0]||p.runs[0]
  const sid=taskSession(run,sessions,recentSession)
  if(!run&&!sid)return null
  return <div className="ob-flex ow-run">
    {run&&<details className="ob-grow"><summary><span className={'ob-dot'+(active.length?' ob-live':'')}/>
      {t(active.length?'本轮进展':statuses[run.status])} {run.task&&` · ${t(taskName(run.task))}`} · {stamp(run.started)}{(reportsCounts(run.task)||!!(run.added||run.updated))&&<> · {t('新增')} {run.added??0} · {t('更新')} {run.updated??0}</>}</summary>
      <div>{active.length&&Object.keys(run.counts||{}).length?Object.entries(run.counts).map(([k,n])=><span key={k}>{k} {n} / {run.limits?.[k]??'∞'}　</span>):run.summary||run.prompt}</div>
      <button type="button" className="ob-btn ob-quiet" onClick={()=>open('history')}>{t('查看记录')}<Icon name="arrow"/></button></details>}
    {sid&&!side&&<button className="ob-btn ob-quiet" onClick={()=>{if(!mayLeaveField())return;try{host.openSession(sid,p.id)}catch{open('chat')}}}><Icon name="chat" size={14}/>{t('打开关联对话')}</button>}
  </div>
}

export function Project(props){
  const {t,project:p,side,host,preview,readOnly,filter,setFilter,facet,setFacet,open,act,visit,choose,library,dirty,refs,view,setView,placing,setPlacing,sessions=[],ask}=props
  const [drawer,showDrawer]=React.useState(false),[tray,setTray]=React.useState(false)
  const [immersive,setImmersive]=React.useState(false)
  const {mayLeaveField}=props
  const patch=change=>{
    if(!mayLeaveField())return
    if(change.mode||change.tab==='materials'||change.sideLayout!=null)setPlacing([])
    setView(v=>({...v,...change}))
  }
  const materials=view.tab==='materials',mode=view.mode||(side?'read':'canvas'),reading=mode!=='canvas'
  const canvasShown=!materials&&!reading,zen=canvasShown&&immersive
  React.useEffect(()=>{if(!canvasShown)setImmersive(false)},[canvasShown])
  const independent=!!((view.sideLayout??side)&&p.layout.sideIndependent)
  const frames=React.useMemo(()=>readingFrames(p.layout,independent),[p.layout,independent])
  const rows=React.useMemo(()=>matchingRecords(p.records,filter,facet),[p.records,filter,facet])
  const unread=p.records.filter(r=>r.unread).length
  const focus=frames.find(f=>f.id===view.focus)||frames[0]
  const handoff=()=>{
    if(side)return open('menu')
    if(sessions.length!==1)return open('chat')
    return ask(null,sessions[0])
  }
  const sideSwitch=()=>{
    const value=!p.layout.sideIndependent
    act({action:'layout',layout:sideLayout(p,value),reason:t(value?'为这个工程的侧栏单独排版':'侧栏沿用主区排版')}).then(()=>patch({mode:'canvas',sideLayout:value})).catch(()=>{})
  }
  const camera=cameraKey(independent),canvas=view[camera]
  const resetFilters=()=>{if(!mayLeaveField())return;setFilter('');setFacet('all');showDrawer(false)}
  const renderWidget=widget=><WidgetBody {...props} {...{widget,rows,reading,independent,canvas,resetFilters}}/>
  const canvasView=React.useCallback(value=>setView(old=>({...old,[camera]:value})),[setView,camera])
  const title=frame=>{
    const widget=frame.widget, boards=p.layout.boards
    const name=widget.type==='notes'&&widget.title==='笔记'?t('便签'):t(widget.title)
    return boards?.length>1?`${boards.find(b=>b.id===frame.board)?.title} · ${name}`:name
  }
  const chooseTab=tab=>patch({tab})
  const handover={...view,refs,filter,facet,preview,sideLayout:independent,mode:'canvas'}
  return <div className="ob-page ob-project ow-project" data-canvas={canvasShown} data-zen={zen} onKeyDown={e=>{
    if(zen&&e.key==='Escape'&&!e.defaultPrevented&&!e.nativeEvent.isComposing&&!e.target.closest('input,textarea,select,[contenteditable=true],.fb-content'))setImmersive(false)
  }}>
    <header className="ob-flex ob-crumb">
      <Action name="back" label={t(side?'切换工程':'我的工程')} onClick={()=>visit(null,'list')}>{!side&&t('我的工程')}</Action>
      <span className="ob-meta ob-grow"><code>{p.code}</code>{!side&&p.group?' · '+p.group:''}</span>
      {!readOnly&&<Action name="clock" label={t('自动跟进')} aria-pressed={!!p.routine?.active} onClick={()=>open('routine')}><span className="ob-wide">{p.routine?.active?`${t('下次')} ${stamp(p.routine.scheduledAt)}`:t('自动跟进')}</span></Action>}
      {!readOnly&&<Action name="settings" label={t('工程设置')} onClick={()=>open('settings')}/>}
      {side&&<Action name="expand" label={t('展开到主区')} onClick={()=>mayLeaveField()&&host.openMain(p.id,handover)}/>}
      <Action name="more" label={t('工程操作')} onClick={()=>open('more')}/>
    </header>
    {preview&&!p.archived&&<div className="ob-strip ob-flex"><span className="ob-grow">{t('只读预览')}</span><button className="ob-btn" onClick={()=>side?choose(p.id):host.openMain(p.id,{...view,refs,filter,facet,preview:false,sideLayout:independent})}>{t(side?'在本对话使用':'进入编辑')}</button></div>}
    {p.archived&&<div className="ob-strip ob-flex"><span className="ob-grow">{t('已归档')}</span>{!preview&&<button className="ob-btn" onClick={()=>act({action:'archive'}).catch(()=>{})}>{t('恢复工程')}</button>}</div>}
    <div className="ob-title-row"><div className="ob-grow"><h1>{p.title}</h1>
      {p.title!==p.goal&&p.goal&&<details className="ob-goal"><summary><span>{p.goal.split('\n')[0]}</span><span>{t('工程目标')}</span></summary><div>{p.goal}</div></details>}
    </div>
      {!readOnly&&<div className="ob-flex ob-controls"><button className="ob-btn" onClick={()=>open('record')}><Icon name="plus"/>{t('添加资料')}</button>
        {!side&&<button className="ob-btn" title={t('任务菜单')} onClick={()=>open('menu')}>/ob <span className="ob-wide">{t('任务菜单')}</span></button>}
        <button className="ob-btn ob-primary" title={t(side?'任务菜单':'打开对话及 /ob 菜单，保留当前草稿。')} onClick={handoff}><Icon name="spark"/>{t('交给 Agent')}</button></div>}
    </div>
    <RunSummary {...props}/>
    <div className="ob-flex ow-tabs">
      <div className="ob-segments"><button className="ob-btn ob-quiet" aria-pressed={!materials} onClick={()=>chooseTab('board')}
        onDragOver={e=>{if(!readOnly&&e.dataTransfer.types.includes('application/x-observatory-records')){e.preventDefault();e.dataTransfer.dropEffect='copy'}}}
        onDrop={e=>{if(readOnly)return;const ids=recordIdsOf(e.dataTransfer.getData('application/x-observatory-records'),p.records);if(ids.length){e.preventDefault();props.place(ids)}}}>
        <Icon name="grid" size={15}/>{t('画板')}</button>
        <button className="ob-btn ob-quiet" aria-pressed={materials} onClick={()=>chooseTab('materials')}><Icon name="book" size={15}/>{t('资料库')} · {p.records.length}{!!unread&&<span className="ob-badge">{unread} {t('未读')}</span>}</button></div>
      <span className="ob-grow"/>
      {!materials&&<>{!reading&&<Action name="expand" label={t(zen?'退出专注':'专注画板')} aria-pressed={zen} onClick={()=>setImmersive(!zen)}><span className={zen?'':'ob-wide'}>{t(zen?'退出专注':'专注画板')}</span></Action>}
        {!readOnly&&!reading&&<button className="ob-btn ob-quiet" aria-pressed={tray} onClick={()=>setTray(!tray)} title={t('从资料库拖入')}><Icon name="stack"/><span className="ob-wide">{t('从资料库拖入')}</span></button>}
        <button className="ob-btn ob-quiet" aria-pressed={drawer||!!filter||facet!=='all'} title={t('搜索工程资料')} onClick={()=>showDrawer(!drawer)}><Icon name="filter" size={15}/></button>
        <label className="ob-flex ow-view">{side&&<span className="ob-meta">{t('显示方式')}</span>}<select className="ob-field ow-mode" aria-label={t('显示方式')} value={mode} onChange={e=>patch({mode:e.target.value})}>
          <option value="read">{t('阅读模式')}</option><option value="canvas">{t('自由画板')}</option><option value="focus">{t('聚焦组件')}</option>
        </select></label></>}
    </div>
    <DraftRecovery {...props}/>
    {materials?<Materials {...props} selected={refs}/>:<>
      {(drawer||filter||facet!=='all')&&<div className="ob-flex ow-filters"><label className="ob-flex ob-search ob-grow"><Icon name="search" size={15}/><input type="search" value={filter} onChange={e=>mayLeaveField()&&setFilter(e.target.value)} placeholder={t('搜索工程资料')} aria-label={t('搜索工程资料')}/></label>
        {[['all','全部'],['unread','未读'],['star','已收藏']].map(([id,label])=><button key={id} className="ob-btn ob-quiet" aria-pressed={facet===id} onClick={()=>mayLeaveField()&&setFacet(id)}>{t(label)}</button>)}
        <span className="ob-meta" role="status">{rows.length} / {p.records.length}</span><Action name="close" label={t('清除筛选')} onClick={resetFilters}/></div>}
      {(side&&!readOnly||p.layout.sideIndependent)&&<div className="ob-flex ow-side-options">
        {side&&!readOnly&&<details className="ow-side-pref"><summary>{t(p.layout.sideIndependent?'侧栏单独排版':'侧栏沿用主区排版')}</summary><label><input type="checkbox" checked={!!p.layout.sideIndependent} onChange={sideSwitch}/> {t('为这个工程的侧栏单独排版')}</label>
          <div className="ob-meta">{t(p.layout.sideIndependent?'主区和侧栏共用资料，组件位置、大小和路径连线分开保存。':'侧栏沿用主区排版。勾选后，可以在侧栏单独移动和缩放组件。')}</div></details>}
        {p.layout.sideIndependent&&<><span className="ob-meta ob-grow">{t(independent?'正在查看侧栏排版':'正在查看主区排版')}</span>
          <button className="ob-btn ob-quiet" onClick={()=>patch({sideLayout:!independent})}><Icon name="columns"/>{t(independent?'切到主区排版':'切到侧栏排版')}</button></>}
        {independent&&!readOnly&&<button className="ob-btn ob-quiet" onClick={()=>open('templates')}>{t('另存为预设')}</button>}
      </div>}
      {!reading&&tray&&!readOnly&&<div className="ow-tray">
        {!rows.length&&(p.records.length?<button className="ob-btn" onClick={resetFilters}>{t('没有匹配的资料')} · {t('清除筛选')}</button>:<button className="ob-btn" onClick={()=>open('record')}>{t('添加资料')}</button>)}
        {rows.map(r=><button key={r.id} className="ob-btn" draggable onClick={()=>props.place([r.id])} title={r.title}
          onDragStart={e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-observatory-records',JSON.stringify([r.id]))}}>
          <Icon name="grip" size={13}/><span>{r.title}</span></button>)}
      </div>}
      {reading?<div className="ob-stack ow-reader">
        {!readOnly&&<button className="ob-btn" onClick={()=>open('widgets')}><Icon name="plus"/>{t('添加组件')}</button>}
        {mode==='focus'&&focus&&<select className="ob-field" aria-label={t('聚焦组件')} value={focus.id} onChange={e=>patch({focus:e.target.value})}>{frames.map(f=><option key={f.id} value={f.id}>{title(f)}</option>)}</select>}
        {!(frames.length)&&<div className="ob-zero"><p>{t('画板暂无可见组件')}</p><button className="ob-btn" onClick={()=>patch({mode:'canvas'})}>{t('自由画板')}</button></div>}
        {(mode==='focus'&&focus?[focus]:frames).map(frame=><section key={frame.id} data-widget-id={frame.id} className="ow-reading">
          <div className="ob-flex ow-reading-head"><h3 className="ob-grow">{title(frame)}</h3><Action name={mode==='focus'?'list':'expand'} label={t(mode==='focus'?'阅读模式':'聚焦组件')} onClick={()=>patch({focus:frame.id,mode:mode==='focus'?'read':'focus'})}/></div>
          {renderWidget(frame.widget)}</section>)}
      </div>:<FreeBoard {...{t,project:p,library,readOnly,independent,renderWidget,act,open,dirty,placing,mayLeaveField}} side={side||independent} view={canvas} onView={canvasView} onCancelPlace={()=>setPlacing([])} onDropRecords={()=>setPlacing([])}/>}
      {!!refs.length&&<Selection {...props}/>}
    </>}
  </div>
}
