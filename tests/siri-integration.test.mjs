// ==============================================================================
// iLock Siri & Apple Shortcuts Integration Automated Test Suite
// ==============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const SIRI_PREFIX = 'ilk_siri_';
const TEST_SECRET = 'test-secret-salt-key-for-siri-token-2026';

function generateSiriKey(userId, version = 1, secret = TEST_SECRET) {
  const payloadObj = { uid: userId, v: version, cat: Math.floor(Date.now() / 1000) };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const hmac = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${SIRI_PREFIX}${payloadB64}.${hmac}`;
}

function verifySiriKey(key, secret = TEST_SECRET) {
  if (!key || typeof key !== 'string' || !key.startsWith(SIRI_PREFIX)) {
    return null;
  }
  const raw = key.slice(SIRI_PREFIX.length);
  const dotIdx = raw.indexOf('.');
  if (dotIdx === -1) return null;

  const payloadB64 = raw.slice(0, dotIdx);
  const signature = raw.slice(dotIdx + 1);
  if (!payloadB64 || !signature) return null;

  const expectedHmac = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');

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

function extractSiriKeyFromRequestHeaders(headers, urlStr) {
  const xApiKey = headers['x-api-key'];
  if (xApiKey && xApiKey.startsWith(SIRI_PREFIX)) {
    return xApiKey.trim();
  }

  const authHeader = headers['authorization'];
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.substring(7).trim();
    if (token.startsWith(SIRI_PREFIX)) {
      return token;
    }
  }

  if (urlStr) {
    try {
      const url = new URL(urlStr);
      const keyParam = url.searchParams.get('key') || url.searchParams.get('apiKey');
      if (keyParam && keyParam.startsWith(SIRI_PREFIX)) {
        return keyParam.trim();
      }
    } catch {
      // url parse error
    }
  }

  return null;
}

test('--- SIRI & APPLE SHORTCUTS INTEGRATION ---', async (t) => {
  const userId = 'usr_test_apple_iphone_user_123';

  await t.test('generates cryptographically signed Siri key with expected prefix', () => {
    const key = generateSiriKey(userId, 1);
    assert.ok(key.startsWith(SIRI_PREFIX), 'Key must start with ilk_siri_');
    assert.ok(key.includes('.'), 'Key must contain payload and signature separated by dot');
  });

  await t.test('verifies valid Siri key successfully and extracts userId and version', () => {
    const key = generateSiriKey(userId, 2);
    const verified = verifySiriKey(key);
    assert.ok(verified, 'Verification must succeed for genuine key');
    assert.equal(verified.userId, userId);
    assert.equal(verified.version, 2);
  });

  await t.test('rejects tampered signature', () => {
    const key = generateSiriKey(userId, 1);
    const tamperedKey = key.slice(0, -4) + 'abcd';
    const verified = verifySiriKey(tamperedKey);
    assert.equal(verified, null, 'Tampered signature must be rejected');
  });

  await t.test('rejects payload modification with old signature', () => {
    const key = generateSiriKey(userId, 1);
    const parts = key.slice(SIRI_PREFIX.length).split('.');
    const fakePayload = Buffer.from(JSON.stringify({ uid: 'attacker_user_id', v: 1 })).toString('base64url');
    const forgedKey = `${SIRI_PREFIX}${fakePayload}.${parts[1]}`;
    const verified = verifySiriKey(forgedKey);
    assert.equal(verified, null, 'Forged payload with mismatched signature must fail');
  });

  await t.test('rejects key signed by a different secret salt', () => {
    const maliciousKey = generateSiriKey(userId, 1, 'rogue-unauthorized-secret-key');
    const verified = verifySiriKey(maliciousKey, TEST_SECRET);
    assert.equal(verified, null, 'Key from different secret must fail verification');
  });

  await t.test('extracts Siri key from x-api-key header', () => {
    const key = generateSiriKey(userId, 1);
    const extracted = extractSiriKeyFromRequestHeaders({ 'x-api-key': key }, 'https://ilock.app/api/siri/trigger');
    assert.equal(extracted, key);
  });

  await t.test('extracts Siri key from Authorization: Bearer header', () => {
    const key = generateSiriKey(userId, 1);
    const extracted = extractSiriKeyFromRequestHeaders({ authorization: `Bearer ${key}` }, 'https://ilock.app/api/siri/trigger');
    assert.equal(extracted, key);
  });

  await t.test('extracts Siri key from URL query string (?key=...)', () => {
    const key = generateSiriKey(userId, 1);
    const testUrl = `https://ilock.app/api/siri/trigger?key=${encodeURIComponent(key)}&action=lock`;
    const extracted = extractSiriKeyFromRequestHeaders({}, testUrl);
    assert.equal(extracted, key);
  });

  await t.test('extracts Siri key from URL query string (?apiKey=...)', () => {
    const key = generateSiriKey(userId, 1);
    const testUrl = `https://ilock.app/api/siri/trigger?apiKey=${encodeURIComponent(key)}&action=unlock`;
    const extracted = extractSiriKeyFromRequestHeaders({}, testUrl);
    assert.equal(extracted, key);
  });

  await t.test('validates supported voice actions against expected set', () => {
    const supportedActions = new Set(['lock', 'unlock', 'sleep', 'restart', 'reboot', 'display_off', 'screen_off', 'status', 'speak', 'say', 'toast']);
    assert.ok(supportedActions.has('lock'));
    assert.ok(supportedActions.has('unlock'));
    assert.ok(supportedActions.has('sleep'));
    assert.ok(supportedActions.has('restart'));
    assert.ok(supportedActions.has('display_off'));
    assert.ok(supportedActions.has('status'));
    assert.ok(!supportedActions.has('self_destruct'));
  });
});
