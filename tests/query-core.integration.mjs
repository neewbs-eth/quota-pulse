// Optional real-host integration, with no installed test dependencies:
// QP_QUERY_CORE=/absolute/path/to/query-core/build/modern/index.js node --test tests/query-core.integration.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { loadPlugin } from './load-plugin.mjs'

if (!process.env.QP_QUERY_CORE) throw new Error('Set QP_QUERY_CORE to the installed TanStack query-core ESM entry')
const core = await import(pathToFileURL(process.env.QP_QUERY_CORE).href)
const { plugin, t, sdk } = await loadPlugin()
const OWNER = { connectionId: 'integration', profile: 'test', unresolved: false }
const settle = () => new Promise(resolve => setImmediate(resolve))

test('real QueryObserver: failed focus floor, unchanged skipped state, remount, poll re-arm and dedupe', async () => {
  const realNow = Date.now
  let now = 1_900_000_000_000
  const start = now
  let seq = 0
  const timers = new Map()
  const schedule = (fn, delay, repeat = false) => {
    const id = ++seq
    timers.set(id, { fn, at: now + delay, delay, repeat })
    return id
  }
  core.environmentManager.setIsServer(() => false)
  core.timeoutManager.setTimeoutProvider({
    setTimeout: (fn, delay) => schedule(fn, delay),
    clearTimeout: id => timers.delete(id),
    setInterval: (fn, delay) => schedule(fn, delay, true),
    clearInterval: id => timers.delete(id)
  })
  Date.now = () => now
  const memory = new Map()
  plugin.register({ storage: { get: (k, d) => memory.has(k) ? memory.get(k) : d, set: (k, v) => memory.set(k, v) }, registerMany: () => {} })
  sdk.host.state.connectionId = sdk.atom(OWNER.connectionId)
  sdk.host.state.profile = sdk.atom(OWNER.profile)
  sdk.host.state.focusedSessionId.set('s')
  sdk.host.profileRoutes = async () => [OWNER]
  let calls = 0
  let fail = true
  sdk.host.requestProfile = async (_route, method) => {
    if (method === 'config.show') return { sections: [{ rows: [['Config File', '/Users/tester/.hermes/config.yaml']] }] }
    assert.equal(method, 'shell.exec', 'chip never calls model.options')
    calls++
    return { code: 0, stdout: JSON.stringify(fail ? [{ provider: 'resetwatch', error: 'fast failure' }] : [{ provider: 'anthropic', windows: [{ label: 'Weekly', remaining_percent: 60 }] }]), stderr: '' }
  }
  let options
  globalThis.__qpUseQuery = opts => { options = opts; return {} }
  const render = () => { t.useUsage('chip'); return options }
  const client = new core.QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
  const cached = { snapshots: [], checkedAt: now - 300000, fetchedAt: now - 300000 }
  client.setQueryData(t.queryKeyFor(OWNER), cached, { updatedAt: cached.fetchedAt })
  const observer = new core.QueryObserver(client, render())
  const stop = observer.subscribe(() => {})
  const query = observer.getCurrentQuery()
  const advance = async target => {
    while (true) {
      const next = [...timers].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0]
      if (!next) break
      const [id, timer] = next
      now = timer.at
      timers.delete(id)
      if (timer.repeat) timers.set(id, { ...timer, at: now + timer.delay })
      timer.fn()
      await settle()
    }
    now = target
    await settle()
  }
  try {
    await settle()
    assert.equal(calls, 1)
    assert.equal(query.state.status, 'error')
    const failedState = query.state
    for (let i = 1; i <= 10; i++) {
      now = start + i * 100
      query.onFocus()
      await settle()
    }
    assert.equal(calls, 1)
    assert.equal(query.state, failedState, 'skips do not touch error, data or timestamps')
    const second = new core.QueryObserver(client, render())
    const stopSecond = second.subscribe(() => {})
    await settle()
    assert.equal(calls, 1, 'a new observer within the floor also skips')
    stopSecond()
    assert.ok(t.usageDue({ ...OWNER, profile: 'other' }))
    assert.ok(t.usageDue({ ...OWNER, connectionId: 'other' }))
    now = start + t.REFRESH_FLOOR_MS
    query.onFocus()
    query.onFocus()
    await settle()
    assert.equal(calls, 2, 'one more after the floor, concurrent focus deduped')
    assert.equal(query.state.status, 'error')
    assert.equal(query.state.data, cached)
    assert.equal(query.state.dataUpdatedAt, cached.fetchedAt)
    // Simulate the component's eligibility clock; Query owns the actual poll.
    const heartbeat = schedule(() => observer.setOptions(render()), t.REFRESH_FLOOR_MS, true)
    await advance(start + t.REFRESH_FLOOR_MS + t.CHIP_POLL_MS - 1)
    assert.equal(calls, 2)
    await advance(start + t.REFRESH_FLOOR_MS + t.CHIP_POLL_MS + 1)
    assert.equal(calls, 3, 'failed polling re-arms at five minutes, not every heartbeat')
    timers.delete(heartbeat)
    // A recently checked but explicitly invalidated query still must not focus-refetch.
    now += t.REFRESH_FLOOR_MS
    client.setQueryData(t.queryKeyFor(OWNER), { ...cached, checkedAt: now - t.CHIP_FOCUS_STALE_MS + 1 })
    query.setState({ isInvalidated: true })
    query.onFocus()
    await settle()
    assert.equal(calls, 3)
    // Manual Refresh remains available within an automatic attempt's floor.
    fail = false
    t.$cooldownUntil.set(0)
    assert.ok(t.manualRefresh(observer.getCurrentResult()))
    await settle()
    assert.equal(calls, 4)
    assert.equal(query.state.status, 'success')
  } finally {
    stop()
    client.clear()
    timers.clear()
    Date.now = realNow
    core.environmentManager.setIsServer(() => true)
    delete globalThis.__qpUseQuery
    delete sdk.host.profileRoutes
    delete sdk.host.requestProfile
  }
})
