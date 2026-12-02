// Builds tests/harness.html: one self-contained file (no imports, no network)
// that renders the real plugin components with mock data on a tiny fake
// runtime. Open it by double-clicking. Stdlib only.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(root, 'dist', 'quota-pulse', 'plugin.js')
const OUT = join(root, 'tests', 'harness.html')

const PAGE_HEAD = `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quota Pulse — visual harness (mock data)</title>
<style>
/* Stand-ins for the app theme tokens the plugin reads. Harness only. */
:root{color-scheme:dark;--ui-text-primary:#ececec;--ui-text-tertiary:#8b8b8b;--ui-stroke-secondary:#2c2c2c;--ui-bg-secondary:#161616;--hb:#0d0d0d}
:root[data-theme=light]{color-scheme:light;--ui-text-primary:#1a1a1a;--ui-text-tertiary:#6b6b6b;--ui-stroke-secondary:#d9d9d9;--ui-bg-secondary:#ffffff;--hb:#f4f4f4}
body{margin:0;background:var(--hb);color:var(--ui-text-primary);font:13px -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
.h-bar{padding:12px 16px;border-bottom:1px solid var(--ui-stroke-secondary);display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.h-bar b{font-weight:600;margin-right:6px}
.h-bar button{font:inherit;font-size:12px;padding:5px 9px;border-radius:7px;border:1px solid var(--ui-stroke-secondary);background:transparent;color:var(--ui-text-tertiary);cursor:pointer}
.h-bar button[aria-pressed=true]{color:var(--ui-text-primary);border-color:var(--ui-text-tertiary)}
.h-bar label{font-size:12px;color:var(--ui-text-tertiary);display:inline-flex;gap:6px;align-items:center}
.h-note{padding:8px 16px;font-size:12px;color:var(--ui-text-tertiary)}
.h-app{max-width:1040px;margin:8px auto 40px;border:1px solid var(--ui-stroke-secondary);border-radius:12px;overflow:hidden}
.h-status{height:26px;display:flex;justify-content:flex-end;align-items:center;border-top:1px solid var(--ui-stroke-secondary);padding:0 6px}
#log{padding:0 16px 8px;font-size:12px;color:var(--ui-text-tertiary);min-height:16px}
</style>
</head>
<body>
<div class="h-bar"><b>Scenario</b><span id="scenarios" style="display:contents"></span></div>
<div class="h-bar">
  <label>Claude left <input id="sim" type="range" min="0" max="100" value="64"> <span id="simv">64%</span></label>
  <button id="theme" type="button">Light / dark</button>
  <b style="margin-left:10px">Page width</b>
  <button type="button" data-width="1040" aria-pressed="true">1040</button>
  <button type="button" data-width="780">780</button>
  <button type="button" data-width="640">640</button>
  <button type="button" data-width="560">560</button>
  <button type="button" data-width="480">480</button>
</div>
<div class="h-note">Mock data only. Runs the real plugin components on a tiny fake runtime, so the app's own Button / SegmentedControl / Switch / Tooltip / Popover are replaced by the plugin's plain fallbacks. Keys: arrows move, Enter opens, F switches view.</div>
<div id="log"></div>
<div class="h-app">
  <div id="page"></div>
  <div class="h-status"><span id="chip"></span></div>
</div>
<script>
`

export function buildHarness({ write = true } = {}) {
  const read = name => readFileSync(join(root, 'tests', 'harness-src', name), 'utf8')
  let plugin = readFileSync(DIST, 'utf8')
  const imports = plugin.match(/^import\s.*$/gm) || []
  if (imports.length !== 3) throw new Error(`expected 3 import lines in dist, found ${imports.length}`)
  plugin = plugin.replace(/^import\s.*$/gm, '')
  if (!plugin.includes('export default {') || !plugin.includes('export const __internals')) throw new Error('dist exports not found')
  plugin = plugin.replace('export default {', 'const __plugin = {').replace('export const __internals', 'const __internals')
  const prelude = 'const sdk = QP.sdk\nconst { useEffect, useMemo, useRef, useState, jsx, jsxs } = QP.react\n'
  const script = [read('runtime.js'), '{', prelude, plugin, read('app.js'), '}'].join('\n')
  if (/<\/script/i.test(script)) throw new Error('script text would close the script tag')
  const html = `${PAGE_HEAD}${script}\n</script>\n</body>\n</html>\n`
  if (write) writeFileSync(OUT, html)
  return html
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const html = buildHarness()
  console.log(`built ${OUT} (${Buffer.byteLength(html)} bytes)`)
}
