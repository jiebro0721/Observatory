import { Icon } from './icons.jsx'
import studioCss from './studio.css'

export const studioEnglish = {
  '组件':'Widgets','面板模板':'Panel templates','新建组件':'New widget','内置组件':'Built-in widgets',
  '资料卡':'Cards','时间线':'Timeline','笔记':'Notes','对照表':'Table','我的组件':'My widgets',
  '编辑组件':'Edit widget','复制为新组件':'Duplicate as new','副本':'Copy','插入':'Insert','删除':'Delete',
  '打开工程后，可以把组件插入面板。':'Open a project to insert widgets into its panel.',
  '选择字段和排列方式，保存后可在其他工程中使用。':'Choose and arrange fields, then save the widget to use in other projects.',
  '组件名称':'Widget name','例如，图文摘录':'e.g. Illustrated excerpts','显示方式':'Layout','显示字段':'Fields',
  '拖动排序':'Drag to reorder','上移':'Move up','下移':'Move down','必选':'Required','个字段':'fields',
  '图片':'Image','标题':'Title','摘要':'Summary','渠道':'Channel','作者':'Author','日期':'Date','原件链接':'Source link',
  '实时预览':'Live preview','示例资料':'Sample record','正方形里的勾股定理':'A square proof of the Pythagorean theorem',
  '用四个全等的直角三角形拼出正方形，比较剩余部分的面积。':'Arrange four identical right triangles in a square and compare the remaining areas.',
  '数学手记':'Math notebook','林溪':'Lin Xi','查看原件':'View source','间距':'Spacing','舒适':'Comfortable','紧凑':'Compact',
  '显示强调线':'Accent line','每页条数':'Records per page','请输入 1 到 50 的整数。':'Enter a whole number from 1 to 50.',
  '取消':'Cancel','保存组件':'Save widget','保存更改':'Save changes','保存中…':'Saving…','已保存组件':'Widget saved',
  '已插入的组件保留原版本。':'Existing instances keep their version.',
  '确认删除':'Confirm deletion','已有工程中的组件会保留。':'Widgets in existing projects will be kept.',
  '已删除':'Deleted','操作失败，请重试。':'Action failed. Please try again.',
  '保存当前布局':'Save current layout','模板名称':'Template name','例如，备课面板':'e.g. Lesson planner',
  '保存模板':'Save template','已保存模板':'Template saved','单栏':'One column','双栏':'Two columns','个组件':'widgets',
  '在主页新建工程时选择模板，即可复用布局。':'Choose a template when creating a project from Home to reuse its layout.',
  '模板不含笔记内容、锁定状态、工程资料或权限。':'Templates exclude note contents, locks, project data and permissions.',
  '打开工程后，可以将面板布局保存为模板。':'Open a project to save its panel layout as a template.',
  '还没有面板模板':'No panel templates yet','空白布局':'Empty layout','展开布局':'Show layout','收起布局':'Hide layout',
}

const kinds = {
  cards:    {name:'资料卡', icon:'card',  limit:6, fields:['image','title','text','channel','author','date','url']},
  timeline: {name:'时间线', icon:'clock', limit:12, fields:['date','title','channel','author','url']},
  notes:    {name:'笔记',   icon:'note'},
  table:    {name:'对照表', icon:'table', limit:15, fields:['title','channel','author','date','text','url']},
}
const fields = {image:'图片', title:'标题', text:'摘要', channel:'渠道', author:'作者', date:'日期', url:'原件链接'}
const newest = items => [...items].sort((a,b) => b.updated - a.updated)

function IconAction({name, label, target, ...props}) {
  return <button type="button" className="os-action" aria-label={`${label} ${target}`} title={label} {...props}>
    <Icon name={name} size={15}/>
  </button>
}

// Tiny schematic views keep the built-ins recognizable even at sidebar width.
function Diagram({kind}) {
  return <svg className="os-diagram" aria-hidden="true" viewBox="0 0 110 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    {kind==='cards' && [5,59].map(x => <g key={x} transform={`translate(${x} 4)`}>
      <rect className="os-paper" width="46" height="40" rx="5"/>
      <path d="M5 21 16 10l8 7 6-5 11 9Z" fill="currentColor" opacity=".35" stroke="none"/>
      <circle cx="26" cy="9" r="2" fill="currentColor" stroke="none"/><path d="M6 27h33M6 33h19"/>
    </g>)}
    {kind==='timeline' && <><path d="M18 3v42" opacity=".35"/>{[10,24,38].map((y,i) => <g key={y}>
      <circle cx="18" cy={y} r="3" fill="var(--ob-card)"/><path d={`M31 ${y}h${i===1?40:59}`}/>
    </g>)}</>}
    {kind==='notes' && <g transform="rotate(-5 55 24)"><rect className="os-paper" x="26" y="5" width="58" height="38" rx="4"/>
      <path d="M35 15h35M35 23h26M35 31h14"/><path d="M67 35l3-8L90 7l5 5-20 20Z" fill="var(--ob-card)" strokeLinejoin="round"/>
    </g>}
    {kind==='table' && <><rect className="os-paper" x="15" y="5" width="80" height="38" rx="4"/>
      <path d="M16 6h78v12H16z" stroke="none" fill="currentColor" opacity=".2"/><path d="M16 18h78M16 30h78M48 6v36M71 6v36" opacity=".6"/>
    </>}
  </svg>
}

function Sample({draft, t}) {
  const sample = {
    image:<svg className="os-proof" aria-hidden="true" viewBox="0 0 240 92" fill="none" stroke="currentColor">
      <path d="M0 10h240M0 28h240M0 46h240M0 64h240M0 82h240M12 0v92M30 0v92M48 0v92M66 0v92M84 0v92M102 0v92M120 0v92M138 0v92M156 0v92M174 0v92M192 0v92M210 0v92M228 0v92" opacity=".13"/>
      <g strokeWidth="1.5" strokeLinejoin="round">
        <path d="M43 13h66v66H43zM131 13h66v66h-66z" fill="var(--ob-card)"/>
        <path d="M65 13l44 22-22 44-44-22zM131 13h22v22h-22zM153 35h44v44h-44z" fill="currentColor" fillOpacity=".24"/>
        <path d="M131 35l22 44M153 13l44 22M116 44h8m-8 4h8"/>
      </g>
    </svg>,
    title:t('正方形里的勾股定理'), text:t('用四个全等的直角三角形拼出正方形，比较剩余部分的面积。'),
    channel:t('数学手记'), author:t('林溪'), date:'2026-04-12', url:<>{t('查看原件')} <Icon name="external" size={12}/></>,
  }
  const cell = key => <span className={'os-value os-v-'+key} key={key}>{sample[key]}</span>
  return <div className="os-sample">
    <div className="os-line"><strong>{t('实时预览')}</strong><span className="os-hint">{t(draft.fields.includes('image')?'示例图已展开，实际图片按需加载':'示例资料')}</span></div>
    <div className={`os-record os-${draft.kind} os-${draft.density}${draft.accent?' os-accent':''}`}>
      {draft.title.trim() && <strong className="os-heading">{draft.title}</strong>}
      {draft.kind==='table' ? <div className="os-scroll" role="region" tabIndex={0} aria-label={t('对照表')}>
        <table><thead><tr>{draft.fields.map(key => <th key={key}>{t(fields[key])}</th>)}</tr></thead>
          <tbody><tr>{draft.fields.map(key => <td key={key}>{cell(key)}</td>)}</tr></tbody></table>
      </div> : <div className="os-flow">{draft.fields.map(cell)}</div>}
    </div>
  </div>
}

function FieldOrder({order, change, t}) {
  const [drag, setDrag] = React.useState(null)
  const [edge, setEdge] = React.useState(null)
  const [announcement, announce] = React.useState('')
  function move(from, to) {
    if (from<0 || to<0 || to>=order.length || from===to) return
    const next = [...order]
    next.splice(to,0,...next.splice(from,1))
    change(next)
    announce(`${t(fields[order[from]])} · ${to+1} / ${next.length}`)
  }
  function clear() { setDrag(null); setEdge(null) }
  return <div className="os-order">
    <div className="os-line"><strong>{t('显示字段')} <span className="os-count">{order.length}</span></strong><span className="os-hint">{t('拖动排序')}</span></div>
    <div className="os-rows" onDragLeave={e=>{if (!e.currentTarget.contains(e.relatedTarget)) setEdge(null)}}>
      {[...order, ...Object.keys(fields).filter(key=>!order.includes(key))].map((key,i)=>{
        const checked = i<order.length, required = key==='title' || key==='url', label = t(fields[key])
        return <div key={key} className={`os-field-row${checked?'':' os-off'}${drag===key?' os-moving':''}`}
          data-edge={checked && edge===i?'before':i===order.length-1 && edge===order.length?'after':undefined}
          onDragOver={e=>{
            if (drag===null) return
            e.preventDefault()
            e.dataTransfer.dropEffect='move'
            const rect=e.currentTarget.getBoundingClientRect()
            setEdge(Math.min(order.length,i+Number(e.clientY>rect.top+rect.height/2)))
          }}
          onDrop={e=>{
            if (drag===null || edge===null) return
            e.preventDefault()
            const from=order.indexOf(drag)
            move(from,edge-Number(edge>from))
            clear()
          }}>
          <span className="os-grip" draggable={checked} title={checked?t('拖动排序'):undefined}
            onDragStart={e=>{e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain',label); setDrag(key)}} onDragEnd={clear}>
            {checked && <Icon name="grip" size={15}/>}
          </span>
          <label><input type="checkbox" checked={checked} disabled={required}
            onChange={()=>change(checked ? order.filter(k=>k!==key) : [...order,key])}/>{label}</label>
          {required && <span className="os-hint">{t('必选')}</span>}
          {checked && <>
            <IconAction name="up" label={t('上移')} target={label} disabled={!i} onClick={()=>move(i,i-1)}/>
            <IconAction name="down" label={t('下移')} target={label} disabled={i===order.length-1} onClick={()=>move(i,i+1)}/>
          </>}
        </div>
      })}
    </div>
    <span className="os-sr" role="status">{announcement}</span>
  </div>
}

function Choices({label, options, value, change}) {
  return <div className="os-choices" role="group" aria-label={label}>
    {options.map(([id, name, icon]) => <button type="button" key={id} aria-pressed={value===id} onClick={()=>change(id)}>
      {icon && <Icon name={icon} size={15}/>}{name}
    </button>)}
  </div>
}

function Designer({start, t, back, submit, busy, message}) {
  const [draft, setDraft] = React.useState(start)
  const put = (key,value)=>setDraft(prev=>({...prev,[key]:value}))
  const limit = Number(draft.limit), valid = Number.isInteger(limit) && limit>=1 && limit<=50
  const ready = valid && !!draft.title.trim()
  return <form className="os-designer" onSubmit={e=>{
    e.preventDefault()
    if (ready) submit({...draft, title:draft.title.trim(), limit})
  }}>
    <div className="os-workbench">
      <div className="os-setup">
        <label className="os-label">{t('组件名称')}
          <input className="ob-field" autoFocus maxLength={48} required placeholder={t('例如，图文摘录')}
            value={draft.title} onChange={e=>put('title',e.target.value)}/>
        </label>
        <Choices label={t('显示方式')} value={draft.kind} change={v=>put('kind',v)}
          options={Object.entries(kinds).filter(([,k])=>k.fields).map(([id,k])=>[id,t(k.name),k.icon])}/>
      </div>
      <FieldOrder order={draft.fields} change={v=>put('fields',v)} t={t}/>
      <div className="os-inspector">
        <Sample draft={draft} t={t}/>
        <div className="os-line"><span>{t('间距')}</span>
          <Choices label={t('间距')} options={[["comfortable",t('舒适')],["compact",t('紧凑')]]} value={draft.density} change={v=>put('density',v)}/>
        </div>
        <label className="os-line">{t('每页条数')}
          <input className="ob-field os-limit" type="number" min="1" max="50" step="1" required aria-invalid={!valid}
            value={draft.limit} onChange={e=>put('limit',e.target.value)}/>
        </label>
        {!valid && <span className="os-error" role="alert">{t('请输入 1 到 50 的整数。')}</span>}
        <button type="button" role="switch" aria-checked={draft.accent} className="os-line os-switch" onClick={()=>put('accent',!draft.accent)}>
          {t('显示强调线')}<span/>
        </button>
      </div>
    </div>
    <div className="os-footer">
      {message}
      <div className="os-line">{draft.id && <span className="os-hint">{t('已插入的组件保留原版本。')}</span>}
        <div className="os-actions"><button className="ob-btn ob-quiet" type="button" onClick={back}>{t('取消')}</button>
          {draft.id&&<button className="ob-btn" type="button" disabled={!ready} onClick={()=>submit({...draft,id:undefined,version:undefined,title:draft.title.trim(),limit})}>{t('另存为新组件')}</button>}
          <button className="ob-btn ob-primary" type="submit" disabled={!ready}><Icon name="check"/>{busy?t('保存中…'):draft.id?t('保存更改'):t('保存组件')}</button>
        </div>
      </div>
    </div>
  </form>
}

function Templates({items, project, save, remove, message, busy, t}) {
  const [title,setTitle] = React.useState('')
  const [expanded,expand] = React.useState(null)
  return <>
    {project && <form className="os-save-template" onSubmit={async e=>{
      e.preventDefault()
      if (title.trim() && await save(title.trim())) setTitle('')
    }}>
      <div className="os-line"><strong>{t('保存当前布局')}</strong><span className="os-hint">{project.title}</span></div>
      <div className="os-line">
        <input aria-label={t('模板名称')} className="ob-field" value={title} maxLength={48} required
          placeholder={t('例如，备课面板')} onChange={e=>setTitle(e.target.value)}/>
        <button className="ob-btn ob-primary" disabled={!title.trim()} type="submit"><Icon name="plus"/>{busy?t('保存中…'):t('保存模板')}</button>
      </div>
      <span className="os-hint">{t('模板不含笔记内容、锁定状态、工程资料或权限。')}</span>
    </form>}
    {message}
    <div className="os-hint">{t('在主页新建工程时选择模板，即可复用布局。')}{!project && <> {t('打开工程后，可以将面板布局保存为模板。')}</>}</div>
    {!items.length && <div className="os-empty"><Icon name="grid" size={24}/>{t('还没有面板模板')}</div>}
    <div className="os-templates">
      {newest(items).map(item=>{
        const {widgets,columns}=item.layout, open=expanded===item.id
        return <div className="os-layout" key={item.id}>
          <div className="os-line"><strong>{item.title}</strong>{remove(item,'template')}</div>
          <div className="os-line os-hint">
            <span>{columns===2?t('双栏'):t('单栏')} · {widgets.length} {t('个组件')}</span>
            {widgets.length>4 && <button className="os-expand" type="button" aria-expanded={open} onClick={()=>expand(open?null:item.id)}>
              {open?t('收起布局'):t('展开布局')}<Icon name={open?'up':'down'} size={13}/>
            </button>}
          </div>
          <div className={`os-map${columns===2?' os-double':''}`}>
            {!widgets.length && <span className="os-hint">{t('空白布局')}</span>}
            {widgets.slice(0,open?widgets.length:4).map(w=>{
              const kind = kinds[w.component?.kind || w.type]
              const title = w.title || w.component?.title
              const name = title && title!==kind?.name ? title : kind?t(kind.name):t('组件')
              return <span key={w.id} title={name}><Icon name={kind?.icon || 'stack'} size={14}/><span>{name}</span></span>
            })}
          </div>
        </div>
      })}
    </div>
  </>
}

export function Studio({library, save, t, onClose, project, insert, initial, parentAlerts}) {
  const [tab,setTab] = React.useState(initial==='templates'?'templates':'components')
  const [editor,edit] = React.useState(null)
  const [deleting,confirm] = React.useState(null)
  const [feedback,report] = React.useState(null)
  const [pending,wait] = React.useState('')
  const notice = React.useRef(null)
  React.useEffect(()=>{notice.current?.scrollIntoView({block:'nearest'})},[feedback])
  const {components,templates}=library
  function reset() { report(null); confirm(null); edit(null) }
  async function run(key, task, success) {
    if (pending) return false
    wait(key); report(null)
    try {
      await task()
      reset()
      if (success) report({text:success})
      return true
    } catch (error) {
      if(!parentAlerts)report({error:true, text:error?.message || t('操作失败，请重试。')})
      return false
    } finally { wait('') }
  }
  const message = feedback && <div ref={notice} className={feedback.error?'os-error':'os-success'} role={feedback.error?'alert':'status'}>
    {!feedback.error && <Icon name="check"/>}{feedback.text}
  </div>
  function design(source, clone=false) {
    reset()
    const {id,title,kind,fields,density,accent,limit} = source || {}
    edit({...(id && !clone?{id,version:source.version}:{}), title:clone?`${title.slice(0,40)} · ${t('副本')}`:title||'',
      kind:kind||'cards', fields:fields||kinds.cards.fields, density:density||'comfortable', accent:accent??true, limit:limit??10})
  }
  function remove(item,kind) {
    if (deleting!==item.id) return <IconAction name="trash" label={t('删除')} target={item.title} onClick={()=>{report(null); confirm(item.id)}}/>
    return <div className="os-confirm">
      <span>{t('已有工程中的组件会保留。')}</span>
      <div className="os-actions">
        <button type="button" className="ob-btn ob-quiet" autoFocus onClick={()=>{report(null); confirm(null)}}>{t('取消')}</button>
        <button type="button" className="ob-btn os-delete" onClick={()=>run('delete',()=>save({action:'library.remove',kind,id:item.id}),t('已删除'))}>
          {t('确认删除')}
        </button>
      </div>
      {message}
    </div>
  }
  function add(type,title) {
    return project && <button type="button" className="ob-btn os-add" aria-label={`${t('插入')} ${title}`}
      onClick={()=>{confirm(null); run('insert',()=>insert(type))}}><Icon name="plus" size={14}/>{t('插入')}</button>
  }
  return <div className="os-studio">
    <style>{studioCss}</style>
    <fieldset disabled={!!pending} aria-busy={!!pending}>
      {editor ? <Designer start={editor} t={t} busy={!!pending} back={reset} message={message}
        submit={component=>run('save',()=>save({action:'component.save',component}),t('已保存组件'))}/>
      : <>
        <div className="os-line os-toolbar">
          <div className="os-tabs">
            {[["components",t('组件'),4+components.length],["templates",t('面板模板'),templates.length]].map(([id,label,count])=>
              <button type="button" key={id} aria-pressed={tab===id} onClick={()=>{if (id!==tab) {reset(); setTab(id)}}}>
                {label}<span className="os-count">{count}</span>
              </button>)}
          </div>
          {tab==='components' && <button type="button" className="ob-btn ob-primary" onClick={()=>design()}><Icon name="plus"/>{t('新建组件')}</button>}
        </div>
        {tab==='templates' ? <Templates t={t} items={templates} project={project} remove={remove} message={!deleting && message} busy={pending==='template'}
          save={title=>{confirm(null); return run('template',()=>save({action:'template.save',project:project.id,revision:project.revision,title}),t('已保存模板'))}}/>
        : <>
          {!deleting && message}
          <div className="os-line"><strong>{t('内置组件')}</strong>{!project && <span className="os-hint">{t('打开工程后，可以把组件插入面板。')}</span>}</div>
          <div className="os-builtins">
            {Object.entries(kinds).map(([kind,k])=><div className="os-built" key={kind}>
              <Diagram kind={kind}/>
              <div className="os-line"><strong>{t(k.name)}</strong>
                {k.fields && <IconAction name="copy" label={t('复制为新组件')} target={t(k.name)} onClick={()=>design({kind,title:t(k.name),fields:k.fields,limit:k.limit,accent:false},true)}/>}
              </div>
              {add(kind,t(k.name))}
            </div>)}
          </div>
          <strong>{t('我的组件')} <span className="os-count">{components.length}</span></strong>
          {!components.length && <div className="os-empty"><Icon name="stack" size={22}/>{t('选择字段和排列方式，保存后可在其他工程中使用。')}</div>}
          {!!components.length && <div className="os-list">
            {newest(components).map(item=>{
              const k=kinds[item.kind]
              return <div className="os-line os-item" key={item.id}>
                <span className="os-glyph"><Icon name={k.icon} size={18}/></span>
                <div className="os-desc">
                  <strong>{item.title}</strong> <span className="os-count">v{item.version}</span>
                  <div className="os-hint">{t(k.name)} · {item.fields.length} {t('个字段')} · {t('每页条数')} {item.limit}</div>
                </div>
                {deleting===item.id?remove(item,'component'):<div className="os-actions">
                  <IconAction name="edit" label={t('编辑组件')} target={item.title} onClick={()=>design(item)}/>
                  <IconAction name="copy" label={t('复制为新组件')} target={item.title} onClick={()=>design(item,true)}/>
                  {remove(item,'component')}{add(item.id,item.title)}
                </div>}
              </div>
            })}
          </div>}
        </>}
      </>}
    </fieldset>
  </div>
}
