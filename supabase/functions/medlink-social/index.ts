import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")??"";
const anon=Deno.env.get("SUPABASE_ANON_KEY")??"";
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Método não permitido."},405);
 if(!url||!anon||!service)return json({error:"Serviço social não configurado."},503);
 const authorization=req.headers.get("Authorization")??"";
 if(!authorization.startsWith("Bearer "))return json({error:"Sessão necessária."},401);
 const authClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await authClient.auth.getUser(authorization.slice(7));
 if(authError||!auth.user)return json({error:"Sessão inválida ou expirada."},401);
 const userId=auth.user.id;
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 let body:Record<string,any>={};try{body=await req.json()}catch{return json({error:"Pedido inválido."},400)}
 const displayNames=async(ids:string[])=>{
  const unique=[...new Set(ids.filter((v)=>typeof v==="string"&&v.length>0))].slice(0,100);
  if(!unique.length)return {};
  const {data:profiles}=await db.from("profiles").select("id,full_name").in("id",unique);
  const map:Record<string,string>={};
  for(const p of profiles??[]){if(p.full_name?.trim())map[p.id]=p.full_name.trim();}
  await Promise.all(unique.filter(id=>!map[id]).map(async id=>{
   const {data}=await db.auth.admin.getUserById(id);
   const meta=data?.user?.user_metadata??{};
   const name=typeof meta.full_name==="string"?meta.full_name.trim():"";
   const email=data?.user?.email??"";
   map[id]=name||email.split("@")[0]?.replace(/[._-]+/g," ").replace(/\b\w/g,(c:string)=>c.toUpperCase())||"Membro MEDLINK";
  }));
  return map;
 };
 const notify=async(target:string,actor:string,title:string,message:string,type:string,data:Record<string,string>)=>{
  await db.from("medlink_notifications").insert({user_id:target,actor_id:actor,title,body:message,notification_type:type,data});
  const {data:prefs}=await db.from("notification_preferences").select("chat_updates").eq("user_id",target).maybeSingle();
  if(prefs?.chat_updates===false)return;
  const {data:devices}=await db.from("device_push_tokens").select("expo_push_token").eq("user_id",target);
  for(const d of devices??[]){
   await fetch("https://exp.host/--/api/v2/push/send",{method:"POST",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({to:d.expo_push_token,title,body:message,sound:"default",priority:"high",data})}).catch(()=>undefined);
  }
 };
 const action=String(body.action??"");
 if(action==="resolve_profiles"){
  const ids=Array.isArray(body.user_ids)?body.user_ids.filter((v:unknown)=>typeof v==="string").slice(0,100):[];
  const names=await displayNames(ids);
  const {data:publicRows}=ids.length?await db.from("medlink_public_profiles").select("user_id,avatar_url").in("user_id",ids):{data:[]};
  const avatars:Record<string,string>={};
  for(const row of publicRows??[]){if(typeof row.avatar_url==="string"&&row.avatar_url.startsWith("https://"))avatars[row.user_id]=row.avatar_url;}
  return json({names,avatars});
 }
 if(action==="search_people"){
  const term=String(body.query??"").trim().replace(/[,%()]/g," ").replace(/\s+/g," ").slice(0,80);
  if(term.length<2)return json({people:[]});
  const {data:rows,error}=await db.from("profiles").select("id,full_name").neq("id",userId).ilike("full_name","%"+term+"%").order("full_name").limit(50);
  if(error)return json({error:"Não foi possível pesquisar utilizadores."},500);
  const ids=(rows??[]).map((p:any)=>p.id);
  const {data:relations}=await db.from("medlink_friend_requests").select("id,requester_id,addressee_id,status").or("requester_id.eq."+userId+",addressee_id.eq."+userId).in("status",["pending","accepted"]);
  const byOther=new Map((relations??[]).map((r:any)=>[r.requester_id===userId?r.addressee_id:r.requester_id,r]));
  const names=await displayNames(ids);
  const {data:publicRows}=ids.length?await db.from("medlink_public_profiles").select("user_id,avatar_url").in("user_id",ids):{data:[]};
  const avatarMap=new Map((publicRows??[]).map((p:any)=>[p.user_id,p.avatar_url]));
  return json({people:(rows??[]).map((p:any)=>{const r:any=byOther.get(p.id);return {id:p.id,name:names[p.id]??"Membro MEDLINK",avatar_url:avatarMap.get(p.id)??null,friendship_status:r?.status??"none",request_id:r?.id??null,request_direction:r?(r.requester_id===userId?"outgoing":"incoming"):null};})});
 }
 if(action==="resolve_social"){
  const {data:requests,error}=await db.from("medlink_friend_requests").select("id,requester_id,addressee_id,status,created_at").or("requester_id.eq."+userId+",addressee_id.eq."+userId).order("created_at",{ascending:false}).limit(200);
  if(error)return json({error:"Não foi possível carregar amizades."},500);
  const ids=[...new Set((requests??[]).map((r:any)=>r.requester_id===userId?r.addressee_id:r.requester_id))];
  const names=await displayNames(ids);
  const {data:publicRows}=ids.length?await db.from("medlink_public_profiles").select("user_id,avatar_url").in("user_id",ids):{data:[]};
  const avatarMap=new Map((publicRows??[]).map((p:any)=>[p.user_id,p.avatar_url]));
  const shape=(r:any)=>({id:r.id,user_id:r.requester_id===userId?r.addressee_id:r.requester_id,name:names[r.requester_id===userId?r.addressee_id:r.requester_id]??"Membro MEDLINK",avatar_url:avatarMap.get(r.requester_id===userId?r.addressee_id:r.requester_id)??null,created_at:r.created_at});
  const incoming=(requests??[]).filter((r:any)=>r.status==="pending"&&r.addressee_id===userId).map(shape);
  const outgoing=(requests??[]).filter((r:any)=>r.status==="pending"&&r.requester_id===userId).map(shape);
  const friends=(requests??[]).filter((r:any)=>r.status==="accepted").map(shape);
  const {data:notices}=await db.from("medlink_notifications").select("id,actor_id,title,body,notification_type,data,read_at,created_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(60);
  return json({incoming,outgoing,friends,notifications:notices??[]});
 }
 if(action==="send_friend_request"){
  const target=String(body.user_id??"");
  if(!target||target===userId)return json({error:"Utilizador inválido."},400);
  const {data:profile}=await db.from("profiles").select("id").eq("id",target).maybeSingle();
  if(!profile)return json({error:"Este utilizador não está disponível."},404);
  const {data:existing}=await db.from("medlink_friend_requests").select("id,requester_id,addressee_id,status").or("and(requester_id.eq."+userId+",addressee_id.eq."+target+"),and(requester_id.eq."+target+",addressee_id.eq."+userId+")").maybeSingle();
  if(existing?.status==="accepted")return json({error:"Já são amigos."},409);
  if(existing?.status==="pending")return json({error:existing.addressee_id===userId?"Este utilizador já lhe enviou um pedido. Consulte os pedidos recebidos.":"O pedido de amizade já foi enviado."},409);
  if(existing?.status==="rejected"){
   await db.from("medlink_friend_requests").delete().eq("id",existing.id);
  }
  const {data:created,error}=await db.from("medlink_friend_requests").insert({requester_id:userId,addressee_id:target}).select("id").single();
  if(error)return json({error:"Não foi possível enviar o pedido. Tente novamente."},409);
  const {names}= {names:await displayNames([userId])};
  await notify(target,userId,"Novo pedido de amizade",(names as Record<string,string>)[userId]+" quer ligar-se a si no MEDLINK.","friend_request",{type:"friend_request",request_id:created.id});
  return json({success:true,request_id:created.id});
 }
 if(action==="respond_friend_request"){
  const requestId=String(body.request_id??""),decision=String(body.decision??"");
  if(!requestId||!["accepted","rejected"].includes(decision))return json({error:"Resposta inválida."},400);
  const {data:request,error}=await db.from("medlink_friend_requests").update({status:decision,updated_at:new Date().toISOString()}).eq("id",requestId).eq("addressee_id",userId).eq("status","pending").select("requester_id").maybeSingle();
  if(error||!request)return json({error:"Pedido não encontrado ou já respondido."},409);
  const names=await displayNames([userId]);
  await notify(request.requester_id,userId,decision==="accepted"?"Pedido de amizade aceite":"Pedido de amizade recusado",decision==="accepted"?(names[userId]??"Um utilizador")+" aceitou o seu pedido de amizade.":"O seu pedido de amizade não foi aceite.","friend_response",{type:"friend_response",status:decision});
  return json({success:true});
 }
 if(action==="start_friend_chat"){
  const target=String(body.user_id??"");
  if(!target||target===userId)return json({error:"Utilizador inválido."},400);
  const {data:friendship}=await db.from("medlink_friend_requests").select("id").eq("status","accepted").or("and(requester_id.eq."+userId+",addressee_id.eq."+target+"),and(requester_id.eq."+target+",addressee_id.eq."+userId+")").maybeSingle();
  if(!friendship)return json({error:"Só pode iniciar uma conversa directa com uma amizade confirmada."},403);
  const {data:existing}=await db.from("health_private_conversations").select("id").is("source_post_id",null).or("and(patient_id.eq."+userId+",professional_user_id.eq."+target+"),and(patient_id.eq."+target+",professional_user_id.eq."+userId+")").maybeSingle();
  if(existing)return json({conversation_id:existing.id});
  const {data:created,error}=await db.from("health_private_conversations").insert({patient_id:userId,professional_user_id:target,source_post_id:null}).select("id").single();
  if(error||!created)return json({error:"Não foi possível abrir a conversa privada."},500);
  return json({conversation_id:created.id});
 }
 if(action==="list_suggestions"){
  const kind=String(body.kind??"people");
  const term=String(body.query??"").trim().replace(/[,%()]/g," ").replace(/\s+/g," ").slice(0,80);
  const {data:relations,error:relError}=await db.from("medlink_friend_requests").select("requester_id,addressee_id,status").or("requester_id.eq."+userId+",addressee_id.eq."+userId).in("status",["pending","accepted"]);
  if(relError)return json({error:"Não foi possível carregar relações."},500);
  const excluded=new Set<string>([userId]);
  for(const r of relations??[])excluded.add(r.requester_id===userId?r.addressee_id:r.requester_id);
  const [{data:blocks,error:blockError},{data:dismissals,error:dismissError}]=await Promise.all([
   db.from("medlink_user_blocks").select("blocked_user_id").eq("blocker_id",userId),
   db.from("medlink_suggestion_dismissals").select("dismissed_user_id").eq("user_id",userId)
  ]);
  if(blockError||dismissError)return json({error:"Não foi possível filtrar sugestões."},500);
  for(const r of blocks??[])excluded.add(r.blocked_user_id);
  for(const r of dismissals??[])excluded.add(r.dismissed_user_id);
  const {data:profiles,error}=await db.from("profiles").select("id,full_name").neq("id",userId).ilike("full_name",term?"%"+term+"%":"%").order("full_name").limit(100);
  if(error)return json({error:"Não foi possível carregar sugestões."},500);
  const candidates=(profiles??[]).filter((p:any)=>!excluded.has(p.id));
  const ids=candidates.map((p:any)=>p.id);
  const {data:publicRows}=ids.length?await db.from("medlink_public_profiles").select("user_id,avatar_url,role,bio,province,municipality").in("user_id",ids):{data:[]};
  const publicMap=new Map((publicRows??[]).map((p:any)=>[p.user_id,p]));
  const names=await displayNames(ids);
  const people=candidates.map((p:any)=>{
   const extra:any=publicMap.get(p.id)??{};
   return {id:p.id,name:names[p.id]??"Membro MEDLINK",avatar_url:extra.avatar_url??null,role:extra.role??null,bio:extra.bio??null,province:extra.province??null,municipality:extra.municipality??null};
  }).filter((p:any)=>kind!=="professionals"||!!p.role);
  return json({people});
 }
 if(action==="save_public_profile"){
  const value=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):null;
  const avatar=value(body.avatar_url,1000),role=value(body.role,100),bio=value(body.bio,500),province=value(body.province,100),municipality=value(body.municipality,100);
  if(avatar&&!avatar.startsWith("https://"))return json({error:"A fotografia deve usar um endereço HTTPS."},400);
  const {error}=await db.from("medlink_public_profiles").upsert({user_id:userId,avatar_url:avatar||null,role:role||null,bio:bio||null,province:province||null,municipality:municipality||null,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(error)return json({error:"Não foi possível guardar o perfil público."},500);
  return json({success:true});
 }
 if(action==="get_public_profile"){
  const target=String(body.user_id??"");
  if(!target)return json({error:"Perfil inválido."},400);
  const [{data:base},{data:extra}]=await Promise.all([
   db.from("profiles").select("id,full_name").eq("id",target).maybeSingle(),
   db.from("medlink_public_profiles").select("user_id,avatar_url,role,bio,province,municipality").eq("user_id",target).maybeSingle()
  ]);
  if(!base)return json({error:"Perfil não encontrado."},404);
  const names=await displayNames([target]);
  return json({profile:{id:target,name:names[target]??"Membro MEDLINK",...(extra??{})}});
 }
 if(action==="dismiss_suggestion"){
  const target=String(body.user_id??"");
  if(!target||target===userId)return json({error:"Utilizador inválido."},400);
  const {error}=await db.from("medlink_suggestion_dismissals").upsert({user_id:userId,dismissed_user_id:target},{onConflict:"user_id,dismissed_user_id"});
  if(error)return json({error:"Não foi possível dispensar a sugestão."},500);
  return json({success:true});
 }
 if(action==="block_user"){
  const target=String(body.user_id??"");
  if(!target||target===userId)return json({error:"Utilizador inválido."},400);
  const {error}=await db.from("medlink_user_blocks").upsert({blocker_id:userId,blocked_user_id:target},{onConflict:"blocker_id,blocked_user_id"});
  if(error)return json({error:"Não foi possível bloquear este utilizador."},500);
  return json({success:true});
 }
 if(action==="unblock_user"){
  const target=String(body.user_id??"");
  if(!target)return json({error:"Utilizador inválido."},400);
  const {error}=await db.from("medlink_user_blocks").delete().eq("blocker_id",userId).eq("blocked_user_id",target);
  if(error)return json({error:"Não foi possível desbloquear este utilizador."},500);
  return json({success:true});
 }
 if(action==="mark_notification_read"){
  const id=String(body.notification_id??"");
  const {error}=await db.from("medlink_notifications").update({read_at:new Date().toISOString()}).eq("id",id).eq("user_id",userId);
  if(error)return json({error:"Não foi possível actualizar a notificação."},500);
  return json({success:true});
 }
 if(action==="mark_all_notifications_read"){
  const {error}=await db.from("medlink_notifications").update({read_at:new Date().toISOString()}).eq("user_id",userId).is("read_at",null);
  if(error)return json({error:"Não foi possível actualizar as notificações."},500);
  return json({success:true});
 }
 if(action==="report_post"){
  const postId=String(body.post_id??""),reason=String(body.reason??"Conteúdo inadequado").trim().slice(0,300);
  if(!postId||reason.length<3)return json({error:"Denúncia inválida."},400);
  const {error}=await db.from("health_feed_reports").insert({post_id:postId,reporter_id:userId,reason});
  if(error?.code==="23505")return json({error:"Já denunciou esta publicação."},409);
  if(error)return json({error:"Não foi possível enviar a denúncia."},500);
  return json({success:true});
 }
 return json({error:"Acção não suportada."},400);
});