// Quota Pulse 1.3: services connected in Hermes. Sample data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadPlugin } from './load-plugin.mjs'

const { plugin, t, sdk } = await loadPlugin()
test('1.4.1 version markers and README describe the fallback and wide Focus grid', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  assert.equal(plugin.version, '1.4.1')
  assert.match(read('../plugin.yaml'), /version: "1\.4\.1"/)
  const doc = read('../README.md')
  assert.match(doc, /Version 1\.4\.1/)
  assert.match(doc, /only model limits/)
  assert.match(doc, /50 x 4/)
  assert.match(doc, /25 columns/)
  assert.ok(!/always the limit|10 x 10|eight scenarios/.test(doc))
})
const OWNER = { connectionId: 'conn-test', profile: 'default', unresolved: false }
sdk.host.state.connectionId = sdk.atom(OWNER.connectionId)
sdk.host.state.profile = sdk.atom(OWNER.profile)

function fakeStorage(seed = {}) {
  const map = new Map(Object.entries(seed))
  return { map, get: (k, d) => (map.has(k) ? map.get(k) : d), set: (k, v) => map.set(k, v) }
}
function useStorage(seed) {
  const storage = fakeStorage(seed)
  plugin.register({ storage, registerMany: () => {}, onDispose: () => {} })
  return storage
}

// Made-up probe output and a made-up model.options answer.
const SNAPS = t.slimSnapshots([
  { provider: 'anthropic', plan: 'Max', windows: [
    { label: 'Current week', used_percent: 20, reset_at: '2031-03-04T05:06:07Z' },
    { label: 'Fable week', used_percent: 50, reset_at: '2031-03-05T05:06:07Z' }
  ] },
  { provider: 'openai-codex', plan: 'Plus', windows: [{ label: 'Weekly', used_percent: 9, reset_at: '2031-03-05T08:09:10Z' }] },
  { provider: 'cursor', plan: 'Pro', windows: [{ label: 'Monthly', used_percent: 50 }] }
])
const OPTIONS = {
  providers: [
    { slug: 'xai-oauth', name: 'xAI Grok', authenticated: true, auth_type: 'oauth_external', key_env: 'XAI_X', api_url: 'https://x.invalid', models: ['m'] },
    { slug: 'nous', name: 'Nous Portal', authenticated: true },
    { slug: 'openai-codex', name: 'OpenAI Codex', authenticated: true },
    { slug: 'claude-subscription-directsdk-experimental', name: 'Claude subscription', authenticated: true },
    { slug: 'copilot', name: 'GitHub Copilot', authenticated: true },
    { slug: 'openrouter', name: 'OpenRouter', authenticated: true },
    { slug: 'deepseek', name: 'DeepSeek', authenticated: false },
    { slug: 'custom:my-box', name: 'My box', authenticated: true, is_user_defined: true },
    { slug: 'moa', name: 'Mixture', authenticated: true },
    { slug: 'zeta-ai', name: 'Zeta <b>AI</b>', authenticated: true }
  ]
}

test('slug mapping: Hermes provider slugs -> Quota Pulse services', () => {
  const key = slug => t.connectedKey({ slug, authenticated: true })
  assert.equal(key('xai-oauth'), 'grok')
  assert.equal(key('openai-codex'), 'openai-codex')
  assert.equal(key('claude-subscription-directsdk-experimental'), 'anthropic')
  assert.equal(key('anthropic'), 'anthropic')
  assert.equal(key('nous'), 'nous')
  assert.equal(key('copilot'), 'copilot')
  assert.equal(key('openrouter'), 'openrouter')
  assert.equal(key('kimi-coding-cn'), 'kimi')
  assert.equal(key('zai'), 'glm')
  assert.equal(key('moa'), '')
  assert.equal(key('custom:box'), '')
  assert.equal(t.connectedKey({ slug: 'nous', authenticated: false }), '')
  assert.equal(t.connectedKey({ slug: 'x', authenticated: true, is_user_defined: true }), '')
  assert.equal(t.connectedKey({ slug: 'local', authenticated: true, source: 'local-runtime' }), '')
})

test('parseConnected keeps keys and plain names only, never other row fields', () => {
  const list = t.parseConnected(OPTIONS)
  assert.deepEqual(list.map(c => c.slug), ['grok', 'nous', 'openai-codex', 'anthropic', 'copilot', 'openrouter', 'zeta-ai'])
  for (const c of list) assert.deepEqual(Object.keys(c).sort(), ['name', 'slug'])
  assert.equal(list.find(c => c.slug === 'zeta-ai').name, 'Zeta bAI/b')
  assert.ok(!JSON.stringify(list).includes('XAI_X') && !JSON.stringify(list).includes('invalid'))
  assert.equal(t.parseConnected(null), null)
  assert.equal(t.parseConnected({ nope: 1 }), null)
})

test('merge: numbers win, connected-without-numbers gets a card, probe-only still shown', () => {
  const connected = t.parseConnected(OPTIONS)
  const { services } = t.buildServices(SNAPS, null, connected)
  const by = id => services.find(s => s.id === id)
  // Reset Watch numbers win for Claude and Codex.
  // 1.4: "Fable week" (50%) is a model limit, so the main number is "Current week".
  assert.equal(by('claude').left, 80)
  assert.deepEqual(by('claude').subs.map(s => [s.name, s.left]), [['Fable', 50]])
  assert.equal(by('claude').state, 'ok')
  assert.equal(by('codex').left, 91)
  // Grok: connected in Hermes, no probe reading.
  assert.equal(by('grok').state, 'connected')
  assert.equal(by('grok').left, null)
  assert.match(by('grok').help.join(' '), /Connected in Hermes · no usage numbers/)
  // Nous Portal, Copilot, OpenRouter and the unknown one appear without the extras switch.
  for (const id of ['x:nous', 'x:copilot', 'x:openrouter', 'x:zeta-ai']) assert.equal(by(id).state, 'connected', id)
  // Cursor: found by the probe only. Still behind the "Other services" switch, as in 1.2.
  assert.equal(by('x:cursor'), undefined)
  const all = t.buildServices(SNAPS, { showExtras: true }, connected).services
  assert.equal(all.find(s => s.id === 'x:cursor').left, 50)
  // Without a connected list the page is exactly 1.2's.
  assert.deepEqual(t.buildServices(SNAPS, null, null).services.map(s => s.id), t.buildServices(SNAPS, null).services.map(s => s.id))
  assert.equal(t.buildServices(SNAPS, null, null).services.find(s => s.id === 'grok').state, 'unlinked')
})

test('one neutral reason: "usage unavailable"; Grok adds conditional login guidance', () => {
  assert.deepEqual(Object.keys(t.CONNECTED_REASONS), ['unavailable'])
  assert.equal(t.CONNECTED_REASONS.unavailable.short, 'usage unavailable')
  assert.equal(t.connectedReason(), 'unavailable')
  const { services } = t.buildServices(SNAPS, null, t.parseConnected(OPTIONS))
  const UNAVAILABLE = 'Reset Watch returned no usage numbers for this service.'
  for (const id of ['grok', 'x:zeta-ai', 'x:nous', 'x:copilot', 'x:openrouter']) {
    const svc = services.find(s => s.id === id)
    assert.equal(svc.reason, 'unavailable', id)
    assert.equal(svc.help[1], UNAVAILABLE, id)
  }
  const grok = services.find(s => s.id === 'grok')
  assert.equal(grok.help[2], "Reset Watch uses the Grok CLI login to check limits. If you haven't signed in, run grok login.")
  assert.equal(services.find(s => s.id === 'x:zeta-ai').help.length, 2)
  // No old inferences anywhere in the shipped code.
  const src = JSON.stringify(services)
  assert.ok(!/not tracked yet|No usage yet|Sign in to/.test(src))
  assert.equal(t.RW_TRACKED, undefined)
  // An empty reading for a connected service: neutral, not "no usage", not an error.
  const empty = t.slimSnapshots([{ provider: 'nous', windows: [] }])
  const nous = t.buildServices(empty, null, [{ slug: 'nous', name: 'Nous Portal' }]).services.find(s => s.id === 'x:nous')
  assert.equal(nous.state, 'connected')
  assert.equal(nous.reason, 'unavailable')
  // A reading with details but no percent window (an OpenRouter balance) is
  // shown as a reading, not as "unavailable"; the detail text is not kept.
  const balance = t.slimSnapshots([{ provider: 'openrouter', windows: [], details: ['Balance: $12.34'] }])
  assert.equal(balance[0].has_details, true)
  assert.ok(!JSON.stringify(balance).includes('12.34'))
  const or = t.buildServices(balance, null, [{ slug: 'openrouter', name: 'OpenRouter' }]).services.find(s => s.id === 'x:openrouter')
  assert.equal(or.state, 'nodata')
  assert.equal(or.reason, '')
  // A plan with no window does not explain the missing numbers: neutral reason, plan kept.
  const plan = t.slimSnapshots([{ provider: 'nous', plan: 'Free', windows: [] }])
  const planOnly = t.buildServices(plan, null, [{ slug: 'nous', name: 'Nous Portal' }]).services.find(s => s.id === 'x:nous')
  assert.equal(planOnly.state, 'connected')
  assert.equal(planOnly.reason, 'unavailable')
  assert.equal(planOnly.plan, 'Free')
  // Same for a window that has a reset time but no percentage.
  const resetOnly = t.slimSnapshots([{ provider: 'nous', windows: [{ label: 'Monthly', reset_at: '2031-03-01T10:00:00Z' }] }])
  const ro = t.buildServices(resetOnly, null, [{ slug: 'nous', name: 'Nous Portal' }]).services.find(s => s.id === 'x:nous')
  assert.equal(ro.state, 'connected')
  assert.equal(ro.reason, 'unavailable')
  // A connected details-only reading stays a chip candidate and shows when switched on.
  const prefsOn = { chipOn: ['x:openrouter'], chipOff: [] }
  const conn = [{ slug: 'openrouter', name: 'OpenRouter' }]
  assert.ok(t.chipCandidates(balance, prefsOn, conn).some(s => s.id === 'x:openrouter'))
  const chipOr = t.chipServices(balance, prefsOn, conn).find(s => s.id === 'x:openrouter')
  assert.ok(chipOr)
  assert.equal(chipOr.left, null)
  // Every reason is fixed text: nothing from the gateway is shown.
  for (const r of Object.values(t.CONNECTED_REASONS)) assert.ok(!/error|traceback/i.test(r.text('X')))
})

test('ollama-cloud in Hermes + ollama from Reset Watch: one connected card with the numbers', () => {
  assert.equal(t.providerKey('ollama-cloud'), 'ollama')
  const connected = t.parseConnected({ providers: [{ slug: 'ollama-cloud', name: 'Ollama Cloud', authenticated: true }] })
  assert.deepEqual(connected.map(c => c.slug), ['ollama'])
  const snaps = t.slimSnapshots([{ provider: 'ollama', plan: 'Pro', windows: [{ label: 'Weekly', used_percent: 30 }] }])
  const services = t.buildServices(snaps, null, connected).services
  const cards = services.filter(s => /ollama/.test(s.id))
  assert.equal(cards.length, 1)
  assert.equal(cards[0].id, 'x:ollama')
  assert.equal(cards[0].left, 70)
  assert.equal(cards[0].connected, true)
  // Same with Other services on: still one card.
  assert.equal(t.buildServices(snaps, { showExtras: true }, connected).services.filter(s => /ollama/.test(s.id)).length, 1)
})

test('Grok sorts first when present, unless the user set their own order', () => {
  const connected = t.parseConnected(OPTIONS)
  assert.equal(t.buildServices(SNAPS, null, connected).services[0].id, 'grok')
  // Not connected and no numbers: default order stays.
  assert.equal(t.buildServices(SNAPS, null, null).services[0].id, 'claude')
  // A user order is respected.
  assert.equal(t.buildServices(SNAPS, { order: ['codex', 'claude', 'grok', 'gemini'] }, connected).services[0].id, 'codex')
})

test('page show/hide per connected service, stored like the chip prefs', () => {
  const storage = useStorage()
  const connected = t.parseConnected(OPTIONS)
  const ids = () => t.buildServices(SNAPS, t.$prefs.get(), connected).services.map(s => s.id)
  assert.ok(ids().includes('x:nous'))
  t.setPrefs({ pageOff: ['x:nous', 'x:openrouter', 'bad id', 'grok'] })
  assert.deepEqual(t.$prefs.get().pageOff, ['x:nous', 'x:openrouter'])
  assert.ok(!ids().includes('x:nous') && !ids().includes('x:openrouter'))
  assert.deepEqual(storage.map.get('prefs').pageOff, ['x:nous', 'x:openrouter'])
  // Main cards still use `hidden`.
  t.setPrefs({ hidden: ['grok'] })
  assert.ok(!ids().includes('grok'))
  // The Settings panel lists the connected others with a switch each.
  const others = t.buildServices(SNAPS, t.$prefs.get(), connected).all.filter(s => !s.main && s.connected)
  const text = JSON.stringify(t.SettingsBody({ prefs: t.$prefs.get(), extraCount: 1, chipChoices: [], others }))
  assert.ok(text.includes('Connected in Hermes') && text.includes('Show Nous Portal'))
  t.setPrefs({ pageOff: [], hidden: [] })
})

test('chip defaults unchanged: connected others stay off until switched on', () => {
  const connected = t.parseConnected(OPTIONS)
  const ids = prefs => t.chipServices(SNAPS, prefs, connected).map(s => s.id)
  assert.deepEqual(ids(null), ['grok', 'claude', 'codex'])
  assert.ok(t.chipCandidates(SNAPS, null, connected).some(s => s.id === 'x:openrouter'))
  assert.ok(ids({ chipOn: ['x:nous'] }).includes('x:nous'))
})

test('connected-list failure or old Hermes: silent fallback, cached list kept', async () => {
  const storage = useStorage()
  const key = t.connectedCacheKey(OWNER)
  // Unknown method (older Hermes): null, no list stored, nothing thrown.
  const old = async () => { throw new Error('unknown method model.options') }
  assert.equal(await t.connectedFor(old, OWNER, { now: 1000, auto: true }), null)
  assert.equal(storage.map.has(key), false)
  // A good answer (here via Refresh) is stored as keys and names only, under the owner's key.
  const calls = []
  const good = async (method, params, timeout) => { calls.push([method, params, timeout]); return OPTIONS }
  const list = await t.connectedFor(good, OWNER, { now: 2000, sessionId: 's1', fresh: true })
  assert.equal(list.length, 7)
  assert.deepEqual(calls[0][1], { explicit_only: true, session_id: 's1' })
  assert.ok(!('refresh' in calls[0][1]))
  assert.deepEqual(Object.keys(storage.map.get(key)).sort(), ['at', 'list'])
  assert.ok(key.startsWith('connected:') && key.endsWith(t.scopeId(OWNER)))
  // Within a day: no new call even on the page; Refresh (fresh) asks again; a failure keeps the cached list.
  await t.connectedFor(good, OWNER, { now: 3000, auto: true })
  assert.equal(calls.length, 1)
  const failing = async () => { throw new Error('Traceback boom') }
  assert.equal((await t.connectedFor(failing, OWNER, { now: 4000, fresh: true })).length, 7)
  assert.equal((await t.connectedFor(async () => ({ junk: true }), OWNER, { now: 4000 + t.CONNECTED_RETRY_MS, auto: true })).length, 7)
})

test('model.options cadence: Refresh, or once a day on the page; never the chip; failures wait too', async () => {
  const storage = useStorage()
  const tried = t.connectedTriedKey(OWNER)
  const DAY = t.CONNECTED_RETRY_MS
  assert.equal(DAY, 24 * 60 * 60 * 1000)
  let calls = 0
  let answer = () => OPTIONS
  const req = async () => { calls++; return answer() }
  // Chip poll (no auto, no fresh): never asks, even with nothing cached.
  assert.equal(await t.connectedFor(req, OWNER, { now: 1000 }), null)
  assert.equal(calls, 0)
  assert.equal(storage.map.has(tried), false)
  // Page opens: asks once, records the attempt.
  assert.equal((await t.connectedFor(req, OWNER, { now: 1000, auto: true })).length, 7)
  assert.equal(calls, 1)
  assert.equal(storage.map.get(tried), 1000)
  // Page poll within the day: no call.
  await t.connectedFor(req, OWNER, { now: 1000 + DAY - 1, auto: true })
  assert.equal(calls, 1)
  // A day later: asks; this time it fails. The attempt is still recorded and the old list kept.
  answer = () => { throw new Error('down') }
  assert.equal((await t.connectedFor(req, OWNER, { now: 1000 + DAY, auto: true })).length, 7)
  assert.equal(calls, 2)
  assert.equal(storage.map.get(tried), 1000 + DAY)
  assert.equal(storage.map.get(t.connectedCacheKey(OWNER)).at, 1000)
  // The failure does not retry on the next page poll.
  await t.connectedFor(req, OWNER, { now: 1000 + DAY + 5 * 60 * 1000, auto: true })
  assert.equal(calls, 2)
  // Refresh always asks.
  answer = () => OPTIONS
  await t.connectedFor(req, OWNER, { now: 1000 + DAY + 6 * 60 * 1000, fresh: true })
  assert.equal(calls, 3)
})

test('fast-failing automatic fetch plus ten rapid focus returns launches one probe per floor', async () => {
  const storage = useStorage()
  const realNow = Date.now
  let now = 1_900_000_000_000
  let probes = 0
  let opts
  const cached = { snapshots: SNAPS, checkedAt: now - 5 * 60000, fetchedAt: now - 5 * 60000 }
  const state = { data: cached, error: null, dataUpdatedAt: cached.fetchedAt }
  const query = { state }
  const enabled = () => typeof opts.enabled === 'function' ? opts.enabled(query) : opts.enabled
  // Stateful query consumer: a skipped event must not execute queryFn or alter
  // either the data or the previous error. Real TanStack coverage is also run
  // by the optional tests/query-core.integration.mjs integration.
  const fetch = async () => {
    if (!enabled()) return
    try { state.data = await opts.queryFn() } catch (error) { state.error = error }
  }
  const focus = async () => {
    const due = typeof opts.refetchOnWindowFocus === 'function' ? opts.refetchOnWindowFocus(query) : opts.refetchOnWindowFocus
    if (due) await fetch()
  }
  try {
    Date.now = () => now
    storage.map.set(t.cacheKey(OWNER), cached)
    sdk.host.state.focusedSessionId.set('s')
    sdk.host.profileRoutes = async () => [OWNER]
    sdk.host.requestProfile = async (_route, method) => {
      if (method === 'config.show') return { sections: [{ rows: [['Config File', '/Users/tester/.hermes/config.yaml']] }] }
      probes++
      return { code: 0, stdout: JSON.stringify([{ provider: 'resetwatch', error: 'fast failure' }]), stderr: '' }
    }
    globalThis.__qpUseQuery = options => { opts = options; return {} }
    t.useUsage('chip')
    await fetch()
    assert.equal(probes, 1)
    assert.ok(state.error)
    const error = state.error
    for (let i = 0; i < 10; i++) { now += 100; await focus() }
    assert.equal(probes, 1)
    assert.equal(state.data, cached)
    assert.equal(state.error, error)
    assert.equal(state.dataUpdatedAt, cached.fetchedAt)
    assert.deepEqual(storage.map.get(t.cacheKey(OWNER)), cached)
    now = 1_900_000_000_000 + t.REFRESH_FLOOR_MS
    await focus()
    assert.equal(probes, 2)
    // Even a query invalidated by failure must respect the two-minute data age.
    now += t.REFRESH_FLOOR_MS
    state.data = { ...cached, checkedAt: now - t.CHIP_FOCUS_STALE_MS + 1 }
    await focus()
    assert.equal(probes, 2)
  } finally {
    Date.now = realNow
    sdk.host.state.focusedSessionId.set('')
    delete sdk.host.profileRoutes
    delete sdk.host.requestProfile
    delete globalThis.__qpUseQuery
  }
})

test('the chip query never asks for model.options; the page query may', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
  assert.ok(src.includes("fetchUsage({ scope, sessionId, auto: mode === 'page' })"))
  useStorage()
  const methods = []
  const probeOut = JSON.stringify([{ provider: 'anthropic', windows: [{ label: 'Weekly', used_percent: 10 }] }])
  const request = async method => {
    methods.push(method)
    if (method === 'config.show') return { sections: [{ rows: [['Config File', '/Users/tester/.hermes/config.yaml']] }] }
    if (method === 'model.options') return OPTIONS
    return { code: 0, stdout: probeOut, stderr: '' }
  }
  await t.fetchUsage({ scope: OWNER, request, sessionId: 's' })
  assert.ok(!methods.includes('model.options'))
  await t.fetchUsage({ scope: OWNER, request, sessionId: 's', auto: true })
  assert.equal(methods.filter(m => m === 'model.options').length, 1)
})

test('owner change while model.options is pending: superseded, nothing saved', async () => {
  const storage = useStorage()
  const probeOut = JSON.stringify([{ provider: 'anthropic', windows: [{ label: 'Weekly', used_percent: 10 }] }])
  const priorEpoch = globalThis.__qpEpoch
  globalThis.__qpEpoch = 1
  try {
    for (const change of ['profile', 'epoch']) {
      storage.map.clear()
      const request = async method => {
        if (method === 'config.show') return { sections: [{ rows: [['Config File', '/Users/tester/.hermes/config.yaml']] }] }
        if (method === 'model.options') {
          if (change === 'profile') sdk.host.state.profile.set('other')
          else globalThis.__qpEpoch++
          return OPTIONS
        }
        return { code: 0, stdout: probeOut, stderr: '' }
      }
      await assert.rejects(() => t.fetchUsage({ scope: OWNER, request, sessionId: 's', fresh: true }), err => err.kind === 'superseded', change)
      assert.equal(storage.map.has(t.connectedCacheKey(OWNER)), false, change)
      assert.equal(storage.map.has(t.connectedTriedKey(OWNER)), false, change)
      assert.equal(storage.map.has(t.cacheKey(OWNER)), false, change)
      sdk.host.state.profile.set(OWNER.profile)
    }
  } finally {
    globalThis.__qpEpoch = priorEpoch
  }
})

test('fetchUsage adds the connected list and still works when model.options fails', async () => {
  useStorage()
  const probeOut = JSON.stringify([{ provider: 'anthropic', windows: [{ label: 'Weekly', used_percent: 10 }] }])
  const make = optionsAnswer => async (method, params) => {
    if (method === 'config.show') return { sections: [{ rows: [['Config File', '/Users/tester/.hermes/config.yaml']] }] }
    if (method === 'model.options') return optionsAnswer()
    void params
    return { code: 0, stdout: probeOut, stderr: '' }
  }
  const failed = await t.fetchUsage({ scope: OWNER, request: make(() => { throw new Error('nope') }), sessionId: 's', fresh: true })
  assert.ok(Array.isArray(failed.snapshots))
  assert.equal(failed.connected, undefined)
  const ok = await t.fetchUsage({ scope: OWNER, request: make(() => OPTIONS), sessionId: 's', fresh: true })
  assert.ok(ok.connected.some(c => c.slug === 'grok'))
})

test('a model-scoped window is its own line; the main tag stays the service week (MAX · WEEKLY)', () => {
  assert.equal(t.shortWindow('Fable week'), 'fable week')
  assert.equal(t.shortWindow('Current week'), 'weekly')
  assert.equal(t.shortWindow('Weekly'), 'weekly')
  const claude = t.buildServices(SNAPS, null).services.find(s => s.id === 'claude')
  assert.equal(claude.left, 80, 'the model limit is not the main number')
  assert.equal(claude.resetAt, '2031-03-04T05:06:07Z')
  assert.equal(claude.tag.text, 'Max · weekly')
  assert.deepEqual(claude.subs, [{ name: 'Fable', left: 50, resetAt: '2031-03-05T05:06:07Z' }])
})

// ── 1.4.0: model limits ──

test('isScopedWindow positively recognizes model families, never generic week labels', () => {
  for (const label of ['Fable week', 'Opus week', 'Sonnet 5 week', 'Haiku week', 'Opus 4.7 week', 'fable  WEEK']) assert.ok(t.isScopedWindow(label), label)
  for (const label of ['Calendar week', 'Total week', 'Every week', 'Previous week', 'Rolling week', 'Current week', 'This week', 'current week', 'Weekly', 'Week', '5h', 'Session', 'Monthly', 'Fable day', 'GPT-5.5 week', '', null]) {
    assert.ok(!t.isScopedWindow(label), String(label))
    if (/week/i.test(label || '')) assert.equal(t.shortWindow(label), 'weekly')
  }
  for (const label of ['Calendar week', 'Total week', 'Every week', 'Previous week', 'Rolling week', 'Current week']) {
    assert.equal(t.mostConstraining([{ label, left: 10 }, { label: 'Weekly', left: 60 }]).label, label)
  }
})

test('explicit model/scope metadata survives slimming and controls main selection', () => {
  const snaps = t.slimSnapshots([{ provider: 'anthropic', windows: [
    { label: 'Weekly', remaining_percent: 60 },
    { label: 'Custom window', model: 'Custom 2', remaining_percent: 10 },
    { label: 'Other window', scope: 'Other', remaining_percent: 20 }
  ] }])
  const svc = t.buildServices(snaps, null).services[0]
  assert.equal(svc.left, 60)
  assert.deepEqual(svc.subs.map(s => s.name), ['Custom 2', 'Other'])
  assert.ok(t.isScopedWindow({ label: 'Custom window', model: 'Custom 2' }))
  assert.ok(t.isScopedWindow({ label: 'Other window', scope: 'Other' }))
  assert.ok(!t.isScopedWindow({ label: 'Weekly', scope: 'all models' }))
  assert.deepEqual(t.slimSnapshots(snaps), snaps, 'cached metadata survives normalization again')
})

test('mostConstraining skips model limits when a service-wide window has a number', () => {
  const w = (label, left, resetAt = null) => ({ label, left, resetAt })
  assert.equal(t.mostConstraining([w('Current week', 27), w('Fable week', 8)]).label, 'Current week')
  assert.equal(t.mostConstraining([w('Fable week', 8), w('Session', 60), w('Current week', 27)]).label, 'Current week')
  // A service-wide window without a number does not count; then the model limit is all there is.
  assert.equal(t.mostConstraining([w('Current week', null), w('Fable week', 8)]).label, 'Fable week')
  assert.equal(t.mostConstraining([w('Opus week', 40), w('Fable week', 8)]).label, 'Fable week')
  assert.equal(t.mostConstraining([]), null)
})

test('scoped window -> subs, not main; scoped-only service -> main with no subs repeat', () => {
  const at = '2031-03-04T05:06:07Z'
  const snaps = t.slimSnapshots([
    { provider: 'anthropic', plan: 'Max', windows: [
      { label: 'Current week', used_percent: 73, reset_at: at },
      { label: 'Fable week', used_percent: 92, reset_at: at },
      { label: 'Opus week', used_percent: 10, reset_at: '2031-03-02T00:00:00Z' }
    ] },
    { provider: 'openai-codex', plan: 'Pro', windows: [{ label: 'Sonnet week', used_percent: 60, reset_at: at }] }
  ])
  const { services } = t.buildServices(snaps, null)
  const claude = services.find(s => s.id === 'claude')
  assert.equal(claude.left, 27)
  assert.equal(claude.health, 'mid', 'health follows the main window, not Fable')
  assert.deepEqual(claude.subs.map(s => [s.name, s.left]), [['Fable', 8], ['Opus', 90]])
  const codex = services.find(s => s.id === 'codex')
  assert.equal(codex.left, 40, 'nothing else: the model limit becomes the main number')
  assert.deepEqual(codex.subs, [], 'and it is not repeated as a sub-limit')
  // Services without readings still carry an empty list.
  assert.deepEqual(services.find(s => s.id === 'grok').subs, [])
})

test('chip candidates carry subs; hover-card lines mark mono and brand logos', () => {
  const now = Date.parse('2031-03-01T00:00:00Z')
  const at = '2031-03-05T07:12:00Z'
  const snaps = t.slimSnapshots([
    { provider: 'anthropic', plan: 'Max', windows: [{ label: 'Current week', used_percent: 73, reset_at: at }, { label: 'Fable week', used_percent: 92, reset_at: at }] },
    { provider: 'openai-codex', plan: 'Pro', windows: [{ label: 'Weekly', used_percent: 1, reset_at: '2031-03-07T11:00:00Z' }] }
  ])
  const chip = t.chipCandidates(snaps, null)
  const claude = chip.find(s => s.id === 'claude')
  assert.deepEqual(claude.subs.map(s => [s.name, s.left]), [['Fable', 8]])
  const lines = t.cardLines(t.chipServices(snaps, null), now)
  const by = name => lines.find(l => l.name === name)
  assert.deepEqual(lines.map(l => l.name), ['Claude · all models', 'Claude · Fable', 'ChatGPT · Codex', 'Grok'])
  assert.deepEqual(by('Claude · all models'), { key: 'claude', logo: 'claude', label: 'Claude', name: 'Claude · all models', health: 'mid', pct: '27%', reset: '4d 7h', mono: true, brand: false })
  assert.deepEqual(by('Claude · Fable'), { key: 'claude:Fable:0', logo: 'claude', label: 'Fable', name: 'Claude · Fable', health: 'bad', pct: '8%', reset: '4d 7h', mono: false, brand: true })
  assert.equal(by('ChatGPT · Codex').mono, false)
  assert.equal(by('ChatGPT · Codex').pct, '99%')
  assert.equal(by('Grok').pct, '—')
  assert.equal(by('Grok').reset, 'sign in')
  // The chip's accessible name reads every value, the sub-limit included.
  const label = t.chipLabel(lines, 'updated 2m ago', '')
  for (const bit of ['Claude · all models 27% left, resets in 4d 7h', 'Claude · Fable 8% left, resets in 4d 7h', 'ChatGPT · Codex 99% left', 'Grok sign in', 'updated 2m ago']) {
    assert.ok(label.includes(bit), bit)
  }
})

test('single and multi scoped-only services keep the main model identity and brand logo', () => {
  useStorage()
  try {
    for (const extra of [[], [{ label: 'Opus week', remaining_percent: 80 }]]) {
      const snaps = t.slimSnapshots([{ provider: 'anthropic', plan: 'Max', windows: [{ label: 'Fable week', remaining_percent: 8 }, ...extra] }])
      const svc = t.chipServices(snaps, null).find(s => s.id === 'claude')
      assert.equal(svc.mainScope, 'Fable')
      assert.equal(svc.subs.length, extra.length)
      const lines = t.cardLines([svc], Date.now())
      assert.equal(lines[0].name, 'Claude · Fable')
      assert.equal(lines[0].mono, false)
      assert.equal(lines[0].brand, true)
      assert.match(t.chipLabel(lines, '', ''), /Claude · Fable 8% left/)
      globalThis.__qpUseQuery = () => ({ data: { snapshots: snaps }, refetch: () => {} })
      const chip = t.ChipBody({ prefs: t.normalizePrefs({}) })
      const main = chip.props.children.find(c => c && c.key === 'claude')
      assert.ok(!main.props.className.includes('qp-mono'))
    }
    const general = t.buildServices(SNAPS, null).services[0]
    assert.equal(general.mainScope, null)
  } finally {
    delete globalThis.__qpUseQuery
  }
})

test('hover card: rendered lines, no native title, and kept inside the viewport', () => {
  useStorage()
  const at = new Date(Date.now() + 4 * 86400000).toISOString()
  const snaps = t.slimSnapshots([{ provider: 'anthropic', plan: 'Max', windows: [{ label: 'Current week', used_percent: 73, reset_at: at }, { label: 'Fable week', used_percent: 92, reset_at: at }] }])
  globalThis.__qpUseQuery = () => ({ data: { snapshots: snaps, checkedAt: Date.now(), fetchedAt: Date.now() }, error: null, isFetching: false, refetch: () => {} })
  try {
    sdk.host.state.focusedSessionId.set('s')
    const chip = t.ChipBody({ prefs: t.normalizePrefs({}) })
    assert.equal(chip.props.title, undefined, 'the native tooltip is gone')
    assert.match(chip.props['aria-label'], /Claude · Fable 8% left/)
    const card = chip.props.children.find(c => c && c.type === t.ChipCard)
    assert.ok(card, 'the hover card is rendered with the chip')
    assert.deepEqual(card.props.lines.map(l => l.name).slice(0, 2), ['Claude · all models', 'Claude · Fable'])
    assert.equal(card.props.pos, null, 'closed until hover or keyboard focus')
    const item = chip.props.children.find(c => c && c.key === 'claude')
    assert.match(item.props.className, /qp-mono/, 'main Claude logo is one color')
    const sub = item.props.children.find(c => c && String(c.key).startsWith('sub:'))
    assert.match(sub.props.className, /qp-csub/)
    const texts = node => (node == null || typeof node === 'boolean' ? [] : typeof node !== 'object' ? [String(node)] : Array.isArray(node) ? node.flatMap(texts) : texts(node.props && node.props.children))
    assert.deepEqual(texts(sub), ['8%'], 'no model name text in the status bar, just the number')
  } finally {
    sdk.host.state.focusedSessionId.set('')
    delete globalThis.__qpUseQuery
  }
  // Real edge assertions, including a card bigger than either viewport axis.
  for (const [chip, width, height, vw, vh] of [
    [{ right: 900, top: 780, bottom: 800 }, 280, 160, 1000, 800],
    [{ right: 1000, top: 780, bottom: 800 }, 280, 160, 1000, 800],
    [{ right: 100, top: 780, bottom: 800 }, 400, 160, 280, 800],
    [{ right: 100, top: 100, bottom: 120 }, 400, 589, 280, 240],
    [{ right: 200, top: 20, bottom: 40 }, 180, 100, 280, 240]
  ]) {
    const pos = t.cardPosition(chip, width, height, vw, vh)
    assert.ok(pos.left >= 8)
    assert.ok(pos.left + pos.width <= vw - 8)
    assert.ok(pos.top >= 8)
    assert.ok(pos.top + pos.height <= vh - 8)
  }
  const above = t.cardPosition({ right: 900, top: 780, bottom: 800 }, 280, 160, 1000, 800)
  assert.equal(above.top, 612, 'prefer above with an 8px gap')
  const below = t.cardPosition({ right: 200, top: 20, bottom: 40 }, 180, 100, 280, 240)
  assert.equal(below.top, 48, 'fall back below if above does not fit')
  assert.equal(t.cardPosition({ right: 900, top: 820, bottom: 840 }, 280, 160, 1000, 800), null, 'chip off-screen: no card')
})

test('hover card main line preserves limited health even with 60% left', () => {
  const snaps = t.slimSnapshots([{ provider: 'anthropic', quota_state: 'limited', windows: [{ label: 'Weekly', remaining_percent: 60 }] }])
  const svc = t.buildServices(snaps, null).services[0]
  assert.equal(svc.health, 'bad')
  assert.equal(t.cardLines([svc], Date.now())[0].health, 'bad')
})

test('Strip and Focus accessible names include every sub-limit status and reset', () => {
  const at = '2031-03-04T05:06:07Z'
  const snaps = t.slimSnapshots([{ provider: 'anthropic', windows: [
    { label: 'Weekly', remaining_percent: 60, reset_at: at },
    { label: 'Fable week', remaining_percent: 8, reset_at: at },
    { label: 'Opus week', remaining_percent: 30, reset_at: '2031-03-05T05:06:07Z' }
  ] }])
  const svc = t.buildServices(snaps, null).services[0]
  const row = t.StripRow({ svc, open: false, onToggle: () => {} })
  const hero = t.FocusView({ services: [svc], heroId: svc.id, onPick: () => {} }).props.children[0]
  for (const node of [row, hero]) {
    const label = node.props['aria-label']
    for (const sub of svc.subs) {
      assert.ok(label.includes(`${sub.name}: ${t.displayPercent(sub.left)}% left`))
      assert.ok(label.includes(t.subTag(sub.left)))
      assert.ok(label.includes(t.subWhen(sub, svc)))
    }
  }
})

test('sub-limit line text: tag and reset wording', () => {
  assert.equal(t.subTag(8), 'low')
  assert.equal(t.subTag(30), 'getting low')
  assert.equal(t.subTag(70), 'model limit')
  assert.equal(t.subTag(0.2), 'used up')
  const svc = { resetAt: '2031-03-04T05:06:07Z' }
  assert.equal(t.subWhen({ resetAt: '2031-03-04T05:06:40Z' }, svc), 'resets with the week')
  assert.match(t.subWhen({ resetAt: '2031-03-02T05:06:07Z' }, svc), /^back /)
  assert.equal(t.subWhen({ resetAt: null }, svc), '')
})
