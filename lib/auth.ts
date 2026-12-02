export const SESSION_COOKIE_NAME = 'oa_session';

const DEFAULT_SESSION_DURATION_SEC = 60 * 60 * 24; // 1 day
const REMEMBER_SESSION_DURATION_SEC = 60 * 60 * 24 * 30; // 30 days

export interface SessionPayload {
  username: string;
  exp: number;
}

function getSessionSecret(): string {
  return (
    process.env.AUTH_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.LINE_CHANNEL_SECRET ||
    'accounting-oa-default-local-secret-change-me'
  ).trim();
}

export function getConfiguredCredentials() {
  const username = (process.env.APP_LOGIN_USERNAME || 'admin').trim();
  const password = (process.env.APP_LOGIN_PASSWORD || '123456').trim();
  return { username, password };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signData(data: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toBase64Url(new Uint8Array(signature));
}

export async function createSessionToken(
  username: string,
  rememberMe = false
): Promise<{ token: string; maxAge: number }> {
  const maxAge = rememberMe ? REMEMBER_SESSION_DURATION_SEC : DEFAULT_SESSION_DURATION_SEC;
  const payload: SessionPayload = {
    username,
    exp: Math.floor(Date.now() / 1000) + maxAge,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signData(encodedPayload, getSessionSecret());
  return {
    token: `${encodedPayload}.${signature}`,
    maxAge,
  };
}

export async function verifySessionToken(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) return null;

  try {
    const expectedSignature = await signData(encodedPayload, getSessionSecret());
    if (providedSignature.length !== expectedSignature.length) return null;

    // Constant-time string comparison
    let diff = 0;
    for (let i = 0; i < providedSignature.length; i++) {
      diff |= providedSignature.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
    }
    if (diff !== 0) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(encodedPayload));
    const payload = JSON.parse(payloadJson) as SessionPayload;

    if (!payload.username || !payload.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;

    return payload;
  } catch {
    return null;
  }
}
