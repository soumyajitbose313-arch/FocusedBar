import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const names = {
  url: 'FOCUSEDBAR_VERIFY_URL',
  key: 'FOCUSEDBAR_VERIFY_PUBLISHABLE_KEY',
  emailA: 'FOCUSEDBAR_VERIFY_EMAIL_A',
  passwordA: 'FOCUSEDBAR_VERIFY_PASSWORD_A',
  emailB: 'FOCUSEDBAR_VERIFY_EMAIL_B',
  passwordB: 'FOCUSEDBAR_VERIFY_PASSWORD_B',
};

const tables = {
  user_preferences: 'user_id,theme,version,history_version,active_task_id,active_task_version',
  tasks: 'user_id,id,version,deleted_at',
  focus_sessions: 'user_id,id,duration_seconds,history_version,received_at',
  guest_imports: 'user_id,id,source_id,completed_at',
};

function isPublicKey(key) {
  if (key.startsWith('sb_publishable_') && key.length > 'sb_publishable_'.length) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

function readConfig(env) {
  const missing = Object.values(names).filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error('Set these verification variables first. ' + missing.join(', '));

  let url;
  try {
    url = new URL(env[names.url].trim());
  } catch {
    throw new Error('The verification URL must be a valid Supabase project URL.');
  }

  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Use the root HTTPS URL of the development Supabase project.');
  }

  const key = env[names.key].trim();
  if (!isPublicKey(key)) throw new Error('Use a publishable key or a legacy anonymous key.');
  const accounts = ['A', 'B'].map((label) => ({
    label,
    email: env[names['email' + label]].trim(),
    password: env[names['password' + label]],
  }));
  if (accounts[0].email.toLowerCase() === accounts[1].email.toLowerCase()) {
    throw new Error('Supply two different development test accounts.');
  }
  return { url: url.origin, key, accounts };
}

function requireData({ data, error }, step) {
  if (!error && data !== null && data !== undefined) return data;
  const code = [error?.code, error?.status].map(String)
    .find((value) => value !== 'undefined' && /^[a-zA-Z0-9_-]{1,32}$/.test(value));
  throw new Error(step + ' failed' + (code ? ' (' + code + ')' : '') + '.');
}

async function signIn(client, { label, email, password }) {
  const { user, session } = requireData(
    await client.auth.signInWithPassword({ email, password }), 'Password sign-in for account ' + label,
  );
  if (!user?.id || !session) throw new Error('No authenticated session for account ' + label + '.');
  return { client, id: user.id, label };
}

async function verifyTable(table, columns, owners, anonymous) {
  const checks = await Promise.all(owners.map(async (owner, index) => {
    const other = owners[1 - index];
    const readFor = (id) => owner.client.from(table).select(columns).eq('user_id', id).limit(1);
    const [ownResult, otherResult] = await Promise.all([readFor(owner.id), readFor(other.id)]);
    const ownRows = requireData(ownResult, 'Reading ' + table + ' as account ' + owner.label);
    const otherRows = requireData(otherResult, 'Checking account isolation in ' + table);
    if (otherRows.length || ownRows.some(({ user_id }) => user_id !== owner.id)) {
      throw new Error('Account isolation failed for ' + table + '.');
    }
    return ownRows.length > 0;
  }));

  if (table === 'guest_imports' ? !checks.some(Boolean) : !checks.every(Boolean)) {
    const expected = table === 'guest_imports' ? 'at least one test account' : 'each test account';
    throw new Error('Missing sample ' + table + ' data for ' + expected + '.');
  }

  const result = await anonymous.from(table).select(columns).limit(1);
  if (result.error?.code !== '42501' && requireData(result, 'Checking anonymous account access to ' + table).length) {
    throw new Error('Anonymous access exposed data from ' + table + '.');
  }
}

export async function verifySupabase(env, fetcher = globalThis.fetch) {
  const { url, key, accounts } = readConfig(env);
  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const timedFetch = (input, init) => {
    const request = new Request(input, init);
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
    return fetcher(request, { signal });
  };
  const newClient = () => createClient(url, key, { auth, global: { fetch: timedFetch } });

  const owners = await Promise.all(accounts.map((account) => signIn(newClient(), account)));
  if (owners[0].id === owners[1].id) throw new Error('Both credentials resolved to the same account.');

  const anonymous = newClient();
  for (const [table, columns] of Object.entries(tables)) {
    await verifyTable(table, columns, owners, anonymous);
  }

  for (const owner of owners) {
    const boundary = requireData(await owner.client.rpc('begin_session_export'), 'Reading the session export boundary');
    if (!Number.isSafeInteger(boundary.history_version) || boundary.history_version < 0
      || !Number.isFinite(Date.parse(boundary.received_through))) {
      throw new Error('The server returned an invalid session export boundary.');
    }
  }

  return Object.keys(tables);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const checked = await verifySupabase(process.env);
    console.log('Supabase password sign-in, anonymous access, owner isolation and export boundary checks passed.');
    console.log('Verified tables: ' + checked.join(', '));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
