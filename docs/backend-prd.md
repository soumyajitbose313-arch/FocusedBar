# FocusedBar backend product requirements

**Document version:** 1.1  
**Prepared:** 6 December 2026  
**Status:** Reviewed against the existing frontend. Ready for local implementation with a fresh Supabase project.  
**Intended repository path:** `docs/backend-prd.md`  
**Product:** FocusedBar — One thing at a time

**Reading guide:** Start with [current frontend findings](#2-verified-frontend-baseline), [data contracts](#6-database-model), [transaction rules](#7-query-and-mutation-contracts), [file structure](#14-proposed-file-structure), and [implementation milestones](#16-implementation-milestones). Security and release requirements apply to every milestone.

## 1. Purpose and boundaries

Give the existing FocusedBar frontend secure account access and durable cloud storage without changing its visual design, entrance transition, timer controls, or guest experience. Use a fresh Supabase project. The previous repository `supabase/` directory was intentionally removed and must not be restored as the new backend's starting point.

The first release must support email/password authentication, Google, Facebook, and GitHub OAuth, account-owned tasks, saved preferences, completed timer sessions, Zen reporting, and an explicit import of existing guest data. Keep the active timer and generated ambience in the browser.

This PRD specifies implementation requirements. It does not authorize deployment, create provider applications, or supply credentials. Verify the security requirements before release.

### 1.1 Release scope

| Priority | Deliverable |
| --- | --- |
| Required — core | Email signup and confirmation, sign-in, recovery, password update, session restoration, sign-out, and the three existing OAuth providers. |
| Required — core | Tasks, preferences, completed sessions, account isolation, guest import, retry-safe session completion, truthful Zen data, export, and clear history. |
| Required — core | Local migrations, authorization tests, staging verification, deployment instructions, retention and account-deletion procedure. |
| Optional — phase 2 | Private cloud audio upload, saved-track listing, playback, deletion, and Storage policies. |
| Deferred | Custom API server, Redis, queues on the server, realtime collaboration, shared projects, billing, teams, admin dashboard, cross-device live timer, public profiles, and automatic identity merging implemented by the app. |

No profile table is required for the current UI. Supabase Auth supplies the account ID and email. A future editable profile can justify a separate table. Project allocation uses task tags, so a separate `projects` table is also unnecessary.

### 1.2 Do I need to sign in to Supabase?

- **For this PRD and frontend work:** no.
- **For local backend development:** a local CLI stack can run without creating a hosted project. Plan for a compatible Node installation and Docker Desktop on Windows.
- **For staging and production:** yes. The owner must sign in to the Supabase Dashboard, create the hosted projects, choose their region and plan, and configure Auth. CLI deployment requires authorized access to the selected project.
- **For OAuth:** the owner also needs access to Google, Meta/Facebook, and GitHub developer settings.
- **For production authentication emails:** the owner needs an email provider and permission to configure the sending domain.
- **For FocusedBar users:** users sign in to FocusedBar. They do not need a Supabase Dashboard account.

Local and hosted environments are separate workflows. See the official [CLI setup guide](https://supabase.com/docs/guides/local-development/cli/getting-started).

## 2. Verified frontend baseline

The baseline was inspected at `C:\Users\soumy\OneDrive\Desktop\FocusedBar`. Findings below are source observations, not confirmation that a hosted integration works.

### 2.1 Existing code and persistence

| Area | Existing files and callers | Current behavior | Integration work |
| --- | --- | --- | --- |
| Application entry | `src/App.tsx`, `src/main.tsx` | A small pathname/popstate router renders the focus room or `AuthPage`. `OpeningTransition` wraps the route. | Retain routing and animations. Add account lifecycle management without remounting the timer on token refresh. |
| Authentication | `features/auth/AuthPage.tsx`, `authClient.ts`, `navigation.ts` | Supabase SDK calls, PKCE configuration, forms, provider buttons, callback and recovery screens exist. Missing configuration produces a guest-friendly notice. | Configure the new project, move callback handling into one application-level auth flow, hydrate account data, and provide sign-out. |
| Preferences | `app/AppProviders.tsx`, `features/settings/preferenceStorage.ts`, `SettingsPanel.tsx` | Browser persistence, theme context, and duration inputs. | Add cloud reads and version-checked saves while retaining guest adapters. |
| Tasks | `pages/FocusRoomPage.tsx`, `features/tasks/taskStorage.ts`, `TaskCanvas.tsx`, `HeroIntentBar.tsx` | Local CRUD helpers, quick add with `#tag`, tag filtering, completion, deletion, Today/Backlog data, and pinned task. | Introduce a feature repository and account-scoped state. Preserve supported interactions. |
| Timer | `features/timer/timerMachine.ts`, `hooks/useFocusTimer.ts`, `timerStorage.ts` | Absolute end timestamp, pause/resume, reset, skip, +5 minutes, phase progression, local completion history. | Persist a stable phase ID and completion payload. Send one transactional cloud completion. |
| Zen | `features/zen/sessionMetrics.ts`, `components/ZenStatsPanel.tsx` | Local daily/weekly metrics, tag allocation, CSV export, local history clear. | Load complete report ranges, distinguish pending sessions, implement cloud history clear, and remove factual demo values. |
| Audio | `features/soundscape/audioEngine.ts`, `components/AmbientMixerDock.tsx` | Procedural Web Audio and a temporary custom-track object URL. | Keep local behavior. Cloud files are optional phase 2. |
| Shared presentation | `FocusRoomLayout.tsx`, `BrandLoader.tsx`, `OpeningTransition.tsx`, shared dialogs and hooks | Theme-aware interface, entrance and genuine-operation loader, keyboard and panel behavior. | Reuse these components for pending/error states. No redesign. |

### 2.2 Actual browser data

The generic adapter prefixes its logical keys with `focusedbar-`.

| Actual key | Stored shape | Treatment |
| --- | --- | --- |
| `focusedbar-tasks` | JSON `Task[]` | Guest data until explicitly imported. |
| `focusedbar-active-task-id` | JSON string, or absent | Guest/device-local Hero Intent. |
| `focusedbar-timer-state` | JSON `TimerState` | Local countdown, never a ticking database row. |
| `focusedbar-sessions` | JSON `FocusSession[]` | Guest completed history, eligible for import. |
| `focusedbar-preferences` | JSON preference object | Guest preferences, eligible for import. |
| Custom audio | React state plus `URL.createObjectURL(file)` | No durable file or upload metadata to migrate. |

### 2.3 Integration issues found in the source

1. The hook saves the completed timer state separately from history and progress. Its duplicate guard is a component ref, and `recordSession()` generates a new UUID each time. Reload can replay a completion, and a crash between writes can leave partial results. A durable phase ID and one recoverable completion commit are required.
2. Session history and task progress currently update separately. Cloud completion must make these writes atomic.
3. `FocusRoomPage` seeds four example tasks whenever the loaded array is empty. Cloud empty states must remain empty. Identify demo content explicitly during import rather than uploading examples silently.
4. The sidebar forces at least `1.8` focus hours. Zen includes an `18.4 hrs` fallback, illustrative empty bars, and a hardcoded six-day streak. Account reports must show measured values, including zero, using the same layout.
5. `Preferences` and `UserPreferences` duplicate their shape and have different breathing defaults. Use the current storage adapter's first-run default as canonical: `breathingGuidance = true`. Normalize reset and first-run behavior together.
6. The current theme IDs are `matcha`, `sunrise`, and `nordic`. The `matcha` ID currently renders the lavender palette, including `#8661C1` and `#2E294E`. Preserve those IDs and colors. README's botanical-green description is outdated.
7. Settings currently saves durations and applies theme changes. `singingBowl` and `strictMode` are component-local toggles without persistent behavior. Do not invent backend guarantees for them. Existing preference fields such as auto-start are represented in types but are not all wired to behavior.
8. The task adapter supports edits and section moves, but the current canvas exposes a smaller set of controls. Provide repository operations for the existing model without adding an editing interface as part of this integration.
9. `dueTime` contains display text such as `5:00 PM`, `Tomorrow`, and `Nov 18`. It is not a reliable timestamp.
10. Zen's actual export is CSV, although the README says JSON. Its date grouping mixes local boundaries and UTC date labels. Current tag allocation reads live task tags, so deleting a task loses its historical category.
11. The active-task fallback can display the first task while the stored ID points elsewhere. Resolve one effective Hero Intent before recording a completion.
12. The current callback can navigate using a pre-existing session after an unsuccessful link exchange. The recovery page also enables password updates when any session exists. Require evidence from the current redirect before either route reports success.

These are data correctness requirements for integration. Preserve layout, brand treatment, responsive behavior, and user-controlled timer transitions. Do not turn dormant settings into new behavior during this backend work.

## 3. Architecture

Use one existing Supabase JavaScript client, typed from the database schema. Feature repositories call the Data API. Supabase Auth verifies identity. Postgres grants, RLS, constraints, and a small set of transactional functions enforce data access and consistency.

### 3.1 Trust boundaries

```mermaid
flowchart LR
  subgraph browser[Browser — untrusted inputs]
    UI[Existing React interface]
    AuthState[AuthProvider]
    Repo[Feature repositories]
    Local[Guest storage and local countdown]
    Queue[Account-scoped completion outbox]
    UI --> AuthState
    UI --> Repo
    UI <--> Local
    Repo <--> Queue
  end
  subgraph hosted[Supabase — trusted service boundary]
    Auth[Auth — identity and tokens]
    API[Data API — authenticated requests]
    DB[Postgres — grants, RLS, constraints, transactions]
    Storage[Optional private Storage — object policies]
    API --> DB
  end
  Providers[Official Google, Facebook and GitHub sign-in]
  Mail[Configured authentication email service]
  AuthState <-->|HTTPS / PKCE| Auth
  Auth <--> Providers
  Auth --> Mail
  Repo <-->|HTTPS / user access token| API
  Repo <-->|Optional authenticated access| Storage
```

Browser storage and user-supplied IDs are not trusted authorization sources. A publishable key identifies the application; the authenticated token identifies its user. Secret keys are limited to trusted administration. See [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

### 3.2 Keep the backend small

- Three primary tables: `tasks`, `focus_sessions`, `user_preferences`.
- One support table: `guest_imports`, containing import receipts and ID mappings.
- Optional phase 2 table: `audio_tracks`.
- Ordinary task and preference queries use the Data API with RLS.
- Narrow database functions handle session completion, task deletion, history clear, and guest import.
- No Edge Function is required for the core release. Account deletion initially has a documented owner-operated process. Self-service deletion later requires a trusted Admin API operation and a separate approved scope.
- No Realtime subscription is required. Refresh on sign-in, tab focus, panel opening, and successful writes. Coalesce repeated refresh triggers.

Database functions are appropriate for multi-row transactions. Their execution privileges need explicit review. See [Supabase database functions](https://supabase.com/docs/guides/database/functions).

### 3.3 Ownership and source of truth

| Data | Guest | Signed-in account |
| --- | --- | --- |
| Tasks and completed progress | Browser | Postgres, with account-scoped React state for the current workspace |
| Saved preferences | Browser | Postgres, with local form edits shown as pending until saved |
| Completed sessions | Browser | Postgres for confirmed sessions, with a device queue for pending completions |
| Countdown, current phase, pause state | Browser | IndexedDB, bound to the account that started the phase |
| Hero Intent | Browser | Postgres, with an owner-bound task reference and selection revision |
| Panel state, animations, audio mix | Browser | Browser |
| Uploaded custom audio | Temporary browser file | Optional private Storage with metadata |

## 4. Feature integration matrix

| Feature | Current frontend entry point | Source of truth | Backend operation | Authorization | Offline or failure behavior | Acceptance test |
| --- | --- | --- | --- | --- | --- | --- |
| Guest room | `App`, `FocusRoomPage` | Guest browser namespace | None | No cloud data access | Works when Supabase is absent or unreachable | G01 |
| Signup/login/providers | `AuthPage` | Supabase Auth | SDK signup/sign-in/OAuth methods | Auth verifies credentials or provider identity | Clear retry or guest action; no fake success | A01–A05 |
| Callback/recovery | `/auth/callback`, `/update-password` | Auth session | SDK code exchange/recovery/update | Valid Auth flow; tokens verified by service | Expired/cancelled/reused links offer restart | A03–A06 |
| Session restore/sign-out | Proposed `AuthProvider` | Auth plus account-scoped cache | Restore, refresh, sign-out | Current authenticated user | Stop protected retries on expiry; guest remains usable | A07, I03 |
| Tasks | `TaskCanvas`, `taskStorage`, `FocusRoomPage` | `tasks` | List, insert, version-checked update, delete RPC | Owner RLS and immutable owner | Signed-in writes require connectivity; retain failed input | T01–T03 |
| Hero Intent | `HeroIntentBar`, `FocusRoomPage` | Postgres for accounts, browser for guests | `set_active_task` and `delete_task` | Only live tasks belonging to the account may be selected | Refresh after a stale write, clear the selection when the task is deleted | T04 |
| Timer | `useFocusTimer`, `timerMachine` | Local phase envelope | None per tick | Local owner binding | Continue offline and across reload | F01–F03 |
| Completion/progress | `useFocusTimer`, `timerStorage` | `focus_sessions`, `tasks` | `record_session_completion` | Owner verified inside transaction | Durable retry using the same completion ID | F04–F07 |
| Zen/allocation | `ZenStatsPanel`, `sessionMetrics` | Owner sessions | Range query and paginated history | Owner RLS | Cached data marked stale; pending rows deduplicated | Z01–Z03 |
| History clear/export | `ZenStatsPanel` | Owner sessions | `clear_session_history`; paged reads | Owner only | Clear requires online confirmation; export identifies scope | Z04–Z05 |
| Preferences | `AppProviders`, `SettingsPanel` | `user_preferences` | Read/bootstrap/version-checked patch | Owner RLS and column grants | Retain unsaved draft; do not overwrite remote silently | P01–P03 |
| Generated ambience | `audioEngine`, `AmbientMixerDock` | Browser | None | None | Existing offline behavior preserved | G02 |
| Private audio — optional | `AmbientMixerDock` | `audio_tracks` and private objects | Upload/list/play/delete | Metadata RLS and Storage policies | Local track remains available; failed upload is recoverable | S01–S04 |

### 4.1 Frontend connection checklist

1. Select a disposable local stack or a separate hosted development project. Apply the migrations from this repository and verify their target. Generate database types from that schema.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Restart Vite locally or rebuild the hosted frontend after changing these values. Keep privileged credentials on the server. Follow the [backend operations guide](backend-operations.md) for either environment.
3. Enable the chosen authentication methods and configure the exact frontend callback and recovery URLs. Exercise sign-in, reload and sign-out before enabling account writes.
4. Run the two-account checks below. A given browser can switch users, so the frontend must cancel old account requests, check the owner before issuing new work, and read and write the correct local namespace.

| Frontend entry point | Supabase operation | End-to-end check |
| --- | --- | --- |
| Login, signup and password recovery screens | Supabase Auth and one PKCE exchange in the browser | A real user can restore their session after reload. A stale recovery link cannot unlock the form. |
| Task Canvas and Settings | Owner-scoped task and preference queries and writes | Two accounts see their own records. A stale version produces a conflict, and the draft remains available. |
| Focus timer | Local countdown and the `record_session_completion` RPC after expiry | The network can drop after commit. A retry uses the same completion ID and the task receives one credit. |
| Zen and guest import | History queries, `clear_session_history` and `import_guest_data` | History and a selected guest archive reconcile with the correct account. Clear applies to the intended history generation. |

Use the [implementation checkpoints](backend-operations.md) to distinguish the specification above from flows already implemented and tested. Staging validation uses ordinary user credentials and the Data API.

## 5. Authentication and authorization behavior

### 5.1 Routes and account states

| Route or event | Required behavior |
| --- | --- |
| `/` | Public focus room. Guest access remains available. Account hydration must not block the local countdown. |
| `/signup` | Email/password and confirmation field. Require verified email before ordinary password sign-in. Show a neutral confirmation message without exposing whether another account exists. |
| `/login` | Email/password and all three OAuth providers. Successful authentication begins account hydration. |
| `/auth/callback` | Finish the single PKCE exchange, process errors, remove sensitive URL parameters, then navigate to an approved internal destination. |
| `/forgot-password` | Submit reset request. Return the same neutral acknowledgement for known and unknown addresses. |
| `/update-password` | Wait for the recovery flow to initialize. Never treat an unrelated cached session as proof that a recovery link succeeded. Submit through Auth and handle service rejection. |
| App startup | `AuthProvider` exposes `unconfigured`, `restoring`, `guest`, `authenticated`, and `error`. Data hydration has its own loading/error state. |
| Token refresh | Keep the same account's UI and timer mounted. Refresh requests through the SDK. |
| Sign-out | Warn about unsynced completions. Let the user cancel, synchronize, export pending records, or explicitly discard them. Clear account cache and private playback before entering the guest namespace. |

Keep PKCE and centralize redirect handling in the application-level auth flow. Disable automatic URL exchange with `detectSessionInUrl: false` and call `exchangeCodeForSession` explicitly on the two approved redirect routes. Use one in-flight result per incoming code for the page lifetime so remounts and React Strict Mode do not exchange it twice. Use the SDK's exchange result for success and handle missing codes, verifier errors, declined authorization, and failed exchanges before considering any restored session. Pass the SDK's flow ID option when a valid SDK-generated flow ID is present.

Subscribe to auth events before starting the exchange. On the password-update route, require a successful exchange and a matching `PASSWORD_RECOVERY` event for the resulting session from that exchange. Bind the password form to that session and invalidate it on account change. `INITIAL_SESSION`, a generic `SIGNED_IN` event, or a redirect URL alone does not enable recovery. Keep listener callbacks synchronous and start data hydration outside them. Remove the code and auth error parameters with history replacement after capturing the redirect result. Show a restart action when a reloaded link can no longer be used. See [the SDK exchange contract](https://supabase.com/docs/reference/javascript/auth-exchangecodeforsession).

PKCE depends on a verifier stored in the initiating browser. A link opened on another device may fail; offer a new link or a fresh sign-in instead of falling back to an unsafe flow. Avoid overlapping OAuth launches. See [PKCE behavior and limitations](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

### 5.2 Sign-in and data hydration workflow

```mermaid
sequenceDiagram
  participant User
  participant UI as Auth page
  participant Auth as Supabase Auth
  participant State as AuthProvider
  participant Repo as Feature repositories
  participant DB as Postgres / RLS
  User->>UI: Submit credentials or choose provider
  UI->>Auth: SDK authentication request
  Auth-->>State: Authenticated session or failure
  alt Authenticated
    State->>State: Set account ID and new request generation
    State->>Repo: Load preferences, tasks, recent sessions
    Repo->>DB: Authenticated owner-scoped queries
    DB-->>Repo: Allowed rows
    Repo-->>State: Account snapshot
    State-->>User: Account workspace ready
    State-->>User: Offer guest import if eligible
  else Failure or unavailable service
    State-->>User: Useful error and guest access
  end
```

Hydration must never merge guest arrays automatically. On an account change, cancel outstanding requests, invalidate the previous request generation, and clear the displayed account snapshot before loading the next account. Discard responses whose account ID or generation no longer matches.

### 5.3 OAuth configuration

Google, Facebook, and GitHub are intended core-release providers because their buttons already exist. A provider whose credentials or public access configuration are missing must show an honest unavailable state. Launching with fewer providers requires a recorded owner scope decision.

| Setting | Required value or rule |
| --- | --- |
| Provider's authorized callback | Copy the callback shown by the selected Supabase project. Hosted default pattern is `https://<project-ref>.supabase.co/auth/v1/callback`. |
| Supabase Site URL | Exact canonical deployed FocusedBar origin for that environment. |
| Supabase allowed app returns | Exact `/auth/callback` and `/update-password` URLs on approved origins. Keep local and staging URLs in their own projects. |
| Local development | Register the local Auth callback if the provider supports it. Otherwise test the provider against staging. |
| Return destination | Core release returns to `/`. If a `next` parameter is introduced, permit only an explicit list of internal paths; reject absolute and protocol-relative URLs. |
| Permissions | Request only identity/email/profile scopes needed for sign-in. No repository access, contact access, or posting permission. |

The provider callback and the app return URL serve different stages. See [redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls), [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Facebook setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook), and [GitHub setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-github).

Let Supabase manage supported identity-linking behavior. Never join accounts in application code using a submitted email or editable user metadata. Test a provider sign-in using an address already registered with email/password and document the observed identity behavior.

### 5.4 Passwords, email and abuse controls

- Proposed password minimum is 12 characters, enforced by Auth and mirrored in the form. Permit password-manager paste and long passphrases. Do not store or log passwords.
- Enable email confirmation and configure production SMTP. Use branded confirmation/recovery emails with a recognizable sender, canonical domain, and no third-party tracking redirects.
- Configure SPF, DKIM, and DMARC according to the sending provider. Verify delivery and link behavior using external test inboxes. Disable click tracking on authentication links.
- Apply Auth rate limits to signup, password sign-in, email resend, and recovery. Capture their actual configured values in deployment documentation; frontend button cooldowns are only a usability aid.
- Review public-signup abuse risk before launch. Add supported CAPTCHA if needed, including server verification, expiry/retry behavior, and an accessible fallback. A CAPTCHA site key is public configuration; its secret stays with the authentication service.
- Map provider errors to safe messages. Do not render raw callback error text as HTML. Distinguish retryable outages from invalid credentials without exposing account existence.
- After password recovery, offer a fresh sign-in and invalidate other sessions using supported Auth mechanisms. Document that already issued access tokens may remain valid until expiry; do not promise instant revocation everywhere.

These controls follow the service's [SMTP requirements](https://supabase.com/docs/guides/auth/auth-smtp), [password configuration](https://supabase.com/docs/guides/auth/password-security), and [CAPTCHA integration](https://supabase.com/docs/guides/auth/auth-captcha). Production email delivery and abuse protection must be verified on the chosen plan.

## 6. Database model

### 6.1 Shared conventions

- Use the `public` schema for the listed Data API tables. Enable RLS before exposing them.
- Every application row has `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`.
- Use UUIDs for new entities. Tasks, sessions and import receipts use a composite primary key on `(user_id, id)`. The browser creates a stable UUID once per task or timer phase. Import maps legacy IDs such as `task-1` to UUIDs.
- Use `timestamptz` for instants and ISO 8601 UTC at the API boundary. Keep display-only due text as text.
- Prefer text columns with explicit check constraints for the small existing enums.
- Server-managed `updated_at` and `version` fields prevent clients from declaring their own concurrency state. Set `version` to 1 initially and increment on every actual row update.
- All table fields are non-null unless marked nullable below. No password, access token, refresh token, provider secret, or signed URL belongs in these tables.

### 6.2 `tasks`

| Field | Postgres type / default | Requirement |
| --- | --- | --- |
| `id` | `uuid` | Owner-scoped ID. Stable across retry. |
| `user_id` | `uuid` | Owner FK. Immutable. |
| `title` | `text`, nullable only for a tombstone | Trimmed, 1–200 characters for a live task. |
| `tag` | `text`, nullable | Trimmed, 1–50 characters when present. Empty becomes null. |
| `due_time` | `text`, nullable | At most 100 characters. Preserves current display semantics. |
| `estimated_cycles` | `smallint DEFAULT 1` | Integer 1–4. |
| `completed_cycles` | `integer DEFAULT 0` | Nonnegative. Server-managed after import. |
| `section` | `text DEFAULT 'today'` | `today` or `backlog`. |
| `status` | `text DEFAULT 'pending'` | `pending`, `active`, or `completed`. Hero selection remains separate. |
| `created_at` | `timestamptz DEFAULT now()` | Creation instant. Import may preserve a validated legacy instant. |
| `updated_at` | `timestamptz DEFAULT now()` | Set by trigger. |
| `completed_at` | `timestamptz`, nullable | Set when task status becomes completed, cleared when reopened. |
| `version` | `bigint DEFAULT 1` | Optimistic concurrency version. |
| `deleted_at` | `timestamptz`, nullable | Server-managed tombstone marker. |

Constraints and indexes:

- The composite primary key supports owner-safe session foreign keys.
- Live rows require a valid title and consistent status/completion timestamp. Deleted rows are exempt from the title requirement.
- Partial index `(user_id, section, created_at DESC, id DESC) WHERE deleted_at IS NULL` supports task lists. Add a tag index only if query measurements justify it.
- Deleting a task creates a minimal tombstone. Scrub title, tag and due text. Preserve ID, owner, version and deletion marker. Retain existing session snapshots.
- Keep tombstones until account deletion. This prevents stale create/update attempts from recreating a deleted ID. Do not implement a generic upsert that clears `deleted_at`.

### 6.3 `focus_sessions`

| Field | Postgres type / default | Requirement |
| --- | --- | --- |
| `id` | `uuid` | Owner-scoped ID, equal to the persisted phase/completion ID. |
| `user_id` | `uuid` | Owner FK. |
| `task_id` | `uuid`, nullable | Composite FK `(user_id, task_id)` to `tasks(user_id, id)`. |
| `task_title` | `text`, nullable | Snapshot, at most 200 characters. |
| `task_tag` | `text`, nullable | Snapshot, at most 50 characters. |
| `phase` | `text` | Preserve existing values `focus`, `shortBreak`, `longBreak`. |
| `duration_seconds` | `integer` | Credited active seconds, 1–86,400. Excludes pauses and abandoned intervals. |
| `started_at` | `timestamptz` | Actual first start for new sessions. |
| `completed_at` | `timestamptz` | Effective endpoint, not the later retry/reopen time. |
| `received_at` | `timestamptz DEFAULT now()` | Server acceptance time. |
| `history_version` | `bigint` | Matches the account history generation at phase start/import. |
| `source` | `text DEFAULT 'timer'` | `timer` or `guest_import`; only the relevant RPC sets it. |

Checks require start no later than completion, nonnegative history version, and valid enums. Completion RPC rejects impossible timestamps, invalid numbers, and completion more than five minutes ahead of server time. Allow arbitrarily old valid offline completions unless their history version was cleared. The active duration can be shorter than wall elapsed time because of pauses. The 24-hour credited-duration limit is a proposed integrity bound; preserve the +5-minute action up to that bound and show a clear limit if reached.

Index `(user_id, completed_at DESC, id DESC)` supports history and range reports. Index `(user_id, task_id)` supports task-linked queries. Use `NO ACTION` for the task FK because ordinary deletion leaves a tombstone; account removal cascades both owner tables. Verify the account-deletion cascade in a database test.

Sessions are immutable through the public API. Task rename or deletion must not rewrite snapshots. A foreign account's task ID fails even if the caller knows its UUID.

### 6.4 `user_preferences`

| Field | Postgres type / default | Requirement |
| --- | --- | --- |
| `user_id` | `uuid` | Primary key and owner FK. One row per account. |
| `theme` | `text DEFAULT 'matcha'` | `matcha`, `sunrise`, `nordic`. |
| `focus_duration` | `smallint DEFAULT 25` | Minutes, integer 1–120. |
| `short_break_duration` | `smallint DEFAULT 5` | Minutes, integer 1–60. |
| `long_break_duration` | `smallint DEFAULT 15` | Minutes, integer 1–60. |
| `cycles_before_long_break` | `smallint DEFAULT 4` | Integer 1–12. Preserve existing valid imported values. |
| `auto_start_next_phase` | `boolean DEFAULT false` | Persist existing field; activating dormant behavior is separate work. |
| `breathing_guidance` | `boolean DEFAULT true` | Canonical first-run default. |
| `continuous_ambience` | `boolean DEFAULT false` | Preserve existing field. |
| `reduced_motion` | `boolean DEFAULT false` | Effective reduced motion is this setting OR the OS preference. |
| `custom_accent` | `text`, nullable | Exactly `#[0-9A-Fa-f]{6}` when present. |
| `history_version` | `bigint DEFAULT 0` | Server-managed, nonnegative deletion generation. |
| `active_task_id` | `uuid`, nullable | Composite reference to a task owned by this account. Mutate through `set_active_task`. |
| `active_task_version` | `bigint DEFAULT 0` | Selection revision, independent of the settings version. |
| `updated_at` | `timestamptz DEFAULT now()` | Server-managed. |
| `version` | `bigint DEFAULT 1` | Server-managed optimistic concurrency version. |

The primary key covers preference queries. Bootstrap by inserting only the authenticated `user_id` and using database defaults. If another tab already created the row, read the existing row. Never overwrite an existing preference row during hydration.

### 6.5 `guest_imports`

| Field | Postgres type | Requirement |
| --- | --- | --- |
| `id` | `uuid` | Owner-scoped request ID. Stable across retry. |
| `user_id` | `uuid` | Owner FK. |
| `source_id` | `uuid` | Stable identifier for this browser's guest archive. |
| `snapshot_hash` | `text` | Server-verified SHA-256 of the normalized selected payload. |
| `task_id_map` | `jsonb` | Legacy task IDs to cloud UUIDs. No titles or emails. |
| `session_id_map` | `jsonb` | Legacy session IDs to cloud UUIDs. |
| `task_count`, `session_count` | `integer` | Nonnegative committed row counts. |
| `preferences_applied` | `boolean` | Records explicit import choice. |
| `completed_at` | `timestamptz` | Server commit timestamp. |

Unique `(user_id, source_id)` and `(user_id, snapshot_hash)` prevent repeat import from the same archive or identical payload. Receipts appear only after the entire import commits. Restrict payload and mapping sizes. Retain receipts after history clear so old guest data cannot be re-imported automatically.

### 6.6 Frontend mapping

| Frontend field | Database field | Conversion |
| --- | --- | --- |
| `Task.id`, `FocusSession.id` | `id` | UUID for cloud records; map legacy IDs on import. |
| `Task.dueTime` | `due_time` | Nullable text; no date parsing. |
| `estimatedCycles`, `completedCycles` | `estimated_cycles`, `completed_cycles` | Integers. Completion progress comes from the server response. |
| `createdAt`, `completedAt`, `startedAt` | Corresponding snake_case fields | ISO UTC strings from `timestamptz`. |
| `FocusSession.duration` | `duration_seconds` | Seconds, without additional multiplication. |
| `taskId`, `taskTitle`, proposed `taskTag` | `task_id`, `task_title`, `task_tag` | Nullable snapshots/ID. |
| `focusDuration`, `shortBreakDuration`, `longBreakDuration` | Duration fields | Minutes. Multiply by 60 only at timer construction. |
| Other preference fields | Corresponding snake_case names | Explicit field mapping, never blind spreading of user input. |
| `TimerState.endTimestamp` | No column | Local milliseconds since epoch. |
| `TimerState.pausedAt` | No column | Existing field means remaining seconds, despite its name. |
| Panel state and mixer levels | No core column | Device-local interface state. |

Keep database rows separate from UI models. Repositories map rows to existing interfaces and carry `version` as mutation metadata. Extend `FocusSession` with optional historical tag data so legacy guest records still parse. Consolidate the duplicate preference shape without changing component contracts unnecessarily.

## 7. Query and mutation contracts

All operations use the current authenticated client. A UI-supplied `user_id` never grants access. Functions derive their owner from `auth.uid()`. Return safe application error codes, not SQL details or another user's existence.

### 7.1 Ordinary Data API operations

| Operation | Input and validation | Result | Failure behavior |
| --- | --- | --- | --- |
| `listTasks` | Owner filter; live rows only; optional section/tag; cursor | Mapped tasks and versions, ordered newest first | Preserve cache and show retry. Never replace with demo rows. |
| `createTask` | Stable UUID, trimmed title/tag/due text, estimate, section | Inserted task | On uncertain response, read the same ID. A matching live task is prior success; a tombstone is deleted, never recreated. |
| `updateTask` | ID, `expectedVersion`, allowlisted editable patch | Updated row with new version | Update uses owner, ID, version and live-row predicates. Zero rows means unavailable or conflicting; reload before asking the user to reapply. |
| `setTaskStatus` | ID, expected version, explicit target status | Updated task | Send `completed` or `pending`, not a non-idempotent `toggle` instruction. Trigger sets/clears completion time. |
| `loadPreferences` | Current owner | Existing or newly bootstrapped row | Duplicate bootstrap reads existing values. Missing configuration keeps guest mode. |
| `savePreferences` | Expected version and changed fields only | Saved preferences and new version | Keep rejected draft. Present server values and a deliberate reapply action. |
| `listSessions` | Date bounds, optional task/phase, cursor, page size | Rows plus next cursor | Distinguish failed fetch from empty history. |
| `listImportReceipts` | Current owner/source ID | Matching receipt if any | Never infer successful import from a local flag alone. |

Task lists use pages of 100, with a maximum of 200. Session history defaults to 100 rows and permits up to 500. Use keyset ordering `(completed_at DESC, id DESC)` for sessions and `(created_at DESC, id DESC)` for tasks. The next query selects rows strictly before the last tuple. Include the ID tie-breaker.

Reports use inclusive start and exclusive end instants. Fetch every page for the report range before treating the result as complete. Never calculate a week from only the first history page. For account CSV export, obtain the current history generation and a server-issued receipt cutoff through `begin_session_export` under the same lock used by completion, import and clear. Query that generation with receipts at or before the cutoff. A waiting writer must assign its receipt timestamp after acquiring the lock. Check the history generation after the last page. Cancel and offer a fresh export if it changed.

### 7.2 `record_session_completion`

**Input:** completion UUID, expected history version, phase, active duration in seconds, first start, effective completion time, nullable task ID and task snapshots. No owner parameter. The stable payload is created locally once.

**Output:** canonical session, current linked task progress/version when applicable, and `inserted` or `already_recorded`.

Required transaction sequence:

1. Require an authenticated user and an existing preference row. Lock that owner's preference row. All history clear/import/completion operations use this lock first.
2. Require the supplied history version to equal the current version. If older, return `HISTORY_CLEARED`; do not rewrite the payload to the new version.
3. Validate values and owner-safe task linkage. A same-owner deleted task may remain linked to its tombstone, but receives no new progress. A missing or foreign task fails with the same safe error.
4. Check the existing completion ID. For the same owner and identical canonical payload, return prior success. If the payload differs, return `IDEMPOTENCY_CONFLICT`. The same ID in a different account is independent.
5. Lock or atomically update the linked task using the same owner and live-row predicate so a concurrent task deletion cannot add progress to a tombstone. Insert the session and apply one progress increment in the same transaction for a linked focus phase. Breaks do not increment progress. Reaching the estimate does not automatically mark the task complete.
6. Return the canonical data. Roll back both writes if any step fails.

Concurrent submissions for the same owner's completion serialize through the lock and unique ID. Concurrent different completions increment safely. Task status changes remain independent of counted focus cycles. These records are self-reported focus activity; the backend does not verify attention or physical presence.

### 7.3 `delete_task`

**Input:** task ID and expected task version. **Output:** deleted ID and resulting version, or `already_deleted`.

Authenticate, verify ownership, lock the task, and check its version. Tombstone and scrub the task atomically. The same-owner tombstone is an idempotent success on retry. Missing/foreign rows produce `NOT_FOUND`. Return `VERSION_CONFLICT` if a live task changed since it was displayed. Preserve historical session snapshots. The frontend removes the task and validates its local Hero selection immediately after acknowledgement.

Clear-completed may call this operation for the displayed completed tasks with their versions. Report individual failures and refresh; never claim all tasks were removed after a partial result.

### 7.4 `clear_session_history`

**Input:** `expected_history_version` from the confirmation view. **Output:** current history version, deleted row count, and `cleared` or `already_cleared`.

Authenticate and lock the owner's preference row. If the expected version matches, delete all of that owner's session rows and increment `history_version` once. Preserve tasks, accumulated task cycles, preferences, and import receipts. An older expected version returns the current version with `already_cleared` and no count for the original request. A future version is invalid. This makes a retry after a lost response safe even if newer sessions have since been recorded.

The confirmation must explain that account history is removed across devices and pending completions from the previous history generation will not upload. A running timer continues visually, but a phase started under the cleared generation cannot later recreate that history. Its next newly started phase uses the refreshed generation. Keep the rejected completion available for a local export/discard decision; do not silently move it into a new generation.

This explicit behavior preserves countdown continuity while ensuring that stale devices cannot restore cleared records. Cloud clear requires connectivity. Do not optimistically announce permanent deletion while offline.

### 7.5 `import_guest_data`

**Input:** stable request/source IDs, selected validated tasks and sessions, stable ID maps, expected history version, preference import choice and expected preference version.

**Output:** committed import receipt and counts. The transaction locks the owner's preference row, checks for an existing source/payload receipt, validates every record, inserts the chosen data, optionally updates preferences, then inserts the receipt. Return prior success only for an exact normalized selection already committed for that owner. The same source or request ID with changed selection returns `IDEMPOTENCY_CONFLICT` and points to the committed receipt. Define one committed selection per archive for this release and say so in the preview. A commit clears no guest data. Invalid input rolls back the entire import.

Proposed core import limit is 500 tasks, 5,000 sessions, and 2 MiB of normalized JSON. This keeps a personal-data import within a bounded transaction. An oversized archive is not silently truncated: provide a downloadable backup and an explicit unsupported-size message. If real user archives exceed this limit during testing, a batched import extension is required before those users migrate.

Imported task `completed_cycles` is preserved once. Imported session inserts must not increment those same cycles again. Historical snapshots use the legacy session title and the corresponding imported task tag if available. Orphan sessions retain snapshots with `task_id = null`. Counts and mappings must match the submitted set exactly.

### 7.6 Error contract and retries

Repositories normalize Supabase errors into `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `VERSION_CONFLICT`, `IDEMPOTENCY_CONFLICT`, `HISTORY_CLEARED`, `RATE_LIMITED`, and `NETWORK_ERROR`. Functions may use documented SQLSTATE/custom exception codes internally, but UI code must not parse English SQL error strings.

- Retry only transient network failures, timeouts, and appropriate service errors. Respect server retry advice.
- Use exponential backoff with jitter, starting around one second and capped at 30 seconds. After five consecutive failures, keep the pending item and wait for an explicit retry, reconnect, or renewed session.
- Validation, ownership, stale history, and payload conflicts require resolution. Never loop them indefinitely.
- A request timeout is an unknown outcome. Retry stable IDs; do not generate a replacement task/session ID.
- Disable repeated mutation submission while its request is pending. Use compact `BrandLoader` states and accessible status text.

## 8. Timer lifecycle and cross-tab behavior

### 8.1 Local phase envelope

Extend local persistence around `TimerState` with a versioned envelope containing `schemaVersion`, `phaseId`, `ownerId` or guest marker, `historyVersion`, `firstStartedAt`, effective endpoint, and completion disposition. Store the envelope and its immutable completion record in the same IndexedDB database. Keep countdown state in the browser.

- Generate `phaseId` on the first start of a new interval. Pause/resume and +5 minutes retain it. Reset abandons it; the next started interval gets a new ID.
- A skipped or reset unfinished interval creates no completed-session record.
- Persist the effective endpoint when starting, resuming, or extending the interval. If it expires while the app is closed, use that endpoint and attempt completion once when reopening.
- Snapshot the owner-scoped Hero task, title, and tag at the first successful local completion commit. If completion is reconciled after a reload, resolve the Hero only from that phase owner's saved workspace. A different account's selection must never supply its task or snapshot.
- Bind ownership at phase start. Signing in partway through a guest interval does not make it an account interval. Switching accounts never reassigns an existing interval.
- Reconcile restored running state from the absolute endpoint. A restored completed state with a pending receipt retries the same payload. A locally acknowledged, rejected, or legacy-completed state never creates a new event. If no account history generation is available at start, permit a guest interval with clear local-only status. Do not guess a generation for cloud submission.
- Preserve manual phase transitions. Persist dormant preference flags without introducing automatic phase changes.

Migrate a legacy timer envelope once under a browser lock and retain its original endpoint. An envelope without owner metadata remains guest-owned. An already-completed legacy snapshot has no reliable completion ID: restore its completion screen and existing history without inventing another completion record. A legacy running or paused interval receives one persisted phase ID on migration. Retain its endpoint or paused remainder. Preserve unknown start times as inferred legacy values when producing history, and never use the time the app reopens as its completion time. Explain these limits in migration tests rather than trying to infer duplicate events from matching titles or timestamps.

Use one durable IndexedDB completion outbox keyed by `(ownerId, phaseId)`. Commit the `completed` envelope and the unique outbox record in the same read/write transaction before showing it as saved. An interrupted transaction leaves the previous endpoint available for reconciliation. If another tab committed the record first, reuse its payload. After cloud acknowledgement, atomically mark the local phase handled when it still exists and retire the pending outbox entry. On an acknowledgement write failure, retry through the same server ID. Preserve terminal rejections for export or discard.

Apply the same one-commit rule to guest history and guest task credit. Keep guest tasks, history and the phase envelope in transaction-capable browser storage. Import the existing guest keys once with a durable migration receipt, leave the originals recoverable, and use the new store as the sole writer after cutover. Run guest task mutations against that same store so a task edit cannot overwrite completion credit. Legacy-completed snapshots retain their existing records. Earlier duplicates with different IDs cannot be resolved reliably and should stay visible for user review.

Signed-in tabs coordinate through IndexedDB transactions on one project and account timer record. Each transaction compares the last observed revision before applying a transition. Expiry writes the completed state and its retry entry in the same transaction. `BroadcastChannel` notifies tabs after a commit. Server uniqueness remains the last guard against duplicate submission. Guest tabs still use the guest storage path.

### 8.2 Completion and retry workflow

```mermaid
flowchart TD
  End[Local timer reaches its endpoint] --> Persist[Persist immutable completion under stable phase ID]
  Persist --> LocalUI[Show completion and pending local progress]
  LocalUI --> Guest{Guest phase?}
  Guest -->|Yes| GuestSave[Save in guest history]
  Guest -->|No| Ready{Same owner authenticated and online?}
  Ready -->|No| Queue[Retain account-scoped outbox entry]
  Ready -->|Yes| RPC[Call record_session_completion]
  RPC --> Result{Result}
  Result -->|Inserted or already recorded| Ack[Reconcile canonical rows and acknowledge outbox]
  Result -->|Transient failure| Queue
  Result -->|Expired authentication| Reauth[Wait for same-account sign-in]
  Result -->|Cleared history or invalid payload| Resolve[Keep local recovery option; stop automatic retry]
  Queue -->|Reconnect or explicit retry| Ready
  Reauth --> Ready
```

Until acknowledged, deduplicate cloud and pending sessions by ID for display. An optimistic cycle increment is a presentation overlay keyed by completion ID, not a separate database update. Reconcile it with the returned task count so retries cannot increase it twice.

### 8.3 Preferences and timer timing

Use one preference state for Settings, the session-mode label, the minute dropdown, and task planned-time estimates. After a successful save, all display the same selected duration. Include a custom saved duration as a dropdown option when it is not a preset.

An idle interval adopts changed durations immediately. Running and paused intervals keep their original duration, phase ID, and endpoint until reset or the next interval. Changed cycle count applies when a new phase is created. Account hydration follows these same rules and must not reset an active timer.

## 9. Guest import, offline use and account isolation

### 9.1 Guest import workflow

The signed-in frontend exposes the import preview under **Zen & Stats → Import guest data**. The current implementation keeps the original guest keys and uses one stable browser source ID to prevent re-offering a committed selection to the same account. A separate workflow for importing later guest work remains open.

1. On first authenticated hydration, inspect the actual guest keys. Do not treat in-memory example tasks as saved user data.
2. If a guest interval is still running, defer the import offer until it finishes or is deliberately abandoned. Authentication itself may continue.
3. Validate JSON and record shapes. Keep the original data untouched. Produce a preview of task/session counts, excluded malformed records, and preference changes.
4. Identify known examples through their complete seed signature, not ID alone. Exclude untouched examples by default. Modified legacy rows with seed IDs need user review because the source has no provenance flag.
5. Require confirmation. Explain that cloud tasks/history are added to, never replaced. Default to keeping existing account preferences. A separate checkbox allows replacing them with the previewed guest settings.
6. Store a stable `focusedbar-guest-source-id` and a recoverable import draft containing selection and ID mappings. Reuse valid UUIDs only after collision checks; map non-UUID IDs once and update session task references. Never deduplicate by task title.
7. Normalize legacy theme aliases. Validate numbers as finite integers. Flag out-of-range values for review instead of silently clamping user history. Map missing task references to null while preserving titles.
8. Submit one bounded atomic import. Hash the canonical selected legacy payload on the server; exclude request IDs and generated target IDs from the content hash. Never trust a client-declared hash alone.
9. If the response is lost, query the receipt by source ID or retry the same request. Mark local import complete only after reading a committed receipt and reconciling its counts.
10. Keep the original archive until the user explicitly removes it. Separate that retained archive from future active guest data so it is not offered again. A completed receipt remains effective after history clear.

There is no partial committed import in the core design. If any row fails, the transaction rolls back and local data remains recoverable. Invalid items must be explicitly excluded in the preview before submitting a smaller valid selection. Legacy session start times were synthesized from duration; preserve them with `source = 'guest_import'` and do not describe them as precise observed start times.

### 9.2 Offline scope

| Operation | Core release behavior |
| --- | --- |
| Guest timer/tasks/preferences | Continue through existing local adapters. Surface a storage error when persistence fails. |
| Signed-in countdown | Continues without requests and persists locally. |
| Signed-in completion | Durably queues under the owner who started the phase. |
| Signed-in task create/edit/delete | Online write required. Retain form contents or a local draft on failure; no general task mutation queue. |
| Signed-in preference change | Allow local preview/draft. Mark unsaved; reapply after comparing with fresh server version. Do not silently overwrite another device's save. |
| Signed-in reports | Show cached snapshot with a stale indicator and pending-session distinction. |
| History clear, guest import, cloud audio | Online operation with explicit result. No offline promise of success. |

This limited offline scope avoids building a general synchronization engine. The guest room remains fully local. A private account cache is a convenience, not a backup or proof of authorization.

### 9.3 Cache and account boundaries

Use separate guest and account namespaces. Include the configured Supabase project reference and authenticated user ID in persistent account keys, including IndexedDB timer, cache and outbox keys. Read the Hero selection from the signed-in workspace. On upgrade, adopt a valid legacy browser pin only if the database selection has never changed. Only reveal private data after resolving the matching session. While identity is unresolved, show guest or an account loading state with no private details. SDK-managed auth storage is the only persistent token store.

On sign-out or account switch:

- Resolve unsynced records through synchronize/export/discard choices. Do not silently lose them.
- Remove the previous account's cached task/history/preferences data and pending private playback URLs after resolution. Clear in-memory references and revoke object URLs.
- Bind each protected request to the project, account and request generation before dispatch. Recheck after awaiting token refresh and pin the matching session's bearer token to that request, so the shared SDK cannot attach a newly signed-in account's token to an old operation. For PostgREST, use an explicit per-request Authorization header. Derive ownership on the server from the signed token. Cancel in-flight requests on account change and discard late results. An already accepted write can finish under its original account. Reconcile uncertain results for that account using the same stable ID.
- Once a cross-tab or forced sign-out is observed, isolate and hide the previous account immediately, clear its read cache, and halt dispatch. Keep unresolved outbox entries privately parked for their owner until same-account reauthentication or a deliberate export/discard decision.
- Pause and park any old account timer in that account's local namespace after the user's explicit switching decision. Never show its task details in the next account or guest room.
- Never send account A's queue using account B's session, even if task IDs happen to match.

When a session expires unexpectedly, keep the existing phase local and account-bound. Pause cloud writes and request same-account authentication. Provide guest navigation without copying the expired account's data into guest storage.

Account namespaces are application-level isolation within a browser profile. Site scripts and people with profile access may still read local storage. When local persistence fails because of quota or browser restrictions, display a truthful “not saved on this device” state and offer export where possible. Do not acknowledge an outbox write that failed. Revalidate the account after a long offline period before resuming uploads.

## 10. Zen metrics, allocation and exports

- Store instants in UTC. Group reports in the viewer's current IANA time zone, obtained from the browser. Label the report zone. The same UTC data may fall on different local days on different devices; a synchronized reporting-time-zone preference is deferred.
- Build local calendar boundaries in that time zone and convert them to UTC for queries. Use `[start, nextStart)` ranges and account for daylight-saving days. Do not derive a local date label by slicing a UTC ISO string.
- Focus metrics include only `phase = 'focus'`. Breaks remain in the session log but never add focus hours or project percentages.
- Daily seconds are the sum of credited durations. Cycle count is the number of unique completed focus IDs. A session spanning midnight belongs to its effective completion day, matching the existing completion-based model.
- Task filters use current task tags. Historical allocation uses the session's tag snapshot. A later rename affects future sessions only. A deleted task retains its historical title/tag.
- Normalize tag grouping with trim and case-folding while preserving a readable original label. A linked task without a tag uses “Unassigned project”; a session with no task uses “General Focus”.
- If more categories exist than the chart can show, combine the smaller ones into “Other”. Percentages must account for the entire selected range; rounding may total 99–101% unless corrected through deterministic remainder allocation.
- Calculate the existing streak label from consecutive local dates with at least one completed focus session, ending today or yesterday. Empty history is zero. Keep decorative stones distinct from factual numeric totals.
- Preserve the existing CSV action and styling. Export all selected history pages, escape quotes/newlines correctly, and neutralize spreadsheet-formula prefixes in user-controlled text. Include phase, duration units, UTC completion time, title and tag snapshots.
- **Zen & Stats → Export account JSON** downloads versioned JSON containing active tasks, the selected task ID, preferences, and confirmed sessions. The export uses a server-issued cutoff for the session pages and reads tasks and preferences during the request. Exclude tokens and credentials. Optional audio export contains metadata and an explicitly requested file download, never expiring URLs presented as a permanent backup.
- Clearing history refreshes the sidebar and Zen from a single reconciled account snapshot. Removed records must not reappear from pending items, cached pages, or import receipts.

## 11. Database authorization and security controls

### 11.1 Table grants and policies

Use `TO authenticated` policies with `(select auth.uid()) = user_id`. An unauthenticated request must have no application data access. For directly writable rows, apply owner checks to both the old row (`USING`) and proposed row (`WITH CHECK`). Table privileges and RLS are complementary controls. See [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `tasks` | Owner only; repository hides tombstones | Owner `WITH CHECK`; grant only creation columns; server defaults for counters/version/deletion | Owner `USING` + owner `WITH CHECK`; live rows only; editable-column grants only | No direct grant; `delete_task` creates tombstone |
| `focus_sessions` | Owner only | No direct grant; completion/import functions only | No direct grant | No direct grant; history-clear transaction only |
| `user_preferences` | Owner only | Owner `WITH CHECK`; grant only `user_id` for bootstrap | Owner `USING` + owner `WITH CHECK`; preference columns only | No direct grant |
| `guest_imports` | Owner only | No direct grant; import transaction only | No direct grant | No direct grant |
| `audio_tracks` — optional | Owner only | Owner check and valid private path/state | Owner checks and restricted mutable fields | Owner deletion workflow only |

Owner IDs, primary IDs, history version, deletion markers, imported progress, server timestamps, and row versions must not be alterable through ordinary client updates. Grant column-level operations as needed rather than broad table writes. Revoke unwanted default grants from `anon`, `authenticated`, and `PUBLIC`.

Direct-write triggers must validate input and maintain versions/timestamps for every write path. A client filter on `version` provides optimistic concurrency for cooperative clients; SQL constraints and restricted grants enforce integrity even when that filter is omitted.

### 11.2 Function and relationship safety

- The four mutation RPCs may use `SECURITY DEFINER` because direct writes to protected counters/history are denied. Give each a fixed empty `search_path`, schema-qualified references, a controlled owner, explicit `auth.uid()` checks, and bounded inputs.
- Revoke function execution from `PUBLIC` and `anon`. Grant only required entry-point functions to `authenticated`. Private helpers receive no exposed execution grants.
- Never trust a function argument to select the acting user. Validate referenced task ownership inside the transaction and enforce it with the composite FK.
- Avoid arbitrary SQL, dynamic table names, or generic “update any table” functions.
- Do not create owner-bypassing analytics views. If a view becomes necessary, use supported invoker security and test it with real client roles. Core reports can read base rows directly.
- Add automated checks for accidentally exposed functions, table grants and unprotected new tables. Run requests using ordinary user tokens, not only a service-role connection.

### 11.3 Threat/control/test matrix

| Risk | Enforceable control | Required verification |
| --- | --- | --- |
| Cross-account reads/writes | Owner RLS, grants, owner-safe FKs, authenticated function checks | Account B and signed-out requests cannot access A's rows, including direct REST and RPC calls. |
| Session duplication | Stable phase UUID, unique session ID, atomic progress update | Concurrent retry/reload yields one row and one cycle increment. |
| Deleted data resurrection | Task tombstones, history generations, retained import receipts | Old device requests cannot recreate deleted tasks or cleared sessions. |
| Wrong-account upload after sign-in change | Owner-scoped queues and response generations | A's pending completion is never submitted or rendered as B's. |
| Account takeover and recovery abuse | Auth validation, password policy, confirmation, rate limits, controlled recovery | Invalid, reused, cancelled and expired links fail safely; unrelated sessions do not satisfy recovery UI. |
| Misleading links/open redirects | Exact redirect configuration, internal return allowlist, official provider pages, branded email | Reject external/encoded/protocol-relative `next` values and verify production email destinations. |
| XSS/token theft | Render text through React, validate accents, CSP, no untrusted HTML | Script-like task names and callback errors render as text. No secret or token appears in logs. |
| CSV injection | CSV escaping and formula neutralization | Spreadsheet import does not execute user-supplied formulas. |
| Service credential leak | Public-only frontend env; ignored secrets; build and repository scanning | Browser bundle/source maps and committed files contain no privileged keys. |
| Signup abuse | Server-enforced Auth limits and an approved bot-protection decision | Limits still apply when bypassing frontend controls. |
| Private file exposure — optional | Private bucket, path ownership, short-lived playback credentials | Another account cannot list, upload, replace, sign or delete A's files. |

### 11.4 Browser and deployment controls

- HTTPS on staging and production. Set HSTS after confirming the intended domain/subdomain coverage.
- Deploy a tested CSP. Start with `default-src 'self'`, restrict scripts to required sources, `object-src 'none'`, `base-uri 'self'`, and `frame-ancestors 'none'`. Allow only the selected Supabase endpoints in `connect-src`; allow `blob:` in `media-src` for existing custom audio. Add CAPTCHA domains only when used.
- The current UI uses inline styles and loads fonts and Material Symbols from Google Fonts. Account for the existing font and stylesheet origins or self-host the same assets. Keep script policy restrictive and document the minimum style allowances. Test OAuth redirects and reduced-motion themes under the final policy.
- Set `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` on auth pages, and a restrictive Permissions Policy for unused camera/microphone/geolocation capabilities.
- Preserve SPA rewrites for direct auth URLs. Do not cache recovery/callback URLs or user responses in a service worker/CDN. Use suitable `Cache-Control` for authenticated operations and auth HTML where the host permits route-specific headers.
- Browser SDK tokens are exposed to JavaScript in this SPA. Do not claim HttpOnly-cookie protection. Avoid third-party scripts on auth pages and apply dependency/secret checks.
- CORS and hidden buttons are not authorization. Verify database controls through requests that bypass the UI.

## 12. Optional private cloud audio

Implement only after the core release paths pass. Existing generated ambience, local file selection, volume controls and playback remain available without cloud storage.

### 12.1 Metadata and limits

Proposed `audio_tracks` fields are `id uuid PRIMARY KEY`, `user_id uuid` owner FK, `display_name text` (1–200 characters), `storage_path text UNIQUE`, `mime_type text`, `size_bytes bigint`, `status text` (`uploading`, `ready`, `deleting`), `created_at timestamptz`, and `updated_at timestamptz`. Index `(user_id, created_at DESC, id DESC)`. Owner deletion cascades metadata only after Storage cleanup has been handled.

Use a private `custom-audio` bucket. Paths are `<auth.uid()>/<track-id>/audio.<validated-extension>`, without user-supplied directory segments or original names. Proposed per-file limit is 20 MiB. Initially allow MP3, WAV and M4A only, with a tested MIME allowlist such as `audio/mpeg`, `audio/wav`, `audio/x-wav`, and `audio/mp4`. Confirm browser compatibility before accepting additional formats.

Enforce bucket size/MIME restrictions as well as client validation. MIME and extension checks do not prove file safety. Keep files private, never execute/render them as HTML, and add trusted content inspection if product scope later introduces sharing or stronger content guarantees. A per-account storage quota is a release decision for phase 2; it needs trusted enforcement rather than a browser-only counter.

### 12.2 Object policies and lifecycle

Storage policies require the expected bucket ID, first path segment equal to the current user ID, and a corresponding owner-scoped metadata row in the allowed state. `SELECT` applies to authorized playback/signing; `INSERT` requires `uploading`; `DELETE` permits owner cleanup. No overwrite/upsert or arbitrary object move in phase 2. Access is enforced through `storage.objects` policies. See [Storage access control](https://supabase.com/docs/guides/storage/security/access-control).

Upload workflow:

1. Validate file locally and create metadata in `uploading` state with a stable ID/path.
2. Upload to that exact private path with overwrite disabled.
3. Verify object existence and metadata before marking ready. A metadata claim alone must not grant broader access.
4. On failure, attempt owner-authorized object cleanup and retain a recoverable upload state until resolved. Retry with the same ID; do not generate orphan paths.

Playback uses authenticated download or a signed URL with a proposed 10-minute lifetime. Renew only when needed and authorized. Keep signed URLs out of logs, analytics and persistent metadata. They act as bearer credentials until expiry; logging out does not revoke copies already issued. Stop local playback and release URLs on account change. See [private file delivery](https://supabase.com/docs/guides/storage/serving/downloads).

Deletion marks metadata `deleting`, removes the object through the Storage API, then removes metadata. Object-not-found is an idempotent success. Retry incomplete deletion on the next authenticated visit. Never claim a distributed database/Storage transaction is atomic. Provide an owner-run orphan cleanup check for abandoned operations.

An existing browser object URL cannot become a cloud file after refresh. Require the user to select the original file again. Do not attempt to upload a saved `blob:` URL as if it were the file.

## 13. Privacy, retention and operating procedures

### 13.1 Logs and diagnostics

Log operation name, safe error code, timing, deployment version and correlation ID. Do not log tokens, auth links, passwords, task titles, uploaded filenames, full import payloads or signed URLs. If user correlation is needed, restrict access and use a deliberately scoped identifier. Apply the same redaction to browser error reporting, host access logs and support attachments.

Proposed application diagnostic retention is 14 days. Provider log retention depends on the selected plan and must be documented separately. Enable owner/admin MFA and use least-privilege access to hosted projects and secrets.

### 13.2 Retention and deletion

| Data | Retention rule |
| --- | --- |
| Tasks/preferences/sessions | Retain until the user deletes the relevant data or the account. No automatic expiry in core. |
| Task tombstones | Retain minimal identifiers until account deletion, with user text scrubbed. |
| Guest import receipts | Retain until account deletion to prevent accidental repeat migration. |
| Guest browser archive | Retain until the user removes it; make clear that browser clearing can remove it. |
| Account cache/outbox | Clear the read cache on sign-out. Resolve or park pending records under their original account as specified in §9.3. |
| Optional private audio | Retain until file/account deletion; remove object and metadata together through the documented workflow. |
| Backups | Follow the chosen plan's actual retention. Disclose that deleted data can remain in restricted backups until expiry. |

Core account deletion is owner-assisted, through an authenticated request and documented identity verification. Do not approve deletion solely from an unauthenticated email claiming an address. Target completion within seven days of verification. Export first if requested, remove owned Storage objects through the Storage API if enabled, then delete the Auth user through trusted administration and verify cascading table deletion. Record only a minimal completion audit. Reconcile failed cleanup before claiming completion.

Self-service account deletion is deferred. If implemented later, a dedicated authenticated Edge Function must verify the caller against Auth, require recent authentication for the destructive action, derive the account ID from the verified user, use secrets only server-side, and handle partial Storage cleanup. Add it only with its own tests and lifecycle contract.

### 13.3 Backups and incident response

Before launch, record the plan's backup availability and retention. Proposed service objectives are a recovery point within 24 hours and recovery within one business day; validate a restore drill before advertising those objectives. Storage objects need a separate backup/export plan where required; database backups alone are not a file backup.

If exposure is suspected, restrict the affected function or permission, preserve redacted evidence, identify affected users and time range, rotate compromised privileged credentials, revoke affected sessions where applicable, fix the policy, and rerun isolation tests before restoring access. Assess notification obligations with the owner. A publishable key appearing in the browser is expected; a privileged secret there is an incident.

Use the [production checklist](https://supabase.com/docs/guides/deployment/going-into-prod) to verify the selected environment's operational settings.

## 14. Proposed file structure

`[E]` means an existing integration entry point, `[N]` a new implementation file, `[G]` generated output, and `[O]` optional phase 2. Unrelated existing assets and UI components stay where they are. This tree is the intended implementation, not a claim that these files have been created.

```text
FocusedBar/
├── .env.example                                  [E] Public frontend placeholders only
├── .gitignore                                    [E] Ignore local env, CLI state and test artifacts
├── package.json                                  [E] Pin CLI and add focused test scripts
├── package-lock.json                             [E] Commit reproducible dependency versions
├── README.md                                     [E] Correct feature claims and link setup docs
├── docs/
│   ├── backend-prd.md                            [N] This specification
│   └── backend-operations.md                     [N] Setup, configuration, deploy and recovery
├── src/
│   ├── main.tsx                                  [E]
│   ├── App.tsx                                   [E] Preserve routes and entrance wrapper
│   ├── app/
│   │   ├── AppProviders.tsx                       [E] Compose auth, preferences and account data
│   │   ├── AccountDataProvider.tsx                [N] Hydration, refresh and account boundaries
│   │   └── RootErrorBoundary.tsx                  [E]
│   ├── pages/
│   │   └── FocusRoomPage.tsx                      [E] Consume repositories/account state
│   ├── components/
│   │   ├── layout/
│   │   │   └── FocusRoomLayout.tsx                [E] Reuse account anchor and duration display
│   │   └── ui/
│   │       ├── BrandLoader.tsx                    [E] Real pending operations
│   │       ├── OpeningTransition.tsx              [E] Preserve entrance behavior
│   │       ├── Dialog.tsx                         [E]
│   │       └── Button.tsx                         [E]
│   ├── features/
│   │   ├── auth/
│   │   │   ├── authClient.ts                      [E] Single typed Supabase client
│   │   │   ├── AuthProvider.tsx                   [N] Auth lifecycle and useAuth
│   │   │   ├── AuthPage.tsx                       [E] Existing forms and provider controls
│   │   │   ├── AccountMenu.tsx                    [N] Sign-in state, sign-out and export actions
│   │   │   └── navigation.ts                      [E] Validated internal navigation
│   │   ├── account/
│   │   │   ├── guestImport.ts                     [N] Preview, ID mapping and receipt reconciliation
│   │   │   ├── GuestImportDialog.tsx              [N] Explicit import choice using existing dialog
│   │   │   ├── accountExport.ts                   [N] Versioned private JSON download
│   │   │   └── guestImport.test.ts                [N]
│   │   ├── tasks/
│   │   │   ├── taskTypes.ts                       [E] Existing UI types
│   │   │   ├── taskStorage.ts                     [E] Guest adapter
│   │   │   ├── taskRepository.ts                  [N] Cloud queries, mappings and versioned writes
│   │   │   ├── taskRepository.test.ts             [N]
│   │   │   └── components/
│   │   │       ├── TaskCanvas.tsx                 [E]
│   │   │       └── HeroIntentBar.tsx              [E]
│   │   ├── timer/
│   │   │   ├── timerMachine.ts                    [E] Pure local transitions
│   │   │   ├── timerStorage.ts                    [E] Versioned local phase envelope
│   │   │   ├── sessionRepository.ts               [N] Completion RPC and paginated history
│   │   │   ├── completionOutbox.ts                [N] Durable completion retry and deduplication
│   │   │   ├── timerCoordination.ts               [N] Same-origin tab ownership and notifications
│   │   │   ├── completionOutbox.test.ts           [N]
│   │   │   ├── hooks/
│   │   │   │   └── useFocusTimer.ts               [E] Persist completion before networking
│   │   │   └── components/
│   │   │       ├── TimerFace.tsx                  [E]
│   │   │       ├── TimerControls.tsx              [E]
│   │   │       └── PhaseComplete.tsx              [E]
│   │   ├── settings/
│   │   │   ├── preferenceStorage.ts              [E] Guest/default normalization
│   │   │   ├── preferenceRepository.ts            [N] Cloud preference mapping and save
│   │   │   ├── themePresets.ts                    [E] Preserve theme identities
│   │   │   └── components/
│   │   │       └── SettingsPanel.tsx              [E]
│   │   ├── soundscape/
│   │   │   ├── audioEngine.ts                     [E] Local audio remains local
│   │   │   ├── audioRepository.ts                [O] Private file lifecycle
│   │   │   └── components/
│   │   │       └── AmbientMixerDock.tsx           [E]
│   │   └── zen/
│   │       ├── sessionMetrics.ts                 [E] Timezone and snapshot-based calculations
│   │       ├── sessionMetrics.test.ts            [N]
│   │       ├── sessionExport.ts                  [N] Complete, escaped CSV export
│   │       └── components/
│   │           └── ZenStatsPanel.tsx             [E]
│   ├── lib/
│   │   ├── localStorage.ts                       [E] Legacy guest reads and local preference storage
│   │   ├── accountStorage.ts                     [N] Shared IndexedDB stores and completion transactions
│   │   ├── dataErrors.ts                         [N] Shared safe error mapping
│   │   └── formatDuration.ts                     [E]
│   └── types/
│       ├── shared.ts                             [E] UI models and canonical preference shape
│       └── database.types.ts                     [G] Generated from migrated database
├── tests/
│   ├── integration/
│   │   ├── accountIsolation.test.ts              [N] Real user-token Data API and RPC requests
│   │   └── storageIsolation.test.ts              [O]
│   └── e2e/
│       ├── auth.spec.ts                          [N]
│       ├── accountSwitching.spec.ts              [N]
│       └── timerSync.spec.ts                      [N]
├── vitest.config.ts                              [N] Unit and local integration suites
├── playwright.config.ts                          [N] Browser verification
├── .github/
│   └── workflows/
│       └── checks.yml                            [N] Local checks if repository uses GitHub
└── supabase/
    ├── [CLI-generated project configuration]      [G] Commit reviewed non-secret configuration
    ├── migrations/
    │   ├── <timestamp>_create_core_tables.sql      [N] Tables, checks, indexes, RLS enabled, grants revoked
    │   ├── <timestamp>_add_access_policies.sql     [N] Narrow grants and owner policies
    │   ├── <timestamp>_add_task_write_rules.sql    [N] Versions, status timestamps and delete_task
    │   ├── <timestamp>_record_session_completion.sql [N]
    │   ├── <timestamp>_clear_session_history.sql   [N]
    │   ├── <timestamp>_import_guest_data.sql       [N]
    │   └── <timestamp>_add_private_audio.sql       [O] Metadata, private bucket and object policies
    ├── templates/
    │   ├── confirmation.html                     [N] Reviewed authentication email
    │   └── recovery.html                         [N]
    └── tests/
        ├── account_isolation.test.sql            [N]
        ├── session_completion.test.sql           [N]
        ├── history_clear.test.sql                [N]
        ├── guest_import.test.sql                 [N]
        └── private_audio.test.sql                [O]
```

### 14.1 Implementation conventions

Keep query and mapping functions near the feature they serve. Use names such as `listTasks`, `savePreferences`, and `recordSessionCompletion`. Prefer small functions and explicit control flow. Avoid generic repository base classes, dependency-injection containers, duplicated type hierarchies, placeholder endpoints, and empty feature folders.

Comments should explain decisions such as history generations, payload immutability, or timezone boundaries. Remove obsolete comments when behavior changes. Do not add banners claiming human authorship or conceal tool assistance. Maintainability comes from clear names, focused responsibilities, tests and reviewable changes.

Use the existing SDK in `authClient.ts`; do not create a second competing session client. Do not add Redux or a router solely for this integration. The current React contexts and route handling are sufficient.

Generate `database.types.ts` after every schema change and commit it with the migration. Never manually edit generated definitions. Keep migrations forward-only after they reach a shared environment. Each SQL migration should have one coherent purpose and a real CLI-generated timestamp.

## 15. Configuration and developer workflow

### 15.1 Environment variables

The core frontend requires only:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

Store actual development values in ignored `.env.local`; use the deployment host's environment settings for staging/production. Anything prefixed `VITE_` can reach the browser bundle. Never add SMTP passwords, OAuth client secrets, database passwords, management access tokens, or Supabase secret/service-role keys there.

Optional CAPTCHA introduces a public site key in frontend configuration only when that feature is implemented. Provider and SMTP secrets belong in Supabase/provider configuration. Tests may use privileged local fixture setup through isolated test environment variables, but assertions must use ordinary account clients.

### 15.2 Version policy

The inspected `package.json` declares `@supabase/supabase-js: ^2.120.0` and has no Supabase CLI dependency. Record the exact SDK resolution from the lockfile at implementation start. Do not upgrade React, Vite or the SDK incidentally.

Plan for the documented CLI 3 workflow. Choose a stable 3.x release in milestone M0, verify its Node/runtime requirements, pin its exact version, and record `supabase --version` in `backend-operations.md`. Current documentation describes `config.jsonc`; older CLI projects use `config.toml`. Use the pinned CLI's generated format and matching reference. Installation and exact-version verification remain M0 work.

The following command families were checked against the official [CLI setup](https://supabase.com/docs/guides/local-development/cli/getting-started) and [CLI v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3). Confirm flags using the installed CLI's help before running them. Commands below are implementation instructions, not commands executed while writing this PRD.

### 15.3 Local development

Run from the actual FocusedBar repository. On Windows, `npm.cmd` and `npx.cmd` avoid PowerShell script-execution-policy problems. Use the exact CLI version pinned in the project lockfile.

```powershell
npm.cmd ci
npx.cmd supabase --version
npx.cmd supabase init
npx.cmd supabase start
npx.cmd supabase migration new create_core_tables
```

Use the generated local configuration and service URLs. Create subsequent migrations in order. Keep seed accounts synthetic and local. After writing migrations:

```powershell
npx.cmd supabase db reset
npx.cmd supabase test db
$types = npx.cmd supabase gen types typescript --schema public
if ($LASTEXITCODE -ne 0 -or !$types) { throw 'Supabase type generation failed' }
$types | Set-Content -Encoding utf8 -LiteralPath src/types/database.types.ts
npm.cmd run build
npm.cmd run lint
```

These CLI 3 database commands target local services by default. `db reset` destroys local development data: verify the reported target and preserve wanted development data first. Never add a remote target to this reset command. Unit, integration and E2E commands are added with the test tooling; record their exact script names when implemented.

### 15.4 Hosted setup and production boundary

The owner creates separate staging and production projects. Record project name, reference, region, canonical frontend origin and allowed redirects in non-secret deployment documentation.

Authenticated deployment uses these command families after verifying the intended project:

```powershell
npx.cmd supabase login
$stagingRef = 'replace-with-the-verified-staging-project-ref'
npx.cmd supabase link --project-ref $stagingRef
npx.cmd supabase migration list --remote=$stagingRef
npx.cmd supabase db push --remote=$stagingRef --dry-run
```

Replace the staging reference placeholder with the verified project reference before running this block. Review the migration list and explicit remote target before an actual push. Production uses its own verified reference and requires the owner's deployment authorization. Do not infer authorization to deploy from permission to write the PRD.

## 16. Implementation milestones

The [three-phase development sequence](backend-operations.md) groups M0?M1 into the database foundation, M2?M3 into account integration, and M4?M6 into timer history, import and release verification. M7 remains optional.

| Milestone | Work | Location / owner involvement | Exit condition |
| --- | --- | --- | --- |
| M0 — Baseline and tools | Record versions, run existing build/lint, establish meaningful baseline issues, install/pin CLI and test tools, confirm data contracts. | Local. Owner supplies no hosted secrets. | Repeatable frontend baseline and local stack start. |
| M1 — Schema and authorization | Create core tables, constraints, RLS/grants, transactional functions, synthetic fixtures and pgTAP tests. | Local. | Clean migration replay; A/B/anonymous isolation and atomicity tests pass. |
| M2 — Auth lifecycle | Central AuthProvider, callback/recovery correctness, safe sign-out, namespace separation and guest fallback. | Local email tests; owner creates staging and configures external providers/SMTP for real flows. | Auth tests pass; no cross-account cache exposure. |
| M3 — Preferences and tasks | Feature repositories, cloud hydration, version checks, pending/error states, Hero validation. | Local and staging. | Task/pref tests pass; all duration displays agree; running timer remains intact. |
| M4 — Timer persistence and Zen | Stable phase IDs, outbox, transaction retries, accurate metrics, clear history, CSV/JSON export. | Local plus staging browser tests. | Duplicate completion and stale-deletion tests pass; all reports use actual data. |
| M5 — Guest migration | Preview, mapping, atomic import, receipts, malformed/oversized data handling. | Local and staging with synthetic legacy archives. | Retry/repeat import is idempotent and original guest data remains recoverable. |
| M6 — Core release verification | Security headers, public provider checks, production email tests, performance measurement, deletion/backup runbook. | Owner chooses domain/region/plan and authorizes production deployment after review. | All required release gates below pass. |
| M7 — Optional private audio | Metadata, bucket rules, upload/play/delete lifecycle and cleanup. | Separate approved scope and storage budget. | Storage isolation and partial-failure tests pass before enabling cloud audio. |

Complete and verify each milestone before expanding scope. Keep schema migrations separate from visual components so reviews remain focused. The main frontend should remain usable throughout development with guest fallback when cloud configuration is missing.

## 17. Acceptance tests

Use two distinct verified accounts, A and B, plus a signed-out browser. Repeat critical tests through the UI and through raw SDK/Data API calls. Privileged fixture creation is acceptable; a service-role client must never be used to assert that RLS works.

### 17.1 Functional and failure tests

| ID | Scenario | Required result |
| --- | --- | --- |
| G01 | No env configuration, network outage, or signed-out visit | Guest room loads, timer/tasks remain usable, account functions show an honest state. |
| G02 | Local custom track and procedural mixer | Existing controls work without backend requests; object URLs are released correctly. |
| A01 | Signup with new and existing addresses | Confirmation required; safe messages; no duplicated app account state. |
| A02 | Correct/incorrect password and unconfirmed account | Auth service enforces policy; no account data appears before successful sign-in. |
| A03 | Valid, expired, reused and cross-browser confirmation/recovery links | Valid flow works; failures offer a safe restart without accidental account switch. |
| A04 | Google, Facebook and GitHub sign-in | All intended public providers complete in staging with approved scopes and redirects. |
| A05 | OAuth cancelled, provider unavailable, missing verifier or repeated callback | No endless spinner, no second exchange, no false success. |
| A06 | Recovery URL opened with an unrelated stored session | Cached session alone does not mark recovery complete; service errors remain visible. |
| A07 | Refresh, token expiry, sign-out, failed refresh | Auth state resolves correctly; guest access remains possible; stale private responses are ignored. |
| T01 | Task create, completion/reopen, tag filter and section data | Round trips preserve current semantics and validated values. |
| T02 | Two devices edit one task at the same version | One save succeeds; the other receives a conflict and can review/reapply. |
| T03 | Delete followed by stale update/create retry | Tombstone cannot be restored through ordinary API writes. |
| T04 | Pin task, delete pin, refresh, switch accounts | Effective Hero is valid and account-scoped; completion links to the displayed resolved task. |
| P01 | Save custom duration not present in presets | Settings, session label, dropdown and task estimates agree. |
| P02 | Change durations during running/paused interval or hydrate cloud settings | Current interval keeps its duration; next interval uses new settings. |
| P03 | Preference conflict and offline save | No silent overwrite; draft and remote versions are distinguishable. |
| F01 | Reload running timer, sleep/wake, background tab | Remaining time reconciles from endpoint without cloud ticking. |
| F02 | Pause/resume/+5/reset/skip | Stable ID retained only for the same interval; abandoned intervals add no history. |
| F03 | Switch tabs or accounts while running | Local timer ownership is coordinated; account binding cannot change. |
| F04 | Submit one completion concurrently from two tabs ten times | One session row and one task-cycle increment. |
| F05 | Response lost after successful commit | Retry returns prior success; optimistic display is reconciled once. |
| F06 | Force failure between session insertion and task progress update | Transaction rolls back both; retry succeeds once. |
| F07 | Finish offline/after auth expiry, then reconnect as B and later as A | B never receives A's completion. A may submit it after reauthentication unless history was cleared. |
| F08 | Kill and restart between endpoint reconciliation, local transaction, remote commit, and local acknowledgement | No lost completion or duplicate credit. Retrying a committed event uses its original ID and payload. |
| F09 | Reload legacy completed and paused states, then complete a new guest phase from two tabs | Legacy history/progress is preserved, the paused interval resumes under one phase ID, and the new completion adds one history entry and one task credit. |
| Z01 | Empty history and imported legacy data | No invented hours, streak or category values. |
| Z02 | Midnight, UTC offset, daylight-saving boundary, delayed upload | Consistent timezone labels and completion-day totals. |
| Z03 | Rename/delete linked task, more categories than chart slots | Historical allocation remains meaningful and totals account for every session. |
| Z04 | Clear history, lose response, retry, reconnect stale device | One generation change; old queued sessions cannot repopulate history; task progress stays as specified. |
| Z05 | Multi-page export with commas, quotes, newlines and formula-like task titles | Complete valid download without formula execution; concurrent clear cancels stale export. |
| I01 | Import legacy/non-UUID IDs, orphan sessions, changed demo task | Mappings correct, orphan title retained, demo decision explicit. |
| I02 | Repeat import, lost response, validation failure, size overflow | No duplicate rows/progress; no false receipt; original data remains recoverable. |
| I03 | Switch A to B while A is waiting for a refreshed token, after dispatch, and from a second tab | No request created for A uses B's token. Late responses from A cannot update B's UI or cache. Park A's unresolved completions under A. |
| I04 | IndexedDB/localStorage denied or quota exhausted | Honest persistence warning; no false saved acknowledgement. |
| U01 | Desktop/mobile, themes, reduced motion, keyboard use | Existing interface and entrance remain coherent; loaders reflect real pending operations. |
| S01 | B or anonymous requests A's audio object and metadata | No list/read/sign/upload/replace/delete access. |
| S02 | Oversized, unsupported or misleading file | Enforced server restriction or clear validation failure; no ready metadata for a failed upload. |
| S03 | Upload succeeds but metadata save fails; delete fails midway | Recoverable state and retry cleanup; no false success. |
| S04 | Signed URL expiry/sign-out/account switch | Renewal requires authorization; private playback is cleared locally; expiry limitation documented. |

### 17.2 Authorization tests

For every table and function, verify allowed owner operations and denied foreign/anonymous operations. Include direct ID queries, filtered queries, count queries, inserts with B's `user_id`, attempts to change ownership, direct counter/history-version changes, cross-account task FKs, RPC arguments referencing B's data, and grants accidentally inherited from `PUBLIC`.

Check that denied reads return no private rows and denied writes leave the database unchanged. Do not require every denied request to use the same HTTP status; RLS may filter rows rather than throw. Verify outcomes and absence of leaked content.

Use pgTAP with realistic roles/claims and integration tests through the actual SDK. The official [RLS testing guide](https://supabase.com/docs/guides/database/postgres/testing-row-level-security) provides the database-test foundation. Add concurrency tests for completion, history clear versus completion, and import versus history clear.

### 17.3 Performance and regression criteria

- Zero network writes per countdown tick.
- Core data hydration performs bounded queries and does not download all historical sessions at startup.
- With 500 tasks and 10,000 synthetic sessions for one staging user, task reads and 100-row history pages should meet a proposed p95 of 750 ms in the documented test region/network. Measure and report actual results rather than claiming this target is guaranteed.
- Empty/cached guest room remains responsive during an account-service outage.
- No new lint warnings or TypeScript errors. Record pre-existing warnings before implementation and resolve any affected ones.
- Production build, local migration replay, policy tests, repository tests and critical browser E2E tests pass. Browser tests include at least Chromium desktop and a mobile viewport; verify another supported browser for storage and OAuth behavior before public release.

## 18. Deployment and rollback

1. Verify the target project reference, environment, schema version and frontend origin before applying anything. Review migration dry-run output.
2. Apply migrations to local from an empty database and run tests. Keep RLS enabled and grants restricted in the table-creation migration, even before the policy migration runs.
3. Apply to staging with synthetic data. Configure all providers, SMTP, redirects and host security headers. Exercise the full browser flow using ordinary test accounts.
4. Record backups and a tested restore process. Review secrets, logs, public provider availability, privacy text and deletion procedures.
5. Prepare the production release and request owner authorization for that concrete deployment. Apply backward-compatible database additions first, then the matching frontend build.
6. Run production smoke tests using dedicated test accounts. Confirm login, owner CRUD, one completion, recovery email delivery and isolation without accessing other users' private content.

For rollback, redeploy the last compatible frontend and disable the affected new feature. Prefer a forward database correction; do not delete production tables or reverse migrations that would discard user data. If restoration is unavoidable, restore into a separate controlled project, verify it, reconcile changes since backup, and plan the cutover. Never use a hosted database reset as rollback.

## 19. Owner decisions and release gates

The architecture and data contracts above are the implementation baseline. These remaining owner decisions do not block writing local migrations and tests:

| Decision | Proposed baseline | When needed |
| --- | --- | --- |
| Hosted projects and region | Separate staging/production; region near expected users | Before hosted integration |
| Frontend domain/host | One canonical HTTPS origin per environment | Before OAuth/SMTP end-to-end setup |
| Provider applications | Google, Facebook and GitHub all in core | Before public authentication verification |
| SMTP sender and domain | Branded verified sender, no link tracking | Before public signup/recovery |
| Password and abuse settings | 12-character minimum; reviewed Auth limits; CAPTCHA decision documented | Before public signup |
| Backup plan and budget | Target 24-hour recovery point, one-business-day recovery | Before production approval |
| Privacy/deletion contact | Owner-operated verified deletion within seven days | Before public release |
| Cloud audio | Deferred until core passes; 20 MiB proposed per-file limit | Before optional phase 2 |

### Objective release checklist

- [ ] Actual SDK/CLI versions are recorded, pinned where appropriate, and reproducible.
- [ ] Clean local migration replay and database tests pass.
- [ ] A, B and anonymous access tests pass for all tables, functions and optional files.
- [ ] Email confirmation, recovery, sign-out and all enabled OAuth providers pass staging tests.
- [ ] No provider is advertised as working without its required configuration/public access.
- [ ] Stable completion IDs and atomic task progress pass concurrent, reload and lost-response tests.
- [ ] Guest import is explicit, repeat-safe and recoverable.
- [ ] Stale devices cannot restore deleted tasks or cleared history.
- [ ] Account switching cannot expose or upload the previous account's data.
- [ ] Preferences and timer controls retain their timing behavior and consistent duration displays.
- [ ] Reports and exports contain complete actual data, with tested timezone handling.
- [ ] Existing themes, entrance, keyboard controls and mobile layout remain usable.
- [ ] Build/lint/tests pass and their exact commands/results are recorded.
- [ ] Production SMTP, redirects, security headers, logging and abuse controls are verified.
- [ ] Export, account deletion, backup and rollback procedures are documented and exercised.
- [ ] The owner approves the identified production project and release.

Unconfigured providers, failing authorization tests, missing import recovery, unresolved duplicate completions, cross-account cache leaks, or unverified production email are release blockers. Optional cloud audio is not a blocker when it remains disabled and its local-only behavior is stated accurately.
