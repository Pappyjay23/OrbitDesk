# OrbitDesk Screenshot Gallery

Every image is captured at **1440px desktop width**, normal 100% view, in dark mode from the running app against the seeded demo account. Regenerate the full set with:

```bash
npm run screenshots
```

The script builds the app, starts `vite preview` on port 4174, signs in through **Try the live demo**, captures each feature, and restores temporary state (pin/preference changes are reverted). Use this gallery to pick shots for the main README.

| Preview | Preview |
| --- | --- |
| ![Landing page](landing.jpg) **Landing** — hero with the one-click "Try the live demo" call to action | ![Home dashboard](home.jpg) **Home** — pinned white clock cards, MiniCurrency, finance summary, today's tasks, Search/Sync/Focus header |
| ![World Clock](world-clock.jpg) **World Clock** — big clock, meeting planner and pinned/unpinned city cards (tall capture) | ![Meeting planner](meeting-planner.jpg) **Meeting planner** — highlighted compromise window, coverage strip and expanded pairwise overlaps |
| ![Currency Exchange](currency.jpg) **Currency Exchange** — fiat + crypto converters, quick amounts, inverse rates and history charts | ![Finance Tracker](finance.jpg) **Finance Tracker** — summary, allocation chart, Monthly insights and income/expense lists |
| ![Task Manager](tasks.jpg) **Task Manager** — local times with original-zone badges, Export `.ics` and filters | ![Task Details](task-details.jpg) **Task details** — local time vs original zone and Add to calendar (`.ics`) |
| ![Add Task timezone](task-timezone.jpg) **Add Task timezone picker** — searchable zone list and live "Saved as … your time" preview | ![Focus mode](focus.jpg) **Focus mode** — full-screen timer, presets/custom duration and focus music |
| ![Command palette](command-palette.jpg) **Command palette** — pages and actions (search, notification preferences, theme, data export) | ![Command palette task search](command-palette-tasks.jpg) **Command palette — task search** — tasks with local deadline and priority |
| ![Notification preferences](notification-preferences.jpg) **Notification preferences** — push status/switch and reminder lead-time presets | ![Sync status](sync-status.jpg) **Sync status** — offline pill + `1 pending` chip and popover with per-area counts (real queued pin change) |
| ![Orbital loader](loader.jpg) **Loader** — Tailwind-only orbital loading screen | |

## Feature coverage map

- **Landing / demo entry:** `landing.jpg`
- **Home widgets + pinning:** `home.jpg`, `world-clock.jpg`
- **Meeting planner (compromise windows, coverage, pairwise):** `world-clock.jpg`, `meeting-planner.jpg`
- **Fiat & crypto exchange:** `currency.jpg`
- **Monthly insights + finance:** `finance.jpg`
- **Task timezones, local times, `.ics` export:** `tasks.jpg`, `task-details.jpg`, `task-timezone.jpg`
- **Focus mode:** `focus.jpg`
- **Command palette (pages/actions/tasks):** `command-palette.jpg`, `command-palette-tasks.jpg`
- **Notification preferences:** `notification-preferences.jpg`
- **Offline outbox + sync chip:** `sync-status.jpg`
- **PWA loader:** `loader.jpg`

## Recommended README subset

Core curated set used in the main README: `home.jpg`, `world-clock.jpg`, `finance.jpg`, `currency.jpg`, `tasks.jpg`, `command-palette.jpg`, `focus.jpg`, `landing.jpg`. Swap in `meeting-planner.jpg`, `task-details.jpg`, `task-timezone.jpg`, `command-palette-tasks.jpg`, `notification-preferences.jpg`, `sync-status.jpg` or `loader.jpg` as needed.
