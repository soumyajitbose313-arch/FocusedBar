import { createClient } from '@supabase/supabase-js';

export const authUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const authPublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const authClient = authUrl && authPublishableKey ? createClient(authUrl, authPublishableKey, {
  auth: { flowType: 'pkce', detectSessionInUrl: false },
}) : null;

export type OAuthProvider = 'google' | 'facebook' | 'github';

export async function isOAuthProviderEnabled(provider: OAuthProvider): Promise<boolean> {
  if (!authUrl || !authPublishableKey) return false;
  try {
    const response = await fetch(new URL('/auth/v1/settings', authUrl), {
      headers: { apikey: authPublishableKey },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error();
    const settings: { external?: Partial<Record<OAuthProvider, boolean>> } = await response.json();
    return settings.external?.[provider] === true;
  } catch {
    throw new Error('Social sign-in could not be checked. Try again or use email.');
  }
}

export const authRedirect = (path: string) => new URL(path, window.location.origin).toString();
