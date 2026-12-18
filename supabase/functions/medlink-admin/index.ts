import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const PAYMENT_NUMBER = '+244976848444';

async function notifyPatient(admin:ReturnType<typeof createClient>,userId:string,status:string){
 const [{data:prefs},{data:devices}]=await Promise.all([
  admin.from('notification_preferences').select('appointment_updates').eq('user_id',userId).maybeSingle(),
  admin.from('device_push_tokens').select('expo_push_token').eq('user_id',userId)
 ]);
 if(prefs?.appointment_updates===false||!devices?.length)return;
 const msg={title:'MEDLINK · Consulta',body:status==='confirmed'?'O seu pedido de consulta foi confirmado.':'O seu pedido de consulta foi recusado. Consulte a aplicação para mais informações.',sound:'default',channelId:'default',priority:'high',data:{url:'/(tabs)/appointments',type:'appointment_status',status}};
 for(let i=0;i<devices.length;i+=100)await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(devices.slice(i,i+100).map((d:{expo_push_token:string})=>({...msg,to:d.expo_push_token})))});
}
async function notifyUser(admin:ReturnType<typeof createClient>,userId:string,title:string,body:string,data:Record<string,string>){
 await admin.from('medlink_notifications').insert({user_id:userId,title,body,notification_type:String(data.type??'general'),data});
 const {data:devices}=await admin.from('device_push_tokens').select('expo_push_token').eq('user_id',userId);
 if(!devices?.length)return;
 const msg={title,body,sound:'default',channelId:'default',priority:'high',data};
 for(let i=0;i<devices.length;i+=100)await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(devices.slice(i,i+100).map((d:{expo_push_token:string})=>({...msg,to:d.expo_push_token})))});
}

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const authorization=req.headers.get('Authorization'),url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!authorization||!url||!anon||!service)return json({error:'Server configuration or authentication missing.'},500);
 const token=authorization.startsWith('Bearer ')?authorization.slice(7):'';
 const authClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await authClient.auth.getUser(token);
 if(authError||!auth.user)return json({error:'Sessão inválida.'},401);
 let payload:Record<string,any>;
 try{payload=await req.json()}catch{return json({error:'Corpo JSON inválido.'},400)}
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const action=String(payload.action??'');
 const isAdmin=async()=>{const {data}=await admin.rpc('medlink_admin_role_for_user',{p_user_id:auth.user.id});return data as string|null;};

 if(action==='payment_catalog'){
  const [{data:plans,error:planError},{data:myPayments},{data:mySubs},{data:profile}]=await Promise.all([
   admin.from('medlink_subscription_plans').select('id,code,name,audience,description,price_aoa,duration_days,features,is_active,sort_order').eq('is_active',true).order('sort_order'),
   admin.from('medlink_payment_requests').select('id,plan_name,amount_aoa,payment_method,transaction_reference,status,admin_note,created_at,reviewed_at').eq('user_id',auth.user.id).order('created_at',{ascending:false}).limit(15),
   admin.from('medlink_user_subscriptions').select('id,status,starts_at,ends_at,plan:medlink_subscription_plans(name,code,features)').eq('user_id',auth.user.id).order('ends_at',{ascending:false}).limit(5),
   admin.from('profiles').select('full_name,phone').eq('id',auth.user.id).maybeSingle()
  ]);
  if(planError)return json({error:'Não foi possível carregar os planos.'},500);
  const {data:commission}=await admin.from('medlink_billing_settings').select('setting_value').eq('setting_key','consultation_commission_percent').maybeSingle();
  return json({plans:plans??[],payments:myPayments??[],subscriptions:mySubs??[],profile:profile??null,payment_number:PAYMENT_NUMBER,commission_percent:Number(commission?.setting_value??10)});
 }

 if(action==='create_payment_request'){
  const planId=String(payload.plan_id??''),method=String(payload.payment_method??''),payerPhone=String(payload.payer_phone??'').trim(),reference=String(payload.transaction_reference??'').trim();
  if(!planId||!['multicaixa_express','unitel_money'].includes(method)||payerPhone.length<7||payerPhone.length>30||reference.length<3||reference.length>100)return json({error:'Preencha o método, telefone pagador e referência da transacção.'},400);
  const {data:plan,error:planError}=await admin.from('medlink_subscription_plans').select('*').eq('id',planId).eq('is_active',true).maybeSingle();
  if(planError||!plan)return json({error:'Este plano já não está disponível.'},404);
  if(!Number.isInteger(plan.price_aoa)||plan.price_aoa<=0)return json({error:'O preço deste plano ainda não foi configurado pelo administrador.'},409);
  let eligible=false;
  if(plan.audience==='professional'){
   const {data}=await admin.from('health_professionals').select('id').eq('applicant_user_id',auth.user.id).eq('status','active').limit(1);
   eligible=Boolean(data?.length);
  }else{
   const {data}=await admin.from('health_facilities').select('id,facility_type').eq('applicant_user_id',auth.user.id).eq('status','active').limit(5);
   eligible=Boolean(data?.some((f:{facility_type:string})=>plan.audience==='clinic'?f.facility_type==='clinic':f.facility_type==='hospital'));
  }
  if(!eligible)return json({error:'Este plano é reservado a profissionais ou instituições de saúde com perfil MEDLINK aprovado e activo.'},403);
  const {data:request,error}=await admin.from('medlink_payment_requests').insert({
   user_id:auth.user.id,plan_id:plan.id,plan_code:plan.code,plan_name:plan.name,amount_aoa:plan.price_aoa,
   payment_method:method,payer_phone:payerPhone,transaction_reference:reference,status:'pending'
  }).select('id,plan_name,amount_aoa,payment_method,transaction_reference,status,created_at').single();
  if(error){
   if(error.code==='23505')return json({error:'Esta referência de pagamento já foi utilizada. Verifique a referência.'},409);
   return json({error:'Não foi possível registar o pedido de pagamento.'},500);
  }
  const {data:admins}=await admin.from('medlink_admins').select('user_id').eq('is_active',true);
  for(const a of admins??[])await notifyUser(admin,a.user_id,'MEDLINK · Novo pagamento pendente',`Pedido de ${plan.name}: ${plan.price_aoa.toLocaleString('pt-AO')} Kz. Confirme o recebimento antes de aprovar.`,{type:'payment_pending',payment_request_id:request.id});
  return json({request,payment_number:PAYMENT_NUMBER,whatsapp_url:'https://wa.me/244976848444'});
 }
 if(action==='mark_whatsapp_sent'){
  const requestId=String(payload.payment_request_id??'');
  const {data,error}=await admin.from('medlink_payment_requests').update({whatsapp_sent_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',requestId).eq('user_id',auth.user.id).eq('status','pending').select('id').maybeSingle();
  if(error||!data)return json({error:'Pedido não encontrado ou já analisado.'},404);
  return json({success:true});
 }
 if(action==='my_payments'){
  const [{data:payments},{data:subscriptions}]=await Promise.all([
   admin.from('medlink_payment_requests').select('id,plan_name,amount_aoa,payment_method,transaction_reference,status,admin_note,created_at,reviewed_at').eq('user_id',auth.user.id).order('created_at',{ascending:false}).limit(30),
   admin.from('medlink_user_subscriptions').select('id,status,starts_at,ends_at,plan:medlink_subscription_plans(name,code,features)').eq('user_id',auth.user.id).order('ends_at',{ascending:false}).limit(10)
  ]);
  return json({payments:payments??[],subscriptions:subscriptions??[]});
 }
 const role=await isAdmin();
 if(!role)return json({error:'Acesso reservado à administração MEDLINK.'},403);
 if(action==='whoami')return json({isAdmin:true,role,email:auth.user.email??null});
 if(action==='initialize_document_storage'){
  const bucketName='medlink-verification-documents';
  const {data:bucket}=await admin.storage.getBucket(bucketName);
  if(bucket && bucket.public)return json({error:'O bucket de documentos existe mas está público. Corrija a configuração antes de continuar.'},409);
  if(!bucket){const {error:createError}=await admin.storage.createBucket(bucketName,{public:false,fileSizeLimit:10485760,allowedMimeTypes:['application/pdf','image/jpeg','image/png']});if(createError)return json({error:'Não foi possível criar o armazenamento privado de documentos.'},500);}
  return json({success:true,alreadyExists:Boolean(bucket)});
 }
 if(action==='verification_document_url'){
  if(!payload.document_id||!['professional','facility'].includes(payload.document_kind??''))return json({error:'Documento inválido.'},400);
  const {data:path,error:pathError}=await admin.rpc('medlink_admin_verification_document_path',{p_document_kind:payload.document_kind,p_document_id:payload.document_id,p_admin_id:auth.user.id});
  if(pathError||!path)return json({error:'Não existe documento pendente associado a este pedido.'},404);
  const {data:signed,error:signedError}=await admin.storage.from('medlink-verification-documents').createSignedUrl(path,300);
  if(signedError||!signed?.signedUrl)return json({error:'Não foi possível gerar o acesso temporário ao documento.'},500);
  return json({signedUrl:signed.signedUrl,expiresIn:300});
 }
 if(action==='dashboard'){
  const [{data:base,error:baseError},{data:payments},{data:plans},{data:commission}]=await Promise.all([
   admin.rpc('medlink_admin_dashboard',{p_admin_id:auth.user.id}),
   admin.from('medlink_payment_requests').select('id,user_id,plan_id,plan_code,plan_name,amount_aoa,payment_method,payer_phone,transaction_reference,status,admin_note,created_at,whatsapp_sent_at').eq('status','pending').order('created_at',{ascending:true}).limit(100),
   admin.from('medlink_subscription_plans').select('*').order('sort_order'),
   admin.from('medlink_billing_settings').select('setting_value').eq('setting_key','consultation_commission_percent').maybeSingle()
  ]);
  if(baseError)return json({error:'Não foi possível carregar o painel de administração.'},500);
  const {data:activeRows}=await admin.from('medlink_user_subscriptions').select('id,user_id,payment_request_id,status,starts_at,ends_at,plan:medlink_subscription_plans(name,code)').eq('status','active').gt('ends_at',new Date().toISOString()).order('ends_at',{ascending:true}).limit(100);
  const {data:reports,error:reportsError}=await admin.from('health_feed_reports').select('id,post_id,reporter_id,reason,status,created_at,post:health_feed_posts!health_feed_reports_post_id_fkey(content,author_id)').eq('status','pending').order('created_at',{ascending:true}).limit(100);
  if(reportsError){console.error('[medlink-admin][dashboard] reports query failed',reportsError);return json({error:'Não foi possível carregar as denúncias do Feed: '+reportsError.message},500);}
  const ids=[...(payments??[]).map((p:{user_id:string})=>p.user_id),...(activeRows??[]).map((p:{user_id:string})=>p.user_id),...(reports??[]).flatMap((r:any)=>[r.reporter_id,r.post?.author_id].filter(Boolean))];
  const {data:profiles}=ids.length?await admin.from('profiles').select('id,full_name,phone').in('id',ids):{data:[]};
  const profileMap=new Map((profiles??[]).map((p:{id:string;full_name:string;phone:string|null})=>[p.id,p]));
  const queue=(payments??[]).map((p:{user_id:string})=>({...p,profile:profileMap.get(p.user_id)??null}));
  const activeList=(activeRows??[]).map((p:{user_id:string})=>({...p,profile:profileMap.get(p.user_id)??null}));
  const reportQueue=(reports??[]).map((r:any)=>({...r,reporter_profile:profileMap.get(r.reporter_id)??null,author_profile:profileMap.get(r.post?.author_id)??null}));
  const activeSubscriptions=activeList.length;
  const {count:approvedPayments}=await admin.from('medlink_payment_requests').select('id',{count:'exact',head:true}).eq('status','approved');
  return json({...base,pending_payments:queue,pending_feed_reports:reportQueue,active_subscriptions_list:activeList,plans:plans??[],billing:{commission_percent:Number(commission?.setting_value??10),active_subscriptions:activeSubscriptions??0,approved_payments:approvedPayments??0}});
 }
 if(action==='review_payment'){
  const requestId=String(payload.payment_request_id??''),decision=String(payload.decision??''),note=String(payload.admin_note??'').slice(0,500);
  if(!requestId||!['approved','rejected'].includes(decision))return json({error:'Pedido ou decisão inválida.'},400);
  const {data:result,error}=await admin.rpc('medlink_admin_review_payment',{p_payment_request_id:requestId,p_decision:decision,p_admin_id:auth.user.id,p_admin_note:note||null});
  if(error)return json({error:error.message==='payment_already_reviewed'?'Este pagamento já foi analisado.':error.message==='payment_not_found'?'Pedido não encontrado.':'Não foi possível concluir a revisão do pagamento.'},409);
  const userId=result?.user_id;
  if(userId)await notifyUser(admin,userId,decision==='approved'?'MEDLINK · Plano activado':'MEDLINK · Pagamento não aprovado',decision==='approved'?'O pagamento foi confirmado. O seu plano MEDLINK já está activo.':'O pagamento ainda não foi aprovado. Consulte o administrador para mais informações.',{type:'subscription_status',status:decision});
  return json({success:true,result});
 }
 if(action==='review_feed_report'){
  const reportId=String(payload.report_id??''),decision=String(payload.decision??''),note=String(payload.admin_note??'').slice(0,500);
  if(!reportId||!['hidden','reviewed','dismissed'].includes(decision))return json({error:'Denúncia ou decisão inválida.'},400);
  const {data:report,error:reportError}=await admin.from('health_feed_reports').select('id,post_id').eq('id',reportId).eq('status','pending').maybeSingle();
  if(reportError||!report)return json({error:'Denúncia não encontrada ou já analisada.'},404);
  if(decision==='hidden'){
   const {error:hiddenError}=await admin.from('health_feed_posts').update({moderation_status:'hidden',updated_at:new Date().toISOString()}).eq('id',report.post_id);
   if(hiddenError)return json({error:'Não foi possível ocultar a publicação.'},500);
  }
  const status=decision==='dismissed'?'dismissed':'reviewed';
  const {error:updateError}=await admin.from('health_feed_reports').update({status}).eq('id',reportId);
  if(updateError)return json({error:'Não foi possível actualizar a denúncia.'},500);
  await admin.from('health_feed_moderation_audit').insert({report_id:reportId,post_id:report.post_id,admin_id:auth.user.id,action:decision,note:note||null});
  return json({success:true});
 }
 if(action==='update_plan'){
  const id=String(payload.plan_id??''),price=Number(payload.price_aoa),days=Number(payload.duration_days),active=payload.is_active===true||String(payload.is_active)==='true',description=String(payload.description??'').slice(0,500),features=Array.isArray(payload.features)?payload.features.map((v:unknown)=>String(v).trim()).filter((v:string)=>v.length>0).slice(0,20):String(payload.features??'').split(String.fromCharCode(10)).map((v:string)=>v.trim()).filter((v:string)=>v.length>0).slice(0,20);
  if(!id||!Number.isInteger(price)||price<0||price>100000000||!Number.isInteger(days)||days<1||days>366)return json({error:'Preço ou duração inválidos.'},400);
  const {data,error}=await admin.from('medlink_subscription_plans').update({price_aoa:price,duration_days:days,is_active:active,description,features,updated_at:new Date().toISOString()}).eq('id',id).select('id').maybeSingle();
  if(error||!data)return json({error:'Não foi possível actualizar o plano.'},500);
  return json({success:true});
 }
 if(action==='suspend_subscription'){
  const subscriptionId=String(payload.subscription_id??'');
  const {data:sub,error:subError}=await admin.from('medlink_user_subscriptions').update({status:'suspended',updated_at:new Date().toISOString()}).eq('id',subscriptionId).eq('status','active').select('payment_request_id').maybeSingle();
  if(subError||!sub)return json({error:'Subscrição activa não encontrada.'},404);
  await admin.from('medlink_payment_audit').insert({payment_request_id:sub.payment_request_id,admin_id:auth.user.id,action:'subscription_suspended',note:String(payload.admin_note??'Suspensa pelo administrador').slice(0,500)});
  return json({success:true});
 }
 if(action==='update_commission'){
  const percent=Number(payload.commission_percent);
  if(!Number.isFinite(percent)||percent<0||percent>30)return json({error:'A comissão deve estar entre 0% e 30%.'},400);
  const {error}=await admin.from('medlink_billing_settings').upsert({setting_key:'consultation_commission_percent',setting_value:percent,updated_by:auth.user.id,updated_at:new Date().toISOString()},{onConflict:'setting_key'});
  if(error)return json({error:'Não foi possível guardar a comissão.'},500);
  return json({success:true});
 }
 if(action==='review_professional'){
  if(!payload.professional_id||!['approved','rejected'].includes(payload.decision??''))return json({error:'Decisão ou profissional inválido.'},400);
  const {data,error}=await admin.rpc('medlink_admin_review_professional',{p_professional_id:payload.professional_id,p_decision:payload.decision,p_reviewer_id:auth.user.id,p_internal_notes:null});
  if(error)return json({error:error.message?.includes('credential_document_required')?'Anexe o documento de credencial antes de aprovar.':'Não foi possível actualizar a verificação.'},error.message?.includes('credential_document_required')?422:500);
  if(!data)return json({error:'O pedido já foi analisado ou não existe.'},409);
  return json({success:true});
 }
 if(action==='review_facility'){
  if(!payload.facility_id||!['active','suspended'].includes(payload.decision??''))return json({error:'Decisão ou unidade inválida.'},400);
  const {data,error}=await admin.rpc('medlink_admin_set_facility_status',{p_facility_id:payload.facility_id,p_status:payload.decision,p_reviewer_id:auth.user.id});
  if(error){const missing=error.message?.includes('facility_document_required');return json({error:missing?'Anexe e submeta o documento legal da unidade antes de a activar.':'Não foi possível actualizar a unidade.'},missing?422:500);}
  if(!data)return json({error:'A unidade já foi analisada ou não existe.'},409);
  return json({success:true});
 }
 if(action==='set_appointment_status'){
  if(!payload.appointment_id||!['confirmed','rejected'].includes(payload.decision??''))return json({error:'Decisão ou consulta inválida.'},400);
  const {data:patientId,error}=await admin.rpc('medlink_admin_set_appointment_status',{p_appointment_id:payload.appointment_id,p_status:payload.decision,p_reviewer_id:auth.user.id});
  if(error)return json({error:'Não foi possível actualizar o pedido de consulta.'},500);
  if(!patientId)return json({error:'O pedido já foi tratado ou não existe.'},409);
  await notifyPatient(admin,patientId,payload.decision!);
  return json({success:true,notificationAttempted:true});
 }
 return json({error:'Acção não suportada.'},400);
});