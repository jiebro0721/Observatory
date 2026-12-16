import { Icon } from './icons.jsx'
import { Canvas } from './canvas.jsx'

// Synthetic observation journal. Nothing here is a project, a search result
// or a real observation. The illustrations use only the host theme and SVG.
const phases=[
  ['眉月','日落后在西边低空看见一弯细月，右侧亮起。','第一晚','西侧阳台'],
  ['上弦月','半个月面被照亮。试着沿明暗交界线画下环形山的轮廓。','第五晚','学校操场'],
  ['盈凸月','亮面继续向左扩展。对照上一张手绘，标记出新出现的暗斑。','第九晚','学校操场'],
  ['满月','圆月从东边升起。把今天的圆盘与第一晚的弧线放在一起，看看亮面发生了什么变化。','第十二晚','西侧阳台'],
]
export const exampleEnglish={
  '月相观察手记':'Moon journal','示例面板':'Sample panel','返回首页':'Back home','用此布局新建':'Use this layout',
  '月相图册':'Moon sketches','观察时间线':'Observation timeline','日期和月相为虚构示例，不会写入工程。':'These dates and moon phases are fictional and will not be saved.',
  '点图卡或时间线上的日期，跳到另一处查看同一晚的记录。':'Choose a date on a card or the timeline to see that night in the other view.',
  '观察位置':'Observation site','第一晚':'Night 1','第五晚':'Night 5','第九晚':'Night 9','第十二晚':'Night 12',
  '西侧阳台':'West balcony','学校操场':'School field','眉月':'Waxing crescent','上弦月':'First quarter','盈凸月':'Waxing gibbous','满月':'Full moon',
  '日落后在西边低空看见一弯细月，右侧亮起。':'A thin crescent appeared low in the west after sunset. Its right edge was lit.',
  '半个月面被照亮。试着沿明暗交界线画下环形山的轮廓。':'Half the disk was lit. I sketched the craters along the boundary between light and shadow.',
  '亮面继续向左扩展。对照上一张手绘，标记出新出现的暗斑。':'Light spread to the left. I marked the new dark patches on my previous sketch.',
  '圆月从东边升起。把今天的圆盘与第一晚的弧线放在一起，看看亮面发生了什么变化。':'A full moon rose in the east. Compare the disk with the first crescent to see how the lit area changed.',
}

export function Moon({phase=3}){
  const cut=React.useId().replace(/[^a-z0-9_-]/gi,'')
  return <svg className="ob-moon" aria-hidden="true" viewBox="0 0 100 100" fill="currentColor">
    <defs><clipPath id={cut}><path d={['M50 6 A44 44 0 1 1 50 94 A31 44 0 0 0 50 6Z','M50 6 A44 44 0 1 1 50 94Z','M50 6 A44 44 0 1 1 50 94 A25 44 0 0 1 50 6Z','M50 6 A44 44 0 1 1 50 94 A44 44 0 1 1 50 6Z'][phase]}/></clipPath></defs>
    <circle cx="50" cy="50" r="44" fillOpacity=".09" stroke="currentColor" strokeOpacity=".38"/>
    <g clipPath={`url(#${cut})`}><circle cx="50" cy="50" r="44"/>
      <g fill="var(--ob-bg)" opacity=".29"><path d="M13 35q3-10 15-8 6-17 20-10 7 8 1 13 5 5 0 10l-4 6-11-4-4 7-5 2-3-5-6-2Z"/>
        <path d="M58 21q10-1 11 10l9 5 3 10-9 6-7-4-5 1-1-6 4-7-6-9Z"/>
        <circle cx="51" cy="56" r="6"/><circle cx="76" cy="62" r="8"/><circle cx="38" cy="79" r="4"/>
      </g>
      <g fill="none" stroke="var(--ob-bg)" strokeWidth=".9" opacity=".28">
        <path d="M39 78 24 58m16 19 9-10m-9 10 12 10M19 75l22 3 32 1"/>
        {[[35,29,7],[62,56,3],[73,75,5],[42,68,2],[18,51,3],[82,33,3]].map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r}/>)}</g>
    </g>
  </svg>
}

export function ExampleCover(){
  return <span className="ob-phase-strip" aria-hidden="true">{phases.map(([label],i)=><Moon key={label} phase={i}/>)}</span>
}

function Sketch({phase,t}){
  return <div className="ob-sketch" role="img" aria-label={t(phases[phase][0])}>
    <svg viewBox="0 0 420 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="currentColor">
      <ellipse cx="200" cy="80" rx="165" ry="51" transform="rotate(-14 200 80)" opacity=".18" strokeDasharray="3 5"/>
      {[[88,41],[117,86],[145,42],[287,68],[338,98],[379,57],[35,102]].map(([x,y],i)=><path key={i} d="M-3 0h6M0-3v6" transform={`translate(${x},${y}) scale(${i%3===0?1.1:.55})`} opacity=".6"/>)}
      <path d="M0 111 25 105 66 128 95 117 127 130 178 140 218 142 273 112 301 107 320 91 359 106 381 110 420 94V150H0Z" fill="currentColor" opacity=".11"/>
      <path d="M0 135 53 119 78 124 109 121 130 137 164 132 185 139 237 131 278 143 313 120 350 117 395 90 420 101V150H0Z" fill="currentColor" opacity=".19"/>
    </svg>
    <Moon phase={phase}/><span>{t(phases[phase][2])}</span>
  </div>
}

export function Example({t,back,open,selected,onSelect}){
  const project=React.useMemo(()=>({id:'example',revision:0,records:phases.map(([title,description,,site],i)=>{
    const day=[3,7,11,14][i],time=new Date(2026,3,day,19,30).getTime()
    return {id:`moon-${i}`,title:t(title),text:t(description),channel:t(site),author:'',manual:true,date:`2026-04-${String(day).padStart(2,'0')}`,
      image:'',url:'',created:time,updated:time,history:[],illustration:<Sketch phase={i} t={t}/>}
  }),layout:{columns:2,widgets:[{id:'sketches',type:'cards',title:t('月相图册')},{id:'times',type:'timeline',title:t('观察时间线')}]}}),[t])
  return <div className="ob-page ob-project ob-example">
    <div className="ob-flex ob-crumb"><button className="ob-btn ob-quiet" onClick={back}><Icon name="back"/>{t('返回首页')}</button>
      <span className="ob-grow"/><button className="ob-btn" onClick={()=>open('manual')}><Icon name="plus"/>{t('用此布局新建')}</button>
    </div>
    <div className="ob-flex ob-sample-label"><h1>{t('月相观察手记')}</h1><span className="ob-badge">{t('示例面板')}</span></div>
    <p className="ob-sample-intro">{t('点图卡或时间线上的日期，跳到另一处查看同一晚的记录。')} {t('日期和月相为虚构示例，不会写入工程。')}</p>
    <Canvas project={project} t={t} readOnly editing={false} open={open} selected={selected} onSelect={onSelect} filter="" drafts={{}}/>
  </div>
}
