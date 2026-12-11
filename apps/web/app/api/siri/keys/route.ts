// ==============================================================================
// iLock Siri Keys API — Fetch & Rotate Siri Shortcut Access Key
// ==============================================================================

import { getAuthenticatedUserId, errorResponse, jsonResponse } from '@/lib/api-helpers';
import { getOrCreateSiriKey, rotateSiriKey } from '@/lib/siri-auth';
import { isSupabaseConfigured, createServiceClient } from '@/lib/supabase-server';

function getAppBaseUrl(request: Request): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = (forwardedHost || request.headers.get('host') || '').split(',')[0].trim();
  if (host && !host.startsWith('0.0.0.0') && !host.startsWith('127.0.0.1')) {
    const defaultProto = host.startsWith('localhost') ? 'http' : 'https';
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || defaultProto;
    return `${proto}://${host}`;
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  }
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  return 'https://ilock-1.onrender.com';
}

function buildShortcutsList(baseUrl: string, key: string, deviceName?: string) {
  const targetLabel = deviceName ? ` (${deviceName})` : '';
  return [
    {
      id: 'lock',
      title: 'Lock Computer',
      phrase: 'Lock My PC',
      action: 'lock',
      icon: 'Lock',
      description: 'Locks the Windows workstation instantly without interrupting background tasks.',
      url: `${baseUrl}/api/siri/trigger?key=${encodeURIComponent(key)}&action=lock`,
    },
    {
      id: 'unlock',
      title: 'Unlock Computer',
      phrase: 'Unlock My PC',
      action: 'unlock',
      icon: 'KeyRound',
      description: 'Provisions temporary Windows access session or unlocks workstation.',
      url: `${baseUrl}/api/siri/trigger?key=${encodeURIComponent(key)}&action=unlock`,
    },
    {
      id: 'sleep',
      title: 'Sleep Computer',
      phrase: 'Put My PC to Sleep',
      action: 'sleep',
      icon: 'Moon',
      description: 'Puts Windows PC into low-power S3 sleep mode.',
      url: `${baseUrl}/api/siri/trigger?key=${encodeURIComponent(key)}&action=sleep`,
    },
    {
      id: 'display_off',
      title: 'Turn Off Display',
      phrase: 'Turn Off PC Screen',
      action: 'display_off',
      icon: 'Monitor',
      description: 'Turns off physical monitor backlights while keeping processes running.',
      url: `${baseUrl}/api/siri/trigger?key=${encodeURIComponent(key)}&action=display_off`,
    },
    {
      id: 'status',
      title: 'Check Status',
      phrase: 'PC Status',
      action: 'status',
      icon: 'Activity',
      description: 'Siri reads your PC online status, lock state, and battery percentage directly out loud.',
      url: `${baseUrl}/api/siri/trigger?key=${encodeURIComponent(key)}&action=status`,
    },
  ];
}

export async function GET(request: Request) {
  try {
    const userId = await getAuthenticatedUserId(request);
    if (!userId) {
      return errorResponse('UNAUTHORIZED', 'Authentication required', 401);
    }

    const key = await getOrCreateSiriKey(userId);
    const baseUrl = getAppBaseUrl(request);

    let deviceName: string | undefined;
    if (isSupabaseConfigured()) {
      try {
        const supabase = createServiceClient();
        const { data: devices } = await supabase
          .from('devices')
          .select('device_name')
          .eq('owner_id', userId)
          .order('last_seen', { ascending: false })
          .limit(1);

        if (devices && devices[0]?.device_name) {
          deviceName = devices[0].device_name;
        }
      } catch {
        // Optional
      }
    }

    const shortcuts = buildShortcutsList(baseUrl, key, deviceName);

    return jsonResponse({
      success: true,
      key,
      deviceName: deviceName || 'Windows PC',
      baseUrl,
      shortcuts,
    });
  } catch (err: any) {
    return errorResponse('INTERNAL_SERVER_ERROR', err.message, 500);
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getAuthenticatedUserId(request);
    if (!userId) {
      return errorResponse('UNAUTHORIZED', 'Authentication required', 401);
    }

    const key = await rotateSiriKey(userId);
    const baseUrl = getAppBaseUrl(request);
    const shortcuts = buildShortcutsList(baseUrl, key);

    return jsonResponse({
      success: true,
      message: 'Siri API Key rotated successfully. Please update your Apple Shortcuts with the new key.',
      key,
      baseUrl,
      shortcuts,
    });
  } catch (err: any) {
    return errorResponse('INTERNAL_SERVER_ERROR', err.message, 500);
  }
}
