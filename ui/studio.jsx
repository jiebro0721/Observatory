import { Icon } from './icons.jsx'
import { builtInLimits, entryFields } from './record-view.js'
import studioCss from './studio.css'
import { hasWriting, templateProblem, widgetLimit } from '../server/template-plan.js'
import { sharedLayout, starterLayout } from '../server/board-layout.js'
import { bounds, projectFrames } from './board-math.js'
import { titleOf } from './free-board.jsx'
import { ComponentDesigner } from './design.jsx'
import { componentChanged, sampleExplanation } from './design-model.js'
import { PresetDesigner } from './preset-designer.jsx'
import { copyTitle, previewPreset } from './preset-model.js'

export const studioEnglish = {
  '组件':'Widgets','面板模板':'Panel templates','新建组件':'New widget','内置组件':'Built-in widgets',
  '资料卡':'Cards','时间线':'Timeline','笔记':'Notes','对照表':'Table','我的组件':'My widgets',
  '编辑组件':'Edit widget','复制为新组件':'Duplicate as new','副本':'Copy','插入':'Insert','删除':'Delete',
  '编辑字段':'Edit fields','自定义字段':'Customize','勾选要显示的字段，拖动或点箭头排序。':'Select fields to show. Drag or use the arrows to reorder.',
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
  '打开工程后，可以保存布局或预览并应用模板。':'Open a project to save its layout or preview and apply a template.',
  '我的模板':'My templates','点击「应用模板」可先预览改动。':'Choose Apply template to preview the changes first.',
  '还没有面板模板':'No panel templates yet','空白布局':'Empty layout','展开布局':'Show layout','收起布局':'Hide layout',
  '1 个组件':'1 widget','应用模板':'Apply template','返回模板':'Back to templates','应用到':'Apply to',
  '应用方式':'How to apply','追加到末尾':'Append','替换未锁定区域':'Replace unlocked widgets',
  '保留当前组件和列数，在面板末尾添加。':'Keep the current widgets and columns. Add new widgets at the end.',
  '采用模板列数，保留写过内容的笔记。':'Use the template columns and keep notes with text.',
  '保留当前列数和锁定位置，填入模板组件。':'Keep the current columns and fill the space around locked widgets.',
  '保留本工程资料和手写笔记，锁定组件留在原位。模板不带入资料或 Agent 授权。可在排版历史中撤销。':'Your records and handwritten notes stay. Locked widgets keep their positions. No records or Agent permissions are imported. Undo in layout history.',
  '模板布局':'Template layout','当前面板':'Current panel','应用后':'After applying','保留':'Kept','移出':'Removed','新增':'Added','手写笔记':'Handwritten note',
  '确认追加':'Confirm append','确认替换':'Confirm replacement','应用中…':'Applying…',
  '请选择追加或替换':'Choose append or replace.',
  '无法识别模板版本，请升级观测站':'Unsupported template version. Update Observatory.',
  '模板布局无效，请重新保存模板':'Invalid layout. Save the template again.',
  '模板中的组件快照无效，请重新保存模板':'Invalid widget snapshot. Save the template again.',
  '模板超过 32 个组件上限':'This template exceeds the limit of 32 widgets.',
  '应用后会超过 32 个组件上限':'This would exceed the limit of 32 widgets.',
  '空白模板没有可追加的组件':'This empty template has no widgets to append.',
  '替换后面板没有变化':'Replacing would leave this panel unchanged.',
  '模板组件太少，无法填满锁定组件前的位置。':'There are too few widgets to fill the spaces before a locked widget.',
  '可以改用追加。':'You can append instead.',
  '默认面板':'Default panel','内置':'Built in','追加并避开现有组件':'Append without overlap',
  '保留现有组件，新增组件会自动避开它们。':'Keep existing widgets and place new ones clear of them.',
  '点未读、收藏或渠道筛选资料，沿时间线查看原件。':'Filter by unread, starred or channel, and follow the timeline to each source.',
}

const kinds = {
  cards:    {name:'资料卡', icon:'card', fields:entryFields.cards},
  overview: {name:'资料概览', icon:'chart'},
  path:     {name:'路径图', icon:'link'},
  timeline: {name:'时间线', icon:'clock', limit:builtInLimits.timeline, fields:['date','title','explanation','channel','author','url']},
  notes:    {name:'便签',   icon:'note'},
  table:    {name:'对照表', icon:'table', limit:builtInLimits.table, fields:entryFields.table},
}
const fields = {image:'图片', title:'标题', explanation:'资料说明', text:'摘要', channel:'渠道', author:'作者', date:'日期', url:'原件链接'}
const paginated = item => item.kind==='table' && !item.design
const validLimit = limit => Number.isInteger(limit) && limit>=1 && limit<=50
const newest = items => [...items].sort((a,b) => b.updated - a.updated)

function IconAction({name, label, target, ...props}) {
  return <button type="button" className="os-plain os-action" aria-label={`${label} ${target}`} title={label} {...props}>
    <Icon name={name} size={15}/>
  </button>
}

// Tiny schematic views keep the built-ins recognizable even at sidebar width.
function Diagram({kind, frame}) {
  return <svg className={frame?'os-glyph':'os-diagram'} {...frame} aria-hidden="true" viewBox="0 0 110 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    {kind==='cards' && [5,59].map(x => <g key={x} transform={`translate(${x} 4)`}>
      <rect className="os-paper" width="46" height="40" rx="5"/>
      <path d="M5 21 16 10l8 7 6-5 11 9Z" fill="currentColor" opacity=".35" stroke="none"/>
      <circle cx="26" cy="9" r="2" fill="currentColor" stroke="none"/><path d="M6 27h33M6 33h19"/>
    </g>)}
    {kind==='timeline' && <><path d="M18 3v42" opacity=".35"/>{[10,24,38].map((y,i) => <g key={y}>
      <circle cx="18" cy={y} r="3" fill="var(--ob-card)"/><path d={`M31 ${y}h${i===1?40:59}`}/>
    </g>)}</>}
    {kind==='path'&&<><path d="M10 32Q32 2 53 20T100 10M53 20L83 39"/>{[[10,32],[53,20],[100,10],[83,39]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3" fill="var(--ob-card)"/>)}</>}
    {kind==='overview'&&<><rect className="os-paper" x="12" y="4" width="86" height="40" rx="6"/>
      <path d="M23 15h13m12 0h13m12 0h13" strokeWidth="5"/><path d="M23 27h63M23 34h36" opacity=".55" strokeWidth="3"/></>}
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
    explanation:<><span>{draft.kind!=='table' && `${t('资料说明')} · `}{t('Agent 整理')}</span>{sampleExplanation(t)}</>,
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
    <div><strong>{t('显示字段')} <span className="os-count">{order.length} / {Object.keys(fields).length}</span></strong>
      <div className="os-hint">{t('勾选要显示的字段，拖动或点箭头排序。')}</div>
    </div>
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
    {options.map(([id, name, icon]) => <button type="button" className="os-plain" key={id} aria-pressed={value===id} onClick={()=>change(id)}>
      {icon && <Icon name={icon} size={15}/>}{name}
    </button>)}
  </div>
}

function Designer({start, t, back, submit, busy, message,customFields}) {
  const [draft, setDraft] = React.useState(start)
  const put = (key,value)=>setDraft(prev=>({...prev,[key]:value}))
  // Snapshots still require a valid limit. An unfinished input from the table
  // editor must not block saving after switching to a continuous layout.
  const count = Number(draft.limit), showLimit = paginated(draft)
  const limit = showLimit || validLimit(count) ? count : validLimit(start.limit) ? start.limit : 10
  const valid = validLimit(limit)
  const ready = valid && !!draft.title.trim()
  const modified=componentChanged(start,draft)
  return <form className="os-designer" data-modified={modified} onSubmit={e=>{
    e.preventDefault()
    if (ready) submit({...draft, title:draft.title.trim(), limit})
  }}>
    <div className="os-workbench">
      <div className="os-setup">
        <label className="os-label">{t('组件名称')}
          <input className="ob-field" autoFocus maxLength={48} required placeholder={t('例如，图文摘录')}
            value={draft.title} onChange={e=>put('title',e.target.value)}/>
        </label>
        {!draft.design&&<div className="os-label">{t('显示方式')}
          <Choices label={t('显示方式')} value={draft.kind} change={v=>put('kind',v)}
            options={Object.entries(kinds).filter(([,k])=>k.fields).map(([id,k])=>[id,t(k.name),k.icon])}/>
        </div>}
      </div>
      {!draft.design&&<FieldOrder order={draft.fields} change={v=>put('fields',v)} t={t}/>}
      <div className="os-inspector">
        {!draft.design&&<Sample draft={draft} t={t}/>}
        <div className="os-line"><span>{t('间距')}</span>
          <Choices label={t('间距')} options={[["comfortable",t('舒适')],["compact",t('紧凑')]]} value={draft.density} change={v=>put('density',v)}/>
        </div>
        {showLimit && <label className="os-line">{t('每页条数')}
          <input className="ob-field os-limit" type="number" min="1" max="50" step="1" required aria-invalid={!valid}
            value={draft.limit} onChange={e=>put('limit',e.target.value)}/>
        </label>}
        {!valid && <span className="os-error" role="alert">{t('请输入 1 到 50 的整数。')}</span>}
        <button type="button" role="switch" aria-checked={draft.accent} className="os-plain os-line os-switch" onClick={()=>put('accent',!draft.accent)}>
          {t('显示强调线')}<span/>
        </button>
      </div>
    </div>
    <ComponentDesigner t={t} fields={customFields} value={draft.design} onChange={value=>put('design',value)}/>
    <div className="os-footer">
      {message}
      <div className="os-line">{draft.id && <span className="os-hint">{t('已插入的组件保留原版本。')}</span>}
        <div className="os-actions"><button className="ob-btn ob-quiet" type="button" onClick={back}>{t('取消')}</button>
          {draft.id&&<button className="ob-btn" type="button" disabled={!ready} onClick={e=>{
            if (e.currentTarget.form.reportValidity()) submit({...draft,id:undefined,version:undefined,title:draft.title.trim(),limit})
          }}>{t('另存为新组件')}</button>}
          <button className="ob-btn ob-primary" type="submit" disabled={!ready}><Icon name="check"/>{busy?t('保存中…'):draft.id?t('保存更改'):t('保存组件')}</button>
        </div>
      </div>
    </div>
  </form>
}

const freeLayout=layout=>layout.widgets.some(w=>w.x!=null||w.y!=null)
function layoutLabel(layout,t) {
  const {columns,widgets}=layout
  const count = widgets.length === 1 ? t('1 个组件') : `${widgets.length} ${t('个组件')}`
  if(freeLayout(layout))return `${t('自由画板')} · ${count}`
  return `${t(columns===2?'双栏':'单栏')} · ${count}`
}

function LayoutMap({layout, limit, changes, t}) {
  const {columns,widgets} = layout
  const marks = {added:['plus','新增'], removed:['close','移出'], locked:['lock','已锁定'], written:['edit','手写笔记']}
  const frames = projectFrames(layout).map((f,i)=>({...f,i})).filter(f=>!f.hidden).sort((a,b)=>a.z-b.z)
  const box = bounds(frames)
  return <div aria-label={t('组件清单')} className={`os-map${columns===2?' os-double':''}`}>
    {!widgets.length && <span className="os-hint">{t('空白布局')}</span>}
    {box && <svg className="os-plan" aria-hidden="true" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}>
      {frames.map(({x,y,width,height,widget:w,i})=><g key={i} data-change={changes?.[i]}>
        <rect className="os-outline" {...{x,y,width,height}} rx={Math.min(width,height)*.06} vectorEffect="non-scaling-stroke"/>
        <Diagram kind={w.component?.kind||w.type} frame={{x:x+width*.08,y:y+height*.09,width:width*.84,height:height*.82}}/>
      </g>)}
    </svg>}
    {widgets.slice(0,limit).map((w,i)=>{
      const kind = kinds[w.type] || kinds[w.component?.kind]
      const name = titleOf(w,t)
      const change = changes && (changes[i] || (w.locked?'locked':hasWriting(w)?'written':null))
      const mark = marks[change], label = mark && t(mark[1])
      return <span key={i} data-change={change} title={label?`${name} · ${label}`:name}>
        <Icon name={kind?.icon || 'stack'} size={14}/><span>{name}{w.hidden&&` · ${t('已隐藏')}`}</span>
        {mark && <><span className="os-sr">{label}</span><Icon name={mark[0]} size={13}/></>}
      </span>
    })}
  </div>
}

function TemplateReview({project, template, apply, back, busy, message, t, pendingTitle}) {
  const current = project.layout
  const layout = sharedLayout(template.layout)
  const [choice,choose] = React.useState('append')
  const {plans,mode,plan,kept,after}=previewPreset(current,template,choice)
  const options = [
    plans.append.autoPlace?['append','追加并避开现有组件','plus','保留现有组件，新增组件会自动避开它们。']:
      freeLayout(layout)||freeLayout(current)?['append','按原坐标追加','plus','保留当前组件。预设与现有组件可能重叠，可在图层中定位。']:['append','追加到末尾','plus','保留当前组件和列数，在面板末尾添加。'],
    ['replace','替换未锁定区域','grid',current.widgets.some(w=>w.locked)?'保留当前列数和锁定位置，填入模板组件。':'采用模板列数，保留写过内容的笔记。'],
  ]
  return <div className="os-review" data-modified={pendingTitle}>
    <div className="os-line">
      <button type="button" className="ob-btn ob-quiet" autoFocus onClick={back}><Icon name="back"/>{t('返回模板')}</button>
      <span className="os-hint">{t('应用到')} <strong>{project.title}</strong></span>
    </div>
    <details className="os-source" open={layout.widgets.length<=2*layout.columns}>
      <summary><strong>{template.title}</strong> <span className="os-hint">{t('模板布局')} · {layoutLabel(layout,t)}</span></summary>
      <LayoutMap layout={layout} t={t}/>
    </details>
    <div className="os-options" role="group" aria-label={t('应用方式')}>
      {options.map(([id,label,icon,hint])=>{
        const {error,count} = plans[id]
        return <button type="button" className="ob-btn os-option" key={id} disabled={!!error} aria-pressed={mode===id} onClick={()=>choose(id)}>
          <span><Icon name={icon}/>{t(label)}{mode===id && <Icon name="check"/>}</span>
          <span className="os-hint">{t(error || hint)}{count && ` (${count} / ${widgetLimit})`}
            {error && id==='replace' && !plans.append.error && <> {t('可以改用追加。')}</>}
          </span>
        </button>
      })}
    </div>
    {!mode&&!plans.replace.error&&<p className="os-hint" role="status">{t('无法追加。选择「替换未锁定区域」后，可以先查看哪些组件会被移出。')}</p>}
    <div className="os-hint os-protect"><Icon name="undo"/>{t('保留本工程资料和手写笔记，锁定组件留在原位。模板不带入资料或 Agent 授权。可在排版历史中撤销。')}</div>
    <div className="os-compare">
      <section>
        <div className="os-line"><strong>{t('当前面板')}</strong><span className="os-hint">{layoutLabel(current,t)}</span></div>
        <LayoutMap layout={current} changes={current.widgets.map(w=>plan && !kept.has(w)?'removed':null)} t={t}/>
      </section>
      {after && <section>
        <div className="os-line"><strong>{t('应用后')}</strong><span className="os-hint">{layoutLabel(after,t)}</span></div>
        <LayoutMap layout={after} changes={plan.slots.map(s=>s.added?'added':null)} t={t}/>
      </section>}
    </div>
    <div className="os-footer">
      {message}
      <div className="os-line">
        {plan && <span className="os-delta" role="status">
          <span>{t('保留')} {kept.size}</span><span>{t('移出')} {current.widgets.length-kept.size}</span>
          <span>{t('新增')} {after.widgets.length-kept.size}</span>
        </span>}
        <div className="os-actions">
          <button type="button" className="ob-btn ob-quiet" onClick={back}>{t('取消')}</button>
          {plan && <button type="button" className="ob-btn ob-primary" disabled={busy} onClick={()=>apply(template.id,mode)}>
            <Icon name="check"/>{t(busy?'应用中…':mode==='append'?'确认追加':'确认替换')}
          </button>}
        </div>
      </div>
    </div>
  </div>
}

function Templates({items, project, save, remove, message, pending, t, apply, reset,designPreset,leave}) {
  const [title,setTitle] = React.useState('')
  const [expanded,expand] = React.useState(null)
  const [selection,select] = React.useState(null)
  const starter={id:'default',title:t('默认面板'),layout:starterLayout()}
  const templates=[starter,...newest(items)]
  const template = selection?.open && templates.find(item=>item.id===selection.id)
  if (project && apply && template && !templateProblem(template)) {
    return <TemplateReview key={`${project.id}-${project.revision}-${template.id}`} {...{project,template,message,t}}
      pendingTitle={!!title.trim()} apply={(id,mode)=>leave(()=>apply(id,mode))}
      busy={pending==='apply'} back={()=>{reset();select({id:template.id,open:false})}}/>
  }
  return <>
    {project && <form className="os-save-template" data-modified={!!title.trim()} onSubmit={async e=>{
      e.preventDefault()
      if (title.trim() && await save(title.trim())) setTitle('')
    }}>
      <div className="os-line"><strong>{t('保存当前布局')}</strong><span className="os-hint">{project.title}</span></div>
      <div className="os-line">
        <input aria-label={t('模板名称')} className="ob-field" value={title} maxLength={48} required
          placeholder={t('例如，备课面板')} onChange={e=>setTitle(e.target.value)}/>
        <button className="ob-btn ob-primary" disabled={!title.trim()} type="submit"><Icon name="plus"/>{pending==='template'?t('保存中…'):t('保存模板')}</button>
      </div>
      <span className="os-hint">{t('模板不含笔记内容、锁定状态、工程资料或权限。')}</span>
    </form>}
    {message}
    {!project && <div className="os-hint">{t('在主页新建工程时选择模板，即可复用布局。')} {t('打开工程后，可以保存布局或预览并应用模板。')}</div>}
    {project && apply && <div className="os-line">
      <strong>{t('面板模板')}</strong><span className="os-hint">{t('点击「应用模板」可先预览改动。')}</span>
    </div>}
    <div className="os-templates">
      {templates.map(item=>{
        const error=templateProblem(item), open=expanded===item.id
        const layout=!error&&sharedLayout(item.layout)
        return <div className="os-layout" key={item.id}>
          <div className="os-line"><strong>{item.title}</strong>{item===starter?<span className="os-hint">{t('内置')}</span>:remove(item,'template')}</div>
          {error ? <div className="os-error">{t(error)}</div> : <>
            <div className="os-line os-hint">
              <span>{layoutLabel(layout,t)}</span>
              {layout.widgets.length>4 && <button className="os-plain os-expand" type="button" aria-expanded={open} onClick={()=>expand(open?null:item.id)}>
                {open?t('收起布局'):t('展开布局')}<Icon name={open?'up':'down'} size={13}/>
              </button>}
            </div>
            {item===starter&&<div className="os-hint">{t('点未读、收藏或渠道筛选资料，沿时间线查看原件。')}</div>}
            <LayoutMap layout={layout} limit={open?undefined:4} t={t}/>
            <button className="ob-btn ob-quiet" type="button" onClick={()=>designPreset(item===starter?{title:item.title,layout}:item)}><Icon name="edit"/>{t('编辑为新预设')}</button>
            {project && apply && <button type="button" className="ob-btn os-apply" aria-label={`${t('应用模板')} ${item.title}`}
              autoFocus={item.id===selection?.id} onClick={()=>{reset();select({id:item.id,open:true})}}>
              <Icon name="grid" size={15}/>{t('应用模板')}<Icon name="chevron" size={14}/>
            </button>}
          </>}
        </div>
      })}
    </div>
  </>
}

export function Studio({library, save, t, onClose, project, insert, applyPreset, initial, parentAlerts, leave=fn=>fn()}) {
  const [tab,setTab] = React.useState(initial==='templates'?'templates':'components')
  const [editor,edit] = React.useState(null)
  const [preset,setPreset] = React.useState(null)
  const [deleting,confirm] = React.useState(null)
  const [feedback,report] = React.useState(null)
  const [pending,wait] = React.useState('')
  const running = React.useRef(false)
  const notice = React.useRef(null)
  React.useEffect(()=>{notice.current?.scrollIntoView({block:'nearest'})},[feedback])
  const {components,templates}=library
  function reset() { report(null); confirm(null); edit(null);setPreset(null) }
  function designPreset(source={}){leave(()=>{reset();setPreset(source)})}
  async function run(key, task, success) {
    if (running.current) return false
    running.current = true
    wait(key); report(null)
    try {
      await task()
      reset()
      if (success) report({text:success})
      return true
    } catch (error) {
      if(!parentAlerts)report({error:true, text:t(error?.message || '操作失败，请重试。')})
      return false
    } finally { running.current=false; wait('') }
  }
  const message = feedback && <div ref={notice} className={feedback.error?'os-error':'os-success'} role={feedback.error?'alert':'status'}>
    {!feedback.error && <Icon name="check"/>}{feedback.text}
  </div>
  function design(source, clone=false) {
    reset()
    const {id,title,kind,fields,density,accent,limit} = source || {}
    edit({...(id && !clone?{id,version:source.version}:{}), title:clone?copyTitle(title,t):title||'',
      kind:kind||'cards', fields:fields||kinds.cards.fields, density:density||'comfortable', accent:accent??true, limit:limit??10,design:source?.design})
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
      {preset?<PresetDesigner {...{t,library,message}} busy={!!pending} source={preset} back={()=>leave(reset)} save={input=>run('template',()=>save(input),t('已保存模板'))}/>
      :editor ? <Designer start={editor} t={t} busy={!!pending} back={()=>leave(reset)} message={message} customFields={project?.fields||[]}
        submit={component=>run('save',()=>save({action:'component.save',component}),t('已保存组件'))}/>
      : <>
        <div className="os-line os-toolbar">
          <div className="os-tabs">
            {[["components",t('组件'),Object.keys(kinds).length+components.length],["templates",t('面板模板'),templates.length+1]].map(([id,label,count])=>
              <button className="os-plain" type="button" key={id} aria-pressed={tab===id} onClick={()=>{if (id!==tab) leave(()=>{reset();setTab(id)})}}>
                {label}<span className="os-count">{count}</span>
              </button>)}
          </div>
          {tab==='components' && <button type="button" className="ob-btn ob-primary" onClick={()=>design()}><Icon name="plus"/>{t('新建组件')}</button>}
          {tab==='templates'&&<button type="button" className="ob-btn ob-primary" onClick={()=>designPreset()}><Icon name="plus"/>{t('设计面板预设')}</button>}
        </div>
        {tab==='templates' ? <Templates {...{t,project,remove,pending,reset,designPreset,leave}} items={templates} message={!deleting && message}
          apply={applyPreset && ((id,mode)=>run('apply',()=>applyPreset(id,mode)))}
          save={title=>{confirm(null); return run('template',()=>save({action:'template.save',project:project.id,revision:project.revision,title}),t('已保存模板'))}}/>
        : <>
          {!deleting && message}
          <div className="os-line"><strong>{t('内置组件')}</strong>{!project && <span className="os-hint">{t('打开工程后，可以把组件插入面板。')}</span>}</div>
          <div className="os-builtins">
            {Object.entries(kinds).map(([kind,k])=><div className="os-built" key={kind}>
              <Diagram kind={kind}/>
              <div className="os-line"><strong>{t(k.name)}</strong>
                {k.fields && <button type="button" className="os-plain os-customize" title={t('复制为新组件')}
                  aria-label={`${t('自定义字段')} ${t(k.name)} · ${t('复制为新组件')}`}
                  onClick={()=>design({kind,title:t(k.name),fields:k.fields,limit:k.limit,accent:false},true)}>
                  <Icon name="copy" size={13}/>{t('自定义字段')}
                </button>}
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
                  <div className="os-hint">{t(k.name)} · {item.fields.length} {t('个字段')}{paginated(item)&&` · ${t('每页条数')} ${item.limit}`}</div>
                </div>
                {deleting===item.id?remove(item,'component'):<div className="os-actions">
                  <button type="button" className="ob-btn ob-quiet os-edit" aria-label={`${t('编辑组件')} ${item.title}`} onClick={()=>design(item)}>
                    <Icon name="edit" size={14}/>{t('编辑组件')}
                  </button>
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
