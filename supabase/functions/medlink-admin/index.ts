import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});

async function notifyPatient(admin:ReturnType<typeof createClient>,userId:string,status:string){
 const [{data:prefs},{data:devices}]=await Promise.all([
  admin.from('notification_preferences').select('appointment_updates').eq('user_id',userId).maybeSingle(),
  admin.from('device_push_tokens').select('expo_push_token').eq('user_id',userId)
 ]);
 if(prefs?.appointment_updates===false||!devices?.length)return;
 const msg={title:'MEDLINK · Consulta',body:status==='confirmed'?'O seu pedido de consulta foi confirmado.':'O seu pedido de consulta foi recusado. Consulte a aplicação para mais informações.',sound:'default',channelId:'default',priority:'high',data:{url:'/(tabs)/appointments',type:'appointment_status',status}};
 for(let i=0;i<devices.length;i+=100)await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(devices.slice(i,i+100).map((d:{expo_push_token:string})=>({...msg,to:d.expo_push_token})))});
}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const authorization=req.headers.get('Authorization'),url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!authorization||!url||!anon||!service)return json({error:'Server configuration or authentication missing.'},500);
 const token=authorization.replace(/^Bearer\s+/i,'');
 const authClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await authClient.auth.getUser(token);
 if(authError||!auth.user)return json({error:'Sessão inválida.'},401);
 let payload:{action?:string;professional_id?:string;facility_id?:string;appointment_id?:string;decision?:string;document_kind?:string;document_id?:string};
 try{payload=await req.json()}catch{return json({error:'Corpo JSON inválido.'},400)}
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:role,error:roleError}=await admin.rpc('medlink_admin_role_for_user',{p_user_id:auth.user.id});
 if(roleError||!role)return json({error:'Acesso reservado à administração MEDLINK.'},403);
 if(payload.action==='initialize_document_storage'){
  const bucketName='medlink-verification-documents';
  const {data:bucket}=await admin.storage.getBucket(bucketName);
  if(bucket && bucket.public)return json({error:'O bucket de documentos existe mas está público. Corrija a configuração antes de continuar.'},409);
  if(!bucket){
   const {error:createError}=await admin.storage.createBucket(bucketName,{public:false,fileSizeLimit:10485760,allowedMimeTypes:['application/pdf','image/jpeg','image/png']});
   if(createError)return json({error:'Não foi possível criar o armazenamento privado de documentos.'},500);
  }
  return json({success:true,alreadyExists:Boolean(bucket)});
 }
 if(payload.action==='verification_document_url'){
  if(!payload.document_id||!['professional','facility'].includes(payload.document_kind??''))return json({error:'Documento inválido.'},400);
  const {data:path,error:pathError}=await admin.rpc('medlink_admin_verification_document_path',{p_document_kind:payload.document_kind,p_document_id:payload.document_id,p_admin_id:auth.user.id});
  if(pathError||!path)return json({error:'Não existe documento pendente associado a este pedido.'},404);
  const {data:signed,error:signedError}=await admin.storage.from('medlink-verification-documents').createSignedUrl(path,300);
  if(signedError||!signed?.signedUrl)return json({error:'Não foi possível gerar o acesso temporário ao documento.'},500);
  return json({signedUrl:signed.signedUrl,expiresIn:300});
 }
 if(payload.action==='whoami')return json({isAdmin:true,role,email:auth.user.email??null});
 if(payload.action==='dashboard'){
  const {data,error}=await admin.rpc('medlink_admin_dashboard',{p_admin_id:auth.user.id});
  if(error)return json({error:'Não foi possível carregar o painel de administração.'},500);
  return json(data??{});
 }
 if(payload.action==='review_professional'){
  if(!payload.professional_id||!['approved','rejected'].includes(payload.decision??''))return json({error:'Decisão ou profissional inválido.'},400);
  const {data,error}=await admin.rpc('medlink_admin_review_professional',{p_professional_id:payload.professional_id,p_decision:payload.decision,p_reviewer_id:auth.user.id,p_internal_notes:null});
  if(error)return json({error:error.message?.includes('credential_document_required')?'Anexe o documento de credencial antes de aprovar.':'Não foi possível actualizar a verificação.'},error.message?.includes('credential_document_required')?422:500);
  if(!data)return json({error:'O pedido já foi analisado ou não existe.'},409);
  return json({success:true});
 }
 if(payload.action==='review_facility'){
  if(!payload.facility_id||!['active','suspended'].includes(payload.decision??''))return json({error:'Decisão ou unidade inválida.'},400);
  const {data,error}=await admin.rpc('medlink_admin_set_facility_status',{p_facility_id:payload.facility_id,p_status:payload.decision,p_reviewer_id:auth.user.id});
  if(error){const missing=error.message?.includes('facility_document_required');return json({error:missing?'Anexe e submeta o documento legal da unidade antes de a activar.':'Não foi possível actualizar a unidade.'},missing?422:500);}
  if(!data)return json({error:'A unidade já foi analisada ou não existe.'},409);
  return json({success:true});
 }
 if(payload.action==='set_appointment_status'){
  if(!payload.appointment_id||!['confirmed','rejected'].includes(payload.decision??''))return json({error:'Decisão ou consulta inválida.'},400);
  const {data:patientId,error}=await admin.rpc('medlink_admin_set_appointment_status',{p_appointment_id:payload.appointment_id,p_status:payload.decision,p_reviewer_id:auth.user.id});
  if(error)return json({error:'Não foi possível actualizar o pedido de consulta.'},500);
  if(!patientId)return json({error:'O pedido já foi tratado ou não existe.'},409);
  await notifyPatient(admin,patientId,payload.decision!);
  return json({success:true,notificationAttempted:true});
 }
 return json({error:'Acção não suportada.'},400);
});