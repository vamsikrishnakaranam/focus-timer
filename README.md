# Focus Timer

An ADHD-friendly timer for Windows that keeps time in view and is hard to ignore.
It starts as an installable web app (PWA) and will grow into a desktop and tray app.

**Live app:** https://vamsikrishnakaranam.github.io/focus-timer/
Open it in Edge or Chrome and choose **Install** in the address bar to get it as a Windows app.
On a phone, open the link and choose **Add to Home screen**.

**Windows app:** download the latest `-setup.exe` from
[Releases](https://github.com/vamsikrishnakaranam/focus-timer/releases) and run it. The app lives in
the system tray, can start with Windows, has an always-on-top **Mini mode**, brings itself to the
front when time is up, and asks "Still with me?" if you leave the PC during a focus block.

The **Mini timer ⧉** button (Edge and Chrome only) opens a small window that stays on top of everything else.

## Goals

- Make it easier to **start** tasks.
- Keep a simple **task list**.
- Fight **time blindness** by keeping passing time visible.
- Run customizable **Pomodoro-style** focus blocks.

## Plan

1. **Setup** – project skeleton, installable PWA, GitHub Pages deploy. *(done)*
2. **Timer and tasks** *(done)* – visual countdown with several styles (pie, bar, sand clock, water clock),
   one-click presets and custom focus blocks, task list with labels, gentle or loud alerts
   that escalate and can't be dismissed in one click.
3. **Keep time in view** *(done)* – always-on-top mini window, optional "time is passing" nudges,
   reminder when nothing has been running for a while, simple history of what you did (stored locally).
4. **Desktop and tray app** *(done)* – wrap the same code in Tauri for a tray icon, stronger
   always-on-top, start with Windows and system-wide idle detection.

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
```

Pushing to `main` builds and deploys to GitHub Pages automatically.

### Desktop app (Tauri)

Needs [Rust](https://rustup.rs) and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for Windows. Then:

```bash
npm run tauri dev     # run the desktop app with hot reload
npm run tauri build   # build the installer into src-tauri/target/release/bundle/
```

You don't need Rust just to get the app: GitHub Actions builds the Windows installer
(`.github/workflows/desktop.yml`), and pushing a tag like `v0.1.0` publishes it as a release.

## Tech

TypeScript, Vite and vite-plugin-pwa, no framework. The desktop app wraps the same code with Tauri 2 (Rust). Tests use Vitest (`npm test`).

Everything (tasks, presets, settings, history) is stored in your browser's local storage on this device.
