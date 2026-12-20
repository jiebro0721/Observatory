import { Icon } from './icons.jsx'
import { Forms } from './forms.jsx'
import { RunBudget,budgetSummary,tierNames } from './budget.jsx'
import { Studio } from './studio.jsx'
import { Action, statuses, stamp, runOwner } from './project.jsx'
import { Transfer } from './transfer.jsx'
import { TaskMenu,taskName,reportsCounts } from './tasks.jsx'
import { Sources } from './sources.jsx'
import { runSources } from './source-model.js'
import { runSummary } from './view-state.js'
import { referenceInfo } from './references.js'
import { MaterialEditor,MaterialDetail } from './materials.jsx'
import { isInline } from './material-model.js'
import { projectFrames,placeWidgets } from './board-math.js'

const headings={manual:'手动创建',detail:'资料详情',settings:'工程设置',record:'添加资料',routine:'自动跟进',library:'个人库',widgets:'组件与模板',templates:'面板模板',
  chat:'继续对话',menu:'任务菜单',history:'运行与改版记录',more:'工程操作',backup:'数据与备份',archive:'归档工程',rebind:'更改对话关联'}

export function Alert({error,dismiss,refresh,t}){
  if(!error)return null
  return <div className="ob-flex ob-error" role="alert"><span className="ob-grow">{t(error,{error:true})}</span>
    <Action label={t('重新读取')} name="refresh" onClick={refresh}/><Action label={t('关闭')} name="close" onClick={dismiss}/></div>
}

function History({project:p,t,act,readOnly,dirty,sessionId,host}){
  const [tab,setTab]=React.useState(p.runs.length?'runs':'layout')
  const reason=value=>{
    const prefix=value?.match(/^(追加模板|应用模板|创建组件)(?=「.*」$)|^切换组件版本(?= v\d+$)/)?.[0]
    return prefix?t(prefix)+value.slice(prefix.length):t(value)
  }
  return <div className="ob-stack">
    <div className="ob-segments">{[['runs','运行记录',p.runs.length],['layout','排版历史',p.history.length]].map(([id,title,count])=><button type="button" key={id} className="ob-btn ob-quiet" aria-pressed={tab===id} onClick={()=>setTab(id)}>{t(title)} · {count}</button>)}</div>
    {tab==='layout'?<><div className="ob-flex"><strong className="ob-grow">{t('排版历史')}</strong>
      {!readOnly&&<button disabled={dirty||!p.history.length} title={dirty?t('先保存或取消笔记修改'):undefined} className="ob-btn" onClick={()=>act({action:'undo'}).catch(()=>{})}><Icon name="undo"/>{t('撤销排版')}</button>}</div>
    {p.history.length?p.history.map((v,i)=><div className="ob-log" key={i}><span className="ob-meta">{stamp(v.time)} · {v.by==='agent'?'Agent':t('手动')}</span><div>{reason(v.reason)}</div></div>):<p className="ob-meta">{t('还没有排版改动')}</p>}
    </>:<>{p.runs.length?p.runs.map(r=><div key={r.id} className="ob-log"><div className="ob-flex"><b className="ob-grow">{r.task&&`${t(taskName(r.task))} · `}{t(r.status==='running'?'任务进行中':statuses[r.status])} · {stamp(r.started)}</b>
      {r.status==='running'&&!readOnly&&<button type="button" className="ob-btn" title={t('只停止向本轮写入，Agent 可在对话中另行停止')} onClick={()=>act({action:'run.stop',runId:r.id}).catch(()=>{})}>{t('停止收录')}</button>}</div>
      {r.sessionId&&<div className="ob-meta">{runOwner(r,sessionId,host,t)}</div>}
      <p>{runSummary(r,t)||r.prompt}</p>{r.summary&&r.prompt&&r.prompt!==r.summary&&<details><summary>{t('本次任务要求')}</summary>{r.prompt}</details>}
      <RunBudget run={r} t={t}/>
      {(r.sourcePolicy||r.budget||r.outOfScope!=null)&&<div className="ob-meta">{runSources(r,t)}</div>}
      {r.explained!=null&&<div className="ob-meta">{t('已更新资料说明')} · {r.explained} {t('条资料')}</div>}
      {(reportsCounts(r.task)||!!(r.added||r.updated||r.skipped||r.limited))&&<><div className="ob-meta">{t('新增')} {r.added||0} · {t('更新')} {r.updated||0} · {t('跳过')} {r.skipped||0} · {t('超出上限')} {r.limited||0}</div>
      {Object.keys({...r.limits,...r.counts}).map(k=><span className="ob-badge" key={k}>{k} {r.counts?.[k]||0} / {r.limits?.[k]??'∞'}</span>)}</>}</div>):<div className="ob-meta">{t('还没有运行记录')}</div>}</>}
  </div>
}

function Options({t,project:p,side,sessionId,readOnly,preview,act,choose,open,close,path}){
  const option=(icon,label,cb)=><Action name={icon} label={t(label)} onClick={cb}>{t(label)}</Action>
  const change=action=>act({action}).then(close).catch(()=>{})
  return <div className="ob-stack ob-options">
    <div className="ob-meta">{p.title} · {p.code}</div>
    {option('book','全部资料',()=>open('records'))}
    {option('link','工程信源',()=>open('sources'))}
    {option('clock','运行与改版记录',()=>open('history'))}
    {!readOnly&&<>{option('pin',p.pinned?'取消置顶':'置顶',()=>change('pin'))}
      {option('stack','组件与模板',()=>open('widgets'))}
      {option('chat','继续对话',()=>open('chat'))}
      {option('grid','面板模板',()=>open('templates'))}
      {option('settings','工程设置',()=>open('settings'))}
      {option('archive','归档工程',()=>open('archive'))}</>}
    {side&&!preview&&p.routine?.sessionId!==sessionId&&option('detach','解除本对话关联',()=>choose(null))}
    <div className="ob-log"><span className="ob-meta">{t('工程目录')} · {t('版本')} {p.revision}</span><code className="ob-path">{path}</code></div>
  </div>
}

function ChangeBinding({modal:{value:{previous,next,editing,menu}},choose,t,busy,close}){
  return <div className="ob-stack" aria-busy={busy}>
    <div className="ob-log">{t('本对话当前关联')}<br/><strong>{previous.title}</strong> · <code>{previous.code}</code></div>
    {next&&<div className="ob-log">{t('切换到')}<br/><strong>{next.title}</strong> · <code>{next.code}</code></div>}
    <div>{t(next?'切换后，原工程在本对话中的任务权限会撤销，草稿里的原工程引用也会失效。':'解除后，本对话中的工程任务权限会撤销，草稿里的工程引用也会失效。')}</div>
    <div className="ob-flex"><button className="ob-btn" disabled={busy} onClick={close}>{t('取消')}</button>
      <button className="ob-btn ob-primary" disabled={busy} onClick={()=>choose(next?.id??null,editing,menu,true)}>{t(next?'确认切换':'解除本对话关联')}</button></div>
  </div>
}

function Archive({project:p,act,t,open,close,dirty}){
  const [working,setWorking]=React.useState(false)
  return <div className="ob-stack" aria-busy={working}>
    <div className="ob-log"><strong>{p.title}</strong> · <code>{p.code}</code> · {p.records.length} {t('条资料')}</div>
    {p.routine?<><div>{t('先移除关联的自动化任务，再归档工程。原有资料会保留。')}</div><button className="ob-btn" onClick={()=>open('routine')}>{t('自动跟进')}</button></>:
      <><div>{t('归档会解除对话关联、停止本工程收录，所有资料与面板都会保留。')}</div>
      {dirty&&<div role="status">{t('先保存或取消笔记修改')}</div>}
      <div className="ob-flex"><button className="ob-btn" disabled={working} onClick={close}>{t('取消')}</button>
      <button className="ob-btn" disabled={working||dirty} onClick={()=>{setWorking(true);act({action:'archive'}).then(close).catch(()=>setWorking(false))}}>{t('确认归档')}</button></div></>}
  </div>
}

function Backup({root,backup,t,library,transfer}){
  const [file,setFile]=React.useState(''),[busy,setBusy]=React.useState(false)
  return <div className="ob-stack"><Transfer {...{t,library,transfer}}/>
    <section className="ob-snapshot ob-stack"><strong>{t('本机工程快照')}</strong><div>{t('工程、组件与面板模板保存在本机。升级插件会保留这里的数据。')}</div>
    <code className="ob-path">{root}</code>
    <p>{t('整库备份包含工程、附件、对话关联和个人库。工程 JSON 副本不含附件原件。DSH 自动化任务单独保存。')}</p>
    <button className="ob-btn" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await backup();setFile(r.path)}catch{}finally{setBusy(false)}}}><Icon name="backup"/>{t('创建本地备份')}</button>
    {file&&<div role="status">{t('备份已保存')}<code className="ob-path">{file}</code></div>}</section></div>
}

function Conflict({conflict,modal,t,acceptLatest,library}){
  const {project,fields}=conflict
  const source=modal.mode==='record'?project.records.find(x=>x.id===modal.value?.id):project
  const labels={title:modal.mode==='record'?'标题':'工程名称',text:'摘要或笔记',author:'作者',url:'原件链接',image:'图片链接',date:'发布日期',channel:'渠道',goal:'工程目标',group:'分组',instructions:'长期要求',budget:'搜索预算',limits:'每轮新增上限',allowed:'允许 Agent 使用'}
  Object.assign(labels,{allowAgentComponents:'允许 Agent 创建新组件',type:'类型',tags:'标签',values:'自定义字段',data:'结构化数据',file:'本地文档',table:'表格'})
  const components=new Map([['cards',t('资料卡')],['overview',t('资料概览')],['table',t('对照表')],['timeline',t('时间线')],['path',t('路径图')],['notes',t('便签')],...library.components.map(c=>[c.id,c.title]),...project.layout.widgets.filter(w=>w.component).map(w=>[w.type,w.title])])
  const content=key=>{
    const v=source?.[key]
    if(key==='allowed')return v?.map(id=>components.get(id)||t('已移除')).join(' · ')
    if(key==='budget'&&v)return `${t(tierNames[v.tier])} · ${budgetSummary(v,t)}`
    if(key==='limits')return Object.entries(v||{}).map(([k,n])=>`${k} ${n}`).join(' · ')
    if(key==='file')return v?.name
    if(key==='image'&&isInline(v))return t('本地图片')
    if(typeof v==='object'||typeof v==='boolean')return JSON.stringify(v)?.slice(0,1500)
    return v
  }
  return <section className="ob-stack ob-log ob-conflict"><strong>{t('其他窗口保存了以下内容')}</strong>
    <dl>{fields.map(key=><div key={key}><dt>{t(labels[key])}</dt><dd>{content(key)||t('留空')}</dd></div>)}</dl>
    <p className="ob-meta">{t('下方是你的草稿。请合并需要保留的内容，再确认保存。')}</p>
    <button className="ob-btn" onClick={acceptLatest}>{t('已对照新版，继续编辑我的草稿')}</button></section>
}

function Chat({sessions,t,ask,value,project,host,busy}){
  return <div className="ob-stack"><p>{t(value?.length?'只插入引用并保留草稿。发送后仅提供所选内容的只读快照，不会开启观测站或授权工具。':'打开对话及 /ob 菜单，保留当前草稿。')}</p>
    {!!value?.length&&<div className="ob-log ow-ref-list">{value.map((x,i)=>{
      const {title,source,excerpt}=referenceInfo(project,x,t)
      return <div key={i}><strong>{title}</strong> · {source}{excerpt&&<div className="ow-excerpt">{excerpt}</div>}</div>
    })}</div>}
    <button className="ob-btn ob-primary" disabled={busy} onClick={()=>ask(value,null)}><Icon name="plus"/>{t('新建观测站对话')}</button>
    {sessions.length>0&&<strong>{t('关联对话')}</strong>}
    {sessions.map(id=><button key={id} className="ob-btn ob-chat-link" disabled={busy} onClick={()=>ask(value,id)}><Icon name="chat"/><span className="ob-grow">{host.sessionTitle(id)}</span><Icon name="arrow"/></button>)}
  </div>
}

export function Dialog(props){
  const {modal,t,close,open,error,dismiss,refresh,project,library,save,act,conflict,applyPreset}=props
  const {mode,value}=modal, dialog=React.useRef(),title=React.useId()
  const studio=['library','widgets','templates'].includes(mode)
  const [confirm,setConfirm]=React.useState(null),original=React.useRef(),previousFocus=React.useRef()
  const track=['manual','record','settings'].includes(mode)
  const formValues=()=>{const form=dialog.current.querySelector('form');return form?JSON.stringify([...new FormData(form)]):''}
  const leave=callback=>{
    if(dialog.current.querySelector('[aria-busy=true]'))return
    if(track&&original.current!==formValues()||dialog.current.querySelector('[data-modified=true]')){
      previousFocus.current=document.activeElement
      setConfirm(()=>callback)
    }else callback()
  }
  const returnTo=mode==='sources'&&modal.fromSettings&&!props.readOnly?'settings':
    (mode==='settings'||mode==='sources')&&modal.fromMenu?'menu':null
  const done=returnTo?saved=>open(returnTo,value,undefined,mode==='sources'?saved:undefined):close
  const requestClose=()=>leave(done)
  async function insert(type){
    const active=projectFrames(project.layout)
    const point={x:24,y:Math.max(0,...active.map(f=>f.y+f.height))+24}
    const add=placeWidgets(type,{point,components:library.components,top:Math.max(0,...active.map(f=>f.z))})
    const saved=await act({action:'layout',layout:{...project.layout,widgets:[...project.layout.widgets,...add]},reason:t('添加组件')})
    open('jump',{widgetId:saved.layout.widgets.at(-1).id})
  }
  const resume=()=>{
    setConfirm(null)
    requestAnimationFrame(()=>previousFocus.current?.focus())
  }
  React.useLayoutEffect(()=>{
    const el=dialog.current
    el.showModal()
    if(track)original.current=formValues()
    if(['manual','record','settings','records'].includes(mode))el.querySelector('input:not([type=hidden]),textarea')?.focus()
    return ()=>el.close()
  },[mode])
  React.useLayoutEffect(()=>{
    if(error||conflict||confirm)dialog.current?.querySelector('.ob-modal-scroll')?.scrollTo({top:0})
  },[error,conflict,confirm])
  const heading=mode==='sources'?(project?'工程信源':'全局信源'):mode==='record'&&value?'编辑资料':mode==='chat'&&value?.length?'带入对话':headings[mode]
  return <dialog ref={dialog} className={'ob-modal'+(studio?' ob-modal-studio':mode==='menu'?' ob-modal-menu':'')} aria-labelledby={title} onCancel={e=>{e.preventDefault();if(confirm)resume();else requestClose()}}>
    <div className="ob-flex ob-modal-head"><h2 id={title} className="ob-grow">{mode==='menu'&&'/ob · '}{t(heading)}</h2><Action name="close" label={t('关闭')} onClick={requestClose}/></div>
    <Alert {...{t,error,dismiss,refresh}}/>
    {modal.sourcesSaved&&!error&&<div className="ob-discard" role="status">{t('工程信源已保存')}</div>}
    {confirm&&<div className="ob-flex ob-discard" role="alert"><span className="ob-grow">{t('还有内容未保存')}</span><button className="ob-btn ob-quiet" onClick={()=>{setConfirm(null);confirm()}}>{t('放弃草稿')}</button><button className="ob-btn" autoFocus onClick={resume}>{t('继续编辑')}</button></div>}
    <div className="ob-modal-scroll" inert={!!confirm} onSubmitCapture={event=>{if(conflict){event.preventDefault();event.stopPropagation();event.currentTarget.scrollTo({top:0})}}}>
      {conflict&&<Conflict {...props}/>}
      {studio?<Studio {...{library,save,t,project,applyPreset,leave,insert}} parentAlerts onClose={close} initial={mode==='templates'?'templates':'components'}/>:
        mode==='more'?<Options {...props}/>:mode==='menu'?<TaskMenu {...props} initial={value}/>:mode==='chat'?<Chat {...props} value={value}/>:mode==='backup'?<Backup {...props}/>:
        mode==='sources'?<Sources {...props} close={done} leave={leave}/>:
        mode==='record'?<MaterialEditor {...props} record={value} selected={props.refs}/>:
        mode==='detail'&&project?<MaterialDetail {...props} record={project.records.find(r=>r.id===value.id)??value} selected={props.refs} citation={modal.citation}
          open={(...args)=>leave(()=>open(...args))} place={ids=>leave(()=>props.place(ids))} bring={items=>leave(()=>props.bring(items))}/>:
        mode==='rebind'?<ChangeBinding {...props}/>:mode==='archive'?<Archive {...props}/>:
        mode==='history'?<History {...props} {...{mode,value,open}}/>:<Forms {...props} {...{mode,value}} open={mode==='settings'?(...args)=>leave(()=>open(...args)):open} close={done}/>}
    </div>
  </dialog>
}
