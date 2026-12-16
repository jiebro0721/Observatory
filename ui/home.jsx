import { Icon } from './icons.jsx'
import { ExampleCover } from './example.jsx'
import { projectList, briefStatus } from './view-state.js'

const samples=['搜集勾股定理的几种拼图证明','跟进最近的开源模型发布','对比三款适合旅行的相机']
const kinds={cards:'card',path:'scope',timeline:'clock',table:'table',notes:'note'}
const shortTime=(x,full=false)=>new Date(x).toLocaleString(undefined,{month:'short',day:'numeric',...(full?{hour:'2-digit',minute:'2-digit'}:{})})

function Thumbnail({item,t}){
  const visible=item.widgets.slice(0,item.columns===1?1:2)
  return <span className="ob-thumb" aria-hidden="true">{visible.map((type,i)=><span key={i} className={`ob-mini ob-mini-${type}`}>
    <span className="ob-mini-head"><Icon name={kinds[type]} size={12}/><span>{t(item.widgetTitles?.[i]||'')}</span></span>
    {i===0&&item.latest&&type!=='notes'?<span className="ob-mini-title">{item.latest}</span>:<i/>}<i/><i/>
  </span>)}{!item.widgets.length&&<Icon name="grid" size={21}/>}</span>
}

function Tile({t,item,side,choose,visit,chat,active,change,run}){
  const badge=briefStatus(item)
  const snippet=[item.summary,item.goal,item.latest].find(text=>text&&text.trim()!==item.title.trim())
  return <article className={'ob-tile'+(active?' ob-current':'')}>
    <button type="button" className="ob-visit" onClick={active?choose:visit}>
      {!side&&<Thumbnail item={item} t={t}/>}
      <span className="ob-tile-info">
        <span className="ob-flex ob-nogap"><span className="ob-tile-title ob-grow">{item.title}</span>{item.unread>0&&<span className="ob-badge">{item.unread} {t('未读')}</span>}</span>
        <span className="ob-meta">{active&&t('当前工程')+' · '}<code>{item.code}</code> · {shortTime(item.updated)} · {item.count} {t('条资料')}{item.group&&` · ${item.group}`}</span>
        {snippet&&<span className="ob-snippet">{snippet}</span>}
      </span>
    </button>
    {!side&&!item.archived&&<button type="button" title={t(item.pinned?'取消置顶':'置顶')} className={'ob-btn ob-pin'+(item.pinned?' is-on':'')} aria-pressed={item.pinned} onClick={()=>change(item,'pin')}><Icon name="pin" size={14}/></button>}
    <div className="ob-flex ob-tile-foot">{item.archived?<button className="ob-btn ob-quiet" onClick={()=>change(item,'archive')}>{t('恢复工程')}</button>:
      side?<><button className="ob-btn ob-quiet" onClick={visit}><Icon name="eye"/>{t('预览')}</button><button className="ob-btn" onClick={choose}>{t(active?'打开面板':'在本对话使用')}</button></>:
      <><button className="ob-btn ob-quiet ob-meta" title={t('运行与改版记录')} onClick={run}><span className={'ob-dot'+(item.status==='running'||item.scheduled?' ob-live':'')}/>{t(badge)}{item.scheduled && item.scheduledAt?' · '+shortTime(item.scheduledAt,true):''}</button>
        <button className="ob-btn ob-quiet" onClick={chat}><Icon name="chat" size={14}/>{t('继续对话')}</button></>}
    </div>
  </article>
}

export function Home({t,side,binding,projects,library,launch,open,visit,choose,change,save,busy,draft,setDraft,example,homeView,setHomeView}){
  const {query,filter,group}=homeView
  const update=diff=>setHomeView(old=>({...old,...diff}))
  const input=React.useRef(),view=side?'list':library.preferences.view||'grid'
  const template=homeView.template||'blank'
  const missing=!['blank','default'].includes(template)&&!library.templates.some(x=>x.id===template)
  const {groups,shown,empty,activeCount,archiveCount,archiveMatches,pinnedCount,unreadCount,selectedGroup}=projectList(projects,homeView)
  const start=!activeCount&&empty==='start'
  const tabs=[['all','全部',activeCount],['pinned','已置顶',pinnedCount],['unread','未读',unreadCount],...side?[]:[['archived','已归档',archiveCount]]]
  const emptyLabel={search:'没有匹配的工程',archive:'没有已归档的工程',unread:'没有未读资料',pinned:'还没有置顶工程'}
  const pickFilter=id=>update({filter:id,group:'',query:id==='archived'||filter==='archived'?'':query})
  const submit=(e,menu=false)=>{e.preventDefault();if(!busy&&!missing&&draft.trim())launch(draft.trim(),template,menu)}
  return <div className={`ob-page ob-home${start?' ob-first':''}`}>
    <header className="ob-flex ob-top">
      <h1 className="ob-flex ob-grow"><Icon size={21}/>{t(side?'选择工程':'观测站')}</h1>
      <button className="ob-btn ob-quiet" onClick={()=>open('library')}><Icon name="stack"/>{t('个人库')}</button>
      <button className="ob-btn ob-quiet" title={t('数据与备份')} onClick={()=>open('backup')}><Icon name="backup"/></button>
    </header>
    {!side?<section className="ob-start">
      <div className="ob-hero"><h2>{t(start?'你想持续关注什么？':'新建目标工程')}</h2><p>{t('输入名称或目标，回车进入画板。需要 Agent 时，在 /ob 菜单选择任务。')}</p></div>
      <form className="ob-compose" onSubmit={submit}>
        <textarea aria-label={t('工程目标')} disabled={busy} value={draft} rows={2} maxLength={16000} ref={input} placeholder={t('输入工程名称或目标…')}
          onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229)submit(e)}}/>
        {missing&&<span role="status">{t('模板已移除，请重新选择。')}</span>}
        <div className="ob-flex"><select disabled={busy} className="ob-field ob-starter" aria-label={t('面板模板')} value={template} onChange={e=>update({template:e.target.value})}>
          {missing&&<option value={template} disabled>{t('已移除')}</option>}
          <option value="blank">{t('空白画布')}</option><option value="default">{t('默认面板 · 资料卡与时间线')}</option>
          {library.templates.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
          {draft.length>300?<span className="ob-grow ob-meta">{draft.length} / 16000</span>:<span className="ob-grow ob-meta ob-hint">{t('Shift + Enter 换行')}</span>}
          <button type="button" className="ob-btn" disabled={busy||missing||!draft.trim()} onClick={e=>submit(e,true)}><Icon name="spark" size={15}/>{t('创建并打开 /ob 菜单')}</button>
          <button type="submit" className="ob-btn ob-primary" disabled={busy||missing||!draft.trim()}>{t(busy?'处理中…':'创建并编辑')}<Icon name="arrow" size={15}/></button></div>
      </form>
      {start&&!draft&&<div className="ob-flex ob-examples">{samples.map((sample,i)=><button key={sample} className="ob-btn" onClick={()=>{setDraft(t(sample));input.current.focus()}}><Icon name={['book','spark','image'][i]} size={14}/>{t(sample)}</button>)}</div>}
    </section>:<div className="ob-flex ob-switcher">
      <button className="ob-btn" onClick={()=>open('manual')}><Icon name="plus"/>{t('手动创建')}</button>
      <button className="ob-btn ob-quiet" onClick={()=>open('menu')}><Icon name="chat"/>/ob {t('任务菜单')}</button>
    </div>}
    {start?<section className="ob-onboard">
      {!side?<button className="ob-tour" onClick={example}>
        <ExampleCover/><span className="ob-tour-info"><span>{t('示例面板')}</span><strong>{t('月相观察手记')}</strong>
          <span>{t('试试资料卡和时间线怎样联动')}</span></span><span className="ob-tour-go">{t('查看示例')}<Icon name="arrow"/></span>
      </button>:<div className="ob-side-hint"><Icon name="scope" size={24}/><strong>{t('本对话还没有工程')}</strong>
        <p>{t('先选择或创建工程。只有提交任务后才会调用 Agent。')}</p>
        <button className="ob-btn ob-quiet" onClick={example}>{t('查看示例')}<Icon name="arrow"/></button></div>}
      {!!archiveCount&&!side&&<button className="ob-btn ob-quiet ob-archive-link" onClick={()=>pickFilter('archived')}><Icon name="archive" size={14}/>{t('查看已归档工程')} · {archiveCount}</button>}
    </section>:<section className="ob-projects">
      <div className="ob-flex ob-tools">
        {!side&&<h3 className="ob-grow">{t('我的工程')} <span className="ob-meta">{shown.length}</span></h3>}
        <label className="ob-flex ob-search"><Icon name="search" size={15}/><input type="search" placeholder={t('搜索工程或编号')} aria-label={t('搜索工程或编号')} value={query} onChange={e=>update({query:e.target.value})}/></label>
        {!!groups.length&&<select className="ob-field" value={selectedGroup} aria-label={t('分组')} onChange={e=>update({group:e.target.value})}><option value="">{t('所有分组')}</option>{groups.map(x=><option key={x}>{x}</option>)}</select>}
        {!side&&<div className="ob-segments">{['grid','list'].map(v=><button key={v} type="button" className="ob-btn ob-quiet" title={t(v==='grid'?'网格':'列表')} aria-pressed={view===v}
          onClick={()=>save({action:'preferences',view:v}).catch(()=>{})}><Icon name={v} size={15}/></button>)}</div>}
      </div>
      <div className="ob-flex ob-tabs">{tabs.map(([id,label,count])=><button type="button" key={id} className="ob-btn ob-quiet" aria-pressed={filter===id} onClick={()=>pickFilter(id)}>{t(label)}{count>0&&(!side||id==='unread')&&<span className="ob-count">{count}</span>}</button>)}
        {!side&&<button className="ob-btn ob-quiet ob-tour-mini" onClick={example}><Icon name="eye" size={14}/>{t('示例面板')}</button>}</div>
      {shown.length?<div className={'ob-tiles ob-'+view}>{shown.map(item=><Tile key={item.id} {...{item,t,side,change}} active={side&&binding?.id===item.id} visit={()=>visit(item.id,side?'preview':'panel')}
        chat={()=>visit(item.id,'panel','chat')} run={()=>visit(item.id,'panel','history')} choose={()=>binding?.id===item.id?visit(item.id,'panel'):choose(item.id)}/>)}</div>:
        <div className="ob-zero"><Icon name={{search:'search',pinned:'pin',archive:'archive',unread:'check'}[empty]} size={23}/><div><strong>{t(emptyLabel[empty])}</strong>
          {empty==='search'&&<p>{t('试试其他关键词或筛选条件。')}</p>}</div>
          {!side&&archiveMatches>0&&<button className="ob-btn" onClick={()=>update({group:'',filter:'archived'})}>{t('查看匹配的归档工程')} · {archiveMatches}</button>}
          <button className="ob-btn" onClick={()=>update({group:'',query:'',filter:'all'})}>{t(empty==='search'?'清除筛选':'查看全部')}</button></div>}
    </section>}
  </div>
}
