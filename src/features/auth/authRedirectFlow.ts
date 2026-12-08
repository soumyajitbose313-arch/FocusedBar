import { authClient, authPublishableKey, authUrl } from './authClient';

type RedirectKind = 'callback' | 'update-password';
type RedirectResult =
  | { status: 'signed-in' }
  | { status: 'recovery'; accessToken: string; userId: string }
  | { status: 'error'; message: string };

let redirectAttempt: { url: string; entryId: string; result: Promise<RedirectResult> } | undefined;

export function finishAuthRedirect(kind: RedirectKind): Promise<RedirectResult> {
  const url = new URL(window.location.href);

  // Reuse the exchange only for this URL or its cleaned browser history entry.
  const existing = redirectAttempt;
  if (existing && (existing.url === url.href || existing.entryId === window.history.state?.authRedirectEntryId)) {
    return existing.result;
  }

  const entryId = crypto.randomUUID();
  const result = exchangeRedirect(kind, url).finally(() => {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.href !== url.href) return;
    for (const key of ['code', 'sb_flow_id', 'error', 'error_code', 'error_description']) {
      currentUrl.searchParams.delete(key);
    }
    // Auth redirect routes do not use hash navigation.
    currentUrl.hash = '';
    window.history.replaceState({ ...window.history.state, authRedirectEntryId: entryId }, '', currentUrl);
  });

  redirectAttempt = { url: url.href, entryId, result };
  return result;
}

async function exchangeRedirect(kind: RedirectKind, url: URL): Promise<RedirectResult> {
  const client = authClient;
  if (!client) return { status: 'error', message: 'Account sign-in is not configured yet.' };

  const failure: RedirectResult = {
    status: 'error',
    message: kind === 'update-password'
      ? 'This recovery link could not be used. Request a new link.'
      : 'Sign-in could not be completed. Start a new sign-in.',
  };
  const redirectError = (params: URLSearchParams) =>
    ['error', 'error_code', 'error_description'].some((key) => params.has(key));
  const code = url.searchParams.get('code');
  if (!code || redirectError(url.searchParams) || redirectError(new URLSearchParams(url.hash.slice(1)))) {
    return failure;
  }

  const recoveryTokens = new Set<string>();
  const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) recoveryTokens.add(session.access_token);
  });

  try {
    const flowId = url.searchParams.get('sb_flow_id');
    const { data, error } = await client.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (error || !data.session || data.session.user.is_anonymous) return failure;
    const accessToken = data.session.access_token;
    const recovered = recoveryTokens.has(accessToken);
    if (kind === 'update-password') {
      return recovered ? { status: 'recovery', accessToken, userId: data.session.user.id } : failure;
    }
    return recovered ? failure : { status: 'signed-in' };
  } catch {
    return failure;
  } finally {
    subscription.unsubscribe();
  }
}

export async function updateRecoveredPassword(
  recovery: Extract<RedirectResult, { status: 'recovery' }>,
  password: string,
) {
  if (!authClient || !authUrl || !authPublishableKey) throw new Error('Account sign-in is not configured yet.');
  const { data, error } = await authClient.auth.getSession();
  if (error || data.session?.user.id !== recovery.userId || data.session.access_token !== recovery.accessToken) {
    throw new Error('Your recovery session changed. Request a new recovery link.');
  }

  // Pin the request to the recovered session, even if another tab signs in during dispatch.
  const headers = {
    apikey: authPublishableKey,
    Authorization: 'Bearer ' + recovery.accessToken,
    'Content-Type': 'application/json',
  };
  const response = await fetch(new URL('/auth/v1/user', authUrl), {
    method: 'PUT',
    headers,
    body: JSON.stringify({ password }),
  });
  if (!response.ok) throw new Error('Your password could not be updated. Check the password requirements or request another link.');
  try {
    const revocation = await fetch(new URL('/auth/v1/logout?scope=others', authUrl), { method: 'POST', headers });
    return { otherSessionsRevoked: revocation.ok };
  } catch {
    return { otherSessionsRevoked: false };
  }
}

