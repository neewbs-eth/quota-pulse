# Quota Pulse

**A plugin for [Hermes Agent](https://github.com/NousResearch/hermes-agent) (Hermes Desktop).**
See how much of each AI subscription you have left, as a big number, a grid of
squares and a live countdown to the reset, plus a pixel-battery chip in the
status bar.

![Quota Pulse usage page in Hermes Desktop](docs/screenshots/usage-strip.png)

Focus view:

![Quota Pulse Focus view](docs/screenshots/usage-focus.png)

Status bar chip:

![Quota Pulse status bar chip](docs/screenshots/status-bar-chip.png)

Version 1.2.1. Runs in the Hermes Desktop app on macOS; needs the
[Reset Watch](https://github.com/Adolanium/hermes-resetwatch) plugin for its data.

The numbers and plans in these pictures and in the test files are examples.

## Before you install: what a refresh does

Quota Pulse gets its numbers by running a program from another plugin: the
Reset Watch usage probe. Every refresh, and the status bar chip's regular
check, runs that probe on your computer. The probe, not Quota Pulse:

- reads the logins you already saved for your AI tools (Claude Code, Codex
  CLI, Grok CLI, Cursor, GitHub Copilot and others it knows);
- uses them to ask each of those companies' servers how much you have used;
- may write its own cache and snapshot files.

Quota Pulse's own code makes no network calls, opens no login files and writes
only to its own plugin storage. But installing it means the probe runs, so
read Reset Watch's code and notes first if you want to know exactly what it
reads and sends. `SECURITY.md` has the details.

Hiding a service only hides it from view. The probe still checks every service
it can find on each refresh; Quota Pulse cannot tell it to skip one.

## What you get

- Strip view: one row per service. Logo, name, status tag, percent left, a
  25 x 4 grid of squares, and "resets in" with the exact date. Click a row (or
  press Enter) to see every usage window and the plan. The row stays one line
  down to a page about 640px wide, then stacks.
- Focus view: one service as a hero card with a 10 x 10 grid, the others as
  tiles. Click a tile to swap. Your view and hero are remembered.
- Health at a glance: green at 40% or more left, yellow under 40% ("getting
  low"), red under 20% ("low"). The tag always says it in words too.
- Status bar chip: logo, a five-cell pixel battery and the percent for each
  main service shown on the page (Grok shows a dash until it is linked). Click
  it to open the page. A service you hide on the page leaves the chip too.
  Other services (Cursor, OpenRouter and so on) stay out of the chip until you
  switch each one on under Settings → In the status bar.
- Refresh animation: a bright column sweeps the squares, the numbers dim and
  then count to the new values; the chip's battery cells flicker while it
  checks. Off when the system asks for reduced motion.
- Settings: hide or reorder the main services, show other services the probe
  finds, turn the chip off.
- Keys: arrows move between rows, Enter opens a row, F switches view.
- Honest states. If a refresh fails you see a short, fixed message (never the
  raw error text) and a Retry button,
  and the last good numbers stay on screen with their age. Numbers older than
  15 minutes are marked out of date. If only one service fails, that service
  keeps its last good number with an "out of date" tag and its own age.
  Refresh and Retry share one limit: one manual check a minute.
- Usage is kept apart per Hermes connection and profile. If Hermes does not
  say which connection and profile a chat belongs to, Quota Pulse shows no
  saved numbers, runs nothing, and says "Can't tell which Hermes profile this
  is — open a chat in it to refresh."

Services in v1:

| Service | Source | Notes |
| --- | --- | --- |
| Claude | probe provider `anthropic` | |
| ChatGPT · Codex | probe provider `openai-codex` | shows banked resets |
| Grok | probe provider `grok` | needs the Grok CLI login; shows "not linked" with steps until then |
| Gemini | none yet | "soon" placeholder |

Anything else the probe returns (Cursor, Copilot, OpenRouter and so on) is
hidden on the page until you turn on "Other services" in Settings. The probe
collects them either way.

## Requires Reset Watch

Quota Pulse's own code does not read any account. It runs the usage probe that
ships with the Reset Watch plugin (`hermes-resetwatch`), and that probe reads
your saved logins and contacts the vendors (see "Before you install" above).
Reset Watch must be installed. Its own page can be switched off; only its
`probe.py` file is used.

If the probe is missing, the page says "Install Reset Watch first" and shows
`hermes plugins install hermes-resetwatch --no-enable` with a Copy button. The
button only copies that text; nothing is run for you.

A refresh also needs an open chat, because Hermes only runs commands inside a
chat session. With no chat open the page says "Open a chat to refresh" and keeps
showing the last good numbers.

## Install

One line installs both pieces: Reset Watch as the engine (its own page and chip
stay off) and Quota Pulse as the page you see.

    hermes plugins install hermes-resetwatch --no-enable; hermes plugins install neewbs-eth/quota-pulse --enable

If you already have Reset Watch, the first half just reports that it exists and
the second half still runs. To hide Reset Watch's own page, turn off its Desktop
switch in Capabilities → Plugins.

Then reload desktop plugins (⌘K → Reload desktop plugins) or restart Hermes
Desktop, and open **Usage** in the sidebar. If Usage is missing after the
reload, open Capabilities → Plugins and turn on Quota Pulse's Desktop switch.

- Update both later with `hermes plugins update hermes-resetwatch` and
  `hermes plugins update quota-pulse`. Reset Watch fixes reach Quota Pulse as
  soon as Reset Watch is updated; there is no bundled copy of its Python probe
  here. Quota Pulse's JavaScript data layer is adapted from Reset Watch under
  MIT (see NOTICE).
- Remove with `hermes plugins remove quota-pulse` (and `hermes plugins remove
  hermes-resetwatch` if nothing else uses it).
- If Reset Watch is missing, the Usage page shows its install command with a
  Copy button (it copies the text only). `plugin.yaml` lists it under
  `requires_plugins`; that is advisory: Hermes warns when it is absent but does
  not install or enable it.

Manual: copy `desktop/plugin.js` to `~/.hermes/desktop-plugins/quota-pulse/plugin.js`
(Reset Watch must still be installed). Delete that folder to remove it.

## Develop

No dependencies and no installs. Node 22 or newer.

    node scripts/build.mjs           # src/plugin.src.js + logos -> dist/quota-pulse/plugin.js
    node --test tests/               # unit tests against an SDK stub
    node scripts/build-harness.mjs   # rebuild tests/harness.html

Edit `src/plugin.src.js`, never the generated files in `dist/` and `desktop/`. One test fails if
`dist` is out of date with `src`.

`tests/harness.html` is a single offline file. Open it in a browser to look at
the real components with mock data: eight scenarios, a slider for Claude's
percent, and a light/dark switch. It uses a tiny fake runtime, so the app's own
buttons, switches, tooltips and popover are replaced by plain fallbacks there.

To add a service, add one entry to `PROVIDERS` in `src/plugin.src.js` (id, name,
logo, probe provider key) and, if it is new, its logo to
`design/logos-sanitized.json`.

## Roadmap

Not in v1:

- Pace-aware warnings: soften or raise the warning based on time until reset.
- Usage history sparkline.
- Gemini data.
- Grok through the Hermes xai-oauth login, so the Grok CLI is not needed.

## License

MIT. See `LICENSE`, and `NOTICE` for third-party credits. See `SECURITY.md` for
exactly what the plugin runs.
