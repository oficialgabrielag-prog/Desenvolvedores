import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function sendAppointmentNotice(admin: ReturnType<typeof createClient>, userId: string, status: 'confirmed' | 'rejected') {
  const [{ data: preferences, error: preferenceError }, { data: devices, error: deviceError }] = await Promise.all([
    admin.from('notification_preferences').select('appointment_updates').eq('user_id', userId).maybeSingle(),
    admin.from('device_push_tokens').select('id,expo_push_token').eq('user_id', userId),
  ]);
  if (preferenceError || deviceError) return { attempted: false, reason: 'notification_data_unavailable' };
  if (preferences?.appointment_updates === false || !devices?.length) return { attempted: false, reason: 'disabled_or_no_device' };

  const message = {
    title: 'MEDLINK · Consulta',
    body: status === 'confirmed'
      ? 'O seu pedido de consulta foi confirmado.'
      : 'O seu pedido de consulta não foi aceite. Consulte a aplicação para mais informações.',
    sound: 'default',
    channelId: 'default',
    priority: 'high',
    data: { url: '/(tabs)/appointments', type: 'appointment_status', status },
  };
  let accepted = 0;
  const invalidTokenIds: string[] = [];
  for (let offset = 0; offset < devices.length; offset += 100) {
    const batch = devices.slice(offset, offset + 100);
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch.map((device: { expo_push_token: string }) => ({ ...message, to: device.expo_push_token }))),
      });
      if (!response.ok) continue;
      const result = await response.json();
      const tickets = Array.isArray(result?.data) ? result.data : [];
      tickets.forEach((ticket: { status?: string; details?: { error?: string } }, index: number) => {
        if (ticket.status === 'ok') accepted += 1;
        if (ticket.details?.error === 'DeviceNotRegistered' && batch[index]?.id) invalidTokenIds.push(batch[index].id);
      });
    } catch {
      // Appointment status remains saved even if the push service is temporarily unavailable.
    }
  }
  if (invalidTokenIds.length) {
    await admin.from('device_push_tokens').delete().in('id', invalidTokenIds);
  }
  return { attempted: true, accepted, removedInvalidTokens: invalidTokenIds.length };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const authorization = req.headers.get('Authorization');
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!authorization || !url || !anon || !service) return json({ error: 'Configuração ou sessão indisponível.' }, 500);

  const token = authorization.replace(/^Bearer\s+/i, '');
  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: authError } = await authClient.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Sessão inválida.' }, 401);

  let payload: { action?: string; appointment_id?: string; decision?: string };
  try { payload = await req.json(); } catch { return json({ error: 'Corpo JSON inválido.' }, 400); }
  if (payload.action !== 'set_appointment_status' || !payload.appointment_id || !['confirmed', 'rejected'].includes(payload.decision ?? '')) {
    return json({ error: 'Acção ou pedido inválido.' }, 400);
  }

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const userId = auth.user.id;
  const [professionals, facilities] = await Promise.all([
    admin.from('health_professionals').select('id').eq('applicant_user_id', userId).eq('status', 'active').not('verified_at', 'is', null),
    admin.from('health_facilities').select('id').eq('applicant_user_id', userId).eq('status', 'active').not('verified_at', 'is', null),
  ]);
  if (professionals.error || facilities.error) return json({ error: 'Não foi possível validar o perfil profissional.' }, 500);
  const professionalIds = (professionals.data ?? []).map((item: { id: string }) => item.id);
  const facilityIds = (facilities.data ?? []).map((item: { id: string }) => item.id);
  if (!professionalIds.length && !facilityIds.length) return json({ error: 'Acesso reservado a profissionais ou unidades activos e verificados.' }, 403);

  const { data: appointment, error: appointmentError } = await admin
    .from('appointment_requests')
    .select('id,patient_id,professional_id,facility_id,status')
    .eq('id', payload.appointment_id)
    .maybeSingle();
  if (appointmentError) return json({ error: 'Não foi possível localizar o pedido.' }, 500);
  if (!appointment) return json({ error: 'Pedido não encontrado.' }, 404);

  const ownsProfessional = !!appointment.professional_id && professionalIds.includes(appointment.professional_id);
  const ownsFacility = !!appointment.facility_id && facilityIds.includes(appointment.facility_id);
  if (!ownsProfessional && !ownsFacility) return json({ error: 'Este pedido não pertence ao seu perfil verificado.' }, 403);
  if (appointment.status !== 'pending') return json({ error: 'Este pedido já foi tratado.' }, 409);

  const decision = payload.decision as 'confirmed' | 'rejected';
  const { data: updated, error: updateError } = await admin
    .from('appointment_requests')
    .update({ status: decision, updated_at: new Date().toISOString() })
    .eq('id', appointment.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();
  if (updateError) return json({ error: 'Não foi possível actualizar o pedido.' }, 500);
  if (!updated) return json({ error: 'O pedido foi actualizado por outra sessão.' }, 409);

  const notification = await sendAppointmentNotice(admin, appointment.patient_id, decision);
  return json({ success: true, status: decision, notification });
});
