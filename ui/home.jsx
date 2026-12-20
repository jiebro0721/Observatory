import { Icon } from './icons.jsx'
import { ExampleCover } from './example.jsx'
import { projectList, briefStatus } from './view-state.js'

const samples=['搜集勾股定理的几种拼图证明','跟进最近的开源模型发布','对比三款适合旅行的相机']
const kinds={cards:['card','资料卡'],path:['scope','路径图'],timeline:['clock','时间线'],table:['table','对照表'],notes:['note','笔记'],overview:['chart','资料概览']}
function shortTime(x,full=false){
  const date=new Date(x)
  return date.toLocaleString(undefined,{month:'short',day:'numeric',year:date.getFullYear()!==new Date().getFullYear()?'numeric':undefined,
    ...(full?{hour:'2-digit',minute:'2-digit'}:{})})
}

// Home only receives the catalog preview, not widget contents or geometry.
// Keep the newest record separate from the board's actual widget names.
export function projectPreview(item,t){
  const clean=value=>value?.trim().replace(/\s+/g,' ')||''
  const title=clean(item.title)
  const record=clean(item.latest),source=clean(item.channel)
  const latest=record===title?'':record
  const channel=latest&&source!==latest&&source!==title?source:''
  const [first,...rest]=(item.goal||'').split(/\r?\n/)
  // Workbench.create derives the name from at most 42 code points of line one.
  const truncated=first.startsWith(item.title)&&Array.from(item.title).length===42
  const goal=clean(first)===title?rest.join(' '):truncated?'…'+item.goal.slice(item.title.length):item.goal
  const snippet=[item.interrupted?t(item.summary):item.summary,goal].map(clean).find(text=>text&&text!==title&&text!==latest)
  const widgets=(item.widgets||[]).slice(0,3).map((type,i)=>{
    const [icon,label]=Object.hasOwn(kinds,type)?kinds[type]:['grid','组件']
    const name=item.widgetTitles?.[i]
    return {icon,title:name&&name!==label?name:t(label)}
  }).filter((w,i,all)=>all.findIndex(other=>other.icon===w.icon&&other.title===w.title)===i).slice(0,2)
  return {latest,channel,snippet,widgets}
}

function Thumbnail({item,t,grid}){
  const {latest,channel,snippet,widgets}=projectPreview(item,t)
  const showWidgets=widgets.length>0&&(grid||!latest&&!snippet)
  return <>
    {(latest||showWidgets||!snippet)&&<span className="ob-thumb">
      {latest&&<span className="ob-latest" title={latest}><span>{t('最近资料')}{channel&&` · ${channel}`}</span><span>{latest}</span></span>}
      {showWidgets&&<span className="ob-minis">{widgets.map(({icon,title},i)=><span key={i} className="ob-mini" title={title}>
        <Icon name={icon} size={14}/><span>{title}</span>
      </span>)}</span>}
      {!latest&&!widgets.length&&<span className="ob-mini"><Icon name="grid" size={14}/>{t('空白画布')}</span>}
    </span>}
    {snippet&&(grid||!latest)&&<span className="ob-snippet" title={snippet}>{snippet}</span>}
  </>
}

function Tile({t,item,grid,side,choose,visit,chat,active,change,run,busy}){
  const badge=t(briefStatus(item)),pin=t(item.pinned?'取消置顶':'置顶')
  const next=item.scheduled&&item.scheduledAt?` · ${t('下次')} ${shortTime(item.scheduledAt,true)}`:''
  return <article className={'ob-tile'+(active?' ob-current':'')} aria-current={active||undefined}>
    <button type="button" className="ob-visit" onClick={active?choose:visit} title={`${t(side&&!active?'预览':'打开面板')} · ${item.title}`}>
      <span className="ob-tile-heading">
        {side&&item.pinned&&<Icon name="pin" size={14}/>}
        <span className="ob-tile-title">{item.title}</span>
        {item.unread>0&&<span className="ob-badge">{item.unread} {t('未读')}</span>}
      </span>
      <span className="ob-meta ob-tile-meta">
        {active&&<strong>{t('当前工程')}</strong>}<code>{item.code}</code>
        {item.group&&<span className="ob-tile-group" title={item.group}>{item.group}</span>}
        <span>{item.count} {t('条资料')}</span>
        <time title={`${t('更新于')} ${shortTime(item.updated,true)}`}>{shortTime(item.updated)}</time>
      </span>
      <Thumbnail {...{item,t,grid}}/>
    </button>
    {!side&&!item.archived&&<button type="button" title={pin} aria-label={`${pin} · ${item.title}`} className="ob-btn ob-quiet ob-pin" aria-pressed={item.pinned} disabled={busy} onClick={()=>change(item,'pin')}><Icon name="pin" size={15}/></button>}
    <div className="ob-flex ob-tile-foot">{item.archived?<button className="ob-btn" disabled={busy} onClick={()=>change(item,'archive')}><Icon name="undo" size={14}/>{t('恢复工程')}</button>:
      side?<><button className="ob-btn ob-quiet" onClick={visit}><Icon name="eye" size={14}/>{t('预览')}</button><button className="ob-btn" onClick={choose} disabled={busy}>{t(active?'打开面板':'在本对话使用')}</button></>:
      <><button className="ob-btn ob-quiet ob-history" title={t('运行与改版记录')} aria-label={`${t('运行与改版记录')} · ${badge}${next}`} onClick={run}>
        {item.status==='running'||item.scheduled?<span className="ob-dot ob-live"/>:<Icon name="clock" size={14}/>}{badge}{next}</button>
        <button className="ob-btn ob-quiet" onClick={chat}><Icon name="chat" size={14}/>{t('继续对话')}</button></>}
    </div>
  </article>
}

export function homeProjects(projects,homeView,side,current){
  const list=projectList(projects,homeView)
  // Promote the linked project only if it matches. Do not duplicate it above
  // the results or disturb the catalog's pinned / last edited order elsewhere.
  const index=side&&current?list.shown.findIndex(item=>item.id===current):-1
  if(index>0)list.shown.unshift(...list.shown.splice(index,1))
  const single=homeView.query?.trim()&&list.shown.length===1?list.shown[0]:null
  const shortcut=single?{id:single.id,mode:side&&single.id!==current?'preview':'panel'}:null
  return {...list,shortcut}
}

export const homeEnter=e=>e.key==='Enter'&&!e.shiftKey&&!e.repeat&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&e.keyCode!==229

export function Home({t,side,binding,projects,library,launch,open,visit,choose,change,save,busy,draft='',setDraft,example,homeView,setHomeView}){
  const {query='',filter='all'}=homeView
  const update=diff=>setHomeView(old=>({...old,...diff}))
  const input=React.useRef(),view=side?'list':library.preferences.view||'grid'
  const template=homeView.template||'default'
  const selected=library.templates.find(x=>x.id===template)
  const missing=!['blank','default'].includes(template)&&!selected
  const {groups,shown,empty,activeCount,archiveCount,archiveMatches,pinnedCount,unreadCount,selectedGroup,shortcut}=homeProjects(projects,homeView,side,binding?.id)
  const start=empty==='start',narrowed=!!(query.trim()||selectedGroup)
  const tabs=[['all','全部',activeCount],['pinned','已置顶',pinnedCount],['unread','未读',unreadCount],...side?[]:[['archived','已归档',archiveCount]]]
  const emptyLabel={search:'没有匹配的工程',archive:'没有已归档的工程',unread:'没有未读资料',pinned:'还没有置顶工程'}
  const pickFilter=id=>update({filter:id,group:(id==='archived')!==(filter==='archived')?'':selectedGroup})
  const reset=()=>update({group:'',query:'',filter:'all'})
  const disabled=busy||missing||!draft.trim()
  const submit=(e,menu=false)=>{e.preventDefault();if(!disabled)launch(draft.trim(),template,menu)}
  return <div className={`ob-page ob-home${start?' ob-first':''}`}>
    <header className="ob-flex ob-top">
      <h1 className="ob-flex ob-grow"><Icon size={21}/>{t(side?'选择工程':start?'观测站':'我的工程')}</h1>
      {start&&archiveCount>0&&!side&&<button className="ob-btn ob-quiet" onClick={()=>pickFilter('archived')}><Icon name="archive"/>{t('查看已归档工程')} · {archiveCount}</button>}
      {!start&&!side&&<button className="ob-btn ob-quiet" onClick={example}><Icon name="eye"/>{t('示例面板')}</button>}
      <button type="button" className="ob-btn" onClick={()=>open('sources')}><Icon name="link"/>{t('全局信源')}</button>
      <button className="ob-btn ob-quiet" onClick={()=>open('library')}><Icon name="stack"/>{t('个人库')}</button>
      <button className="ob-btn ob-quiet" title={t('数据与备份')} aria-label={t('数据与备份')} onClick={()=>open('backup')}><Icon name="backup"/><span className="ob-wide">{t('数据与备份')}</span></button>
    </header>
    {!side?<section className="ob-start">
      {start&&<h2>{t('你想持续关注什么？')}</h2>}
      <form className="ob-flex ob-compose" onSubmit={submit} aria-label={t('新建工程')}>
        <label className="ob-goal-entry">
          {!start&&<span><Icon name="plus" size={15}/>{t('新建工程')}</span>}
          <textarea aria-label={t('工程目标')} aria-keyshortcuts="Enter" disabled={busy} value={draft} rows={start?3:1} maxLength={16000} ref={input} placeholder={t(start?'输入工程名称或目标…':'名称或目标…')}
            onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(homeEnter(e))submit(e)}}/>
        </label>
        <select disabled={busy} className="ob-field ob-starter" aria-label={t('面板模板')} title={selected?.title||t(template==='default'?'默认面板 · 资料卡、概览与时间线':'面板模板')} value={template} onChange={e=>update({template:e.target.value})}>
          {missing&&<option value={template} disabled>{t('已移除')}</option>}
          <option value="default">{t('默认面板 · 资料卡、概览与时间线')}</option><option value="blank">{t('空白画布')}</option>
          {library.templates.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
        <div className="ob-flex ob-create-actions">
          <button type="button" className="ob-btn" title={t('创建后只打开菜单，不会执行任务。')} disabled={disabled} onClick={e=>submit(e,true)}><Icon name="spark" size={15}/>{t('创建并打开 /ob 菜单')}</button>
          <button type="submit" className="ob-btn ob-primary" disabled={disabled}>{t(busy?'处理中…':'创建并编辑')}<Icon name="arrow" size={15}/></button>
        </div>
        {(start||draft)&&<span className="ob-meta ob-hint">{draft.length>300?`${draft.length} / 16000`:t('回车创建，Shift + Enter 换行')}</span>}
        {missing&&<span role="status">{t('模板已移除，请重新选择。')}</span>}
      </form>
      {start&&!draft&&<div className="ob-flex ob-examples">{samples.map((sample,i)=><button key={sample} className="ob-btn ob-quiet" disabled={busy} onClick={()=>{setDraft(t(sample));input.current.focus()}}><Icon name={['book','spark','image'][i]} size={14}/>{t(sample)}</button>)}</div>}
    </section>:<div className="ob-flex ob-switcher">
      <button className="ob-btn" onClick={()=>open('manual')}><Icon name="plus"/>{t('手动创建')}</button>
      <button className="ob-btn ob-quiet" onClick={()=>open('menu')}><Icon name="chat"/>/ob {t('任务菜单')}</button>
    </div>}
    {start?<section className="ob-onboard">
      {!side?<button className="ob-tour" onClick={example}>
        <ExampleCover/><strong>{t('月相观察手记')}</strong><span className="ob-tour-go">{t('查看示例')}<Icon name="arrow"/></span>
      </button>:<div className="ob-side-hint"><Icon name="scope" size={24}/><strong>{t('本对话还没有工程')}</strong>
        <p>{t('选择或创建工程只会关联对话，不会开启观测站或执行任务。')}</p>
        <button className="ob-btn ob-quiet" onClick={example}>{t('查看示例')}<Icon name="arrow"/></button></div>}
    </section>:<section className="ob-projects">
      <div className="ob-flex ob-tools">
        <div className="ob-flex ob-find">
          <label className="ob-flex ob-search"><Icon name="search" size={15}/><input type="search" placeholder={t('搜索工程或编号')} aria-label={t('搜索工程或编号')} value={query}
            aria-keyshortcuts={shortcut?'Enter':undefined} onChange={e=>update({query:e.target.value})}
            onKeyDown={e=>{if(shortcut&&homeEnter(e)){e.preventDefault();visit(shortcut.id,shortcut.mode)}}}/>
            {shortcut&&<kbd title={t(shortcut.mode==='preview'?'回车预览':'回车打开')}>↵</kbd>}
          </label>
          {!!groups.length&&<select className="ob-field" value={selectedGroup} aria-label={t('分组')} title={selectedGroup||t('所有分组')} onChange={e=>update({group:e.target.value})}><option value="">{t('所有分组')}</option>{groups.map(x=><option key={x}>{x}</option>)}</select>}
        </div>
        <div className="ob-flex ob-tabs" role="group" aria-label={t('工程筛选')}>{tabs.map(([id,label,count])=><button type="button" key={id} className="ob-btn ob-quiet" aria-pressed={filter===id} onClick={()=>pickFilter(id)}>
          {t(label)}{(narrowed?filter===id:count>0)&&<span className="ob-count">{narrowed?shown.length:count}</span>}</button>)}
          {narrowed&&shown.length>0&&(selectedGroup||filter!=='all')&&<button type="button" className="ob-btn ob-quiet" onClick={reset} title={t('清除筛选')} aria-label={t('清除筛选')}><Icon name="close" size={14}/></button>}
        </div>
        {!side&&<div className="ob-segments" role="group" aria-label={t('工程视图')}>{['grid','list'].map(v=><button key={v} type="button" className="ob-btn ob-quiet" title={t(v==='grid'?'网格':'列表')} aria-label={t(v==='grid'?'网格':'列表')} aria-pressed={view===v}
          onClick={()=>{if(view!==v)save({action:'preferences',view:v}).catch(()=>{})}}><Icon name={v} size={15}/></button>)}</div>}
      </div>
      {shown.length?<div className={'ob-tiles ob-'+view}>{shown.map(item=><Tile key={item.id} {...{item,t,side,change,busy}} grid={view==='grid'} active={side&&binding?.id===item.id} visit={()=>visit(item.id,side?'preview':'panel')}
        chat={()=>visit(item.id,'panel','chat')} run={()=>visit(item.id,'panel','history')} choose={()=>binding?.id===item.id?visit(item.id,'panel'):choose(item.id)}/>)}</div>:
        <div className="ob-zero"><Icon name={{search:'search',pinned:'pin',archive:'archive',unread:'check'}[empty]} size={22}/><strong role="status">{t(emptyLabel[empty])}</strong>
          {!side&&archiveMatches>0&&<button className="ob-btn" onClick={()=>pickFilter('archived')}>{t('查看匹配的归档工程')} · {archiveMatches}</button>}
          <button className="ob-btn" onClick={reset}>{t(empty==='search'?'清除筛选':'查看全部')}</button></div>}
    </section>}
  </div>
}
