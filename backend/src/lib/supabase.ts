import { config, supabaseConfigured } from '../config.js';

// Thin fetch wrapper for the Supabase Auth REST API. No SDK dependency.
async function authRequest<T>(path: string, init: RequestInit, key: string): Promise<T> {
  const res = await fetch(`${config.supabaseUrl}/auth/v1${path}`, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(4000),
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;
  if (!res.ok) {
    const message =
      (payload as { msg?: string; error_description?: string; message?: string })?.msg ??
      (payload as { error_description?: string })?.error_description ??
      (payload as { message?: string })?.message ??
      'Supabase Auth request failed';
    const error = new Error(message);
    (error as Error & { status?: number }).status = res.status;
    throw error;
  }
  return payload as T;
}

/** Create an auth user with an unconfirmed email (verification required). */
export async function createAuthUser(email: string, password: string, emailConfirm = false): Promise<{ id: string }> {
  return authRequest<{ id: string }>(
    '/admin/users',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.supabaseServiceRoleKey}` },
      body: JSON.stringify({ email, password, email_confirm: emailConfirm }),
    },
    config.supabaseServiceRoleKey,
  );
}

/** Best-effort cleanup when the database transaction fails after user creation. */
export async function deleteAuthUser(userId: string): Promise<void> {
  try {
    await authRequest(
      `/admin/users/${userId}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${config.supabaseServiceRoleKey}` } },
      config.supabaseServiceRoleKey,
    );
  } catch {
    // Ignore cleanup failures.
  }
}

/** Invite a user by email with a recovery/signup link. */
export async function inviteAuthUser(email: string, redirectTo: string): Promise<{ id: string } | null> {
  try {
    return await authRequest<{ id: string }>(
      '/admin/invite',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.supabaseServiceRoleKey}` },
        body: JSON.stringify({ email, redirect_to: redirectTo }),
      },
      config.supabaseServiceRoleKey,
    );
  } catch {
    return null;
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  await authRequest(
    '/recover',
    { method: 'POST', body: JSON.stringify({ email, redirect_to: config.authRedirectUrl }) },
    config.supabaseAnonKey,
  );
}

/** Update the password for the user who owns the given access token (recovery link). */
export async function updatePasswordWithToken(accessToken: string, password: string): Promise<void> {
  await authRequest(
    '/user',
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ password }),
    },
    config.supabaseAnonKey,
  );
}

/**
 * Verify an access token by asking Supabase Auth who it belongs to.
 * Supabase projects sign tokens in different ways (legacy HS256 secret or
 * asymmetric keys), so this check works without SUPABASE_JWT_SECRET.
 * Returns null for an invalid or expired token.
 */
export async function fetchSupabaseUser(accessToken: string): Promise<{ id: string; email?: string } | null> {
  if (!supabaseConfigured) return null;
  try {
    const res = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
      signal: AbortSignal.timeout(4000),
      headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string; email?: string };
    return user?.id ? { id: user.id, email: user.email } : null;
  } catch {
    return null;
  }
}

export { supabaseConfigured };
