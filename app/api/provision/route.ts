import {cloud,pharmacist,digest,token,problem} from '../../../lib/cloud.mjs'
export async function POST(req:Request){
 try{
 await pharmacist(req)
 const {device_id,public_key,source}=await req.json()
 if(!/^vch_[0-9a-f]{12}$/.test(device_id)||!/^04[0-9a-f]{128}$/.test(public_key)||!['simulated','measured'].includes(source))return new Response(null,{status:400})
 const prior=await cloud('devices?device_id=eq.'+device_id)
 if(prior.length)return Response.json({error:'Device already provisioned. Use its existing relay token.'},{status:409})
 const secret=token()
 await cloud('devices',{method:'POST',body:JSON.stringify({device_id,public_key,source,token_hash:digest(secret),approved:true})})
 return Response.json({relay_token:secret,device_id})
 }catch(e){return problem(e)}
}

