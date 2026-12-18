import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const clean=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
const professionalTypes=['doctor','nurse','dentist','pharmacist','psychologist','physiotherapist','midwife','other'];
const facilityTypes=['hospital','clinic','pharmacy','laboratory'];
const modes=['in_person','online','both'];
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return json({error:'Method not allowed.'},405);
 const authorization=req.headers.get('Authorization'),url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!authorization||!url||!anon||!service)return json({error:'Server configuration or authentication missing.'},500);
 const token=authorization.replace(/^Bearer\s+/i,'');
 const authClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await authClient.auth.getUser(token);
 if(authError||!auth.user)return json({error:'Sessão inválida. Entre novamente.'},401);
 let payload:Record<string,unknown>;try{payload=await req.json()}catch{return json({error:'Corpo JSON inválido.'},400)}
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),applicantId=auth.user.id;
 if(payload.action==='submit_professional_application'){
  const fullName=clean(payload.full_name,160),type=clean(payload.professional_type,32),specialty=clean(payload.specialty,120),province=clean(payload.province,100),municipality=clean(payload.municipality,100),credential=clean(payload.credential_type,100),registration=clean(payload.registration_number,100),phone=clean(payload.phone,30),whatsapp=clean(payload.whatsapp,30),mode=clean(payload.consultation_mode,20),about=clean(payload.about,600);
  if(fullName.length<3||!professionalTypes.includes(type)||specialty.length<2||province.length<2||municipality.length<2||credential.length<2||!modes.includes(mode))return json({error:'Preencha correctamente os campos obrigatórios.'},422);
  const {data,error}=await admin.rpc('medlink_submit_professional_application',{p_applicant_id:applicantId,p_full_name:fullName,p_professional_type:type,p_specialty:specialty,p_province:province,p_municipality:municipality,p_credential_type:credential,p_registration_number:registration||null,p_phone:phone||null,p_whatsapp:whatsapp||null,p_consultation_mode:mode,p_about:about||null});
  if(error||!data)return json({error:'Não foi possível registar a candidatura. Verifique os dados e tente novamente.'},422);
  return json({success:true,application_id:data,document_folder:`${applicantId}/professional/${data}/`,status:'pending_document'});
 }
 if(payload.action==='submit_facility_application'){
  const name=clean(payload.name,180),type=clean(payload.facility_type,24),province=clean(payload.province,100),municipality=clean(payload.municipality,100),credential=clean(payload.credential_type,120),registration=clean(payload.registration_number,120),address=clean(payload.address,240),phone=clean(payload.phone,30),whatsapp=clean(payload.whatsapp,30),hours=clean(payload.opening_hours,120),description=clean(payload.description,600);
  if(name.length<3||!facilityTypes.includes(type)||province.length<2||municipality.length<2||credential.length<2)return json({error:'Preencha correctamente os campos obrigatórios.'},422);
  const {data,error}=await admin.rpc('medlink_submit_facility_application',{p_applicant_id:applicantId,p_name:name,p_facility_type:type,p_province:province,p_municipality:municipality,p_address:address||null,p_phone:phone||null,p_whatsapp:whatsapp||null,p_opening_hours:hours||null,p_description:description||null,p_credential_type:credential,p_registration_number:registration||null});
  if(error||!data)return json({error:'Não foi possível registar a candidatura. Verifique os dados e tente novamente.'},422);
  return json({success:true,application_id:data,document_folder:`${applicantId}/facility/${data}/`,status:'pending_document'});
 }
 if(payload.action==='attach_verification_document'){
  const kind=clean(payload.document_kind,20),id=clean(payload.document_id,64),path=clean(payload.storage_path,500);
  if(!['professional','facility'].includes(kind)||!/^[0-9a-f-]{36}$/i.test(id)||!path.startsWith(`${applicantId}/${kind}/${id}/`))return json({error:'Caminho do documento inválido.'},422);
  const {data,error}=await admin.rpc('medlink_attach_verification_document',{p_document_kind:kind,p_document_id:id,p_applicant_id:applicantId,p_storage_path:path});
  if(error||data!==true)return json({error:'O documento não foi encontrado ou a candidatura já não está pendente.'},422);
  return json({success:true,status:'pending_review'});
 }
 return json({error:'Acção não suportada.'},400);
});