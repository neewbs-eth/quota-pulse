import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadPlugin, distSource } from './load-plugin.mjs'
import { build, parseSvg } from '../scripts/build.mjs'
import './connected.test.mjs'

const { plugin, t, sdk } = await loadPlugin()

const HOME = '/Users/tester/.hermes'
const PIN = 'a'.repeat(32)
// Every test runs as one named owner unless it says otherwise. With no owner
// the plugin refuses to read, store or request anything (see the refusal test).
const OWNER = { connectionId: 'conn-test', profile: 'default' }
function baseOwner() {
  sdk.host.state.connectionId = sdk.atom(OWNER.connectionId)
  sdk.host.state.profile = sdk.atom(OWNER.profile)
}
baseOwner()
// Storage key of the usage cache for that owner.
const CACHE = t.cacheKey({ ...OWNER, unresolved: false })
const configShow = home => ({ sections: [{ rows: [['Config File', `${home}/config.yaml`]] }] })

// Text that must never reach the screen: tracebacks, exception names, paths.
function assertNoDiagnostics(text) {
  for (const leak of ['ValueError', 'KeyError', 'boom', 'Traceback', 'probe failed', 'half way', '/Users/', '.hermes', 'stderr', 'ECONNRESET']) {
    assert.equal(String(text).includes(leak), false, `"${leak}" must not be shown`)
  }
}

// Made-up snapshots in the shape the probe prints. Not anyone's real usage.
const SAMPLE = [
  {
    provider: 'anthropic',
    plan: 'Pro',
    windows: [{ label: 'Weekly', used_percent: 36, remaining_percent: 64, reset_at: '2031-03-04T05:06:07Z' }],
    details: []
  },
  {
    provider: 'openai-codex',
    plan: 'Plus',
    windows: [{ label: 'Weekly', used_percent: 9, remaining_percent: 91, reset_at: '2031-03-05T08:09:10Z' }],
    details: ['You have 3 resets banked']
  },
  { provider: 'cursor', plan: 'Pro', windows: [{ label: 'Monthly', used_percent: 50 }], details: [] }
]

function fakeGateway(handler, home = HOME) {
  const calls = []
  const request = async (method, params) => {
    if (method === 'config.show') return configShow(home)
    assert.equal(method, 'shell.exec', `unexpected gateway method ${method}`)
    calls.push(params)
    return handler(params.command, params)
  }
  return { request, calls }
}

function fakeStorage(seed = {}) {
  const map = new Map(Object.entries(seed))
  return { map, get: (k, d) => (map.has(k) ? map.get(k) : d), set: (k, v) => map.set(k, v) }
}

function register(storage) {
  const contributions = []
  plugin.register({ storage, registerMany: list => contributions.push(...list), onDispose: () => {} })
  return contributions
}

// ───────────── build / shape ─────────────

test('dist is in sync with src and imports only the three allowed modules', () => {
  const fresh = build({ write: false })
  assert.equal(fresh.out, distSource(), 'dist is stale: run node scripts/build.mjs')
  assert.deepEqual([...fresh.specifiers].sort(), ['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
})

test('dist has no network, eval or HTML-injection constructs', () => {
  const src = distSource()
  for (const banned of [/\beval\s*\(/, /new\s+Function\b/, /innerHTML/, /dangerouslySetInnerHTML/, /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /\bimport\s*\(/, /https?:\/\//]) {
    assert.ok(!banned.test(src), `dist contains ${banned}`)
  }
  // Gateway methods used: config.show, model.options and shell.exec, nothing else.
  const methods = new Set([...src.matchAll(/request\(\s*'([\w.]+)'/g)].map(m => m[1]))
  assert.deepEqual([...methods].sort(), ['config.show', 'model.options', 'shell.exec'])
  // The connected-list call never asks Hermes to refresh (that would fetch catalogs).
  const body = src.slice(src.indexOf('async function fetchConnected'), src.indexOf('async function connectedFor'))
  assert.ok(body.includes("'model.options'") && !/refresh\s*:/.test(body))
})

test('the only hardcoded colors are the three health colors', () => {
  const hexes = new Set()
  const css = distSource().match(/const BASE_CSS = `[\s\S]*?`\n\nconst PAGE_CSS = `[\s\S]*?`/)[0]
  for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) hexes.add(m[0].toLowerCase())
  assert.deepEqual([...hexes].sort(), ['#34d27b', '#f5c518', '#ff4d4f'])
  assert.ok(!/\brgba?\(|\bhsla?\(/.test(css))
})

test('logo sanitizer refuses scripts, handlers and foreign tags', () => {
  assert.throws(() => parseSvg('x', '<svg viewBox="0 0 24 24"><script>1</script></svg>'))
  assert.throws(() => parseSvg('x', '<svg viewBox="0 0 24 24" onload="x"></svg>'))
  assert.throws(() => parseSvg('x', '<svg viewBox="0 0 24 24"><image href="http://x"/></svg>'))
  assert.throws(() => parseSvg('x', '<svg viewBox="0 0 24 24"><path d="M0 0" fill="url(http://x)"/></svg>'))
  assert.throws(() => parseSvg('x', '<svg viewBox="0 0 24 24"><path d="M0 0" style="x"/></svg>'))
  const ok = parseSvg('x', '<svg viewBox="0 0 24 24"><path d="M0 0L1 1z" fill-rule="evenodd"/></svg>')
  assert.deepEqual(ok, ['svg', { viewBox: '0 0 24 24' }, [['path', { d: 'M0 0L1 1z', fillRule: 'evenodd' }, []]]])
  assert.deepEqual(Object.keys(t.LOGOS).sort(), ['claude', 'codex', 'copilot', 'cursor', 'gemini', 'grok', 'openai', 'openrouter'])
})

test('register contributes the page, nav row, palette command and status bar chip', () => {
  assert.equal(plugin.id, 'quota-pulse')
  assert.equal(plugin.name, 'Quota Pulse')
  const list = register(fakeStorage())
  const byId = Object.fromEntries(list.map(c => [c.id, c]))
  assert.equal(byId.page.area, 'routes')
  assert.equal(byId.page.data.path, '/quota-pulse')
  assert.equal(typeof byId.page.render, 'function')
  assert.equal(byId.nav.area, 'sidebar.nav')
  assert.equal(byId.nav.data.label, 'Usage')
  assert.equal(byId.open.area, 'palette')
  assert.equal(byId.open.data.label, 'Open Usage')
  byId.open.data.run()
  assert.equal(globalThis.__qpNavigated, '/quota-pulse')
  assert.equal(byId.chip.area, 'statusBar.right')
  assert.equal(list.length, 4)
})

// ───────────── health, countdown, freshness ─────────────

test('health thresholds: green >= 40, yellow < 40, red < 20', () => {
  assert.equal(t.health(39.9), 'mid')
  assert.equal(t.health(40), 'good')
  assert.equal(t.health(19.9), 'bad')
  assert.equal(t.health(20), 'mid')
  assert.equal(t.health(0), 'bad')
  assert.equal(t.health(100), 'good')
  assert.equal(t.health(null), 'none')
  assert.equal(t.health(undefined), 'none')
  assert.equal(t.health(NaN), 'none')
  assert.equal(t.healthLabel(39.9), 'getting low')
  assert.equal(t.healthLabel(19.9), 'low')
  assert.equal(t.healthLabel(40), '')
  assert.equal(t.healthLabel(null), '')
})

test('countdown formatting is d hh:mm:ss', () => {
  assert.equal(t.fmtCountdown(90061000), '1d 01:01:01')
  assert.equal(t.fmtCountdown(59000), '0d 00:00:59')
  assert.equal(t.fmtCountdown(6 * 86400000 + 23 * 3600000 + 59 * 60000 + 59999), '6d 23:59:59')
  assert.equal(t.fmtCountdown(12 * 86400000), '12d 00:00:00')
  assert.equal(t.fmtCountdown(0), 'resetting')
  assert.equal(t.fmtCountdown(-5), 'resetting')
  assert.equal(t.fmtCountdown(NaN), '')
})

test('freshness: "updated Xm ago", stale after 15 minutes', () => {
  const now = 1_800_000_000_000
  assert.deepEqual(t.freshness(now - 10_000, now), { text: 'updated just now', stale: false, known: true })
  assert.deepEqual(t.freshness(now - 3 * 60_000, now), { text: 'updated 3m ago', stale: false, known: true })
  assert.equal(t.freshness(now - 15 * 60_000, now).stale, false)
  assert.deepEqual(t.freshness(now - 16 * 60_000, now), { text: 'updated 16m ago', stale: true, known: true })
  assert.equal(t.freshness(now - 49 * 86400000, now).text, 'updated 49d ago')
  assert.equal(t.freshness(NaN, now).known, false)
})

test('square counts never hide a little bit left or a little bit used', () => {
  assert.equal(t.leftSquares(87, 100), 87)
  assert.equal(t.leftSquares(0, 100), 0)
  assert.equal(t.leftSquares(100, 100), 100)
  assert.equal(t.leftSquares(1, 16), 1)
  assert.equal(t.leftSquares(99, 16), 15)
  assert.equal(t.leftSquares(null, 100), 0)
})

// ───────────── snapshot → cards ─────────────

test('sample probe data maps to the four main cards, extras hidden', () => {
  const { services, extraCount } = t.buildServices(t.slimSnapshots(SAMPLE), null)
  assert.deepEqual(services.map(s => s.id), ['claude', 'codex', 'grok', 'gemini'])
  assert.equal(extraCount, 1)
  const [claude, codex, grok, gemini] = services
  assert.equal(claude.left, 64)
  assert.equal(claude.health, 'good')
  assert.equal(claude.plan, 'Pro')
  assert.equal(claude.resetAt, '2031-03-04T05:06:07Z')
  assert.equal(claude.tag.text, 'Pro · weekly')
  assert.equal(codex.left, 91)
  assert.equal(codex.banked, 3)
  assert.deepEqual(codex.details, [], 'the probe\'s free text is not carried along')
  assert.equal(codex.resetAt, '2031-03-05T08:09:10Z')
  assert.equal(grok.state, 'unlinked')
  assert.equal(grok.left, null, 'unlinked Grok never shows a number')
  assert.equal(grok.tag.text, 'not linked')
  assert.ok(grok.help.some(line => /Grok CLI/.test(line)))
  assert.equal(gemini.state, 'soon')
  assert.equal(gemini.left, null)
})

test('multi-window: main number is the lowest remaining; all windows kept', () => {
  const snaps = t.slimSnapshots([
    {
      provider: 'anthropic',
      plan: 'Team',
      windows: [
        { label: 'Session', used_percent: 10, reset_at: '2031-03-01T10:00:00Z' },
        { label: 'Weekly', used_percent: 70, reset_at: '2031-03-04T05:06:07Z' },
        { label: 'Extra', used_percent: null }
      ]
    }
  ])
  const claude = t.buildServices(snaps, null).services[0]
  assert.equal(claude.left, 30)
  assert.equal(claude.win, 'weekly')
  assert.equal(claude.resetAt, '2031-03-04T05:06:07Z')
  assert.equal(claude.health, 'mid')
  assert.deepEqual(claude.tag, { text: 'getting low', alert: true })
  assert.deepEqual(claude.windows.map(w => [w.label, w.left]), [['Session', 90], ['Weekly', 30], ['Extra', null]])
})

test('remaining_percent wins over used_percent; a tie goes to the later reset', () => {
  const snaps = t.slimSnapshots([
    {
      provider: 'openai-codex',
      windows: [
        { label: '5h', remaining_percent: 15, used_percent: 85, reset_at: '2031-03-01T01:00:00Z' },
        { label: 'Weekly', remaining_percent: 15, reset_at: '2031-03-08T01:00:00Z' }
      ]
    }
  ])
  const codex = t.buildServices(snaps, null).services[1]
  assert.equal(codex.left, 15)
  assert.equal(codex.win, 'weekly')
  assert.equal(codex.health, 'bad')
  assert.deepEqual(codex.tag, { text: 'low', alert: true })
})

test('settings: hide, reorder and show extras', () => {
  const snaps = t.slimSnapshots(SAMPLE)
  const prefs = { order: ['codex', 'claude'], hidden: ['gemini'], showExtras: true }
  const { services } = t.buildServices(snaps, prefs)
  assert.deepEqual(services.map(s => s.id), ['codex', 'claude', 'grok', 'x:cursor'])
  const cursor = services[3]
  assert.equal(cursor.name, 'Cursor')
  assert.equal(cursor.left, 50)
  assert.equal(cursor.main, false)
  assert.deepEqual(t.moveInOrder(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b'])
  assert.deepEqual(t.moveInOrder(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c'])
  const junk = t.normalizePrefs({ view: 'nope', hero: '<img>', order: ['zzz', 'grok', 'grok'], hidden: ['zzz'], chip: 'x' })
  assert.deepEqual(junk, { view: 'strip', hero: 'claude', order: ['grok', 'claude', 'codex', 'gemini'], hidden: [], showExtras: false, chip: true, chipOff: [], chipOn: [], pageOff: [] })
})

test('before any data: waiting, never a made-up number', () => {
  const { services } = t.buildServices(null, null)
  assert.deepEqual(services.map(s => s.state), ['waiting', 'waiting', 'waiting', 'soon'])
  assert.ok(services.every(s => s.left === null))
})

test('signed-out and errored providers get a state, not a number', () => {
  const snaps = t.slimSnapshots([
    { provider: 'anthropic', auth_state: 'expired', error: 'token expired', windows: [] },
    { provider: 'openai-codex', error: 'HTTP 500', windows: [] }
  ])
  const [claude, codex] = t.buildServices(snaps, null).services
  assert.equal(claude.state, 'unlinked')
  assert.equal(claude.tag.text, 'sign in')
  assert.equal(codex.state, 'error')
  assert.equal(codex.error, 'service', 'an error is kept as a category, not as its raw text')
  assert.equal(codex.left, null)
})

test('snapshots are reduced to bounded plain fields before use or caching', () => {
  const [snap] = t.slimSnapshots([
    {
      provider: 'anthropic',
      access_token: 'SHOULD-NOT-SURVIVE',
      plan: 'Team\nplan',
      windows: [{ label: 'W', used_percent: 250, reset_at: 'not a date', secret: 'x' }],
      details: ['x'.repeat(900)],
      observed_at: 1_800_000_000
    }
  ])
  assert.ok(!JSON.stringify(snap).includes('SHOULD-NOT-SURVIVE'))
  assert.equal(snap.plan, 'Team plan')
  assert.equal(snap.windows[0].used_percent, 100)
  assert.equal(snap.windows[0].reset_at, null)
  assert.ok(!('secret' in snap.windows[0]))
  assert.ok(!('details' in snap))
  assert.equal(snap.observed_at, 1_800_000_000_000)
})

test('only structured display values are kept: no raw diagnostic text is stored', async () => {
  const SECRET = 'Bearer sk-live-ABC123 for user@example.test at /Users/user/.codex/auth.json'
  const raw = [
    {
      provider: 'openai-codex',
      plan: `Pro <script>${'x'.repeat(80)}`,
      account_label: 'user@example.test',
      auth_state: 'ok; rm -rf',
      quota_state: 'limited',
      error: `HTTP 401 rejected: ${SECRET}`,
      details: ['You have 2 resets banked', SECRET],
      windows: [{ label: 'Weekly <b>', used_percent: 60.1, reset_at: '2031-03-05T08:09:10Z', detail: SECRET }]
    },
    { provider: 'bad provider!', windows: [] },
    { provider: 'resetwatch', details: [SECRET] }
  ]
  const slim = t.slimSnapshots(raw)
  assert.equal(slim.length, 1, 'odd provider ids and probe diagnostics are dropped')
  const [snap] = slim
  assert.deepEqual(Object.keys(snap).sort(), ['auth_state', 'banked', 'error', 'has_details', 'observed_at', 'plan', 'provider', 'quota_state', 'stale', 'windows'])
  assert.deepEqual(Object.keys(snap.windows[0]).sort(), ['label', 'remaining_percent', 'reset_at', 'used_percent'])
  assert.equal(snap.error, 'auth')
  assert.equal(snap.banked, 2)
  assert.equal(snap.auth_state, '')
  assert.equal(snap.quota_state, 'limited')
  assert.ok(snap.plan.length <= 24 && !/[<>]/.test(snap.plan))
  assert.equal(snap.windows[0].label, 'Weekly b')
  // What lands in plugin storage carries none of it.
  const storage = fakeStorage()
  register(storage)
  const gw = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(raw.slice(0, 1)), stderr: '' }))
  await t.fetchUsage({ request: gw.request, sessionId: 's' })
  const stored = JSON.stringify([...storage.map.entries()])
  // The plan survives only as short plain text: its letters stay, markup characters do not.
  for (const leak of ['sk-live', 'example.test', 'auth.json', '<script', '<b>', 'rm -rf', 'Bearer']) assert.ok(!stored.includes(leak), `storage contains ${leak}`)
  assert.deepEqual(['rate limited this check', 'HTTP 429', 'HTTP 503 server', 'token expired', 'weird', ''].map(t.errorCategory), ['rate', 'rate', 'service', 'auth', 'unknown', ''])
})

test('percent precision survives to the health color; rounding is display only', () => {
  const build = used => t.buildServices(t.slimSnapshots([{ provider: 'anthropic', windows: [{ label: 'Weekly', used_percent: used }] }]), null).services[0]
  const yellow = build(60.1)
  assert.ok(yellow.left > 39.8 && yellow.left < 40, 'the exact value is kept')
  assert.equal(yellow.health, 'mid')
  assert.equal(yellow.tag.text, 'getting low')
  assert.equal(t.displayPercent(yellow.left), 39, 'a yellow card never reads 40')
  const red = build(80.1)
  assert.equal(red.health, 'bad')
  assert.equal(red.tag.text, 'low')
  assert.equal(t.displayPercent(red.left), 19)
  assert.equal(build(60).health, 'good')
  assert.equal(t.displayPercent(86.6), 87)
  assert.equal(t.displayPercent(0.4), 0)
  assert.equal(t.displayPercent(null), null)
  // The most constraining window is picked on exact values.
  const two = t.buildServices(t.slimSnapshots([{ provider: 'anthropic', windows: [{ label: 'A', remaining_percent: 40.4 }, { label: 'B', remaining_percent: 39.6 }] }]), null).services[0]
  assert.equal(two.win, 'b')
  assert.equal(two.health, 'mid')
})

test('Codex quota_state "limited" shows as a red "limited" tag', () => {
  const withNumber = t.buildServices(t.slimSnapshots([{ provider: 'openai-codex', quota_state: 'limited', windows: [{ label: 'Weekly', used_percent: 55 }] }]), null).services[1]
  assert.equal(withNumber.health, 'bad')
  assert.deepEqual(withNumber.tag, { text: 'limited', alert: true })
  assert.equal(withNumber.left, 45)
  const bare = t.buildServices(t.slimSnapshots([{ provider: 'openai-codex', quota_state: 'limited', windows: [] }]), null).services[1]
  assert.equal(bare.state, 'limited')
  assert.equal(bare.health, 'bad')
  assert.deepEqual(bare.tag, { text: 'limited', alert: true })
  assert.equal(bare.left, null)
})

// ───────────── probe command ─────────────

test('probe command: quoted paths and fixed flags only', () => {
  assert.equal(
    t.buildProbeCommand('/a b/python', `${HOME}/plugins/hermes-resetwatch/desktop/probe.py`),
    `"/a b/python" "${HOME}/plugins/hermes-resetwatch/desktop/probe.py" --gateway-runtime --pin-snapshot --slice=0:8`
  )
  assert.equal(t.buildProbeCommand('python3', '/p/probe.py', { fresh: true }), '"python3" "/p/probe.py" --gateway-runtime --fresh --pin-snapshot --slice=0:8')
  assert.equal(t.buildProbeCommand('$HERMES_PYTHON', '/p/probe.py', { token: PIN, offset: 8 }), `"$HERMES_PYTHON" "/p/probe.py" --gateway-runtime --snapshot-token=${PIN} --slice=8:8`)
  assert.deepEqual(t.probePathCandidates(`${HOME}/`), [`${HOME}/plugins/hermes-resetwatch/desktop/probe.py`, `${HOME}/desktop-plugins/hermes-resetwatch/probe.py`])
  assert.equal(t.probePythonCandidates(HOME)[0], '$HERMES_PYTHON')
  assert.deepEqual(t.probePythonCandidates(HOME).slice(-2), ['python3', 'python'])
})

test('probe command refuses shell-expandable characters', () => {
  for (const bad of ['/h/$(rm -rf x)/probe.py', '/h/`id`/probe.py', '/h/a"b/probe.py', '/h/%PATH%/probe.py', '/h/!x!/probe.py', '/h/a\nb/probe.py', '/h/a\rb', '/h/a\u0000b', '', '$HOME/probe.py']) {
    assert.equal(t.shellSafe(bad), false, JSON.stringify(bad))
    assert.throws(() => t.quoteShell(bad), /not safe/)
    assert.throws(() => t.buildProbeCommand('python3', bad), /not safe/)
    assert.throws(() => t.buildProbeCommand(bad, '/p/probe.py'), /not safe/)
  }
  assert.equal(t.shellSafe('$HERMES_PYTHON'), true)
  assert.equal(t.shellSafe("/Users/o'brien/my home/.hermes"), true)
  for (const token of ['', 'abc', 'A'.repeat(32), `${'a'.repeat(31)};`, `${PIN} --x`]) {
    assert.throws(() => t.buildProbeCommand('python3', '/p/probe.py', { token, offset: 0 }))
  }
  for (const offset of [-1, 1.5, '8; id', NaN, 1e9]) {
    assert.throws(() => t.buildProbeCommand('python3', '/p/probe.py', { token: PIN, offset }))
  }
})

test('an unsafe or relative Hermes home never reaches the shell', async () => {
  for (const home of ['/Users/$(whoami)/.hermes', '/Users/a`b`/.hermes', 'relative/.hermes', '/Users/x/../../etc']) {
    const gw = fakeGateway(() => assert.fail('shell.exec must not be called'), home)
    const result = await t.probeUsage(gw.request, { sessionId: 's1' })
    assert.equal(result.snapshots, null)
    assert.equal(result.kind, 'unsafe')
    assert.equal(gw.calls.length, 0)
  }
})

test('every command sent is the probe with the session id attached', async () => {
  const gw = fakeGateway(() => ({ code: 0, stdout: JSON.stringify({ snapshot_pin: PIN, snapshots: SAMPLE }), stderr: '' }))
  // Second page is empty: end of list.
  let n = 0
  const request = async (m, p) => {
    if (m === 'shell.exec' && n++ > 0) {
      gw.calls.push(p)
      return { code: 0, stdout: JSON.stringify({ snapshot_pin: PIN, snapshots: [] }), stderr: '' }
    }
    return gw.request(m, p)
  }
  const result = await t.probeUsage(request, { sessionId: 'sess-1' })
  assert.equal(result.error, null)
  assert.equal(result.snapshots.length, 3)
  assert.equal(gw.calls.length, 2)
  const shape = /^"[^"$`%!]+|^"\$HERMES_PYTHON/
  for (const call of gw.calls) {
    assert.deepEqual(Object.keys(call).sort(), ['command', 'session_id'])
    assert.equal(call.session_id, 'sess-1')
    assert.match(call.command, shape)
    assert.match(call.command, /^"[^"]+" "\/Users\/tester\/\.hermes\/(plugins\/hermes-resetwatch\/desktop|desktop-plugins\/hermes-resetwatch)\/probe\.py" --gateway-runtime( --fresh)?( --pin-snapshot| --snapshot-token=[a-f0-9]{32}) --slice=\d+:8$/)
  }
})

// ───────────── paging / pin validation ─────────────

test('pinnedPage validates the pin', () => {
  assert.deepEqual(t.pinnedPage(JSON.stringify({ snapshot_pin: PIN, snapshots: [1] })), { snapshot_pin: PIN, snapshots: [1] })
  assert.deepEqual(t.pinnedPage(JSON.stringify({ snapshot_token: PIN, snapshots: [] })), { snapshot_pin: PIN, snapshots: [] })
  assert.deepEqual(t.pinnedPage('[{"provider":"anthropic"}]'), { snapshot_pin: null, snapshots: [{ provider: 'anthropic' }] })
  assert.throws(() => t.pinnedPage('not json'), /non-JSON/)
  assert.throws(() => t.pinnedPage(JSON.stringify({ snapshot_pin: 'XYZ', snapshots: [] })), /invalid snapshot pin/)
  assert.throws(() => t.pinnedPage(JSON.stringify({ snapshot_pin: `${PIN}; id`, snapshots: [] })), /invalid snapshot pin/)
  assert.throws(() => t.pinnedPage(JSON.stringify({ snapshot_pin: PIN })), /invalid snapshot pin/)
  assert.throws(() => t.pinnedPage(JSON.stringify({ snapshot_pin: 'b'.repeat(32), snapshots: [] }), PIN), /invalid snapshot pin/)
  assert.throws(() => t.pinnedPage(JSON.stringify([{ provider: 'resetwatch', details: ['probe crashed: boom'] }]), PIN), /probe crashed: boom/)
})

test('paging walks every slice with the same pin', async () => {
  const all = Array.from({ length: 19 }, (_, i) => ({ provider: `p${i}`, windows: [] }))
  const gw = fakeGateway(command => {
    const m = /--slice=(\d+):8$/.exec(command)
    const offset = Number(m[1])
    if (offset > 0) assert.ok(command.includes(`--snapshot-token=${PIN}`))
    return { code: 0, stdout: JSON.stringify({ snapshot_pin: PIN, snapshots: all.slice(offset, offset + 8) }), stderr: '' }
  })
  const result = await t.probeUsage(gw.request, { sessionId: 's' })
  assert.equal(result.snapshots.length, 19)
  assert.deepEqual(gw.calls.map(c => /--slice=(\d+)/.exec(c.command)[1]), ['0', '8', '16', '19'])
})

test('a pin that changes mid-run fails the refresh instead of mixing data', async () => {
  const gw = fakeGateway(command => {
    const first = command.includes('--pin-snapshot')
    return { code: 0, stdout: JSON.stringify({ snapshot_pin: first ? PIN : 'c'.repeat(32), snapshots: [{ provider: 'anthropic' }] }), stderr: '' }
  })
  const result = await t.probeUsage(gw.request, { sessionId: 's' })
  assert.equal(result.snapshots, null)
  assert.match(result.error, /invalid snapshot pin/)
  assert.equal(gw.calls.length, 2, 'does not restart with another interpreter')
})

// ───────────── failure states ─────────────

test('missing probe → "Reset Watch is required", not a crash', async () => {
  const gw = fakeGateway(command => {
    if (command.startsWith('"$HERMES_PYTHON"')) {
      const path = /" "([^"]+)"/.exec(command)[1]
      return { code: 2, stdout: '', stderr: `python: can't open file '${path}': [Errno 2] No such file or directory` }
    }
    return assert.fail('once both probe paths are known missing, no other Python is tried')
  })
  const result = await t.probeUsage(gw.request, { sessionId: 's' })
  assert.equal(result.kind, 'no-probe')
  assert.match(result.error, /Reset Watch is required/)
  assert.equal(gw.calls.length, 2)
  const notices = t.deriveNotices({ gateway: 'open', sessionId: 's', error: Object.assign(new Error(result.error), { kind: result.kind }), hasData: false })
  assert.deepEqual(notices.map(n => [n.id, n.tone, n.text]), [['no-probe', 'error', 'Reset Watch is required — install it first.']])
})

test('probe found at the second path (desktop-plugins) still works', async () => {
  const gw = fakeGateway(command => {
    if (command.includes('/plugins/hermes-resetwatch/desktop/probe.py')) return { code: 2, stdout: '', stderr: "can't open file" }
    return { code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }
  })
  const result = await t.probeUsage(gw.request, { sessionId: 's' })
  assert.equal(result.snapshots.length, 3)
  assert.ok(gw.calls[1].command.includes('/desktop-plugins/hermes-resetwatch/probe.py'))
})

test('no Python found → clear message; missing httpx tries the next Python', async () => {
  const none = fakeGateway(() => ({ code: 127, stdout: '', stderr: 'sh: python: command not found' }))
  const r1 = await t.probeUsage(none.request, { sessionId: 's' })
  assert.equal(r1.kind, 'no-python')
  const deps = fakeGateway(command => {
    if (command.startsWith('"$HERMES_PYTHON"')) {
      return { code: 0, stdout: JSON.stringify([{ provider: 'resetwatch', details: ['cannot import httpx'] }]), stderr: '' }
    }
    return { code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }
  })
  const r2 = await t.probeUsage(deps.request, { sessionId: 's' })
  assert.equal(r2.snapshots.length, 3)
})

test('a profile home also looks in the base home', async () => {
  const gw = fakeGateway(command => {
    if (command.includes('/profiles/')) return { code: 2, stdout: '', stderr: "can't open file" }
    return { code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }
  }, `${HOME}/profiles/work`)
  const result = await t.probeUsage(gw.request, { sessionId: 's' })
  assert.equal(result.snapshots.length, 3)
  assert.deepEqual(t.hermesHomeCandidates(`${HOME}/profiles/work`), [`${HOME}/profiles/work`, HOME])
})

test('no session → calm "Open a chat to refresh", and nothing is run', async () => {
  const gw = fakeGateway(() => assert.fail('must not run without a session'))
  await assert.rejects(() => t.fetchUsage({ request: gw.request, sessionId: '' }), err => err.kind === 'no-session')
  assert.equal(gw.calls.length, 0)
  const calm = t.deriveNotices({ gateway: 'open', sessionId: '', error: null, hasData: true })
  assert.deepEqual(calm, [{ id: 'no-session', tone: 'calm', text: 'Open a chat to refresh. Showing the last good numbers.', retry: false }])
  // A backend that refuses an unscoped call says the same thing.
  const request = async () => {
    throw new Error('invalid params: session_id required')
  }
  await assert.rejects(() => t.shellExec(request, '', 'x'), err => err.kind === 'no-session' && err.refused === true)
})

test('a refused shell.exec ends the search and is reported', async () => {
  let n = 0
  const request = async method => {
    if (method === 'config.show') return configShow(HOME)
    n++
    throw new Error('permission denied by policy')
  }
  const result = await t.probeUsage(request, { sessionId: 's' })
  assert.equal(result.kind, 'refused')
  assert.match(result.error, /shell\.exec refused: permission denied by policy/)
  assert.equal(n, 1)
})

test('a backend that refuses session_id gets ONE scoped call and no unscoped retry', async () => {
  const seen = []
  const request = async (method, params) => {
    seen.push(params)
    if ('session_id' in params) throw new Error('Invalid params: extra_forbidden')
    return { code: 0, stdout: 'ok', stderr: '' }
  }
  await assert.rejects(() => t.shellExec(request, 'sid', 'cmd'), err => err.refused === true && err.kind === 'refused' && /shell\.exec refused/.test(err.message))
  assert.deepEqual(seen, [{ command: 'cmd', session_id: 'sid' }], 'exactly one call, and it carried the session id')

  // End to end: after a good refresh, the refusal is visible and the cache is untouched.
  const storage = fakeStorage()
  register(storage)
  const good = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }))
  await t.fetchUsage({ request: good.request, sessionId: 's', now: () => 1_800_000_000_000 })
  const before = JSON.stringify([...storage.map.entries()])
  const execs = []
  const refusing = async (method, params) => {
    if (method === 'config.show') return configShow(HOME)
    execs.push(params)
    throw new Error('Invalid params: extra_forbidden')
  }
  let error
  await t.fetchUsage({ request: refusing, sessionId: 's' }).catch(e => { error = e })
  assert.equal(error.kind, 'refused')
  assert.equal(execs.length, 1)
  assert.ok(execs.every(p => p.session_id === 's'))
  assert.equal(JSON.stringify([...storage.map.entries()]), before, 'cache unchanged')
  const [notice] = t.deriveNotices({ gateway: 'open', sessionId: 's', error, hasData: true })
  assert.equal(notice.tone, 'error')
})

test('a failed refresh is visible and keeps the last good data', async () => {
  const storage = fakeStorage()
  register(storage)
  const good = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }))
  const data = await t.fetchUsage({ request: good.request, sessionId: 's', now: () => 1_800_000_000_000 })
  assert.equal(data.snapshots.length, 3)
  assert.equal(data.checkedAt, 1_800_000_000_000)
  const saved = storage.map.get(CACHE)
  assert.deepEqual(saved, data)

  const bad = fakeGateway(() => ({ code: 1, stdout: '', stderr: 'Traceback (most recent call last):\nValueError: boom' }))
  let error
  await t.fetchUsage({ request: bad.request, sessionId: 's' }).catch(e => { error = e })
  assert.equal(error.kind, 'failed')
  assert.deepEqual(storage.map.get(CACHE), saved, 'the cache still holds the last good result')

  const notices = t.deriveNotices({ gateway: 'open', sessionId: 's', error, hasData: true })
  assert.equal(notices.length, 1)
  assert.equal(notices[0].tone, 'error')
  assert.equal(notices[0].retry, true)
  assert.equal(notices[0].text, 'Refresh failed. Showing the last good numbers.')
  assertNoDiagnostics(notices.map(n => n.text).join(' '))
  // And the cards are still built from the cached snapshots.
  assert.equal(t.buildServices(t.normalizeCache(storage.map.get(CACHE)).snapshots, null).services[0].left, 64)
})

// ───────────── failure shapes after a good refresh ─────────────

const T1 = 1_800_000_000_000
const T2 = T1 + 20 * 60 * 1000

async function goodRefresh() {
  const storage = fakeStorage()
  register(storage)
  const good = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }))
  const data = await t.fetchUsage({ request: good.request, sessionId: 's', now: () => T1 })
  return { storage, data, before: JSON.stringify(storage.map.get(CACHE)) }
}

test('probe crash (exit 0 + resetwatch diagnostic) is a failed refresh, not data', async () => {
  for (const stdout of [
    JSON.stringify([{ provider: 'resetwatch', plan: null, windows: [], details: ['probe failed: ValueError: boom'] }]),
    JSON.stringify({ snapshot_pin: PIN, snapshots: [{ provider: 'resetwatch', windows: [], details: ['probe failed: KeyError: x'] }] }),
    JSON.stringify([SAMPLE[0], { provider: 'resetwatch', windows: [], error: 'probe failed: half way' }])
  ]) {
    const { storage, before } = await goodRefresh()
    const crashed = fakeGateway(() => ({ code: 0, stdout, stderr: '' }))
    let error
    await t.fetchUsage({ request: crashed.request, sessionId: 's', now: () => T2 }).catch(e => { error = e })
    assert.ok(error, 'the refresh must fail')
    assert.equal(error.kind, 'failed')
    assert.match(error.message, /probe failed/)
    assert.equal(JSON.stringify(storage.map.get(CACHE)), before, 'last good numbers and timestamps are kept')
    const kept = t.normalizeCache(storage.map.get(CACHE))
    assert.equal(kept.checkedAt, T1)
    assert.equal(t.buildServices(kept.snapshots, null).services[0].left, 64)
    const [notice] = t.deriveNotices({ gateway: 'open', sessionId: 's', error, hasData: true })
    assert.equal(notice.tone, 'error')
    assert.equal(notice.retry, true)
    assert.equal(notice.text, 'Refresh failed. Showing the last good numbers.')
    assertNoDiagnostics(notice.text)
  }
})

test('partial run: a provider that errored keeps its previous reading, its own time, and is marked stale', async () => {
  const { storage } = await goodRefresh()
  const partial = [
    { provider: 'anthropic', plan: 'Pro', windows: [], error: 'The usage service rate limited this check.' },
    { ...SAMPLE[1], windows: [{ label: 'Weekly', used_percent: 4, remaining_percent: 96, reset_at: '2031-03-05T08:09:10Z' }] },
    SAMPLE[2]
  ]
  const gw = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(partial), stderr: '' }))
  const data = await t.fetchUsage({ request: gw.request, sessionId: 's', now: () => T2 })
  const claudeSnap = data.snapshots.find(s => s.provider === 'anthropic')
  assert.equal(claudeSnap.stale, true)
  assert.equal(claudeSnap.error, 'rate')
  assert.equal(claudeSnap.observed_at, T1, 'the old reading keeps its own time')
  assert.equal(claudeSnap.windows[0].remaining_percent, 64)
  const codexSnap = data.snapshots.find(s => s.provider === 'openai-codex')
  assert.equal(codexSnap.stale, false)
  assert.equal(codexSnap.observed_at, T2)
  assert.equal(data.checkedAt, T2, 'the page time follows the providers that did refresh')
  assert.deepEqual(storage.map.get(CACHE), data)
  const [claude, codex] = t.buildServices(data.snapshots, null).services
  assert.equal(claude.left, 64)
  assert.equal(claude.stale, true)
  assert.equal(claude.observedAt, T1)
  assert.equal(codex.left, 96)
  assert.equal(codex.stale, false)

  // A second failed run in a row still keeps the original reading and time.
  const again = await t.fetchUsage({ request: gw.request, sessionId: 's', now: () => T2 + 1000 })
  const still = again.snapshots.find(s => s.provider === 'anthropic')
  assert.equal(still.observed_at, T1)
  assert.equal(still.stale, true)

  // When the provider works again the mark goes away.
  const good = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }))
  const healed = await t.fetchUsage({ request: good.request, sessionId: 's', now: () => T2 + 2000 })
  assert.ok(healed.snapshots.every(s => s.stale === false && s.error === ''))
})

test('partial run: a provider the probe could not collect (stderr note) is kept stale', async () => {
  await goodRefresh()
  const stderr = 'resetwatch: anthropic was served in the last complete run but produced no row and no error card now; not caching this run\n'
  const gw = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(SAMPLE.slice(1)), stderr }))
  const data = await t.fetchUsage({ request: gw.request, sessionId: 's', now: () => T2 })
  const claude = t.buildServices(data.snapshots, null).services[0]
  assert.equal(claude.left, 64)
  assert.equal(claude.stale, true)
  assert.equal(claude.observedAt, T1)
  assert.deepEqual(t.incompleteProviders(stderr), ['anthropic'])
  assert.deepEqual(t.incompleteProviders('resetwatch: $(rm -rf) was served in the last complete run'), [])
})

test('a provider that errors with nothing saved before shows an error state, never a number', async () => {
  const storage = fakeStorage()
  register(storage)
  const gw = fakeGateway(() => ({ code: 0, stdout: JSON.stringify([{ provider: 'anthropic', windows: [], error: 'The usage service failed this check.' }]), stderr: '' }))
  const data = await t.fetchUsage({ request: gw.request, sessionId: 's', now: () => T1 })
  const claude = t.buildServices(data.snapshots, null).services[0]
  assert.equal(claude.state, 'error')
  assert.equal(claude.left, null)
  assert.equal(claude.stale, false)
})

// ───────────── owner: connection + profile ─────────────

function withOwner({ connectionId, profile, routes }, seen) {
  sdk.host.state.connectionId = sdk.atom(connectionId)
  sdk.host.state.profile = sdk.atom(profile)
  sdk.host.profileRoutes = async () => routes
  sdk.host.requestProfile = async (route, method, params) => {
    seen.push({ to: `${route.connectionId}/${route.targetProfile || route.profile}`, method })
    return globalThis.__qpRouted(method, params)
  }
}

function clearOwner() {
  baseOwner()
  delete sdk.host.state.focusedSessionOwner
  delete sdk.host.profileRoutes
  delete sdk.host.requestProfile
  delete globalThis.__qpRouted
  globalThis.__qpEpoch = 0
}

const ROUTES = [
  { profile: 'work', targetProfile: 'work', connectionId: 'conn-a', mode: 'local' },
  { profile: 'home', targetProfile: 'home', connectionId: 'conn-a', mode: 'local' },
  { profile: 'work', targetProfile: 'work', connectionId: 'conn-b', mode: 'remote' }
]

test('query key and stored cache are separate per connection + profile', async () => {
  const a = { connectionId: 'conn-a', profile: 'work', unresolved: false }
  const b = { connectionId: 'conn-a', profile: 'home', unresolved: false }
  const c = { connectionId: 'conn-b', profile: 'work', unresolved: false }
  assert.equal(new Set([a, b, c].map(t.cacheKey)).size, 3)
  assert.equal(new Set([a, b, c].map(s => JSON.stringify(t.queryKeyFor(s)))).size, 3)
  assert.deepEqual(t.queryKeyFor(a), ['quota-pulse', 'usage', 'conn-a:work'])
  assert.equal(t.cacheKey({ connectionId: 'a:b', profile: 'c' }) === t.cacheKey({ connectionId: 'a', profile: 'b:c' }), false)

  // A focused chat Desktop could not place has no owner: nothing is shown or run.
  assert.equal(t.resolveScope({ owner: null, hasOwner: true, connectionId: 'conn-a', profile: 'work' }).unresolved, true)
  assert.equal(t.resolveScope({ owner: { connectionId: 'conn-b', profile: '' }, hasOwner: true }).unresolved, true)
  assert.deepEqual(t.resolveScope({ owner: { connectionId: 'conn-b', profile: 'work' }, hasOwner: true, connectionId: 'conn-a', profile: 'home' }), { connectionId: 'conn-b', profile: 'work', unresolved: false })
  assert.equal(t.resolveScope({ hasOwner: false, focusedProfile: 'home', connectionId: 'conn-a', profile: 'work' }).unresolved, true)

  const seen = []
  const storage = fakeStorage()
  register(storage)
  try {
    withOwner({ connectionId: 'conn-a', profile: 'work', routes: ROUTES }, seen)
    const gw = fakeGateway(command => {
      const offset = Number(/--slice=(\d+):8$/.exec(command)[1])
      return { code: 0, stdout: JSON.stringify({ snapshot_pin: PIN, snapshots: offset ? [] : SAMPLE }), stderr: '' }
    })
    globalThis.__qpRouted = gw.request
    globalThis.__qpRequest = () => assert.fail('an owned refresh must not use the unrouted host.request')
    await t.fetchUsage({ sessionId: 's', now: () => T1 })
    assert.ok(seen.length >= 3, 'config.show and every probe page were sent')
    assert.ok(seen.every(call => call.to === 'conn-a/work'), 'every call of the run went to the same owner')
    assert.deepEqual([...storage.map.keys()].filter(k => k.startsWith('cache')), ['cache:conn-a:work'])
    assert.equal(t.readCache().checkedAt, T1)

    // Another profile sees none of it.
    sdk.host.state.profile.set('home')
    assert.equal(t.readCache(), null)
    assert.equal(t.readCache({ connectionId: 'conn-b', profile: 'work', unresolved: false }), null)

    // No route to the owner: fail without running anything.
    sdk.host.state.profile.set('gone')
    const n = seen.length
    await assert.rejects(() => t.fetchUsage({ sessionId: 's' }), err => err.kind === 'no-owner')
    assert.equal(seen.length, n)

    // Desktop could not place the focused chat: same.
    sdk.host.state.focusedSessionOwner = sdk.atom(null)
    await assert.rejects(() => t.fetchUsage({ sessionId: 's' }), err => err.kind === 'no-owner')
    assert.equal(seen.length, n)
    assert.equal(t.readCache(), null)
    assert.deepEqual(t.deriveNotices({ gateway: 'open', sessionId: 's', error: Object.assign(new Error('x'), { kind: 'no-owner' }), hasData: false }).map(x => x.id), ['no-owner'])
  } finally {
    clearOwner()
  }
})

test('a result that arrives after the profile or connection changed is dropped', async () => {
  const storage = fakeStorage()
  register(storage)
  const seen = []
  try {
    withOwner({ connectionId: 'conn-a', profile: 'work', routes: ROUTES }, seen)
    // The profile switches while the probe is running.
    globalThis.__qpRouted = fakeGateway(() => {
      sdk.host.state.profile.set('home')
      return { code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }
    }).request
    let error
    await t.fetchUsage({ sessionId: 's', now: () => T1 }).catch(e => { error = e })
    assert.equal(error && error.kind, 'superseded')
    assert.deepEqual([...storage.map.keys()].filter(k => k.startsWith('cache')), [], 'nothing was saved for either profile')
    assert.deepEqual(t.deriveNotices({ gateway: 'open', sessionId: 's', error, hasData: false }), [], 'and it is not shown as a failure')

    // The gateway is re-activated (same names, new backend) while the probe is running.
    sdk.host.state.profile.set('work')
    globalThis.__qpRouted = fakeGateway(() => {
      globalThis.__qpEpoch = 7
      return { code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }
    }).request
    error = null
    await t.fetchUsage({ sessionId: 's', now: () => T1 }).catch(e => { error = e })
    assert.equal(error && error.kind, 'superseded')
    assert.deepEqual([...storage.map.keys()].filter(k => k.startsWith('cache')), [])
  } finally {
    clearOwner()
  }
})

// ───────────── polling / request counts ─────────────

test('Retry shares the 60 second floor with Refresh', () => {
  let calls = 0
  const query = { isFetching: false, refetch: () => calls++ }
  t.$cooldownUntil.set(0)
  const retry = t.RetryButton({ query, disabled: false })
  assert.equal(retry.props.disabled, false)
  retry.props.onClick()
  retry.props.onClick()
  assert.equal(calls, 1, 'two presses, one check')
  t.manualRefresh(query)
  assert.equal(calls, 1, 'Refresh is inside the same floor')
  const cooling = t.RetryButton({ query, disabled: false })
  assert.equal(cooling.props.disabled, true)
  assert.equal(cooling.props.title, 'You can retry once a minute')
  t.$cooldownUntil.set(0)
})

test('page closed + chip hidden: no query is mounted and nothing is requested', () => {
  const storage = fakeStorage()
  register(storage)
  const queries = []
  let requests = 0
  globalThis.__qpUseQuery = opts => {
    queries.push(opts)
    return { data: undefined, error: null, isFetching: false, refetch: () => {} }
  }
  globalThis.__qpRequest = () => {
    requests++
    return Promise.reject(new Error('no gateway in this test'))
  }
  try {
    sdk.host.state.focusedSessionId.set('s')
    t.setPrefs({ chip: false })
    assert.equal(t.StatusChip(), null, 'a hidden chip renders nothing')
    assert.equal(queries.length, 0, 'and mounts no polling query')
    assert.equal(requests, 0)

    t.setPrefs({ chip: true })
    const node = t.StatusChip()
    assert.equal(node.type, t.ChipBody, 'the query lives in a child that only exists while the chip is on')
    assert.equal(queries.length, 0)
    t.ChipBody(node.props)
    assert.equal(queries.length, 1, 'chip on: exactly one query')
    assert.equal(queries[0].refetchInterval(), t.CHIP_POLL_MS)
    assert.equal(queries[0].refetchIntervalInBackground, false)
    // 1.4: the chip refetches on window focus, but only once data is 2+ minutes old.
    assert.equal(queries[0].refetchOnWindowFocus({ state: {} }), true)
    assert.equal(queries[0].staleTime, 2 * 60_000)
    assert.ok(queries[0].staleTime >= t.REFRESH_FLOOR_MS)
    assert.ok(!String(queries[0].queryFn).includes('model.options'))
    assert.equal(queries[0].retry, false)
    assert.equal(queries[0].enabled(), true)
    assert.equal(requests, 0, 'rendering never calls the gateway by itself')

    // No chat open, or offline: the query is mounted but switched off.
    sdk.host.state.focusedSessionId.set('')
    t.ChipBody(node.props)
    assert.equal(queries[1].enabled(), false)
    sdk.host.state.focusedSessionId.set('s')
    sdk.host.state.gateway.set('closed')
    t.ChipBody(node.props)
    assert.equal(queries[2].enabled(), false)
    assert.equal(requests, 0)
  } finally {
    sdk.host.state.gateway.set('open')
    sdk.host.state.focusedSessionId.set('')
    delete globalThis.__qpUseQuery
  }
})

test('checked-at uses the oldest vendor observation, not the request time', async () => {
  register(fakeStorage())
  const old = SAMPLE.map(s => ({ ...s, observed_at: 1_799_999_000 }))
  const gw = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(old), stderr: '' }))
  const data = await t.fetchUsage({ request: gw.request, sessionId: 's', now: () => 1_800_000_000_000 })
  assert.equal(data.checkedAt, 1_799_999_000_000)
  assert.equal(data.fetchedAt, 1_800_000_000_000)
  assert.equal(t.freshness(data.checkedAt, data.fetchedAt).stale, true)
})

test('offline gateway and bad cache are handled', () => {
  const off = t.deriveNotices({ gateway: 'closed', sessionId: 's', error: null, hasData: false })
  assert.deepEqual(off.map(n => n.id), ['offline'])
  assert.equal(t.normalizeCache(null), null)
  assert.equal(t.normalizeCache({ snapshots: 'x', checkedAt: 1 }), null)
  assert.equal(t.normalizeCache({ snapshots: [], checkedAt: 'soon' }), null)
  assert.deepEqual(t.normalizeCache({ snapshots: [], checkedAt: 5 }), { snapshots: [], checkedAt: 5, fetchedAt: 5 })
})

test('manual refresh has a 60 second floor', () => {
  let calls = 0
  const query = { isFetching: false, refetch: () => calls++ }
  t.$cooldownUntil.set(0)
  t.manualRefresh(query)
  t.manualRefresh(query)
  assert.equal(calls, 1)
  assert.ok(t.$cooldownUntil.get() - Date.now() > 59_000)
  t.$cooldownUntil.set(0)
  t.manualRefresh({ isFetching: true, refetch: () => calls++ })
  assert.equal(calls, 1)
  assert.equal(t.REFRESH_FLOOR_MS, 60_000)
  assert.equal(t.PAGE_POLL_MS, 300_000)
  assert.equal(t.CHIP_POLL_MS, 300_000)
  assert.equal(t.CHIP_FOCUS_STALE_MS, 120_000)
})

test('preferences persist through ctx.storage', () => {
  const storage = fakeStorage({ prefs: { view: 'focus', hero: 'codex' } })
  register(storage)
  assert.equal(t.$prefs.get().view, 'focus')
  assert.equal(t.$prefs.get().hero, 'codex')
  t.setPrefs({ view: 'strip', chip: false })
  assert.equal(storage.map.get('prefs').view, 'strip')
  assert.equal(storage.map.get('prefs').chip, false)
  assert.equal(storage.map.get('prefs').hero, 'codex')
  void sdk
})


test('status bar follows the page: hidden services and other services stay out unless switched on', () => {
  const snaps = [
    { provider: 'anthropic', plan: 'Pro', windows: [{ label: 'Current week', used_percent: 28, reset_at: '2031-03-04T05:06:07Z' }] },
    { provider: 'openai-codex', plan: 'Plus', windows: [{ label: 'Weekly', used_percent: 2, reset_at: '2031-03-05T08:09:10Z' }] },
    { provider: 'cursor', plan: null, windows: [{ label: 'Auto', used_percent: 0, reset_at: null }] },
    { provider: 'openrouter', plan: null, windows: [{ label: 'API key quota', used_percent: 50.8, reset_at: null }] },
    { provider: 'copilot', plan: null, windows: [], details: ['Could not fetch usage'] }
  ]
  const ids = prefs => t.chipServices(snaps, prefs).map(s => s.id)
  // Default: main services only. Other services (OpenRouter included) are off.
  assert.deepEqual(ids({}), ['claude', 'codex', 'grok'])
  // "Other services" on the page does not put them in the status bar.
  assert.deepEqual(ids({ showExtras: true }), ['claude', 'codex', 'grok'])
  // Switched on under "In the status bar": shown, even with "Other services" off.
  assert.deepEqual(ids({ chipOn: ['x:cursor'] }), ['claude', 'codex', 'grok', 'x:cursor'])
  assert.ok(ids({ chipOn: ['x:openrouter'] }).includes('x:openrouter'), 'OpenRouter can be switched on')
  // Hidden on the page: gone from the status bar and from its settings list.
  assert.deepEqual(ids({ hidden: ['grok'] }), ['claude', 'codex'])
  assert.deepEqual(ids({ hidden: ['claude'], chipOn: ['x:cursor'] }), ['codex', 'grok', 'x:cursor'])
  assert.ok(!t.chipCandidates(snaps, { hidden: ['grok'] }).some(s => s.id === 'grok'))
  // A main service can be switched off for the status bar only.
  assert.deepEqual(ids({ chipOff: ['codex'] }), ['claude', 'grok'])
  // The settings list offers every service that has numbers.
  const offered = t.chipCandidates(snaps, {}).map(s => s.id)
  assert.deepEqual(offered, ['claude', 'codex', 'grok', 'x:cursor', 'x:openrouter'])
  assert.ok(!offered.includes('x:copilot'), 'a service with no numbers is left out')
  assert.ok(!offered.includes('gemini'), 'coming-soon slots are left out')
  // Old saved settings and junk cannot switch an extra on.
  assert.deepEqual(t.normalizePrefs({ chipOff: ['x:openrouter', 'codex'], chipOn: ['claude', 'x:cursor', '<b>'] }).chipOn, ['x:cursor'])
  assert.deepEqual(t.normalizePrefs({ chipOff: ['x:openrouter', 'codex'] }).chipOff, ['codex'])
  assert.equal(t.chipServices(snaps, { chipOn: ['x:cursor'] }).find(s => s.id === 'x:cursor').logo, 'cursor')
})

test('failures show a fixed line by category: page notice, chip tooltip and aria-label carry no raw text', () => {
  const raw = 'Traceback (most recent call last):\n  File "/Users/tester/.hermes/plugins/reset-watch/probe.py"\nValueError: boom'
  const say = (kind, message = raw) => t.deriveNotices({ gateway: 'open', sessionId: 's', error: Object.assign(new Error(message), kind ? { kind } : {}), hasData: false })
  assert.deepEqual(say('failed').map(n => n.text), ['Refresh failed.'])
  assert.deepEqual(say(undefined).map(n => n.text), ['Refresh failed.'])
  assert.deepEqual(say('made-up-kind').map(n => n.text), ['Refresh failed.'])
  assert.deepEqual(say('constructor').map(n => n.text), ['Refresh failed.'])
  assert.deepEqual(say('failed', 'shell.exec timed out after 30s in /Users/tester').map(n => n.text), ['The usage check timed out.'])
  assert.deepEqual(say('no-probe').map(n => n.text), ['Reset Watch is required — install it first.'])
  assert.deepEqual(say('no-session').map(n => n.text), ['Open a chat to refresh.'])
  assert.deepEqual(say('superseded'), [])
  for (const kind of [undefined, 'failed', 'refused', 'unsafe', 'no-home', 'no-python', 'no-deps', 'no-probe', 'no-session', 'no-owner', 'weird']) {
    const text = say(kind).map(n => n.text).join(' ')
    assertNoDiagnostics(text)
    assert.ok(Object.values(t.NOTICE_TEXT).includes(text), `fixed text for ${kind}`)
  }

  // The chip: tooltip and aria-label come from the same fixed lines.
  register(fakeStorage())
  globalThis.__qpUseQuery = () => ({ data: undefined, error: Object.assign(new Error(raw), { kind: 'failed' }), isFetching: false, refetch: () => {} })
  try {
    sdk.host.state.focusedSessionId.set('s')
    const chip = t.ChipBody({ prefs: t.normalizePrefs({}) })
    // 1.4: no native title (the hover card replaces it); the aria-label keeps the fixed line.
    assert.equal(chip.props.title, undefined)
    assert.equal(chip.props['aria-label'], 'Open Usage — Refresh failed.')
    assertNoDiagnostics(JSON.stringify(chip.props, (key, value) => (typeof value === 'function' ? undefined : value)))
  } finally {
    sdk.host.state.focusedSessionId.set('')
    delete globalThis.__qpUseQuery
  }
})

test('unknown owner: nothing is read, stored or requested, and the page says so calmly', async () => {
  const storage = fakeStorage({ 'cache::': { snapshots: t.slimSnapshots(SAMPLE), checkedAt: T1, fetchedAt: T1 } })
  register(storage)
  let unrouted = 0
  globalThis.__qpRequest = () => {
    unrouted++
    return Promise.reject(new Error('must not be called'))
  }
  const queries = []
  globalThis.__qpUseQuery = opts => {
    queries.push(opts)
    return { data: opts.initialData ? opts.initialData() : undefined, error: null, isFetching: false, refetch: () => {} }
  }
  const good = fakeGateway(() => ({ code: 0, stdout: JSON.stringify(SAMPLE), stderr: '' }))
  const NO_OWNER = "Can't tell which Hermes profile this is — open a chat in it to refresh."
  try {
    sdk.host.state.focusedSessionId.set('s')
    for (const [connectionId, profile] of [['', ''], ['conn-test', ''], ['', 'default'], [undefined, undefined]]) {
      if (connectionId === undefined) {
        delete sdk.host.state.connectionId
        delete sdk.host.state.profile
      } else {
        sdk.host.state.connectionId = sdk.atom(connectionId)
        sdk.host.state.profile = sdk.atom(profile)
      }
      assert.equal(t.resolveScope({ hasOwner: false, connectionId, profile }).unresolved, true)
      assert.equal(t.readCache(), null, 'an old shared cache entry is not read')
      const before = JSON.stringify([...storage.map])
      // Even with a working gateway handed in, the check refuses to run.
      await assert.rejects(() => t.fetchUsage({ request: good.request, sessionId: 's', now: () => T2 }), err => err.kind === 'no-owner')
      await assert.rejects(() => t.fetchUsage({ sessionId: 's', now: () => T2 }), err => err.kind === 'no-owner')
      assert.equal(good.calls.length, 0, 'no probe run')
      assert.equal(unrouted, 0, 'no unrouted request')
      assert.equal(JSON.stringify([...storage.map]), before, 'nothing written')
      // Chip: query switched off, no stale numbers from the shared key.
      queries.length = 0
      const chip = t.ChipBody({ prefs: t.normalizePrefs({}) })
      assert.equal(queries[0].enabled(), false)
      assert.equal(queries[0].initialData(), undefined)
      assert.equal(JSON.stringify(chip.props, (key, value) => (typeof value === 'function' ? undefined : value)).includes('64'), false)
    }
    assert.deepEqual(t.deriveNotices({ gateway: 'open', sessionId: 's', error: null, hasData: false, noOwner: true }), [{ id: 'no-owner', tone: 'calm', text: NO_OWNER, retry: false }])
    assert.deepEqual(t.deriveNotices({ gateway: 'open', sessionId: 's', error: Object.assign(new Error('x'), { kind: 'no-owner' }), hasData: false }).map(n => n.text), [NO_OWNER])

    // A named owner but no way to route to it: still nothing unrouted.
    baseOwner()
    await assert.rejects(() => t.fetchUsage({ sessionId: 's', now: () => T2 }), err => err.kind === 'no-owner')
    assert.equal(unrouted, 0)

    // Normal keyed path: stored under this owner's key only.
    const data = await t.fetchUsage({ request: good.request, sessionId: 's', now: () => T2 })
    assert.equal(CACHE, 'cache:conn-test:default')
    assert.deepEqual(storage.map.get(CACHE), data)
    assert.equal(t.readCache().checkedAt, data.checkedAt)
    assert.equal(storage.map.get('cache::').checkedAt, T1, 'the old shared entry is left alone')
  } finally {
    baseOwner()
    sdk.host.state.focusedSessionId.set('')
    delete globalThis.__qpUseQuery
    delete globalThis.__qpRequest
  }
})

test('battery fills cells from the left and shows none for unknown', () => {
  const cellsOf = node => node.props.children.map(c => c.props.className || '')
  assert.deepEqual(cellsOf(t.Battery({ left: 72 })), ['qp-l', 'qp-l', 'qp-l', 'qp-l', ''])
  assert.deepEqual(cellsOf(t.Battery({ left: 100 })), ['qp-l', 'qp-l', 'qp-l', 'qp-l', 'qp-l'])
  assert.deepEqual(cellsOf(t.Battery({ left: null })), ['', '', '', '', ''])
  assert.match(t.Battery({ left: null }).props.className, /qp-bat-none/)
})

test('logos include cursor, openrouter and copilot as plain shape data', () => {
  for (const k of ['cursor', 'openrouter', 'copilot']) assert.ok(t.LOGOS[k], k)
})

test('installable desktop/plugin.js is byte-identical to the dist build', async () => {
  const { readFileSync } = await import('node:fs')
  const { join, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  assert.equal(readFileSync(join(root, 'desktop', 'plugin.js'), 'utf8'), readFileSync(join(root, 'dist', 'quota-pulse', 'plugin.js'), 'utf8'))
})

test('missing Reset Watch shows the one install command with a copy button', () => {
  assert.equal(t.SETUP_COMMAND, 'hermes plugins install hermes-resetwatch --no-enable')
  const node = t.SetupHint({})
  const flat = JSON.stringify(node, (k, v) => (typeof v === 'function' ? undefined : v))
  assert.ok(flat.includes(t.SETUP_COMMAND))
  assert.ok(flat.includes('Copy'))
  assert.ok(!/Plugins\.?$/.test(t.NOTICE_TEXT['no-probe']))
  const notices = t.deriveNotices({ gateway: 'open', sessionId: 's', error: { kind: 'no-probe', message: '/Users/x/secret path' }, hasData: false })
  assert.equal(notices[0].id, 'no-probe')
  assert.ok(!notices[0].text.includes('/Users/x'))
})
