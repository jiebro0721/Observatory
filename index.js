import { homedir } from 'node:os'
import { join } from 'node:path'
import { Workbench } from './server/workbench.js'
import { registerCommands } from './server/commands.js'
import { createRoutines } from './server/routines.js'
import { createAccess } from './server/access.js'
import { viewHistory } from './server/record-history.js'

export const inject=['webServer','tools','agents']

export function serve(call) {
  return async (req,res,peer)=>{
    function send(status,data) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(JSON.stringify(data))
    }
    if (req.method!=='POST' || peer?.principal?.kind!=='owner' || req.headers['x-observatory']!=='workbench'
        || !/^application\/json\b/i.test(req.headers['content-type']||'') || req.headers['sec-fetch-site']==='cross-site') {
      return send(403,{error:'请从已登录的本机 DSH 访问观测站'})
    }
    let input
    try {
      const chunks=[]
      let bytes=0
      for await (const chunk of req) {
        bytes+=chunk.length
        if (bytes>2*1024*1024) return send(413,{error:'请求过大，请拆分后重试'})
        chunks.push(chunk)
      }
      input=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch { return send(400,{error:'请求不完整，请重试'}) }
    try { send(200,{value:viewHistory(await call(input),true)}) }
    catch (error) { send(400,{error:error.message}) }
  }
}

export function apply(ctx) {
  const profile=(process.env.DSH_PROFILE || 'desktop').replace(/[^a-zA-Z0-9_-]/g,'_')
  const root=join(homedir(),'.observatory',profile)
  let desk, openError
  try { desk=new Workbench(root) } catch (error) { openError=error }
  const routines=desk && createRoutines(ctx,desk)
  const access=desk && createAccess(ctx,desk,routines)
  if (desk) ctx.effect(()=>()=>{try{access.dispose()}finally{desk.close()}})
  ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/observatory/project',auth:'required',handler:serve(p=>{
    if(openError)throw openError
    if(p.action==='access')return access.status(p.sessionId)
    return p.action==='routine'?routines.handle(p):desk.action(p)
  })}))
  if(desk)ctx.effect(()=>registerCommands(ctx,desk,access))
}
