import { viewHistory } from '../server/record-history.js'

export async function call(payload){
  let result
  try{
    const response=await fetch('/observatory/project',{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'content-type':'application/json','x-observatory':'workbench'},body:JSON.stringify(payload)})
    result=await response.json()
    if (response.ok===false && !result?.error) throw new Error()
  }catch{throw new Error('暂时无法连接观测站，请检查 DSH 后重试')}
  if(result?.error)throw new Error(result.error)
  return viewHistory(result?.value,false)
}
