'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { apiFetch } from './api';
import type { Me, Role } from './types';

const TOKEN_KEY = 'finora_token';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// The frontend uses Supabase only for Auth. All financial data comes from the backend.
let supabase: SupabaseClient | null = null;
function authClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseKey) return null;
  if (!supabase) {
    supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return supabase;
}

export interface RegisterInput {
  companyName: string;
  businessType: string;
  pan: string;
  gstin?: string;
  officialEmail: string;
  mobile: string;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
  adminFullName: string;
  password: string;
  confirmPassword: string;
  fyStartMonth?: number;
}

export interface RegisterResult {
  accessToken: string | null;
  verificationRequired: boolean;
}

interface AuthState {
  ready: boolean;
  token: string | null;
  me: Me | null;
  error: string | null;
  signIn(identifier: string, password: string, remember?: boolean): Promise<void>;
  signInWithOAuth(provider: 'google' | 'apple' | 'facebook'): Promise<void>;
  demoSignIn(email?: string): Promise<void>;
  registerCompany(input: RegisterInput): Promise<RegisterResult>;
  signOut(): void;
  refreshMe(): Promise<void>;
  can(...roles: Role[]): boolean;
  canDo(module: string, action: string): boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bootstrapped = useRef(false);

  const loadMe = useCallback(async (accessToken: string): Promise<Me> => {
    const data = await apiFetch<Me>('/api/auth/me', { token: accessToken });
    setToken(accessToken);
    setMe(data);
    setError(null);
    return data;
  }, []);

  // Restore a saved session, and keep it fresh through Supabase when configured.
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    async function restore() {
      const saved = window.localStorage.getItem(TOKEN_KEY) || window.sessionStorage.getItem(TOKEN_KEY);
      if (saved) {
        try {
          await loadMe(saved);
        } catch {
          window.localStorage.removeItem(TOKEN_KEY);
          window.sessionStorage.removeItem(TOKEN_KEY);
        }
      }

      const client = authClient();
      if (client) {
        const { data } = await client.auth.getSession();
        if (data.session?.access_token) {
          try {
            await loadMe(data.session.access_token);
            window.localStorage.setItem(TOKEN_KEY, data.session.access_token);
          } catch {
            // Backend session check failed; keep whatever we had.
          }
        }
        client.auth.onAuthStateChange(async (event, session) => {
          if (event === 'SIGNED_OUT') {
            window.localStorage.removeItem(TOKEN_KEY);
            window.sessionStorage.removeItem(TOKEN_KEY);
            setToken(null);
            setMe(null);
            return;
          }
          if (session?.access_token && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
            window.localStorage.setItem(TOKEN_KEY, session.access_token);
            setToken(session.access_token);
          }
        });
      }
      setReady(true);
    }

    restore();
  }, [loadMe]);

  const finishLogin = useCallback(
    async (accessToken: string, remember = true) => {
      await loadMe(accessToken);
      if (remember) {
        window.localStorage.setItem(TOKEN_KEY, accessToken);
        window.sessionStorage.removeItem(TOKEN_KEY);
      } else {
        window.sessionStorage.setItem(TOKEN_KEY, accessToken);
        window.localStorage.removeItem(TOKEN_KEY);
      }
    },
    [loadMe],
  );

  const signIn = useCallback(
    async (identifier: string, password: string, remember = true) => {
      setError(null);
      const clean = identifier.trim();
      let email = clean;
      if (!clean.includes('@')) {
        const resolved = await apiFetch<{ data: { email: string } }>('/api/auth/resolve-identifier', {
          method: 'POST',
          body: { identifier: clean },
        });
        email = resolved.data.email;
      }

      const client = authClient();
      if (!client) throw new Error('Supabase Auth is not configured. Use demo login.');
      try {
        const authPromise = client.auth.signInWithPassword({ email, password });
        const { data, error: authError } = demoMode
          ? await Promise.race([
              authPromise,
              new Promise<never>((_, reject) => setTimeout(() => reject(new Error('auth_timeout')), 3000)),
            ])
          : await authPromise;
        if (authError) {
          if (/confirm/i.test(authError.message)) {
            throw new Error('Please verify your email before signing in.');
          }
          throw new Error(authError.message);
        }
        if (!data.session) throw new Error('No session returned');
        await finishLogin(data.session.access_token, remember);
      } catch (error) {
        // DEV ONLY: in local demo/dev mode, allow signing into locally registered accounts
        // when Supabase Auth is unreachable or the account was created in local dev fallback.
        if (demoMode) {
          const res = await apiFetch<{ accessToken: string }>('/api/auth/dev-login', {
            method: 'POST',
            body: { email: email.trim() },
          });
          await finishLogin(res.accessToken, remember);
          return;
        }
        throw error;
      }
    },
    [finishLogin],
  );

  const signInWithOAuth = useCallback(async (provider: 'google' | 'apple' | 'facebook') => {
    setError(null);
    const client = authClient();
    if (!client || !supabaseUrl || !supabaseKey) {
      throw new Error('Social sign-in is not configured yet. Please log in with Email, Phone, or Username.');
    }

    try {
      const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: supabaseKey },
      });
      if (settingsRes.ok) {
        const settings = (await settingsRes.json()) as { external?: Record<string, boolean> };
        if (settings.external && settings.external[provider] === false) {
          const name = provider.charAt(0).toUpperCase() + provider.slice(1);
          throw new Error(
            `${name} sign-in is not enabled on this project yet. Please use Email, Phone, or Username above.`,
          );
        }
      }
    } catch (err) {
      if (err instanceof Error && /not enabled/i.test(err.message)) throw err;
    }

    const redirectTo = `${window.location.origin}/dashboard`;
    const { data, error: oauthErr } = await client.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });
    if (oauthErr) {
      throw new Error(oauthErr.message);
    }
    if (data?.url) {
      window.location.assign(data.url);
    }
  }, []);

  const demoSignIn = useCallback(
    async (email?: string) => {
      setError(null);
      const res = await apiFetch<{ accessToken: string }>('/api/auth/dev-login', {
        method: 'POST',
        body: email ? { email } : {},
      });
      await finishLogin(res.accessToken);
    },
    [finishLogin],
  );

  const registerCompany = useCallback(
    async (input: RegisterInput): Promise<RegisterResult> => {
      setError(null);
      const res = await apiFetch<{ data: RegisterResult }>('/api/auth/register-company', {
        method: 'POST',
        body: input,
      });
      if (res.data.accessToken) await finishLogin(res.data.accessToken);
      return res.data;
    },
    [finishLogin],
  );

  const signOut = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    window.sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setMe(null);
    authClient()?.auth.signOut().catch(() => undefined);
  }, []);

  const refreshMe = useCallback(async () => {
    const saved = window.localStorage.getItem(TOKEN_KEY) || window.sessionStorage.getItem(TOKEN_KEY);
    if (saved) await loadMe(saved);
  }, [loadMe]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      token,
      me,
      error,
      signIn,
      signInWithOAuth,
      demoSignIn,
      registerCompany,
      signOut,
      refreshMe,
      can: (...roles) => !!me && roles.includes(me.role),
      canDo: (module, action) => !!me && me.permissions.includes(`${module}:${action}`),
    }),
    [ready, token, me, error, signIn, signInWithOAuth, demoSignIn, registerCompany, signOut, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE !== 'false';
export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);

/** Update the password for the signed-in / recovery session. Supabase owns the hash. */
export async function updateSupabasePassword(password: string): Promise<void> {
  const client = authClient();
  if (!client) throw new Error('Supabase Auth is not configured');
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error('Open the reset link from your email to continue.');
  const { error } = await client.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

/** Resend the Supabase verification email for an address. */
export async function resendVerification(email: string): Promise<void> {
  const client = authClient();
  if (!client) return;
  const { error } = await client.auth.resend({ type: 'signup', email });
  if (error) throw new Error(error.message);
}

/** Returns a checker for one module+action pair, plus helpers to hide controls. */
export function usePermission() {
  const { canDo } = useAuth();
  return {
    can: canDo,
    canAny: (keys: string[]) => keys.some((key) => {
      const [module, action] = key.split(':');
      return canDo(module, action);
    }),
  };
}
