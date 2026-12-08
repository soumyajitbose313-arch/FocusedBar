import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migrations = new URL('../supabase/migrations/', import.meta.url);
const tests = new URL('../supabase/tests/', import.meta.url);
const database = new PGlite();
const finished = 'FocusedBar SQL test plan completed';
let phase = 'test database setup';

// The SQL suites raise from native PostgreSQL assertions. These three helpers
// support their pgTAP wrapper when the full Supabase stack is unavailable.
const fixture = `
  create role anon;
  create role authenticated;
  create schema auth;
  create schema extensions;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth, extensions to authenticated, anon;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;

  create function extensions.plan(expected integer) returns text language plpgsql as $$
  begin
    if expected < 1 then raise exception 'SQL test plan must contain assertions'; end if;
    perform set_config('focusedbar_test.planned', expected::text, true);
    perform set_config('focusedbar_test.passed', '0', true);
    return format('1..%s', expected);
  end;
  $$;

  create function extensions.pass(description text) returns text language plpgsql as $$
  declare
    passed integer := current_setting('focusedbar_test.passed')::integer + 1;
  begin
    perform set_config('focusedbar_test.passed', passed::text, true);
    return format('ok %s - %s', passed, description);
  end;
  $$;

  create function extensions.finish() returns text language plpgsql as $$
  begin
    if current_setting('focusedbar_test.planned')::integer
      is distinct from current_setting('focusedbar_test.passed')::integer then
      raise exception 'SQL test suite did not finish every planned assertion';
    end if;
    return '${finished}';
  end;
  $$;
`;

async function sqlFiles(directory) {
  const names = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  if (!names.length) throw new Error('No SQL files found in ' + directory.pathname);
  return names;
}

try {
  await database.exec(fixture);

  for (const name of await sqlFiles(migrations)) {
    phase = name;
    await database.exec(await readFile(new URL(name, migrations), 'utf8'));
    console.log('Applied ' + name);
  }

  for (const name of await sqlFiles(tests)) {
    phase = name;
    const suite = await readFile(new URL(name, tests), 'utf8');
    const results = await database.exec(
      suite.replace(/^create extension if not exists pgtap with schema extensions;$/im, ''),
    );
    const completed = results.some(({ rows }) => rows?.some((row) => row.finish === finished));
    if (!completed) throw new Error('SQL test suite did not report completion');
    console.log('Passed ' + name);
  }

  console.log('PostgreSQL migration and SQL assertion checks passed.');
} catch (error) {
  console.error('Database check failed in ' + phase + '. ' + error.message);
  process.exitCode = 1;
} finally {
  await database.close();
}
