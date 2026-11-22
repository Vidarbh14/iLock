// ==============================================================================
// iLock Siri & Apple Shortcuts Authentication Helper
// ==============================================================================

import crypto from 'node:crypto';
import { isSupabaseConfigured, createServiceClient } from './supabase-server';

const SIRI_PREFIX = 'ilk_siri_';

function getSiriSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SIRI_SECRET_KEY ||
    'ilock-siri-secret-production-salt-2026'
  ).replace(/\s+/g, '').trim();
}

/**
 * Generates a signed, tamper-proof Siri API key bound to a specific user.
 */
export function generateSiriKey(userId: string, version = 1): string {
  const payloadObj = {
    uid: userId,
    v: version,
    cat: Math.floor(Date.now() / 1000),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const hmac = crypto
    .createHmac('sha256', getSiriSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${SIRI_PREFIX}${payloadB64}.${hmac}`;
}

/**
 * Validates a Siri API key's cryptographic signature and returns the payload.
 */
export function verifySiriKey(key: string): { userId: string; version: number } | null {
  if (!key || typeof key !== 'string' || !key.startsWith(SIRI_PREFIX)) {
    return null;
  }

  const raw = key.slice(SIRI_PREFIX.length);
  const dotIdx = raw.indexOf('.');
  if (dotIdx === -1) return null;

  const payloadB64 = raw.slice(0, dotIdx);
  const signature = raw.slice(dotIdx + 1);
  if (!payloadB64 || !signature) return null;

  const expectedHmac = crypto
    .createHmac('sha256', getSiriSecret())
    .update(payloadB64)
    .digest('base64url');

  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expectedHmac);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const jsonStr = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    if (!parsed.uid || typeof parsed.uid !== 'string') {
      return null;
    }
    return { userId: parsed.uid, version: parsed.v || 1 };
  } catch {
    return null;
  }
}

/**
 * Extracts a Siri key from request headers (x-api-key, Authorization) or URL query parameters (?key= or ?apiKey=).
 */
export function extractSiriKeyFromRequest(request: Request): string | null {
  // 1. Check x-api-key header
  const xApiKey = request.headers.get('x-api-key');
  if (xApiKey && xApiKey.startsWith(SIRI_PREFIX)) {
    return xApiKey.trim();
  }

  // 2. Check Authorization: Bearer ilk_siri_...
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.substring(7).trim();
    if (token.startsWith(SIRI_PREFIX)) {
      return token;
    }
  }

  // 3. Check query param: ?key=ilk_siri_... or ?apiKey=ilk_siri_...
  try {
    const url = new URL(request.url);
    const keyParam = url.searchParams.get('key') || url.searchParams.get('apiKey');
    if (keyParam && keyParam.startsWith(SIRI_PREFIX)) {
      return keyParam.trim();
    }
  } catch {
    // URL parsing fallback
  }

  return null;
}

/**
 * Validates the Siri key from the request and ensures user validity.
 */
export async function getUserIdFromSiriRequest(request: Request): Promise<string | null> {
  const key = extractSiriKeyFromRequest(request);
  if (!key) return null;

  const result = verifySiriKey(key);
  if (!result) return null;

  // Check user validity & key version in Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data: userData, error } = await supabase.auth.admin.getUserById(result.userId);
      if (error || !userData?.user) {
        return null;
      }
      const activeVersion = userData.user.user_metadata?.siri_key_version || 1;
      if (result.version < activeVersion) {
        return null; // Key was rotated/revoked
      }
    } catch {
      // In transient Supabase network errors, valid cryptographic HMAC signature remains valid
    }
  }

  return result.userId;
}

/**
 * Gets or creates a stable Siri API key for the user.
 */
export async function getOrCreateSiriKey(userId: string): Promise<string> {
  let version = 1;

  if (isSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data: userData } = await supabase.auth.admin.getUserById(userId);
      if (userData?.user?.user_metadata?.siri_key_version) {
        version = userData.user.user_metadata.siri_key_version;
      }
    } catch {
      // Fallback to default version
    }
  }

  return generateSiriKey(userId, version);
}

/**
 * Rotates the Siri API key by incrementing the version in user metadata.
 */
export async function rotateSiriKey(userId: string): Promise<string> {
  const newVersion = Math.floor(Date.now() / 1000);

  if (isSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data: userData } = await supabase.auth.admin.getUserById(userId);
      const existingMeta = userData?.user?.user_metadata || {};
      await supabase.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMeta,
          siri_key_version: newVersion,
        },
      });
    } catch (err) {
      console.warn('[SiriAuth] Failed to persist key rotation in user_metadata:', err);
    }
  }

  return generateSiriKey(userId, newVersion);
}
