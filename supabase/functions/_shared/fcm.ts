type ServiceAccount = { project_id: string; client_email: string; private_key: string; token_uri?: string };

const base64url = (input: Uint8Array | string): string => {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(account: ServiceAccount): Promise<string> {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) return cachedAccessToken.token;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: account.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + '.' + claim;
  const pem = account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + '.' + base64url(signature);
  const response = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== 'string') {
    throw new Error('Google OAuth token exchange failed: ' + (result.error_description || result.error || response.status));
  }
  cachedAccessToken = { token: result.access_token, expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000 };
  return result.access_token;
}

export async function sendFcmMessage(
  fcmToken: string,
  message: { title: string; body: string; data?: Record<string, unknown> },
): Promise<{ ok: boolean; invalidToken: boolean; error?: string }> {
  const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON secret is not configured.');
  let account: ServiceAccount;
  try {
    account = JSON.parse(raw);
  } catch {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.');
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('Google service account JSON is missing project_id, client_email or private_key.');
  }
  const accessToken = await getAccessToken(account);
  const response = await fetch(
    'https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(account.project_id) + '/messages:send',
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          notification: { title: message.title, body: message.body },
          data: Object.fromEntries(Object.entries(message.data ?? {}).map(([k, v]) => [k, String(v)])),
          android: {
            priority: 'HIGH',
            notification: { channel_id: 'default', sound: 'default' },
          },
        },
      }),
    },
  );
  const result = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true, invalidToken: false };
  const detail = JSON.stringify(result);
  const invalidToken = response.status === 404 ||
    (response.status === 400 && /UNREGISTERED|INVALID_ARGUMENT/.test(detail));
  return { ok: false, invalidToken, error: result?.error?.message || 'FCM HTTP ' + response.status };
}
