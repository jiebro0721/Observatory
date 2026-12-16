import { preserveSidebar } from '../server/board-layout.js'
import { planTemplate } from '../server/template-plan.js'

const names={cards:'资料卡',notes:'便签',table:'对照表',path:'路径图',timeline:'时间线预设'}

// The library limits titles to 48 UTF-16 code units. Leave room for the
// translated suffix and never split the last character in the source name.
export function copyTitle(title,t){
  const suffix=` · ${t('副本')}`
  return title.slice(0,48-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+suffix
}

export function previewPreset(current,template,choice){
  const plans={append:planTemplate(current,template,'append'),replace:planTemplate(current,template,'replace')}
  // A failed append must never turn the primary action into a replacement.
  const mode=plans[choice]?.slots?choice:null
  const plan=plans[mode]
  const kept=new Set(plan?.slots.filter(slot=>!slot.added).map(slot=>slot.widget))
  const after=plan&&{columns:plan.columns,boards:plan.boards,sideIndependent:plan.sideIndependent,
    widgets:plan.slots.map(slot=>slot.widget)}
  return {plans,mode,plan,kept,after}
}

export const sameLayout=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b)

export function beginPreset(source={}){
  const layout=structuredClone(source.layout??{columns:2,widgets:[]})
  for(const w of layout.widgets)w.id??=crypto.randomUUID().replaceAll('-','')
  return {id:'preset',layout,history:[],redo:[],records:[],revision:1}
}

// Editor-only identities never become real instances. The server resolves
// snapshots again from the originating preset or the current personal library.
export function updatePreset(p,input,library,t=x=>x){
  const {action,layout}=input
  const next={...p,revision:p.revision+1}
  if(action==='undo'||action==='redo'){
    const from=action==='undo'?'history':'redo',to=from==='history'?'redo':'history'
    if(!p[from].length)return p
    return {...next,layout:p[from][0],[from]:p[from].slice(1),[to]:[p.layout,...p[to]].slice(0,30)}
  }
  if(action!=='layout')throw new Error(t('预设仅保存布局'))
  const widgets=layout.widgets.map(w=>{
    if(w.id)return w
    const copy=p.layout.widgets.find(x=>x.id===w.copyOf)
    const component=copy?.component??library.components.find(c=>c.id===w.type)
    if(!component&&!Object.hasOwn(names,w.type))throw new Error(t('组件已移出个人库，请重新选择'))
    const {copyOf,...source}=w
    // Sidebar paste supplies only the new position. Preserve the source's
    // separate zoom and path just as a project paste does.
    if(copy?.side&&source.side)source.side={...copy.side,...source.side}
    return {...copy,...source,...(copy?{copyOf:copy.copyOf??copy.id}:{}),id:crypto.randomUUID().replaceAll('-',''),locked:false,type:w.type,
      title:w.title||copy?.title||component?.title||t(names[w.type]),...(component?{component}:{})}
  })
  const saved=preserveSidebar(p,{...layout,widgets})
  if(sameLayout(saved,p.layout))return p
  return {...next,layout:saved,history:[p.layout,...p.history].slice(0,30),redo:[]}
}
