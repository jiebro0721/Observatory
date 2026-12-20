import { conditionFields, validDesignField } from '../server/design.js'

export const canEditField=key=>validDesignField(key) && key!=='explanation'

export function fieldValue(record, key) {
  if (!validDesignField(key) && !conditionFields.includes(key)) return ''
  const custom=key.startsWith('values.')
  if (custom && (!record || !Object.hasOwn(record,'values'))) return ''
  const data=custom ? record?.values : record, name=custom ? key.slice(7) : key
  if (!data || !Object.hasOwn(data,name)) return ''
  const value=data[name]
  if (key==='explanation') return typeof value==='string' && value.trim() ? value : ''
  return ['string','boolean','number'].includes(typeof value) ? String(value) : ''
}

// The host also offers a bulk read when the record id is omitted. No live
// controls may dispatch without an explicit record. The editor's private
// sample uses local callbacks and cannot be selected through the design JSON.
export function canInteract(record, readOnly, disabled, sample) {
  return !readOnly && !disabled && (sample===true || (typeof record?.id==='string' && !!record.id.trim()))
}

export function editValue(type,value) {
  if (type && value==='') return null
  if (type==='number') {
    const number=Number(value)
    if (!Number.isFinite(number) || !value.trim()) throw new Error('字段值无效')
    return number
  }
  if (type==='boolean') {
    if (!['true','false'].includes(value)) throw new Error('字段值无效')
    return value==='true'
  }
  return value
}

// One private worker per click. Project only the operands for this condition.
// Neither a record identifier, a field name, nor action capabilities cross the port.
export function operands(rule, record, checked) {
  return [rule.match, rule.when.map(({op,field,value=''})=>{
    let actual=field==='checked' ? String(!!checked) : fieldValue(record,field)
    if (op==='empty' || op==='filled') actual=actual ? '1' : ''
    if (actual.length>12000) throw new Error('条件值过长')
    return [op,actual,value]
  })]
}

// Self-contained, loop-bounded interpreter. This is static application code.
// No input is interpolated into worker source. Invalid packets fail closed.
export function decide(packet) {
  if (!Array.isArray(packet) || packet.length!==2) return null
  const [match, tests]=packet
  if (!['all','any'].includes(match) || !Array.isArray(tests) || tests.length>6) return null
  let passed=0
  for (const tuple of tests) {
    if (!Array.isArray(tuple) || tuple.length!==3) return null
    const [op,a,b]=tuple
    if (typeof a!=='string' || a.length>12000 || typeof b!=='string' || b.length>120) return null
    let yes
    switch (op) {
      case 'empty': yes=a===''; break
      case 'filled': yes=a!==''; break
      case 'eq': yes=a===b; break
      case 'ne': yes=a!==b; break
      case 'contains': yes=a.includes(b); break
      case 'gt': case 'gte': case 'lt': case 'lte': {
        const left=Number(a), right=Number(b)
        yes=!!a.trim() && !!b.trim() && Number.isFinite(left) && Number.isFinite(right) &&
          (op==='gt' ? left>right : op==='gte' ? left>=right : op==='lt' ? left<right : left<=right)
        break
      }
      default: return null
    }
    if (yes) passed++
  }
  return !tests.length || (match==='all' ? passed===tests.length : passed>0)
}

export const conditionWorkerSource=`self.onmessage = ({data}) => self.postMessage((${decide.toString()})(data))`
let active=0

export function chooseActions(rule, record, checked, signal) {
  return new Promise((resolve,reject)=>{
    if (signal.aborted || active>=4) return reject(new Error('交互不可用'))
    const packet=operands(rule,record,checked)
    const url=URL.createObjectURL(new Blob([conditionWorkerSource],{type:'text/javascript'}))
    let worker,timer,done=false
    active++
    function finish(result) {
      if (done) return
      done=true
      active--
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker?.terminate()
      URL.revokeObjectURL(url)
      if (typeof result==='boolean' && !signal.aborted) resolve(result ? rule.then : rule.else)
      else reject(new Error('交互不可用'))
    }
    const cancel=()=>finish(null)
    try {
      worker=new Worker(url)
      signal.addEventListener('abort',cancel,{once:true})
      timer=setTimeout(cancel,1200)
      worker.onmessage=event=>finish(event.data)
      worker.onerror=worker.onmessageerror=cancel
      worker.postMessage(packet)
    } catch { cancel() }
  })
}

// Host operations are bound by the current card. No record/instance id or
// dynamic property name is supplied by the behavior, even after a branch.
export async function performActions(actions, {signal,onAction,detail,visibility}) {
  for (const command of actions) {
    if (signal.aborted) return false
    if (command==='read' || command==='star') {
      if (await onAction(command)===false) return false
    } else if (command==='detail') detail()
    else if (/^(?:show|hide|toggle):[\w-]{1,32}$/.test(command)) {
      const [operation,id]=command.split(':')
      visibility(operation,id)
    }
  }
  return true
}
