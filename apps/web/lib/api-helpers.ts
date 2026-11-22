// ==============================================================================
// iLock API Helpers & Standardized Responses
// ==============================================================================

import { NextResponse } from 'next/server';
import { isSupabaseConfigured, createServerClient, createServiceClient } from './supabase-server';
import { getUserIdFromSiriRequest } from './siri-auth';

export function jsonResponse<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function errorResponse(code: string, message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    { status }
  );
}

/**
 * Extracts authenticated user ID from the request session or Authorization Bearer header.
 * Returns null if not authenticated.
 */
export async function getAuthenticatedUserId(request?: Request): Promise<string | null> {
  // 1. Check Siri API Key from headers (x-api-key, Bearer ilk_siri_) or query param (?key=)
  if (request) {
    try {
      const siriUserId = await getUserIdFromSiriRequest(request);
      if (siriUserId) {
        return siriUserId;
      }
    } catch {
      // Continue to standard session auth
    }
  }

  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    // 2. Check cookies via Server Client
    const supabase = createServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (!error && user?.id) {
      return user.id;
    }

    // 3. Check Authorization Bearer header if passed (Supabase JWT)
    if (request) {
      const authHeader = request.headers.get('authorization');
      if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.substring(7).trim();
        if (token) {
          const serviceClient = createServiceClient();
          const { data: jwtUser, error: jwtErr } = await serviceClient.auth.getUser(token);
          if (!jwtErr && jwtUser?.user?.id) {
            return jwtUser.user.id;
          }
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts authenticated user details (id, email, isDemo) from the request session.
 * Returns null if not authenticated.
 */
export async function getAuthenticatedUser(request?: Request): Promise<{ id: string; email: string; isDemo: boolean } | null> {
  // 1. Check Siri API Key first
  if (request) {
    try {
      const siriUserId = await getUserIdFromSiriRequest(request);
      if (siriUserId) {
        if (isSupabaseConfigured()) {
          try {
            const supabase = createServiceClient();
            const { data } = await supabase.auth.admin.getUserById(siriUserId);
            if (data?.user) {
              return { id: siriUserId, email: data.user.email || '', isDemo: false };
            }
          } catch {
            // fallback
          }
        }
        return { id: siriUserId, email: 'siri-user@ilock.local', isDemo: false };
      }
    } catch {
      // Continue to standard session auth
    }
  }

  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = createServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (!error && user) {
      return { id: user.id, email: user.email || '', isDemo: false };
    }

    if (request) {
      const authHeader = request.headers.get('authorization');
      if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.substring(7).trim();
        if (token) {
          const serviceClient = createServiceClient();
          const { data: jwtUser, error: jwtErr } = await serviceClient.auth.getUser(token);
          if (!jwtErr && jwtUser?.user) {
            return { id: jwtUser.user.id, email: jwtUser.user.email || '', isDemo: false };
          }
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

