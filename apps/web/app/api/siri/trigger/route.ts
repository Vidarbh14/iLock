// ==============================================================================
// iLock Siri & Apple Shortcuts Trigger API
// ==============================================================================

import { getAuthenticatedUserId, errorResponse, jsonResponse } from '@/lib/api-helpers';
import { isSupabaseConfigured, createServiceClient } from '@/lib/supabase-server';
import crypto from 'node:crypto';

export async function GET(request: Request) {
  return handleSiriRequest(request);
}

export async function POST(request: Request) {
  return handleSiriRequest(request);
}

async function handleSiriRequest(request: Request) {
  try {
    const userId = await getAuthenticatedUserId(request);
    if (!userId) {
      return errorResponse(
        'UNAUTHORIZED',
        'Authentication required. Please include your Siri API Key via ?key=ilk_siri_... or header x-api-key',
        401
      );
    }

    // Parse parameters from URL query string
    const url = new URL(request.url);
    let action = (url.searchParams.get('action') || 'status').trim().toLowerCase();
    let deviceQuery = url.searchParams.get('device')?.trim();
    let textParam = url.searchParams.get('text')?.trim();

    // If POST, also check body if available
    if (request.method === 'POST') {
      try {
        const body = await request.json();
        if (body.action) action = String(body.action).trim().toLowerCase();
        if (body.device) deviceQuery = String(body.device).trim();
        if (body.text) textParam = String(body.text).trim();
      } catch {
        // Body is optional on POST
      }
    }

    if (!isSupabaseConfigured()) {
      const formatParam = url.searchParams.get('format')?.toLowerCase();
      if (action === 'status' && formatParam !== 'json') {
        return new Response('Demo Windows PC is online. Workstation is unlocked. Battery at 100%.', {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          },
        });
      }
      return jsonResponse({
        success: true,
        message: `[Demo] Action '${action}' successfully executed on your computer.`,
        action,
        device: 'Demo Windows PC',
      });
    }

    const supabase = createServiceClient();

    // 1. Locate Target Device for this user
    let { data: devices, error: devErr } = await supabase
      .from('devices')
      .select('id, device_name, status, last_seen, device_status (*)')
      .eq('owner_id', userId)
      .order('last_seen', { ascending: false });

    if (devErr || !devices || devices.length === 0) {
      return jsonResponse(
        {
          success: false,
          message: 'No paired Windows PC found for your account. Please pair a computer first.',
        },
        404
      );
    }

    let targetDevice = devices[0]; // Default to most recently active device

    if (deviceQuery) {
      const match = devices.find(
        (d) =>
          d.id === deviceQuery ||
          d.device_name?.toLowerCase().includes(deviceQuery.toLowerCase())
      );
      if (match) {
        targetDevice = match;
      }
    }

    const deviceName = targetDevice.device_name || 'Windows PC';
    const deviceId = targetDevice.id;

    // Check freshness
    const nowMs = Date.now();
    const lastSeenMs = targetDevice.last_seen ? new Date(targetDevice.last_seen).getTime() : 0;
    const isOnline = nowMs - lastSeenMs < 90000 && targetDevice.status === 'online';

    // 2. Process Actions
    const nonce = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 120 * 1000).toISOString();

    switch (action) {
      case 'lock': {
        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'LOCK_REQUEST',
          nonce,
          payload: { requestedBy: userId, source: 'SIRI_SHORTCUT' },
          expires_at: expiresAt,
        });

        await supabase.from('audit_logs').insert({
          user_id: userId,
          device_id: deviceId,
          event_type: 'SIRI_LOCK_REQUEST',
          success: true,
          reason: `Workstation lock triggered via Siri on iPhone`,
          details: { deviceId, source: 'SIRI' },
        });

        return jsonResponse({
          success: true,
          message: `Locked ${deviceName}.`,
          action: 'lock',
          device: deviceName,
          deviceId,
        });
      }

      case 'unlock': {
        const rawStatus = targetDevice.device_status;
        const statusObj = Array.isArray(rawStatus) ? rawStatus[0] : rawStatus;
        const isLocked = statusObj?.workstation_locked ?? true;

        // 1. If workstation is already unlocked and device is online, no-op immediately
        if (isOnline && !isLocked) {
          return jsonResponse({
            success: true,
            message: `${deviceName} is already unlocked.`,
            action: 'unlock',
            device: deviceName,
            deviceId,
            alreadyUnlocked: true,
          });
        }

        // 2. In-flight de-duplication: check if an unacknowledged UNLOCK request was enqueued in the last 15 seconds
        const recentCutoff = new Date(Date.now() - 15000).toISOString();
        const { data: recentReqs } = await supabase
          .from('authorization_requests')
          .select('id, created_at')
          .eq('device_id', deviceId)
          .eq('command_type', 'CREATE_ACCESS_SESSION')
          .eq('is_acknowledged', false)
          .gte('created_at', recentCutoff)
          .limit(1);

        if (recentReqs && recentReqs.length > 0) {
          return jsonResponse({
            success: true,
            message: `Unlocking ${deviceName}...`,
            action: 'unlock',
            device: deviceName,
            deviceId,
            inFlight: true,
          });
        }

        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'CREATE_ACCESS_SESSION',
          nonce,
          payload: {
            action: 'UNLOCK',
            isUnlock: true,
            requestedBy: userId,
            source: 'SIRI_SHORTCUT',
            biometricVerified: true,
            clientTimestamp: new Date().toISOString(),
          },
          expires_at: expiresAt,
        });

        await supabase.from('audit_logs').insert({
          user_id: userId,
          device_id: deviceId,
          event_type: 'SIRI_UNLOCK_REQUEST',
          success: true,
          reason: `Workstation unlock dispatched via Siri on iPhone`,
          details: { deviceId, source: 'SIRI' },
        });

        return jsonResponse({
          success: true,
          message: `Unlocking ${deviceName}...`,
          action: 'unlock',
          device: deviceName,
          deviceId,
        });
      }

      case 'sleep': {
        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'DEVICE_PING',
          nonce,
          payload: { action: 'sleep', requestedBy: userId, source: 'SIRI_SHORTCUT' },
          expires_at: expiresAt,
        });

        await supabase.from('audit_logs').insert({
          user_id: userId,
          device_id: deviceId,
          event_type: 'SIRI_POWER_SLEEP',
          success: true,
          reason: `Sleep mode triggered via Siri`,
          details: { deviceId, action: 'sleep' },
        });

        return jsonResponse({
          success: true,
          message: `${deviceName} is going to sleep.`,
          action: 'sleep',
          device: deviceName,
          deviceId,
        });
      }

      case 'restart':
      case 'reboot': {
        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'DEVICE_PING',
          nonce,
          payload: { action: 'restart', requestedBy: userId, source: 'SIRI_SHORTCUT' },
          expires_at: expiresAt,
        });

        await supabase.from('audit_logs').insert({
          user_id: userId,
          device_id: deviceId,
          event_type: 'SIRI_POWER_RESTART',
          success: true,
          reason: `Restart triggered via Siri`,
          details: { deviceId, action: 'restart' },
        });

        return jsonResponse({
          success: true,
          message: `Restarting ${deviceName}.`,
          action: 'restart',
          device: deviceName,
          deviceId,
        });
      }

      case 'display_off':
      case 'screen_off': {
        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'DEVICE_PING',
          nonce,
          payload: { action: 'display_off', requestedBy: userId, source: 'SIRI_SHORTCUT' },
          expires_at: expiresAt,
        });

        await supabase.from('audit_logs').insert({
          user_id: userId,
          device_id: deviceId,
          event_type: 'SIRI_DISPLAY_OFF',
          success: true,
          reason: `Display turn-off triggered via Siri on iPhone`,
          details: { deviceId, action: 'display_off' },
        });

        return jsonResponse({
          success: true,
          message: `Turned off display on ${deviceName}.`,
          action: 'display_off',
          device: deviceName,
          deviceId,
        });
      }

      case 'status': {
        const rawStatus = targetDevice.device_status;
        const statusObj = Array.isArray(rawStatus) ? rawStatus[0] : rawStatus;
        const isLocked = statusObj?.workstation_locked ?? true;
        const batteryPct = statusObj?.battery_pct != null ? `${Math.round(statusObj.battery_pct)}%` : null;

        let statusSentence = `${deviceName} is ${isOnline ? 'online' : 'offline'}.`;
        if (isOnline) {
          statusSentence += ` Workstation is ${isLocked ? 'locked' : 'unlocked'}.`;
          if (batteryPct) {
            statusSentence += ` Battery at ${batteryPct}.`;
          }
        }

        await supabase.from('audit_logs').insert({
          user_id: userId,
          device_id: deviceId,
          event_type: 'SIRI_STATUS_QUERY',
          success: true,
          reason: `Status queried via Siri: ${statusSentence}`,
          details: { deviceId, statusSentence, online: isOnline, workstationLocked: isLocked, battery: batteryPct },
        });

        const formatParam = url.searchParams.get('format')?.toLowerCase();
        // If explicitly requested JSON format, return structured jsonResponse
        if (formatParam === 'json') {
          return jsonResponse({
            success: true,
            message: statusSentence,
            action: 'status',
            device: deviceName,
            deviceId,
            online: isOnline,
            workstationLocked: isLocked,
            battery: batteryPct,
          });
        }

        // Return plain text so Apple Shortcuts & Siri automatically speak and display the status aloud!
        return new Response(statusSentence, {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          },
        });
      }

      case 'speak':
      case 'say': {
        const messageText = textParam || 'Hello from your iPhone!';
        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'DEVICE_PING',
          nonce,
          payload: {
            action: 'TEXT_TO_SPEECH',
            text: messageText,
            requestedBy: userId,
            source: 'SIRI_SHORTCUT',
          },
          expires_at: expiresAt,
        });

        return jsonResponse({
          success: true,
          message: `Broadcasting message to ${deviceName}.`,
          action: 'speak',
          device: deviceName,
          text: messageText,
        });
      }

      case 'toast': {
        const toastMsg = textParam || 'Notification from Siri Shortcut';
        await supabase.from('authorization_requests').insert({
          device_id: deviceId,
          command_type: 'DEVICE_PING',
          nonce,
          payload: {
            action: 'SEND_TOAST',
            title: 'Siri Notification',
            message: toastMsg,
            requestedBy: userId,
            source: 'SIRI_SHORTCUT',
          },
          expires_at: expiresAt,
        });

        return jsonResponse({
          success: true,
          message: `Sent notification to ${deviceName}.`,
          action: 'toast',
          device: deviceName,
        });
      }

      default:
        return errorResponse(
          'INVALID_ACTION',
          `Unknown action '${action}'. Supported actions: lock, unlock, sleep, restart, display_off, status, speak, toast.`,
          400
        );
    }
  } catch (err: any) {
    console.error('[Siri Trigger Error]', err);
    return errorResponse('INTERNAL_SERVER_ERROR', err.message || 'Siri command failed', 500);
  }
}
