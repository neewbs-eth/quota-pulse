# Security

Quota Pulse is one file, `plugin.js`, loaded by Hermes Desktop. This page says
exactly what it does on your machine, and what the program it runs does.

## Read this first: two programs

A refresh involves two separate programs.

1. Quota Pulse's own JavaScript (`plugin.js`). It draws the page and asks
   Hermes to run the probe. Every "does not" promise further down is about
   this file only.
2. The Reset Watch usage probe (`probe.py`), a Python program from another
   plugin by another author. Quota Pulse starts it on every refresh and on the
   status bar chip's regular check. The probe:
   - reads the logins you already saved on this computer for your AI tools
     (Claude Code, Codex CLI, Grok CLI, Cursor, GitHub Copilot and any others
     it supports);
   - sends those logins to each vendor's own usage endpoint over the network
     to ask how much you have used;
   - may write its own cache files and pinned snapshot files.

So installing Quota Pulse does cause credential reads, network calls and disk
writes on your machine. They happen in the probe, not in `plugin.js`. Quota
Pulse does not bundle, change or check the probe; it runs whichever `probe.py`
is installed in the two places listed below. Review Reset Watch before you
install if that matters to you.

Hiding a service in Quota Pulse only hides it from view. The probe has no
"skip this service" switch that Quota Pulse uses, so every service the probe
finds a login for is still checked on each refresh. To stop a service being
checked, sign out of that tool or remove Reset Watch.

## What it runs

One kind of command, through the Hermes gateway's `shell.exec`, tied to your
open chat session:

    "<python>" "<probe.py>" --gateway-runtime [--fresh] --pin-snapshot --slice=<n>:8
    "<python>" "<probe.py>" --gateway-runtime --snapshot-token=<32 hex> --slice=<n>:8

Nothing else is ever sent to the shell. There is no button or setting that runs
a command you type.

- `<probe.py>` is the usage probe installed by the Reset Watch plugin. Only
  these two places are tried, under the Hermes home (and its base home when a
  profile is active):
  - `<home>/plugins/hermes-resetwatch/desktop/probe.py`
  - `<home>/desktop-plugins/hermes-resetwatch/probe.py`
- `<python>` is one of: the `HERMES_PYTHON` variable set by Hermes, the Hermes
  virtualenv Python under the Hermes install, `python3`, or `python`.
- The Hermes home comes from the gateway's read-only `config.show` call. It must
  be an absolute path.
- Every path is wrapped in double quotes. A path containing a double quote, `$`,
  a backtick, `%`, `!`, a line break or a NUL is refused and nothing is run.
- The paging token must be exactly 32 lowercase hex characters, and the offset a
  whole number. Anything else is refused.

## What Quota Pulse's own JavaScript does not do

These lines describe `plugin.js` only. They are not claims about the probe.

- No network calls from `plugin.js`. No `fetch`, sockets or remote scripts.
  The probe does contact vendor servers.
- No credential reads by `plugin.js`. It never opens a login or token file.
  The probe does read saved logins.
- No `eval`, `new Function` or HTML injection. Logos are fixed data baked in at
  build time through a strict allowlist. Text from the probe is shown as text.
- No writes to disk by `plugin.js` except its own storage through
  `ctx.storage`. The probe may write its own caches and snapshots.

## What it stores

Three kinds of entries in the plugin's own storage:

- `prefs`: view, hero, service order, hidden services, which other services
  show on the page, chip on or off, and which services show in the status bar.
- `connected:<connection>:<profile>`: the last connected-provider list from
  Hermes (service keys and short names only) and when it was fetched.
- `cache:<connection>:<profile>`: the last good usage result for that Hermes
  connection and profile, and when it was checked. Only structured values are
  kept: provider id, plan (plain text, 24 characters at most), window labels
  (plain text, capped), percentages, reset times, sign-in and limit state from
  fixed lists, the number of banked resets, an error category from a fixed
  list, an "out of date" flag and the time of the reading. The probe's free
  text (notes, error messages, account labels) is never stored or shown.

Error text from the probe or from Hermes (which can hold file paths or a
Python traceback) is never put on screen. A failure is sorted into a category
and the page, the chip's tooltip and its screen-reader label show a fixed line
for that category, such as "Refresh failed." or "The usage check timed out."

## Whose numbers you see

Results are kept and requested per Hermes connection and profile. If Hermes
does not report both for the open chat, Quota Pulse fails closed: it reads no
saved result, saves nothing, sends no request, and shows "Can't tell which
Hermes profile this is — open a chat in it to refresh." There is no shared,
unnamed cache entry and no unrouted request.

`shell.exec` is always called with the open chat's `session_id`. If the backend
refuses that call, the refresh fails with a visible error; the plugin does not
retry without the session id.

## Gateway calls

`config.show` (read-only), `model.options` (with `explicit_only`; `refresh` is
never sent) and `shell.exec` (the command above), all sent to the profile that
owns the open chat. No others.

`model.options` is the call the Desktop chat model picker makes. Quota Pulse
keeps only each connected provider's service key and short display name from
it; models, URLs, environment variable names, usage and account labels in the
answer are dropped. Although Quota Pulse keeps only provider identifiers and
display names, this request can make Hermes read credentials, contact provider
and pricing endpoints, refresh credentials, write model caches, and save
discovered models for the selected custom endpoint. These are the same things
Hermes does when you open the chat model picker; omitting refresh does not
turn them all off. Quota Pulse asks on Refresh, and otherwise at most once a
day while the Usage page is open; a failed attempt also waits a day.

## Uninstall

Installed with `hermes plugins install`: run `hermes plugins remove quota-pulse`.
Installed by hand: delete the `quota-pulse` folder from
`<Hermes home>/desktop-plugins/`. Either way Reset Watch is not touched.

## Reporting a problem

Tell the maintainer privately before sharing details in public.
