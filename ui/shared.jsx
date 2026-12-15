export const catalog={
  '观测站':'Observatory','全部专题':'All topics','长期跟进一个问题，随时回到原件。':'Follow a question over time and return to its sources.',
  '新建专题':'New topic','你想持续关注什么？':'What would you like to follow?',
  '说出目标，或贴一个网址。先确认信源和频率，再开始第一次检查。':'Describe a goal or paste a link. Review the sources and schedule before the first check.',
  '创建第一个专题':'Create your first topic','也可以从这些问题开始':'Try a question','搜索专题':'Search topics','未读':'Unread','已归档':'Archived','需留意':'Needs attention',
  '全部分组':'All groups','稍后看':'Read later','待核线索':'Leads','条未读':'unread','个专题':'topics','暂停':'Pause','恢复':'Resume','立即运行':'Run now',
  '已暂停':'Paused','正在检查':'Checking','置顶':'Pin','取消置顶':'Unpin','这里暂时没有专题':'No topics here','清除筛选':'Reset filters',
  '读取中':'Loading','重试':'Retry','证据':'Evidence','复制链接':'Copy link','复制摘录':'Copy excerpt','已复制':'Copied','当前':'Current','历史':'History','已整理':'Analyzed',
  '添加信源或资料':'Add a source or material','补充资料与授权':'Add material or manage access','调整专题':'Edit topic','有更新':'Updated','无变化':'Unchanged',
  '检查不完整':'Partial check','检查失败':'Check failed','上次中断':'Interrupted','手动资料':'Manual sources','等待检查':'Awaiting check','暂无可读正文':'No readable text',
  '总览':'Overview','资料':'Records','追问':'Ask','信源与任务':'Sources and runs','布局与笔记':'Layout and notes','标为已读':'Mark as read','全部已读':'Mark all read',
  '全部':'All','星标':'Starred','上页':'Previous','下页':'Next','查看全部':'View all','最近变化':'Recent changes','当前答案':'Current answer','学习路径':'Study guide',
  '信源':'Sources','记录':'Records','我的笔记':'My notes','保存':'Save','撤销':'Undo','取消':'Cancel','关闭':'Close','归档':'Archive','阅读原件':'Read original',
  '关键词提醒':'Keyword alerts','证据检索':'Search excerpts','用模型回答':'Ask model','智能整理':'Analyze','阅读清单':'Reading list','其他出处':'Other sources',
  '来源':'Source','时间线':'Timeline','对照表':'Table','分布':'Distribution','筛选':'Filter','采集':'Captured','发布':'Published','版本':'Version','补充资料':'Add material',
}

export function useMemory(key,fallback) {
  const slot='observatory:'+key
  const load=()=>{try {return JSON.parse(sessionStorage.getItem(slot))??fallback} catch {return fallback}}
  const [value,setValue]=React.useState(()=>({slot,data:load()}))
  let data=value.data
  if (value.slot!==slot) { data=load();setValue({slot,data}) }
  return [data,next=>{
    const updated=typeof next==='function'?next(data):next
    try {sessionStorage.setItem(slot,JSON.stringify(updated))} catch {}
    setValue({slot,data:updated})
  }]
}

const paths={
  scope:'M4 12l-1 0 1 3 3-1M6 10l12-6 3 7-13 4zM17 4l3.5 8M12 14l-5 7m5-7 5 7',
  arrow:'M5 12h14m-6-6 6 6-6 6',back:'M19 12H5m6-6-6 6 6 6',link:'M14 4h6v6m0-6L10 14m9-1v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5',
  add:'M5 12h14M12 5v14',close:'M5 5l14 14M5 19 19 5',check:'M5 12l4 4L20 5',
  release:'M3 4h8L21 14l-7 7L3 11zM8 8h.1',book:'M12 6Q7 3 3 5v14q4-2 9 1 5-3 9-1V5q-4-2-9 1v14',rss:'M5 19h.1M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16',
  play:'M7 4v16l13-8z',edit:'M4 16 16 4l4 4L8 20H4zm10-10 4 4',evidence:'M4 6h16M4 12h16M4 18h10',
}
export function Glyph({name,size=16}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
export const stamp=value=>value?new Date(value).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):''
export const stateName=k=>({updated:'有更新',analyzed:'已整理',unchanged:'无变化',partial:'检查不完整',failed:'检查失败',running:'正在检查',manual:'手动资料',interrupted:'上次中断',noMaterial:'暂无可读正文'})[k]||'等待检查'
export const scopeName=k=>({link:'仅链接',summary:'仅摘要',title:'仅标题',subtitle:'导入字幕',frame:'用户画面核对',manual:'手动摘录',transcript:'文字稿',excerpt:'正文摘录'})[k]||k

export function Modal({children,title,close,side}) {
  const ref=React.useRef()
  React.useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className={side?'drawer':''} aria-label={title} onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if (e.target===ref.current) close()}}>
    <div className="dialog-inner"><div className="row dialog-head"><h2 className="grow">{title}</h2><button className="quiet" aria-label="关闭" onClick={close}><Glyph name="close"/></button></div>
      <div className="dialog-body">{children}</div></div>
  </dialog>
}
export function Original({value:r}) {
  return <a className="ref" href={r.href} title={r.hint||r.href} target="_blank" rel="noreferrer noopener">{r.label}<Glyph name="link" size={13}/></a>
}
export function Cite({value,open,t,count}) {
  if (!value) return null
  return <span className="row citations"><Original value={value}/><button className="quiet" onClick={()=>open(value)}><Glyph name="evidence" size={14}/>{t('证据')}{count>1?` ${count}`:''}</button></span>
}
function Copy({label,text,t}) {
  const [done,set]=React.useState('')
  return <button className="quiet" onClick={async()=>{try{await navigator.clipboard.writeText(text);set(t('已复制'))}catch{set('请选中文字复制')}}}>{done||t(label)}</button>
}

function Highlight({text,range}) {
  if (!range) return text
  const [start,end]=range, value=text.trim()
  return <>{value.slice(0,start)}<mark>{value.slice(start,end)}</mark>{value.slice(end)}</>
}

export function Evidence({target,call,close,t}) {
  const [versions,set]=React.useState([]), [more,setMore]=React.useState(false), [err,fail]=React.useState('')
  const [next,setNext]=React.useState(0)
  const [busy,setBusy]=React.useState(false)
  async function load(offset=0) {
    setBusy(true); fail('')
    try {
      const result=await call({action:'evidence',topic:target.topic,event:target.event,version:target.version,offset})
      if (!offset && !result.versions.some(v=>v.refs.some(r=>r.id===target.ref))) throw new Error('此版本没有找到所引片段')
      set(prev=>offset?[...prev,...result.versions.filter(v=>!prev.some(row=>row.id===v.id))]:result.versions)
      setNext(result.nextOffset);setMore(result.more)
    } catch(e){fail(e.message)} finally {setBusy(false)}
  }
  React.useEffect(()=>{void load()},[target])
  return <Modal title={t('证据')} close={close} side><div className="stack">
    {err&&<div className="error">{err}</div>}
    {[...versions].sort((a,b)=>Number(b.id===target.version)-Number(a.id===target.version)).map(v=>{
      const r=v.refs[0]
      return <section className="stack version" key={v.id}>
        <div className="row small muted"><span className={v.current?'pill':''}>{t(v.current?'当前':'历史')} · #{v.id}</span>{r.reason} · {scopeName(r.scope)}{r.private?' · 本机保留':''}</div>
        <div><h3>{r.title}</h3><div className="muted small">{r.author||new URL(r.url).hostname} · {r.sourceTitle}</div></div>
        {r.invalid&&<p className="warn">{r.invalid}</p>}
        <div className="muted small">{r.published?`发布 ${stamp(r.published)} · `:r.updated?`原件更新 ${stamp(r.updated)} · `:''}{t('采集')} {stamp(r.captured)}<br/>{v.method} · <a href={v.sourceUrl} rel="noreferrer" target="_blank">{new URL(v.sourceUrl).hostname}</a></div>
        {r.origin&&<span>此材料标注了<a href={r.origin} rel="noreferrer" target="_blank">转载来源</a>，不计独立依据。</span>}
        {[...v.refs].sort((a,b)=>Number(b.id===target.ref)-Number(a.id===target.ref)).map(q=><div className={'stack passage'+(q.id===target.ref?' chosen':'')} key={q.id}>
          {q.quote.section&&<b>{q.quote.section}</b>}
          {q.quote.start!=null&&<div className="small muted">{q.quote.part?`P${q.quote.part} · `:''}{q.quote.start}s {q.quote.end!=null?`– ${q.quote.end}s`:''}</div>}
          {q.quote.text&&<blockquote><span className="muted">{q.quote.prefix} </span><Highlight text={q.quote.text} range={q.id===target.ref&&target.highlight}/><span className="muted"> {q.quote.suffix}</span></blockquote>}
          <div className="row small"><Original value={q}/><Copy label="复制链接" text={q.href} t={t}/>{q.quote.text&&<Copy label="复制摘录" text={q.quote.text} t={t}/>}</div>
          {q.hint&&<small className="muted">{q.hint}</small>}
        </div>)}
      </section>
    })}
    {busy&&<progress/>}{more&&<button disabled={busy} onClick={()=>load(next)}>更早版本</button>}
  </div></Modal>
}
