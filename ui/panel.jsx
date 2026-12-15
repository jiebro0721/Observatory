import { Glyph, Cite, Original, scopeName, stamp, stateName, Modal } from './shared.jsx'
import { ModelPicker } from './editors.jsx'

const tabs={home:'总览',records:'资料',ask:'追问',sources:'信源与任务',settings:'布局与笔记'}
const section={summary:'当前答案',changes:'最近变化',alerts:'关键词提醒',records:'阅读清单',notes:'我的笔记'}
const interval=n=>!n?'仅手动':n%1440===0?`每 ${n/1440} 天`:n%60===0?`每 ${n/60} 小时`:`每 ${n} 分钟`

function Entry({item,ctx,compact=false}) {
  const {ref:r,before}=item,{mutate,evidence,t,choose,selected}=ctx
  const mark=patch=>mutate({action:'mark',event:item.id,through:ctx.page.stats.through,...patch})
  return <article className="entry">
    <div className="row small muted">{item.unread&&<span className="dot" title={t('未读')}/>}{r.private&&<span className="pill">本机</span>}
      <span>{r.sourceTitle}</span>· {scopeName(r.scope)} · {r.reason} {r.clue&&<span className="warn">{t('待核线索')}</span>}
      <span className="grow"/><time title={`发现 ${stamp(item.first)}`}>{r.published?`发布 ${stamp(r.published)}`:r.updated?`更新 ${stamp(r.updated)}`:`采集 ${stamp(r.captured)}`}</time></div>
    <h3>{r.title}</h3>
    {r.invalid&&<p className="warn">{r.invalid}</p>}
    {before&&<div className="previous"><p className="clamp">之前 · {before.quote.text||before.title}</p><Cite value={before} t={t} open={evidence}/></div>}
    {r.quote.text&&<p className={compact?'clamp':''}>{before?'现在 · ':''}{r.quote.text}</p>}
    <div className="row"><Cite value={r} t={t} count={item.count} open={evidence}/>
      {item.copies>0&&<span className="muted small">{item.origins} 份直接原件 · {item.copies} 份转载</span>}<span className="grow"/>
      {!compact&&<><button className="quiet" aria-pressed={selected.includes(item.id)} onClick={()=>choose(item.id)}>{selected.includes(item.id)?'已选':'选入追问'}</button>
      <button className="quiet" aria-label="星标" aria-pressed={item.star} onClick={()=>mark({star:!item.star})}>{item.star?'★':'☆'}</button></>}
      <button className="quiet" aria-pressed={item.later} onClick={()=>mark({later:!item.later})}>{t(item.later?'取消稍后看':'稍后看')}</button>
      <button className="quiet" onClick={()=>mark({read:item.unread})}>{t(item.unread?'标为已读':'标为未读')}</button>
    </div>
    {!compact&&item.passages?.length>1&&<details><summary>展开章节 · {item.passages.length} 段</summary><Passages refs={item.passages} ctx={ctx}/></details>}
  </article>
}

function Passages({refs,ctx}) {
  return refs.map(r=><div key={r.id} className="passage">
    <div className="muted small">{r.quote.section||r.title} · {scopeName(r.scope)}</div>
    {r.invalid&&<span className="warn">{r.invalid}</span>}<p>{r.quote.text}</p><Cite value={r} open={ctx.evidence} t={ctx.t}/>
  </div>)
}

function Answer({answer,ctx}) {
  return <div className="stack"><div className="muted small">{answer.provider} / {answer.model} {answer.effort} · 依据 {answer.count} 段公开摘录整理 {stamp(answer.created)}</div>
    {answer.lines.map((line,i)=><div key={i} className={line.stale?'previous':''}>
      {line.stale&&<div className="warn">引用已变化，此条仅供回看</div>}
      <p>{line.text}</p><div className="row">{line.refs.map(ref=><Cite key={ref.id} value={ref} open={ctx.evidence} t={ctx.t}/>)}</div>
    </div>)}
    {answer.unknown&&<p className="box">待查 · {answer.unknown}</p>}
  </div>
}

function Summary({ctx}) {
  const {page,t,call,mutate,busy,model}=ctx, {topic,latest,summary}=page
  const [older,setOlder]=React.useState(), [error,fail]=React.useState('')
  const shown=older||summary
  const go=async offset=>{
    try { setOlder(offset?await call({action:'summary',topic:topic.id,offset}):null) } catch(e){fail(e.message)}
  }
  const study=topic.mode==='study'
  return <section className="summary stack">
    <div className="row"><h2 className="grow">{older?`历史答案 · ${stamp(older.created)}`:t(study?'学习路径':'当前答案')}</h2>
      {older&&<button onClick={()=>go(0)}>返回最新</button>}
      {shown?.more&&<button onClick={()=>go(shown.offset+1)}>上一版</button>}{older&&<button onClick={()=>go(shown.offset-1)}>下一版</button>}
      <button disabled={busy||topic.running||topic.archived||!model.available} title={`发送专题问题、指令与公开正文到 ${model.provider} / ${model.model}，可能计费`} onClick={()=>mutate({action:'analyze'})}>{t('智能整理')}</button>
    </div>
    {!page.runs[0]?.analyzing&&(error||topic.analysisError)&&<div className="warn">整理未完成 · {error||topic.analysisError}。可重试，已有摘录仍可查看。</div>}
    {topic.pending>0&&shown&&<div className="warn">有待整理的新证据，以下保留上次结果。</div>}
    {shown?<Answer answer={shown} ctx={ctx}/>:!latest.length?<p className="muted">{topic.running?'正在核对材料…':'还没有可以支持判断的正文。可从信源与任务补充原件，或在资料中查看待核线索。'}</p>:
      <><div className="muted small">{study?'按原文章节阅读，展开资料可看其余段落。':'以下是原件摘录，尚未作综合判断。'}</div>
        {study?<Passages refs={studyPath(latest)} ctx={ctx}/>:latest.slice(0,2).map(({ref:r})=><div key={r.id}>
          <b>{r.title}</b><p>{r.quote.text}</p><Cite value={r} open={ctx.evidence} t={t}/></div>)}
      </>}
  </section>
}
function studyPath(records) {
  const refs=records.flatMap(r=>r.passages||[r.ref]), chosen=new Set()
  for (const re of [/条件|定义|定理|definition|theorem/i,/证明|证明一|proof|demonstration/i,/例题|例子|例如|example|举例/i]) {
    const hit=refs.find(r=>!chosen.has(r)&&re.test(r.quote.section||''))||refs.find(r=>!chosen.has(r)&&re.test(r.quote.text))
    if (hit) chosen.add(hit)
  }
  return [...new Set([...chosen,...refs])].slice(0,4)
}

function Overview({ctx}) {
  const {page,t,go}=ctx,{topic}=page
  if (topic.running&&!page.stats.total) return <div className="placeholder">首次检查中。原件读取完成后，会在这里显示摘录与出处。</div>
  if (topic.blocks.every(k=>topic.hidden.includes(k))) return <button onClick={()=>go('settings')}>所有区块已隐藏，调整布局</button>
  return topic.blocks.filter(k=>!topic.hidden.includes(k)).map(k=>{
    if (k==='summary') return <Summary key={k} ctx={ctx}/>
    if (k==='notes') return topic.note?<section key={k}><h2>{t(section[k])}</h2><p className="box">{topic.note}</p></section>:null
    const entries=k==='changes'?page.changes:k==='alerts'?page.alerts:page.records
    if (k==='alerts'&&!entries.length) return null
    if (k==='records' && entries.length&&entries.slice(0,3).every(r=>page.changes.some(c=>c.id===r.id))) return null
    if (!entries.length&&!page.stats.total) return null
    return <section key={k}><div className="row"><h2 className="grow">{t(section[k])} {k==='changes'?page.stats.unread:k==='alerts'?page.stats.alerts:page.stats.total}</h2>
      <button className="quiet" onClick={()=>go('records',{filter:k==='changes'?'unread':k==='alerts'?'alerts':''})}>{t('查看全部')} <Glyph name="arrow"/></button></div>
      {k==='alerts'&&<p className="muted small">命中关键词，需核实是否符合条件。</p>}
      {entries.length?entries.slice(0,3).map(r=><Entry key={r.id} item={r} ctx={ctx} compact/>):<p className="muted">{k==='changes'?'没有未读资料。':'还没有资料。'}</p>}
    </section>
  })
}

function Records({ctx}) {
  const {page,filter:f,setFilter,t,busy,mutate,selected,go,evidence}=ctx
  const [q,setQ]=React.useState(f.query||'')
  const set=change=>setFilter({...f,offset:0,...change})
  return <section className="stack"><form className="row options" onSubmit={e=>{e.preventDefault();set({query:q})}}>
    <input aria-label="检索资料" type="search" className="grow" placeholder="查找标题、原句或作者" value={q} onChange={e=>setQ(e.target.value)}/>
    <select aria-label="状态" value={f.filter||''} onChange={e=>set({filter:e.target.value})}>{Object.entries({'':'全部',unread:'未读',later:'稍后看',star:'星标',alerts:'关键词提醒',leads:'待核线索',confirmed:'有正文'}).map(([k,s])=><option key={k} value={k}>{t(s)}</option>)}</select>
    <select aria-label="来源" value={f.source||''} onChange={e=>set({source:e.target.value})}><option value="">全部信源</option>{page.sources.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select>
    <select aria-label="媒介" value={f.medium||''} onChange={e=>set({medium:e.target.value})}><option value="">全部媒介</option>{Object.entries({web:'网页',post:'帖子',release:'发布',video:'音视频',pdf:'PDF'}).map(([k,s])=><option key={k} value={k}>{s}</option>)}</select>
    <input type="date" aria-label="发现日期起" value={f.date||''} onChange={e=>set({date:e.target.value,from:e.target.value?new Date(e.target.value+'T00:00').getTime():undefined})}/>
    <button>{t('筛选')}</button><button className="quiet" type="button" onClick={()=>{setQ('');go('records')}}>{t('清除筛选')}</button>
  </form><div className="row small muted"><span className="grow">共 {page.total} 条 · 按发现与修订时间</span>
    {['时间线','对照表','分布'].map(view=><button key={view} aria-pressed={(f.view||'时间线')===view} onClick={()=>set({view})}>{t(view)}</button>)}
    {!!selected.length&&<button className="primary" onClick={()=>go('ask')}>{t('追问')} ({selected.length})</button>}
  </div>
  {!page.records.length&&<div className="placeholder">没有符合条件的资料</div>}
  {f.view==='对照表'?<div className="scroll-table"><table><thead><tr><th>来源 / 阅读范围</th><th>原件摘录</th><th>发现时间</th></tr></thead><tbody>
    {page.records.map(r=><tr key={r.id}><td>{r.ref.title}<br/>{scopeName(r.ref.scope)}<br/><Original value={r.ref}/></td><td>{r.ref.invalid||r.ref.quote.text||'待读'}<Cite value={r.ref} count={r.count} open={evidence} t={t}/></td><td>{stamp(r.first)}</td></tr>)}
  </tbody></table></div>:f.view==='分布'?<Chart entries={page.records} ctx={ctx}/>:<div>{page.records.map(r=><Entry key={r.id} item={r} ctx={ctx}/>)}</div>}
  <div className="row">{page.offset>0&&<button onClick={()=>set({offset:Math.max(0,page.offset-24)})}>{t('上页')}</button>}
    {page.more&&<button onClick={()=>set({offset:page.offset+24})}>{t('下页')}</button>}
    <span className="grow"/><button disabled={busy||!page.stats.unread} onClick={()=>mutate({action:'mark',read:true,all:true,through:page.stats.through})}>整个专题标为已读</button></div>
  </section>
}

function Chart({entries,ctx}) {
  const groups=Object.groupBy(entries,x=>stamp(x.first).slice(0,10))
  return <div className="stack"><div className="small muted">本页按本地首次发现日期分组。每块代表一条合并后的资料，点击直接打开原件。</div>
    {Object.entries(groups).map(([date,list])=><div className="row" key={date}><time>{date}</time><b>{list.length}</b><div className="row bars">{list.map(r=><a key={r.id} href={r.ref.href} rel="noreferrer" target="_blank" title={r.ref.title} aria-label={r.ref.title}/>)}</div>
      <details><summary>核对输入</summary>{list.map(r=><div key={r.id}>{r.ref.title}<Cite value={r.ref} open={ctx.evidence} t={ctx.t}/></div>)}</details></div>)}
  </div>
}

function Ask({ctx}) {
  const {selected,choose,page,call,go,t,model}=ctx
  const [question,setQ]=React.useState(''), [result,setResult]=React.useState(null),[error,fail]=React.useState(''),[busy,setBusy]=React.useState(false)
  const ask=async ai=>{
    setBusy(true);fail('');setResult(null)
    try {setResult(await call({action:'ask',question,events:selected,topic:page.topic.id,ai}))}
    catch(e){fail(e.message)} finally {setBusy(false)}
  }
  return <section className="stack"><h2>根据已有材料追问</h2>
    <div className="row small">{selected.length?selected.map(id=><button key={id} onClick={()=>choose(id)}>资料 #{id} ×</button>):'当前专题的有效证据'}
      <button className="quiet" onClick={()=>go('records')}>选择资料</button></div>
    <textarea value={question} rows={3} placeholder="这些材料能说明什么？还缺哪个条件？" onChange={e=>setQ(e.target.value)}/>
    <div className="row"><button disabled={busy||!question.trim()} onClick={()=>ask(false)}>{t('证据检索')}</button><button className="primary" onClick={()=>ask(true)} disabled={!model.available||busy||!question.trim()}>{t('用模型回答')}</button></div>
    <small className="muted">本机检索匹配原文。模型回答会将问题、专题指令和选出的公开摘录发给 {model.provider} / {model.model||'未配置模型'}，可能计费。授权资料与手动导入内容留在本机。</small>
    {error&&<div role="alert" className="error">{error}</div>}{busy&&<progress/>}
    {result&&(result.local?result.refs.length?<><div className="muted small">相关摘录 · {result.refs.length} 段，未调用模型</div><Passages refs={result.refs} ctx={ctx}/></>:<p>没有可用的正文摘录。</p>:<Answer answer={result} ctx={ctx}/>)}
  </section>
}

function Sources({ctx}) {
  const {page,mutate,edit,t,model,busy}=ctx, {topic,runs,sources}=page
  return <section className="stack"><div className="row"><h2 className="grow">{t('信源')} · {sources.length}</h2><button className="primary" disabled={topic.running} onClick={()=>edit('source')}><Glyph name="add"/>{t('添加信源或资料')}</button></div>
    <div className="box small stack"><span>每轮 {topic.discoverOnRun?'模型规划检索词、搜索并读取候选、检查指定信源':'只检查指定信源'} · {topic.auto?'根据新证据整理':'本机比对'}</span>
    <span>下次使用{topic.route?'专题模型':' DSH 默认模型'} · {model.provider} / {model.model||'未配置'} {model.effort} · 检索{model.search?'可用':'未就绪'}。专题使用独立指令，不读取聊天临时配置、会话预设或工作区文件。</span></div>
    {sources.map(s=>{
      const change=p=>mutate({action:'source',source:s.id,...p})
      const check=['web','feed','github'].includes(s.kind)
      return <div key={s.id} className="source stack">
        <div className="row"><a href={s.url} target="_blank" rel="noreferrer" className="grow">{s.title} <Glyph name="link" size={13}/></a>
          <span className={s.info?'warn':'muted'}>{s.disabled?'已停用':s.discovered?'搜索发现':s.authorized?'仓库授权':s.kind}</span></div>
        <div className="small muted">{s.capabilities.join(' · ')}{s.discovered?' · 再次命中才检查':''}<br/>
          {s.success?`上次读取 ${stamp(s.success)} ${s.count!=null?` · ${s.count} 条`:''}`:check?'尚未成功读取':'手动提供原件'}
          {s.since&&` · 已检查至 ${stamp(s.since)}`}{s.retry&&!s.disabled&&!topic.paused&&` · 重试 ${stamp(s.retry)}`}</div>
        {s.info&&<div className="warn small">{s.info}{s.status!=='ok'&&` · 待查起点 ${stamp(s.since??s.startAt)}`}</div>}
        <div className="row small">
          {check&&<><button disabled={topic.running||busy||s.disabled||topic.archived} onClick={()=>mutate({action:'refresh',source:s.id})}>单独检查</button>
            <select disabled={topic.running} aria-label="优先级" value={s.priority} onChange={e=>change({priority:+e.target.value})}><option value="2">优先</option><option value="1">常规</option><option value="0">参考</option></select>
            {s.discovered&&<button onClick={()=>change({discovered:false})}>固定跟进</button>}
            <button disabled={topic.running} onClick={()=>change({disabled:!s.disabled})}>{s.disabled?'启用':'停用'}</button></>}
          <button onClick={()=>edit('source',s)}>{s.kind==='github'?s.authorized?'管理授权':'连接账号':'补充资料'}</button>
        </div>
      </div>
    })}
    <h2>运行记录</h2>
    {runs.map(r=><details key={r.id}><summary>{stamp(r.started)} · {t(stateName(r.status))} · {r.trigger==='analysis'?'已有摘录':`${r.rows.length}/${r.total}`} {r.model&&`· ${r.model}`}</summary>
      <div className="stack box small"><span>{({initial:'首次整理',manual:'立即运行',retry:'失败重试',scheduled:'到期检查',single:'指定来源',analysis:'单独整理'})[r.trigger]} · {r.ended?`完成于 ${stamp(r.ended)}`:'尚未结束'}</span>
        {r.search&&<span>{r.search.provider} / {r.search.model} {r.search.effort} · 检索「{r.search.query}」返回 {r.search.count} 个候选，本次纳入 {r.search.found.length} 个</span>}
        {r.model&&<span>整理 · {r.provider} / {r.model} {r.effort}</span>}
        {r.searchError&&<span className="warn">搜索 · {r.searchError}</span>}
        {r.rows.map(a=><div key={a.id}>{a.title} · {a.failed?'失败':`新增 ${a.added}，修订 ${a.revised}，补充 ${a.related}，排除 ${a.ignored}，提醒 ${a.alerts}`} {a.info}</div>)}
        {r.analysisError&&<span className="warn">整理 · {r.analysisError}</span>}
      </div></details>)}
  </section>
}

function Settings({ctx}) {
  const {page,mutate,t,edit}=ctx, {topic:top}=page
  const [note,setNote]=React.useState(top.note), [confirm,setConfirm]=React.useState(false), [name,setName]=React.useState('')
  React.useEffect(()=>setNote(top.note),[top.note])
  const update=patch=>mutate({action:'update',...patch})
  const move=(i,j)=>{const blocks=[...top.blocks];blocks.splice(j,0,blocks.splice(i,1)[0]);return update({blocks})}
  return <section className="stack"><div className="row"><h2 className="grow">{t('布局与笔记')}</h2><button onClick={()=>edit('settings')}>{t('调整专题')}</button><button disabled={!page.canUndo||top.running} onClick={()=>mutate({action:'undo'})}>{t('撤销')}</button></div>
    <div className="box stack">{top.blocks.map((k,i)=><div key={k} className="row"><label className="grow row"><input type="checkbox" checked={!top.hidden.includes(k)} onChange={e=>update({hidden:e.target.checked?top.hidden.filter(x=>x!==k):[...top.hidden,k]})}/>{t(section[k])}</label>
      <button aria-label="上移" disabled={!i} onClick={()=>move(i,i-1)}>↑</button><button aria-label="下移" disabled={i===top.blocks.length-1} onClick={()=>move(i,i+1)}>↓</button></div>)}</div>
    <label>{t('我的笔记')}<textarea value={note} rows={5} onChange={e=>setNote(e.target.value)}/></label>
    <div className="row"><button className="primary" disabled={note===top.note} onClick={()=>update({note})}>{t('保存')}</button><span className="muted small">仅保存在本机，不随刷新改写。</span></div>
    <div className="row"><button onClick={()=>update({archived:!top.archived})}>{t(top.archived?'恢复':'归档')}</button>
    {top.archived&&<button className="error" onClick={()=>setConfirm(true)}>永久删除专题</button>}</div>
    {confirm&&<Modal title="永久删除专题" close={()=>setConfirm(false)}><div className="stack"><label>包括本机摘录、历史、笔记和授权记录。输入「{top.title}」确认。<input value={name} onChange={e=>setName(e.target.value)}/></label>
      <button disabled={name!==top.title} className="error" onClick={()=>mutate({action:'remove',confirm:name})}>确认永久删除</button></div></Modal>}
  </section>
}

function ModelDialog({ctx,close,model}) {
  const [route,set]=React.useState(ctx.page.topic.route??null)
  const [busy,wait]=React.useState(false),[error,fail]=React.useState('')
  return <Modal title="选择专题模型" close={close}><form className="stack" onSubmit={async e=>{
    e.preventDefault();wait(true);fail('')
    try {const result=await ctx.mutate({action:'update',route});if(result) close();else fail('未保存，请核对模型和当前运行状态。')}
    finally {wait(false)}
  }}><ModelPicker model={model} route={route} onChange={set} call={ctx.call} t={ctx.t}/>
    {error&&<div className="error">{error}</div>}<div className="row"><span className="muted small grow">保存不会立即运行或计费。</span><button type="submit" className="primary" disabled={busy}>保存选择</button></div></form></Modal>
}

export function Panel(props) {
  const {page,t,select,filter,setFilter,mutate,edit,busy}=props, {topic,stats}=page, run=page.runs[0]
  const [selected,setSelected]=React.useState([])
  const choose=id=>setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id].slice(-40))
  const go=(tab,extra={})=>setFilter({tab,...extra})
  const tab=filter.tab||'home'
  const [picking,pick]=React.useState(false)
  const model=topic.route?{...topic.route,available:true,search:props.model.search}:props.model
  const ctx={...props,selected,choose,go,model}
  const Component=({home:Overview,records:Records,ask:Ask,sources:Sources,settings:Settings})[tab]||Overview
  const gaps=page.sources.filter(s=>!s.disabled&&!['waiting','link','import','ok'].includes(s.status)).length
  return <div className="stack"><div className="row">
    <button className="quiet" onClick={()=>select('')}><Glyph name="back"/>{t('全部专题')}</button><span className="grow"/>
    {!!stats.unread&&<button className="quiet" onClick={()=>mutate({action:'mark',all:true,read:true,through:stats.through})}>{t('全部已读')}</button>}
    <button onClick={()=>edit('settings')}><Glyph name="edit"/>{t('调整专题')}</button>
    <button onClick={()=>mutate({action:'update',...(topic.archived?{archived:false}:{paused:!topic.paused})})}>{t(topic.paused||topic.archived?'恢复':'暂停')}</button>
    <button className="primary" disabled={topic.running||topic.archived||busy} onClick={()=>mutate({action:'refresh'})}><Glyph name="play"/>{t('立即运行')}</button></div>
    <div><h1>{topic.title}</h1>{topic.title!==topic.goal&&<p className="muted">{topic.goal}</p>}</div>
    <div className="row small"><button disabled={topic.running} title="选择专题模型" onClick={()=>pick(true)}>{topic.route?'专题模型':'跟随 DSH 默认'} · {model.provider} / {model.model||'未配置'} {model.effort} <Glyph name="edit" size={12}/></button>
      <span className="muted">{topic.discoverOnRun?'联网查找 · 自动整理':topic.auto?'指定信源 · 自动整理':'指定信源 · 本机比对'}</span></div>
    {picking&&<ModelDialog ctx={ctx} close={()=>pick(false)} model={props.model}/>}
    <div className="row small muted"><span>{topic.archived?'已归档':topic.paused?'已暂停':interval(topic.interval)}</span>
      {topic.due&&!topic.paused&&<span>· {topic.resident?'下次计划':'下次到期'} {stamp(topic.due)} {topic.resident?'':'打开或重连时检查'}</span>}
      <span className="grow"/><button className="quiet" onClick={()=>go('sources')}>{t(stateName(run?.status))} {stamp(run?.ended)}</button></div>
    {topic.running&&<div role="status" className="row small"><progress className="grow" value={run?.analyzing||run?.searching?undefined:run?.rows.length} max={run?.total||1}/>
      {run?.searching?'正在规划检索与查找资料':run?.analyzing?'正在核对证据并整理':`检查信源 ${run?.rows.length||0} / ${run?.total||0}`}<button onClick={()=>mutate({action:'stop'})}>停止本轮</button></div>}
    {(gaps>0||run?.searchError||run?.status==='interrupted')&&<div className="row box warn small"><span className="grow">{gaps?`${gaps} 个信源有待补查。`:''}{run?.searchError||''}{run?.status==='interrupted'?'上次检查中断。':''}</span><button onClick={()=>go('sources')}>查看原因</button></div>}
    <nav className="tabs row">{Object.entries(tabs).map(([k,label])=><button key={k} aria-pressed={tab===k} onClick={()=>go(k)}>{t(label)}{k==='records'?` ${stats.total}`:k==='ask'&&selected.length?` (${selected.length})`:''}</button>)}</nav>
    <Component ctx={ctx}/>
  </div>
}
