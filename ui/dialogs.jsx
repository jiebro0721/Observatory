import { Icon } from './icons.jsx'
import { Forms } from './forms.jsx'
import { Studio } from './studio.jsx'
import { Action, statuses, stamp } from './project.jsx'
import { Transfer } from './transfer.jsx'

const headings={manual:'手动创建',detail:'资料详情',settings:'工程设置',record:'添加资料',routine:'自动跟进',library:'个人库',widgets:'组件与模板',templates:'面板模板',
  chat:'继续对话',history:'运行与改版记录',more:'工程操作',backup:'数据与备份',records:'全部资料',archive:'归档工程'}

export function Alert({error,dismiss,refresh,t}){
  if(!error)return null
  return <div className="ob-flex ob-error" role="alert"><span className="ob-grow">{t(error)}</span>
    <Action label={t('重新读取')} name="refresh" onClick={refresh}/><Action label={t('关闭')} name="close" onClick={dismiss}/></div>
}

function History({project:p,t,act,readOnly,dirty}){
  const reason=value=>value?.match(/^(追加模板|应用模板)「.*」$/)?t(value.slice(0,4))+value.slice(4):t(value)
  return <div className="ob-stack">
    <div className="ob-flex"><strong className="ob-grow">{t('排版历史')}</strong>
      {!readOnly&&<button disabled={dirty||!p.history.length} title={dirty?t('先保存或取消笔记修改'):undefined} className="ob-btn" onClick={()=>act({action:'undo'}).catch(()=>{})}><Icon name="undo"/>{t('撤销排版')}</button>}</div>
    {p.history.length?p.history.map((v,i)=><div className="ob-log" key={i}><span className="ob-meta">{stamp(v.time)} · {v.by==='agent'?'Agent':t('手动')}</span><div>{reason(v.reason)}</div></div>):<p className="ob-meta">{t('还没有排版改动')}</p>}
    <strong>{t('运行记录')}</strong>
    {p.runs.length?p.runs.map(r=><div key={r.id} className="ob-log"><div className="ob-flex"><b className="ob-grow">{t(statuses[r.status])} · {stamp(r.started)}</b>
      {r.status==='running'&&!readOnly&&<button type="button" className="ob-btn" title={t('只停止向本轮写入，Agent 可在对话中另行停止')} onClick={()=>act({action:'run.stop',runId:r.id}).catch(()=>{})}>{t('停止收录')}</button>}</div>
      <p>{r.summary||r.prompt}</p><div className="ob-meta">{t('新增')} {r.added} · {t('更新')} {r.updated} · {t('跳过')} {r.skipped||0} · {t('超出上限')} {r.limited||0}</div>
      {Object.entries({...r.limits,...r.counts}).map(([k])=><span className="ob-badge" key={k}>{k} {r.counts[k]||0} / {r.limits[k]??'∞'}</span>)}</div>):<div className="ob-meta">{t('还没有运行记录')}</div>}
  </div>
}

function Records({t,project,readOnly,act,open,onSelect}){
  const [q,setQ]=React.useState(''),[type,setType]=React.useState('all'),[limit,setLimit]=React.useState(30)
  const results=project.records.filter(r=>(type==='all'||r[type])&&[r.title,r.text,r.channel,r.url,r.author].join(' ').toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>b.updated-a.updated)
  return <div className="ob-stack">
    <input type="search" className="ob-field" value={q} onChange={e=>setQ(e.target.value)} placeholder={t('搜索工程资料')} aria-label={t('搜索工程资料')}/>
    <div className="ob-flex"><div className="ob-segments">{[['all','全部'],['unread','未读'],['star','已收藏']].map(([key,title])=><button key={key} className="ob-btn ob-quiet" aria-pressed={type===key} onClick={()=>setType(key)}>{t(title)}</button>)}</div>
      {!readOnly&&type==='all'&&!q.trim()&&<button className="ob-btn ob-quiet" disabled={!project.records.some(x=>x.unread)} onClick={()=>act({action:'read'}).catch(()=>{})}>{t('全部已读')}</button>}</div>
    {results.slice(0,limit).map(r=><div key={r.id} className="ob-flex ob-log">
      <button className="ob-record-link ob-grow" onClick={()=>{onSelect(r.id);open('detail',r)}}>{r.unread&&<span className="ob-dot ob-live"/>} {r.title}<div className="ob-meta">{r.channel} · {stamp(r.updated)}</div></button>
      {!readOnly&&<Action label={t(r.star?'取消收藏':'收藏')} name="star" aria-pressed={!!r.star} onClick={()=>act({action:'star',record:r.id}).catch(()=>{})}/>}
    </div>)}
    {!results.length&&<div className="ob-meta">{t('没有匹配的资料')}</div>}
    {limit<results.length&&<button className="ob-btn" onClick={()=>setLimit(limit+30)}>{t('显示更多')}</button>}
  </div>
}

function Options({t,project:p,side,readOnly,preview,act,choose,open,close,path}){
  const option=(icon,label,cb)=><Action name={icon} label={t(label)} onClick={cb}>{t(label)}</Action>
  const change=action=>act({action}).then(close).catch(()=>{})
  return <div className="ob-stack ob-options">
    {option('book','全部资料',()=>open('records'))}
    {option('clock','运行与改版记录',()=>open('history'))}
    {!readOnly&&<>{option('pin',p.pinned?'取消置顶':'置顶',()=>change('pin'))}
      {option('stack','组件与模板',()=>open('widgets'))}
      {option('chat','继续对话',()=>open('chat'))}
      {option('grid','面板模板',()=>open('templates'))}
      {option('settings','工程设置',()=>open('settings'))}
      {option('archive','归档工程',()=>open('archive'))}</>}
    {side&&!preview&&option('detach','解除本对话关联',()=>choose(null))}
    <div className="ob-log"><span className="ob-meta">{t('工程目录')} · {t('版本')} {p.revision}</span><code className="ob-path">{path}</code></div>
  </div>
}

function Backup({root,backup,t,library,transfer}){
  const [file,setFile]=React.useState(''),[busy,setBusy]=React.useState(false)
  return <div className="ob-stack"><Transfer {...{t,library,transfer}}/>
    <section className="ob-snapshot ob-stack"><strong>{t('本机工程快照')}</strong><div>{t('工程、组件与面板模板保存在本机。升级插件会保留这里的数据。')}</div>
    <code className="ob-path">{root}</code>
    <p>{t('备份包含工程、对话关联和个人库。旧专题与 DSH 自动化任务单独保存。')}</p>
    <button className="ob-btn" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await backup();setFile(r.path)}catch{}finally{setBusy(false)}}}><Icon name="backup"/>{t('创建本地备份')}</button>
    {file&&<div role="status">{t('备份已保存')}<code className="ob-path">{file}</code></div>}</section></div>
}

function Conflict({conflict,modal,t,acceptLatest,library}){
  const {project,fields}=conflict
  const source=modal.mode==='record'?project.records.find(x=>x.id===modal.value?.id):project
  const labels={title:modal.mode==='record'?'标题':'工程名称',text:'摘要或笔记',author:'作者',url:'原件链接',image:'图片链接',date:'发布日期',channel:'渠道',goal:'工程目标',group:'分组',instructions:'长期要求',limits:'每轮新增上限',allowed:'允许 Agent 使用'}
  const components=new Map([['cards',t('资料卡')],['table',t('对照表')],['timeline',t('时间线')],['notes',t('笔记')],...library.components.map(c=>[c.id,c.title]),...project.layout.widgets.filter(w=>w.component).map(w=>[w.type,w.title])])
  const content=key=>{
    const v=source?.[key]
    if(key==='allowed')return v?.map(id=>components.get(id)||t('已移除')).join(' · ')
    if(key==='limits')return Object.entries(v||{}).map(([k,n])=>`${k} ${n}`).join(' · ')
    return v
  }
  return <section className="ob-stack ob-log ob-conflict"><strong>{t('其他窗口保存了以下内容')}</strong>
    <dl>{fields.map(key=><div key={key}><dt>{t(labels[key])}</dt><dd>{content(key)||t('留空')}</dd></div>)}</dl>
    <p className="ob-meta">{t('下方是你的草稿。请合并需要保留的内容，再确认保存。')}</p>
    <button className="ob-btn" onClick={acceptLatest}>{t('已对照新版，继续编辑我的草稿')}</button></section>
}

function Chat({sessions,t,ask,value,project,host,busy}){
  return <div className="ob-stack"><p>{t('新对话会预填草稿。确认内容后再发送。')}</p>
    {value&&<div className="ob-log">{value.title}</div>}
    <button className="ob-btn ob-primary" disabled={busy} onClick={()=>ask(value,null)}><Icon name="plus"/>{t('新对话中继续')}</button>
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
  const formValues=()=>JSON.stringify([...new FormData(dialog.current.querySelector('form'))])
  const leave=callback=>{
    if(dialog.current.querySelector('[aria-busy=true]'))return
    if(track&&original.current!==formValues()||studio&&dialog.current.querySelector('[data-modified=true]')){
      previousFocus.current=document.activeElement
      setConfirm(()=>callback)
    }else callback()
  }
  const requestClose=()=>leave(close)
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
  const heading=mode==='record'&&value?'编辑资料':headings[mode]
  return <dialog ref={dialog} className={'ob-modal'+(studio?' ob-modal-studio':'')} aria-labelledby={title} onCancel={e=>{e.preventDefault();if(confirm)resume();else requestClose()}}>
    <div className="ob-flex ob-modal-head"><h2 id={title} className="ob-grow">{t(heading)}</h2><Action name="close" label={t('关闭')} onClick={requestClose}/></div>
    <Alert {...{t,error,dismiss,refresh}}/>
    {confirm&&<div className="ob-flex ob-discard" role="alert"><span className="ob-grow">{t('还有内容未保存')}</span><button className="ob-btn ob-quiet" onClick={()=>{setConfirm(null);confirm()}}>{t('放弃草稿')}</button><button className="ob-btn" autoFocus onClick={resume}>{t('继续编辑')}</button></div>}
    <div className="ob-modal-scroll" inert={!!confirm} onSubmitCapture={event=>{if(conflict){event.preventDefault();event.stopPropagation();event.currentTarget.scrollTo({top:0})}}}>
      {conflict&&<Conflict {...props}/>}
      {studio?<Studio {...{library,save,t,project,applyPreset,leave}} parentAlerts onClose={close} initial={mode==='templates'?'templates':'components'} insert={async type=>{await act({action:'widget.add',type});close()}}/>:
        mode==='more'?<Options {...props}/>:mode==='chat'?<Chat {...props} value={value}/>:mode==='backup'?<Backup {...props}/>:
        mode==='archive'?<div className="ob-stack"><p>{t('归档会解除对话关联、停止本工程收录，所有资料与面板都会保留。')}</p><button className="ob-btn" onClick={()=>act({action:'archive'}).then(close).catch(()=>{})}>{t('确认归档')}</button></div>:
        mode==='history'?<History {...props}/>:mode==='records'?<Records {...props}/>:<Forms {...props} {...{mode,value,open}}/>}
    </div>
  </dialog>
}
