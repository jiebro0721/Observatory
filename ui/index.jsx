import { TopicForm, SourceForm, english } from './editors.jsx'
import { Panel } from './panel.jsx'
import css from './style.css'
import { Cite, Modal, Evidence, Glyph, stamp, stateName, catalog, useMemory } from './shared.jsx'

export const inject=['slots','locale']
const name='observatory'
async function call(payload) {
  let result
  try {
    const response=await fetch('/observatory/action',{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'content-type':'application/json','x-observatory':'workbench'},body:JSON.stringify(payload)})
    result=await response.json()
  } catch { throw new Error('暂时无法连接观测站，请检查 DSH 后重试') }
  if (result.error) throw new Error(result.error)
  return result.value
}

export function apply(ctx) {
  const en={...catalog,...english}, zh=Object.fromEntries(Object.keys(en).map(key=>[key,key]))
  for (const [lang,dict] of Object.entries({zh,en})) ctx.effect(()=>ctx.locale.register(name,lang,dict))
  const trans=ctx.locale.bind(name)
  const t=key=>Object.hasOwn(en,key)?trans(key):key
  ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id:name,order:20,locale:name,label:()=>t('观测站')},
    ({size})=><Glyph size={size} name="scope"/>))
  ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:name,locale:name},()=> <App t={t}/>))
  const wake=()=>call({action:'wake'}).catch(()=>{})
  ctx.on('connection/reset',wake)
  void wake()
}

const examples=[['release','跟踪 astral-sh/uv 的发布，每天一次'],['book','学习费马小定理的证明和例题'],['rss','每周关注 https://www.rfc-editor.org/rfcrss.xml']]

function Home({topics,t,select,edit,mutate,evidence}) {
  const [search,setSearch]=useMemory('search',''), [filter,setFilter]=useMemory('homeFilter','全部专题')
  const [group,setGroup]=useMemory('homeGroup','')
  const groups=[...new Set(topics.map(x=>x.group).filter(Boolean))]
  const unread=topics.filter(x=>!x.archived).reduce((n,x)=>n+x.unread,0)
  const shown=topics.filter(x=>{
    if (!`${x.title} ${x.goal} ${x.group}`.toLowerCase().includes(search.toLowerCase()) || (groups.includes(group)&&x.group!==group)) return false
    if (filter==='已归档') return x.archived
    return !x.archived&&(filter==='未读'?x.unread:filter==='稍后看'?x.later:filter==='需留意'?x.errors||['partial','failed','interrupted'].includes(x.run?.status):true)
  })
  return <div className="obs-home">
    <header className="row"><div className="grow"><h1>{t('观测站')}</h1><div className="muted">{topics.length?`${unread} ${t('条未读')} · ${topics.filter(x=>!x.archived).length} ${t('个专题')}`:t('长期跟进一个问题，随时回到原件。')}</div></div>
      <button className="primary" onClick={()=>edit('new')}><Glyph name="add"/>{t('新建专题')}</button></header>
    {!topics.length?<section className="welcome stack">
      <div className="obs-sky"><Glyph name="scope" size={44}/></div><h2>{t('你想持续关注什么？')}</h2>
      <p className="muted">{t('说出目标，或贴一个网址。先确认信源和频率，再开始第一次检查。')}</p>
      <button className="primary" onClick={()=>edit('new')}>{t('创建第一个专题')} <Glyph name="arrow"/></button>
      <div className="samples stack"><div className="small muted">{t('也可以从这些问题开始')}</div>
        {examples.map(([icon,q])=><button key={q} onClick={()=>edit('new',q)}><Glyph name={icon}/><span className="grow">{q}</span><Glyph name="arrow"/></button>)}
      </div>
    </section>:<>
      <div className="row options"><div className="row grow tabs">{['全部专题','未读','稍后看','需留意','已归档'].map(k=><button key={k} aria-pressed={k===filter} onClick={()=>setFilter(k)}>{t(k)}</button>)}</div>
      {groups.length>0&&<select aria-label={t('分组')} value={group} onChange={e=>setGroup(e.target.value)}><option value="">{t('全部分组')}</option>{groups.map(g=><option key={g}>{g}</option>)}</select>}
      <input type="search" placeholder={t('搜索专题')} aria-label={t('搜索专题')} value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {!shown.length&&<div className="placeholder">{t('这里暂时没有专题')} <button onClick={()=>{setGroup('');setSearch('');setFilter('全部专题')}}>{t('清除筛选')}</button></div>}
      <div className="topic-list">{shown.map(x=><article key={x.id} className="tile stack">
        <div className="row"><button className="quiet grow topic-title" onClick={()=>select(x.id)}><Glyph name={x.mode==='study'?'book':'scope'}/>{x.pinned?'★ ':''}{x.title}</button>
          {x.unread>0&&<span className="pill">{x.unread} {t('未读')}</span>}</div>
        {x.peek?<div><p className="clamp">{x.peek.invalid&&<span className="warn">{x.peek.invalid} · </span>}{x.peek.clue?t('待核线索')+' · ':''}{x.peek.title} {x.peek.quote.text}</p><Cite value={x.peek} open={evidence} t={t}/></div>:<p className="muted clamp">{x.goal}</p>}
        <div className="row small muted">{x.group&&<span>{x.group} · </span>}<span className={x.errors||['failed','partial','interrupted'].includes(x.run?.status)?'warn':''}>{x.archived?t('已归档'):x.paused?t('已暂停'):x.running?t('正在检查'):t(stateName(x.run?.status))}</span>
        <span className="grow">{stamp(x.run?.ended)}</span></div>
        <div className="row small muted"><span className="grow">{x.due?`${x.due<=Date.now()?'已到期':'到期'} ${stamp(x.due)}`:!x.interval?'仅手动':''}</span>
        {!x.archived&&<button disabled={x.running} onClick={()=>mutate({action:'refresh',topic:x.id})}>{t('立即运行')}</button>}
        <button className="quiet" onClick={()=>mutate({action:'update',topic:x.id,pinned:!x.pinned})}>{t(x.pinned?'取消置顶':'置顶')}</button>
        <button className="quiet" onClick={()=>mutate({action:'update',topic:x.id,...(x.archived?{archived:false}:{paused:!x.paused})})}>{t(x.archived||x.paused?'恢复':'暂停')}</button></div>
      </article>)}</div>
    </>}
  </div>
}

function App({t}) {
  const [id,selectId]=useMemory('active',''), [filter,setFilter]=useMemory(`filter-${id}`,{})
  const [cache,setCache]=React.useState(null), [page,setPage]=React.useState(null)
  const [modal,setModal]=React.useState(null), [err,setErr]=React.useState(''), [busy,setBusy]=React.useState(false)
  const [peek,setPeek]=useMemory(`peek-${id}`,null)
  const body=React.useRef(), seq=React.useRef(0)
  const loading=React.useRef(false)
  const select=key=>{setErr('');setPage(null);selectId(key)}
  const edit=(type,value)=>setModal({type,value})
  const reload=React.useCallback(async(background=false)=>{
    if (background && loading.current) return
    loading.current=true
    const rev=++seq.current
    try {
      const [list,detail]=await Promise.all([call({action:'list'}),id?call({action:'show',topic:id,...filter}):null])
      if (rev!==seq.current) return
      setCache(list); setPage(detail)
      setErr(previous=>previous.startsWith('读取失败')?'':previous)
    } catch (error) {
      if (rev!==seq.current) return
      if (id && error.message==='找不到这个专题') {
        setPeek(null);setModal(null);select('')
      } else setErr('读取失败 · '+error.message)
    }
    finally { if (rev===seq.current) loading.current=false }
  },[id,filter])
  React.useEffect(()=>{void reload();return ()=>{seq.current++}},[reload])
  const running=cache?.topics.some(x=>x.running)
  React.useEffect(()=>{
    const timer=setInterval(()=>{if (!document.hidden) void reload(true)},running?1600:45000)
    const focus=()=>{if (!document.hidden) void reload(true)}
    window.addEventListener('focus',focus)
    document.addEventListener('visibilitychange',focus)
    return ()=>{clearInterval(timer); window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus)}
  },[running,reload])
  const ready=!!cache&&(!id||page?.topic.id===id)
  React.useLayoutEffect(()=>{
    if (!ready) return
    const el=body.current, key=`observatory:scroll-${id}-${filter.tab||''}`
    try {el.scrollTop=Number(sessionStorage.getItem(key))||0} catch {}
    const save=()=>{try {sessionStorage.setItem(key,String(el.scrollTop))} catch {}}
    el.addEventListener('scroll',save)
    return ()=>el.removeEventListener('scroll',save)
  },[ready,id,filter.tab])
  const done=async result=>{
    setModal(null); setErr('')
    if (result?.removed) select('')
    else if (modal?.type==='new') select(result.id)
    else await reload()
  }
  const mutate=async payload=>{
    setBusy(true); setErr('')
    try { const result=await call({topic:id,...payload}); await done(result); return result }
    catch (e) {setErr(e.message)} finally {setBusy(false)}
  }
  const evidence=ref=>setPeek({event:ref.event,source:ref.source,version:ref.version,ref:ref.id,highlight:ref.highlight,topic:id||cache.topics.find(x=>x.peek?.id===ref.id)?.id})
  const props={t,call,select,edit,mutate,evidence,model:cache?.model,busy}
  return <div className="obs"><style>{css}</style><div className="obs-scroll" ref={body}>
    <div className="obs-page">
      {err&&<div role="alert" className="row error box"><span className="grow">{err}</span><button onClick={()=>{setErr('');void reload()}}>刷新状态</button><button onClick={()=>select('')}>{t('全部专题')}</button></div>}
      {busy&&<progress className="obs-busy"/>}
      {!ready?!err&&<progress aria-label={t('读取中')}/>:id?<Panel {...props} filter={filter} setFilter={setFilter} page={page} key={id}/>:<Home {...props} topics={cache.topics}/>}
    </div></div>
    {modal&&<Modal title={t(({new:'新建专题',settings:'调整专题',source:modal.value?'补充资料与授权':'添加信源或资料'})[modal.type])} close={()=>setModal(null)}>
      {modal.type==='source'?<SourceForm topic={page.topic} source={modal.value} call={call} done={done} t={t}/>:<TopicForm topic={modal.type==='settings'?page.topic:null} initial={modal.value} model={cache.model} call={call} done={done} t={t}/>}
    </Modal>}
    {peek&&<Evidence target={peek} close={()=>setPeek(null)} call={call} t={t}/>}
  </div>
}
