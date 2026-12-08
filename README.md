<div align="center">

<h1>FocusedBar</h1>

<p><strong>One thing at a time.</strong></p>

<p>A calm workspace with a focus timer, one task that matters now, and a soundscape you control.</p>

<p><a href="#features">Features</a> · <a href="#getting-started">Getting started</a> · <a href="#supabase-setup">Supabase setup</a> · <a href="#contributing">Contributing</a></p>

<p><a href="docs/screenshots/focus-room-light.png"><img src="docs/screenshots/focus-room-light.png" alt="FocusedBar in Matcha Mist light mode with the focus timer, pinned Hero Task, and Sign in and Sign up links"></a></p>

</div>

## 🍃 What is FocusedBar?

Start a focus block, pin a **Hero Task** beneath the timer, and mix the background sounds you want for that session. The Focus Room keeps the countdown and your current task in view. Tasks, settings, and progress open in separate panels when you need them.

You can start as a guest. Sign in to a configured Supabase project to sync tasks, the pinned task, timer preferences, and completed sessions across devices. The active countdown runs on the device that started it.

## 🌗 Light, dark, and three color themes

Use the **sun/moon button** at the right of the top bar to switch between light and dark mode. Choose **Matcha Mist**, **Sunrise Dew**, or **Nordic Ice** in Settings. The palette and light/dark choice work independently. Your light/dark choice is saved in your browser.

| Matcha Mist in light mode | Matcha Mist in dark mode |
| --- | --- |
| [![Lavender timer and controls on light surfaces](docs/screenshots/focus-room-light.png)](docs/screenshots/focus-room-light.png) | [![The same lavender accents against the deep plum dark backdrop](docs/screenshots/focus-room-dark.png)](docs/screenshots/focus-room-dark.png) |

[![Theme settings with Matcha Mist, Sunrise Dew, Nordic Ice, timer durations, and the audio and motion preferences](docs/screenshots/theme-settings.png)](docs/screenshots/theme-settings.png)

## Features

### Focus timer and Task Canvas

- Run **Focus**, **Short Break**, or **Long Break** sessions. Set your preferred durations or pick a quick focus preset from the header. Pause, resume, skip, reset, or add five minutes to an active session.
- Pin a **Hero Task**, organize work into **Today** and **Backlog**, and tag tasks by project. Estimate the number of focus blocks a task needs. A completed focus block counts toward the selected task.
- Hear a distinct chime for each phase. The timer gives start, stop, and completion vibration feedback on supported devices and browsers. Control timer chimes separately in Settings.

[![Task Canvas with a pinned writing task, project tags, and focus block estimates](docs/screenshots/task-canvas.png)](docs/screenshots/task-canvas.png)

### Zen & Stats

See today’s focus time, a seven-day chart, a stone stack for completed focus blocks, and the share of today’s time by project. Export session history as CSV. Signed-in users can also export their account data as JSON and choose whether to import guest data.

[![Zen drawer with sample focus history, a stone stack, weekly chart, and project allocation](docs/screenshots/zen-stats.png)](docs/screenshots/zen-stats.png)

### Ambient soundscape

Mix **Mountain Stream**, **Gentle Rain**, **Pine Breeze**, and **Deep Theta** with independent volume sliders. You can also play a local audio file. The speaker controls in the header and mixer mute the soundscape, while timer chimes use their own setting.

[![Expanded soundscape mixer with four layer sliders and its speaker control](docs/screenshots/soundscape-mixer.png)](docs/screenshots/soundscape-mixer.png)

### Mobile and keyboard controls

On phones, the bottom navigation opens Tasks, Zen, Soundscape, and Settings. On desktop, use `Space` to start, pause, or resume, `S` to skip, `R` to reset, `T` for Tasks, and `Z` for Zen. `Esc` closes an open panel.

<p align="center"><a href="docs/screenshots/focus-room-mobile.png"><img src="docs/screenshots/focus-room-mobile.png" width="310" alt="Mobile Focus Room with Sign in and Sign up links, a dark appearance toggle, and the bottom navigation"></a></p>

### Account access

Use **Sign in** or **Sign up** from the header. Email and password authentication includes email confirmation and password recovery when configured in Supabase. Google, Facebook, and GitHub appear as options, with availability set by the connected Supabase project.

| Sign in | Create an account |
| --- | --- |
| [![FocusedBar sign-in screen in dark mode](docs/screenshots/sign-in.png)](docs/screenshots/sign-in.png) | [![FocusedBar sign-up screen in light mode](docs/screenshots/sign-up.png)](docs/screenshots/sign-up.png) |

## Getting started

**Prerequisites:** Git and Node.js **22.12 or newer**, with npm. Node 24 with npm 11 was used to verify the project. [Vite requirements](https://vite.dev/guide/#getting-started)

1. **Clone the repository.** Copy the repository or fork URL from GitHub and substitute it for `YOUR_REPOSITORY_URL`.

   ```bash
   git clone YOUR_REPOSITORY_URL FocusedBar
   cd FocusedBar
   ```

2. **Check your tools and install from the lockfile.**

   ```bash
   node --version
   npm --version
   npm ci
   ```

3. **Start the development server.**

   ```bash
   npm run dev
   ```

4. **Open the URL Vite prints**, usually `http://localhost:5173`. The timer, guest tasks, analytics, and soundscape are available without Supabase credentials.

If PowerShell blocks the npm script launcher, use `npm.cmd ci` and `npm.cmd run dev`. The same `npm.cmd` form works for the commands below.

| Command | What it does |
| --- | --- |
| `npm run lint` | Checks the code with Oxlint |
| `npm run build` | Type-checks TypeScript and writes the production build to `dist/` |
| `npm run preview` | Serves the production build locally. Run the build first and open the URL the command prints |
| `npm run test:db` | Applies the migrations and runs the SQL tests in isolated PostgreSQL via PGlite |
| `npm run verify:supabase` | Runs the hosted backend checks with the test account configuration in the operations guide |

## Supabase setup

Add Supabase when you want account sign-in and cloud sync.

1. Create or select a Supabase development project. Follow the [backend operations guide](docs/backend-operations.md) to apply the migrations in `supabase/migrations/`.
2. Copy the [environment template](.env.example) to `.env.local`. Use `cp .env.example .env.local` in Bash or `Copy-Item .env.example .env.local` in PowerShell.
3. Fill in your project URL and its browser-safe publishable key.

   ```dotenv
   VITE_SUPABASE_URL=
   VITE_SUPABASE_PUBLISHABLE_KEY=
   ```

   Keep secret and service-role keys out of Vite variables. Supabase uses the signed-in user’s session and database policies to enforce account access. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

4. Enable email authentication. Configure the site URL and allow the exact callback and recovery routes for your app origin. For local development these are usually `http://localhost:5173/auth/callback` and `http://localhost:5173/update-password`. Use the actual port printed by Vite. Enable any Google, Facebook, or GitHub providers you plan to use and configure their credentials in Supabase. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
5. Restart Vite, then open **Sign up** and follow your project’s email confirmation flow. Sign in to verify that tasks and completed sessions sync.

## 🧩 Project layout

```text
src/
├── app/            Appearance and app providers
├── components/     Navigation and shared UI
├── features/       Auth, tasks, timer, soundscape, settings, and Zen
├── pages/          Focus Room
└── styles/         Theme tokens and shared styles
supabase/           Database migrations and SQL tests
scripts/            Database test runner and hosted verifier
docs/               Backend operations and README screenshots
```

## Contributing

Fork FocusedBar if you’d like to improve it. Pull requests for bug fixes, accessibility improvements, and focused feature changes are welcome.

1. Clone your fork and create a branch with `git switch -c your-change`.
2. Make your change and try the affected workflow locally.
3. Run `npm run lint` and `npm run build`. For database changes, also run `npm run test:db`.
4. Commit and push the branch to your fork, then open a pull request. Describe what changed and how you checked it. Include screenshots for UI changes and reproduction steps for bug fixes.

The screenshots in this README use sample tasks and focus sessions.
