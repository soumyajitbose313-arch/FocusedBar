# FocusedBar backend development

Use the new `supabase/` directory for this implementation. The frontend and its guest data remain usable during development. The [backend PRD](backend-prd.md) defines the application and data contracts.

| Phase | Work | Verification before proceeding |
| --- | --- | --- |
| 1. Database foundation | Fresh local Supabase configuration, four core tables, owner policies, restricted write grants and transactional RPCs. | Replay migrations against the local stack, run the SQL suite and generate database types. |
| 2. Accounts, tasks and preferences | Connect the existing account pages through one Auth provider. Add account-scoped state, task and preference repositories, and versioned writes. | Test account switching and token refresh, guest fallback, task permissions, and email confirmation and recovery on the local stack. Verify real OAuth on staging when providers are configured. |
| 3. Timer history, Zen and guest import | Connect local phase IDs and the IndexedDB outbox to completion RPCs. Integrate history, charts, export, and explicit guest import. | Test reload, offline retries, simultaneous completions, history clear, import reconciliation and account isolation. Run the frontend regression suite and staging smoke checks. |

## Verify SQL without Docker

Run `npm.cmd ci` from the project directory, then run `npm.cmd run test:db`. The command creates a fresh in-memory PostgreSQL database with PGlite, applies every migration in order, and runs the SQL suites with simulated Auth roles and claims. It checks the database policies and transactions. Use the local Supabase stack or a hosted development project to verify Auth, OAuth, and the Data API.

## Phase 1 local commands

The project pins Supabase CLI 3.2.0. The CLI uses a running Docker-compatible container engine. Start the engine and run these commands from the FocusedBar project on Windows.

```powershell
npm.cmd ci
npx.cmd supabase --version
npx.cmd supabase config validate
npx.cmd supabase start
npx.cmd supabase test db
$databaseTypes = npx.cmd supabase gen types --lang typescript --schema public
if ($LASTEXITCODE -ne 0 -or !$databaseTypes) { throw 'Database type generation failed' }
$databaseTypes | Set-Content -Encoding utf8 -LiteralPath src/types/database.types.ts
```

`supabase start` applies migrations when it creates the local database. For a clean replay against disposable local data, use `npx.cmd supabase db reset`, then rerun `npx.cmd supabase test db`. A reset replaces local database contents.

The local configuration enables email confirmation, sets the Auth password minimum to 12 characters, and allowlists the existing callback and password recovery routes on port 5173. Use the local email catcher for verification. Configure OAuth credentials separately when setting up staging.

## Database contract notes

- Task, session and import IDs are unique within an owner account. The composite keys let two accounts use the same source UUID and support owner-checked task links.
- `record_session_completion` returns the stored session, current task progress where applicable, and `inserted` or `already_recorded`. The task credit and session insert commit together. Bootstrap `user_preferences` by inserting the user's ID before invoking a history operation.
- `clear_session_history` retains task progress and import receipts. Its older-generation retry returns `already_cleared` and a null deletion count.
- `import_guest_data` accepts normalized snake-case data. Each task and session record contains an original `legacy_id` and a target `id`. Session associations use `legacy_task_id`. Submit a complete set of supported preference values, with the expected preference version, only when the user selects preference import.
- PostgREST exposes expected `PT404` and `PT409` errors with a short application code in `message`. Repositories should map only known codes. Treat unexpected SQL errors as generic failures.

## Verification status

All six migrations and the three SQL suites pass under isolated PostgreSQL. The database tests cover the task pin, owner policies, completion retries, history clearing, guest import, and session export. The frontend production build also passes.

Docker and Podman are unavailable on this PC. Full-stack checks, native pgTAP execution and generated database types remain pending. The frontend integration can also be exercised with mocked Supabase responses.


## Windows development with hosted Supabase

FocusedBar runs in Vite and talks to Supabase over HTTPS. A hosted development Supabase project can provide the database and Auth without a container engine on the development PC. Use a fresh development project with its own redirect settings and synthetic test accounts. Keep production on a separate project.

Use the actual development project reference in the following preview. The SQL in this repository remains the migration source of truth.

```powershell
npx.cmd supabase login
$developmentRef = 'replace-with-the-development-project-reference'
npx.cmd supabase link --project-ref $developmentRef
if ($LASTEXITCODE -ne 0) { throw 'Failed to link the development project' }
npx.cmd supabase migration list --remote=$developmentRef
npx.cmd supabase db push --remote=$developmentRef --dry-run
```

Review the target and migration list before applying with `npx.cmd supabase db push --remote=$developmentRef`. Generate types from that target with `npx.cmd supabase gen types --lang typescript --schema public --remote=$developmentRef`. Use the development URL and publishable key in `.env.local`. Configure the exact `/auth/callback` and `/update-password` returns in the development project's Auth settings. The local TOML settings do not automatically configure hosted Auth. Enable email confirmation and set the hosted minimum password length to 12 characters to match the form.

### Verify the hosted Data API

Use two ordinary password-based test accounts on the development project. Open FocusedBar with each account so its preferences are created, add a sample task, and complete a focus interval. At least one account should also have a guest import receipt. Sample rows let the verifier prove that each owner can see their own records and that the other account cannot.

Create a private `.env.verify.local` in the project directory. It is ignored by version control. Keep these test passwords separate from the Vite configuration.

```dotenv
FOCUSEDBAR_VERIFY_URL=
FOCUSEDBAR_VERIFY_PUBLISHABLE_KEY=
FOCUSEDBAR_VERIFY_EMAIL_A=
FOCUSEDBAR_VERIFY_PASSWORD_A=
FOCUSEDBAR_VERIFY_EMAIL_B=
FOCUSEDBAR_VERIFY_PASSWORD_B=
```

Run `npm.cmd run verify:supabase`. The verifier signs in through Supabase Auth with the project's publishable or anonymous key, checks access to tasks, preferences, sessions and import receipts, and reads the session export boundary. It leaves workspace data in place. Exercise email confirmation, recovery and enabled OAuth providers separately through the frontend. [Hosted CLI workflow](https://supabase.com/docs/guides/local-development/cli-workflows)

## Windows development with local Supabase

On the current Windows PC, `wsl.exe` reports that WSL is uninstalled. Neither Docker nor Podman is available on PATH. For the WSL 2 setup, run `wsl --install --no-distribution` in an administrator PowerShell, restart Windows and confirm with `wsl --version`. [Microsoft's WSL commands](https://learn.microsoft.com/en-us/windows/wsl/basic-commands)

Choose one runtime after WSL 2 is available.

- **Docker Desktop.** Install it with the WSL 2 backend and start it. A new PowerShell session should return a server section for `docker info`. [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
- **Podman.** Install Podman for Windows and initialize and start a WSL machine with `podman machine init` and `podman machine start`. Confirm with `podman info`. [Podman on Windows](https://github.com/containers/podman/blob/main/docs/tutorials/podman-for-windows.md)

Once the chosen runtime responds, run the Phase 1 local commands above. If WSL reports a virtualization error, check whether virtualization is enabled in the PC's firmware. [Microsoft's WSL troubleshooting guide](https://learn.microsoft.com/en-us/windows/wsl/troubleshooting)

## Phase 2 checkpoint

The app's Auth provider now observes the existing Supabase client's session. The FocusedBar account control supports sign-out. The callback and recovery pages process one explicit PKCE exchange per incoming link. Recovery requires a matching recovery event for the exchanged session, and the password update is sent using that session's bearer token.

Signed-in tasks and preferences now load and save through Supabase. Mutations check row versions, and task creation retries an uncertain save with the same ID. Account requests carry the matching session token. When accounts change, the previous account's pending reads are cancelled and its workspace is hidden. Guest tasks, preferences, timer and pinned task still use their original browser storage. Account timer and pending completion data use separate project and account scopes.

Browser tests with mocked Supabase responses passed for preference creation, version conflict and explicit retry, task creation and duplicate-response recovery, task completion and deletion, switching between accounts while a read was pending, and restoring guest data on sign-out. Auth browser checks also covered password sign-in, session restore, rejected callbacks and recovery. Live verification against Supabase Auth and the Data API needs a configured development project. Phase 3 covers cloud timer history and task credit, Zen reporting and explicit guest import.


## Phase 3 checkpoint

New signed-in intervals bind a stable completion ID and the loaded history generation when started. The countdown remains local. At expiry, one IndexedDB transaction stores the completed timer and its immutable completion payload. Other signed-in tabs receive the committed revision, and stale actions cannot overwrite it. Sending the same ID again lets the completion function return its previous result without granting another task credit. Pending records retry on reload, reconnect, or the user's sync action. The original scope is retained when accounts change.

The signed-in countdown restores from IndexedDB. On upgrade, the first successful load transfers the previous countdown and removes its old browser key. The retry queue keeps a minimal acknowledgement after Supabase confirms a session, and confirmed rows are removed from the legacy device history only when the acknowledgement identifies them. Older intervals started before account hydration remain exportable as device-only sessions. Guest-mode storage and cross-tab guest coordination are separate from the signed-in flow.

Browser checks with mocked responses covered a failed acknowledgement after successful commit, reload and retry of the original completion, and switching accounts with the old account's session still pending. The countdown made no Supabase writes before expiry. The mock recorded one task credit. Run the live two-account checks against a configured development project before release. [Supabase RPC reference](https://supabase.com/docs/reference/javascript/rpc) and [IndexedDB completion events](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event)


### Account data and browser recovery

Tasks, preferences, the selected Hero task, and confirmed sessions use Postgres. The Hero selection refreshes with the account workspace and clears in the same transaction that deletes its task. The migration adopts a legacy pin only when no cloud selection has been made for that account. Apply `20261207000200_store_active_task.sql` before deploying the updated frontend.

Browser state remains for a live countdown, pending retries, guest records awaiting import, and SDK-managed authentication. The generic `src/lib/localStorage.ts` adapter was removed.

### Cross-device Zen and history operations

Zen and the room's focus-hours indicator load the account's seven-day history through paginated owner-filtered queries. The guest room continues to use its browser data. Zen identifies pending sessions separately from confirmed focus time. The account CSV export reads the complete history as of a server-issued cutoff. The device CSV preserves earlier local-only and unacknowledged records.

The Clear History confirmation captures the generation shown when the dialog opened. The server confirms the clear before the view resets. If the acknowledgement is lost, the same confirmation retries the same generation. A newer session can survive that retry. An export in progress is cancelled if the account history is cleared during the read.

Apply the export-boundary migration to the development project before verifying CSV and account JSON against the live Data API.

### Guest import and account JSON

Signed-in users can open **Zen & Stats → Import guest data** to review browser tasks, history, and preferences. The preview excludes unchanged example tasks, lets users choose edited examples, and requires explicit consent to skip invalid records. Account preferences stay in place unless the user chooses to replace them. A running guest interval defers import. Changes to guest data while the preview is open require confirmation of the refreshed selection. The preview provides a backup of the original stored values, including malformed records and archives that exceed the import limits.

The app saves the selected payload and new IDs before submitting the import. The saved request belongs to the Supabase project and account that initiated it. Reopening the preview checks for a committed receipt. Retrying an unconfirmed request reuses its ID, selection, and expected versions. The original guest keys remain available. This release supports one committed selection per browser archive and account. Importing additional guest work from that browser into the same account is a separate workflow.

**Zen & Stats → Export account JSON** downloads the account's active tasks, preferences, and all confirmed sessions in the current history generation. The JSON is versioned and includes the server cutoff for sessions. Tasks and preferences are read during export. Device-only sessions remain available through **Device CSV**.

Check both features against a hosted development project with two test accounts before release. Browser fixtures cover archive validation, oversized backups, preference conflicts, account switching, lost responses, and paginated downloads. The isolated PostgreSQL suite checks the import transaction and owner policy.
