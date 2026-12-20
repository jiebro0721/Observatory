import { backgrounds, colors, conditionFields, designFields, designLimits, operators, validDesignField } from '../server/design.js'
import { actionLabels, clamp, fieldLabels, findNode, nodeName, parentOptions, transformNode } from './design-model.js'
import { Icon } from './icons.jsx'

const labels={none:'透明',card:'卡片底色',soft:'浅色',tint:'淡强调色',accent:'强调色',ink:'正文色',line:'分隔色',muted:'次要文字色',base:'页面底色',
  free:'自由布局',row:'水平排列',column:'垂直排列',left:'左对齐',center:'居中',right:'右对齐',cover:'铺满',contain:'完整显示',
  rect:'矩形',ellipse:'椭圆',diamond:'菱形',horizontal:'水平',vertical:'垂直',rising:'右上',falling:'右下',
  all:'全部满足',any:'任一满足',eq:'等于',ne:'不等于',contains:'包含',gt:'大于',gte:'大于等于',lt:'小于',lte:'小于等于',empty:'为空',filled:'有值'}

function NumberInput({name,value,min,max,change,disabled}) {
  const [draft,setDraft]=React.useState(null)
  function commit(e) {
    const number=e.target.valueAsNumber
    if (Number.isFinite(number)) {
      const next=clamp(number,min,max)
      if (next!==value) change(next)
    }
    setDraft(null)
  }
  return <label className="od-input">{name}
    <input className="ob-field" type="number" value={draft??value} min={min} max={max} disabled={disabled}
      onChange={e=>setDraft(e.target.value)} onBlur={commit}
      onKeyDown={e=>{
        if (e.key==='Enter') {e.preventDefault();e.target.blur()}
        if (e.key==='Escape') {e.stopPropagation();e.preventDefault();setDraft(null)}
      }}/>
  </label>
}

function Choice({t,name,options,value,change,focus}) {
  return <label className="od-input">{t(name)}
    <select className="ob-field" ref={focus} value={value} onChange={e=>change(e.target.value)}>
      {options.map(key=><option value={key} key={key}>{t(labels[key])}</option>)}
    </select>
  </label>
}

function FieldChoice({t,fields,condition,value,change,focus}) {
  const options=condition ? [...conditionFields,...designFields] : designFields
  const known=options.includes(value)||fields.some(f=>'values.'+f.id===value)
  const [manual,setManual]=React.useState(!known)
  const [key,setKey]=React.useState(()=>known ? '' : value.slice(7))
  const custom=manual||!known
  return <>
    <label className="od-input">{t(condition?'判断字段':'绑定字段')}
      <select ref={focus} className="ob-field" value={custom?'custom':value} onChange={e=>{
        const field=e.target.value
        setManual(field==='custom')
        if (field!=='custom') change(field)
        else if (validDesignField('values.'+key)) change('values.'+key)
      }}>
        {options.map(k=><option key={k} value={k}>{t(fieldLabels[k])}</option>)}
        {fields.map(f=><option key={'values.'+f.id} value={'values.'+f.id}>{f.name}</option>)}
        <option value="custom">{t('填写字段编号')}</option>
      </select>
    </label>
    {custom && <label className="od-input od-wide">{t('字段编号')}
      <input className="ob-field" value={key} aria-invalid={!validDesignField('values.'+key)} required
        maxLength={71} placeholder={t('输入自定义字段编号')} ref={element=>{
          element?.setCustomValidity(validDesignField('values.'+key)?'':t('请填写有效的字段编号'))
        }} onChange={e=>{
          const next=e.target.value.replace(/^values\./,'')
          setKey(next)
          if (validDesignField('values.'+next)) change('values.'+next)
        }}/>
    </label>}
  </>
}

function MiniButton({label,icon,onClick,disabled}) {
  return <button type="button" className="ob-btn ob-quiet od-mini" title={label} aria-label={label}
    onClick={onClick} disabled={disabled}><Icon name={icon} size={14}/></button>
}

function Actions({t,nodes,actions,change,label}) {
  function replace(index,command) { change(actions.map((value,i)=>i===index?command:value)) }
  function up(i) {
    const next=actions.slice()
    next.splice(i-1,0,...next.splice(i,1))
    change(next)
  }
  return <div className="od-rules">
    <div className="od-row"><strong>{label}</strong>
      <button type="button" className="ob-btn ob-quiet" disabled={actions.length>=designLimits.actions}
        onClick={()=>change([...actions,'detail'])}><Icon name="plus" size={13}/>{t('添加动作')}</button>
    </div>
    {actions.map((entry,i)=>{
      const [op,id]=entry.split(':')
      return <div className="od-row od-action" key={i}>
        <select className="ob-field" aria-label={`${label} ${i+1}`} value={op} onChange={e=>{
          const value=e.target.value
          replace(i,['show','hide','toggle'].includes(value)?`${value}:${id||nodes[0].id}`:value)
        }}>
          {Object.keys(actionLabels).map(key=><option value={key} key={key}>{t(actionLabels[key])}</option>)}
        </select>
        {id && <select className="ob-field" aria-label={t('目标元素')} value={id} onChange={e=>replace(i,`${op}:${e.target.value}`)}>
          {nodes.map(n=><option key={n.id} value={n.id}>{nodeName(n,t)}</option>)}
        </select>}
        {actions.length>1 && <MiniButton label={t('上移')} icon="up" disabled={!i} onClick={()=>up(i)}/>}
        <MiniButton label={t('移除动作')} icon="close" onClick={()=>change(actions.filter((_,at)=>i!==at))}/>
      </div>
    })}
  </div>
}

function Interaction({t,fields,nodes,rule,change}) {
  const {when,match}=rule
  function replace(i,patch) {
    const next={...when[i],...patch}
    if (['empty','filled'].includes(next.op)) delete next.value
    else if (next.value===undefined) next.value=''
    change({when:when.map((test,index)=>i===index?next:test)})
  }
  return <section className="od-behavior">
    <div className="od-row"><strong>{t('点击交互')}</strong>
      <button type="button" className="ob-btn ob-quiet" disabled={when.length>=designLimits.tests}
        onClick={()=>change({when:[...when,{field:'unread',op:'eq',value:'true'}]})}>
        <Icon name="plus" size={13}/>{t('添加条件')}</button>
    </div>
    {when.length>1 && <Choice {...{t}} name="组合条件" options={['all','any']} value={match} change={match=>change({match})}/>}
    {when.map(({field,op,value},i)=><div key={`${when.length}-${i}`} className="od-conditions">
      <FieldChoice {...{t,fields}} condition value={field} change={field=>replace(i,{field})}/>
      <Choice t={t} name="比较" options={operators} value={op} change={op=>replace(i,{op})}/>
      <div className="od-row od-wide">
        {value!==undefined && <input type="text" className="ob-field" aria-label={t('比较值')} placeholder={t('比较值')}
          maxLength={120} value={value} onChange={e=>replace(i,{value:e.target.value})}/>}
        <MiniButton label={t('移除条件')} icon="close" onClick={()=>change({when:when.filter((_,at)=>at!==i)})}/>
      </div>
    </div>)}
    <Actions {...{t,nodes}} label={t(when.length?'条件成立':'执行动作')} actions={rule.then} change={then=>change({then})}/>
    {when.length>0 && <Actions {...{t,nodes}} label={t('否则')} actions={rule.else} change={actions=>change({else:actions})}/>}
    <p className="ob-meta">{t('只操作当前资料。开关和状态用 true 或 false，大小比较只接受数字。')}</p>
  </section>
}

export function Inspector({t,fields,design,node,patch,focus}) {
  const target=node||design
  const parent=findNode(design,node?.parent)||design
  const free=parent.layout==='free'
  const number=(key,name,min,max,disabled=false)=><NumberInput {...{min,max,disabled}} value={target[key]}
    name={t(name)} change={v=>patch({[key]:v})}/>
  const choice=(key,name,options,first=false)=><Choice t={t} focus={first?focus:undefined} options={options}
    name={name} value={target[key]} change={v=>patch({[key]:v})}/>
  const checkbox=(key,label)=><label className="od-check"><input type="checkbox" checked={!!target[key]}
    onChange={e=>patch({[key]:e.target.checked})}/>{t(label)}</label>
  return <div className="od-inspector">
    {node && <label className="od-input">{t('父容器')}
      <select className="ob-field" value={node.parent||''} onChange={e=>{
        const parent=e.target.value||undefined
        patch({...transformNode(node,findNode(design,parent)||design,'',0,0),parent})
      }}>
        <option value="">{t('卡片根容器')}</option>
        {parentOptions(design,node).map(n=><option value={n.id} key={n.id}>{nodeName(n,t)}</option>)}
      </select></label>}
    {target.text!==undefined && <label className="od-input">{t('文字')}
      <textarea ref={focus} rows={target.type==='text'?2:1} className="ob-field" value={target.text}
        maxLength={500} onChange={e=>patch({text:e.target.value})}/></label>}
    {target.type==='field' && <FieldChoice {...{t,fields,focus}} value={target.field} change={field=>patch({field})}/>}
    {target.field==='explanation' && <p className="ob-meta">{t('资料说明只读，可用 /ob organize 更新。')}</p>}
    {target.type==='image' && <p className="ob-meta">{t('显示当前资料的图片，远程图片由读者点击加载。')}</p>}
    <div className="od-geometry">
      {node ? <>{number('x','X',0,1600,!free)}{number('y','Y',0,1600,!free)}{number('w','宽',2,1600)}{number('h','高',2,1600)}</>
        : <>{number('width','默认宽度',...designLimits.width)}{number('height','默认高度',...designLimits.height)}</>}
    </div>
    <div className="od-pair">
      {target.layout && <>
        <div className="od-wide">{choice('layout','布局',['free','row','column'],true)}</div>
        {number('padding','内边距',0,80)}{number('gap','间距',0,80,target.layout==='free')}
      </>}
      {target.shape && choice('shape','形状',['rect','ellipse','diamond'],true)}
      {target.direction && <>{choice('direction','方向',['horizontal','vertical','rising','falling'],true)}
        {number('thickness','线宽',1,24)}</>}
      {target.fit && choice('fit','图片裁切',['cover','contain'],true)}
      {choice('background','底色',backgrounds)}
      {number('radius','圆角',0,120)}
      {target.color && choice('color','颜色',colors)}
      {target.size && <>{number('size','字号',8,96)}{choice('align','对齐',['left','center','right'])}{checkbox('bold','加粗')}</>}
      {node && checkbox('hidden','初始隐藏')}
    </div>
    {node?.interaction && <Interaction {...{t,fields}} nodes={design.nodes} rule={node.interaction}
      change={values=>patch({interaction:{...node.interaction,...values}})}/>}
  </div>
}
