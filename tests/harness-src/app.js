// Harness app: mock scenarios + controls. Runs after runtime.js and the plugin.
;(() => {
  const { UsagePage, StatusChip, slimSnapshots, setPrefs } = __internals
  const state = QP.sdk.host.state
  const MIN = 60000
  const HOUR = 60 * MIN
  const DAY = 24 * HOUR
  const iso = ms => new Date(Date.now() + ms).toISOString()

  function snapshots({ claudeUsed = 36, codexUsed = 9, session = false, extras = false } = {}) {
    const list = [
      {
        provider: 'anthropic',
        plan: 'Pro',
        windows: [
          ...(session ? [{ label: 'Session', used_percent: 41, reset_at: iso(2 * HOUR + 14 * MIN) }] : []),
          { label: 'Weekly', used_percent: claudeUsed, reset_at: iso(6 * DAY + 3 * HOUR) }
        ],
        details: []
      },
      {
        provider: 'openai-codex',
        plan: 'Plus',
        windows: [{ label: 'Weekly', used_percent: codexUsed, reset_at: iso(7 * DAY + 4 * HOUR + 48 * MIN) }],
        details: ['You have 3 resets banked']
      }
    ]
    if (extras) {
      list.push({ provider: 'cursor', plan: 'Pro', windows: [{ label: 'Monthly', used_percent: 55, reset_at: iso(12 * DAY) }], details: [] })
      list.push({ provider: 'copilot', plan: 'Individual', windows: [{ label: 'Premium requests', used_percent: 83, reset_at: iso(20 * DAY) }], details: [] })
    }
    return slimSnapshots(list)
  }

  const data = (opts, ageMs = 2 * MIN) => ({ snapshots: snapshots(opts), checkedAt: Date.now() - ageMs, fetchedAt: Date.now() - ageMs })
  const err = (kind, message) => Object.assign(new Error(message), { kind })

  const SCENARIOS = [
    // Today's real shape: Claude week 27% left, Fable week 8% left.
    {
      id: 'today',
      label: 'Today (Claude + Fable)',
      make: () => ({
        data: {
          snapshots: slimSnapshots([
            { provider: 'anthropic', plan: 'Max', windows: [
              { label: 'Current week', used_percent: 64, reset_at: iso(4 * DAY + 7 * HOUR + 12 * MIN) },
              { label: 'Fable week', used_percent: 88.5, reset_at: iso(4 * DAY + 7 * HOUR + 12 * MIN) }
            ], details: [] },
            { provider: 'openai-codex', plan: 'Pro', windows: [{ label: 'Weekly', used_percent: 1, reset_at: iso(6 * DAY + 11 * HOUR) }], details: ['You have 2 resets banked'] }
          ]),
          checkedAt: Date.now() - 2 * MIN, fetchedAt: Date.now() - 2 * MIN,
          connected: [{ slug: 'grok', name: 'xAI Grok' }, { slug: 'anthropic', name: 'Claude' }, { slug: 'openai-codex', name: 'Codex' }]
        }
      })
    },
    { id: 'todayf', label: 'Today, Focus', make: () => ({ prefs: { view: 'focus', hero: 'claude' }, data: SCENARIOS[0].make().data }) },
    { id: 'sample', label: 'Sample data (64 / 91)', make: () => ({ data: data() }) },
    { id: 'low', label: 'Getting low + low', make: () => ({ data: data({ claudeUsed: 68, codexUsed: 91, session: true }) }) },
    { id: 'extras', label: 'With other services', make: () => ({ data: data({ extras: true }), prefs: { showExtras: true } }) },
    // 1.3: services connected in Hermes (sample names only). Grok and Nous have no numbers.
    {
      id: 'connected',
      label: 'Connected in Hermes',
      make: () => ({
        data: {
          ...data(),
          connected: [
            { slug: 'grok', name: 'xAI Grok' }, { slug: 'anthropic', name: 'Claude' }, { slug: 'openai-codex', name: 'Codex' },
            { slug: 'nous', name: 'Nous Portal' }, { slug: 'openrouter', name: 'OpenRouter' }
          ]
        }
      })
    },
    { id: 'error', label: 'Refresh failed (old data kept)', make: () => ({ data: data({}, 40 * MIN), error: err('failed', 'probe exit 1: ValueError: boom') }) },
    {
      id: 'stale',
      label: 'Out of date + limited',
      make: () => {
        const d = data({ codexUsed: 100 })
        d.snapshots = d.snapshots.map(snap =>
          snap.provider === 'anthropic'
            ? { ...snap, stale: true, error: 'rate', observed_at: Date.now() - 47 * MIN }
            : { ...snap, quota_state: 'limited' }
        )
        return { data: d }
      }
    },
    { id: 'nosession', label: 'No chat open', make: () => ({ data: data({}, 9 * MIN), session: '' }) },
    { id: 'noprobe', label: 'Reset Watch missing', make: () => ({ error: err('no-probe', 'Reset Watch is required — install it from Plugins') }) },
    { id: 'offline', label: 'Hermes offline', make: () => ({ data: data({}, 22 * MIN), gateway: 'closed' }) },
    { id: 'first', label: 'First run (nothing yet)', make: () => ({}) }
  ]

  let active = SCENARIOS[0]
  function apply(scenario) {
    active = scenario
    const s = scenario.make()
    setPrefs({ showExtras: false, ...(s.prefs || {}) })
    state.gateway.set(s.gateway || 'open')
    state.focusedSessionId.set(s.session === undefined ? 'harness-session' : s.session)
    QP.$query.set({ data: s.data, error: s.error || null, isFetching: false })
    document.querySelectorAll('[data-scenario]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scenario === scenario.id)))
    const slider = document.getElementById('sim')
    slider.disabled = !s.data
    const weekly = s.data && (s.data.snapshots.find(x => x.provider === 'anthropic') || { windows: [] }).windows.find(w => w.label === 'Weekly')
    const left = weekly && weekly.used_percent !== null ? 100 - weekly.used_percent : 0
    slider.value = String(left)
    document.getElementById('simv').textContent = s.data ? `${left}%` : '—'
  }

  // Refresh / Retry: pretend to check for 0.8s, then succeed or fail per scenario.
  QP.setRefetch(() => {
    const before = QP.$query.get()
    QP.$query.set({ ...before, isFetching: true })
    setTimeout(() => {
      const s = active.make()
      if (s.error) QP.$query.set({ data: before.data, error: s.error, isFetching: false })
      else QP.$query.set({ data: before.data ? { ...before.data, checkedAt: Date.now(), fetchedAt: Date.now() } : data(), error: null, isFetching: false })
    }, 800)
  })

  const bar = document.getElementById('scenarios')
  for (const scenario of SCENARIOS) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = scenario.label
    b.dataset.scenario = scenario.id
    b.addEventListener('click', () => apply(scenario))
    bar.appendChild(b)
  }

  document.getElementById('sim').addEventListener('input', event => {
    const left = Number(event.target.value)
    document.getElementById('simv').textContent = `${left}%`
    const q = QP.$query.get()
    if (!q.data) return
    const next = q.data.snapshots.map(snap =>
      snap.provider === 'anthropic'
        ? { ...snap, windows: snap.windows.map(w => (w.label === 'Weekly' ? { ...w, used_percent: 100 - left, remaining_percent: left } : w)) }
        : snap
    )
    QP.$query.set({ ...q, data: { ...q.data, snapshots: next } })
  })

  document.getElementById('theme').addEventListener('click', () => {
    const root = document.documentElement
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light'
  })

  // Page container width, to check the layout the way a narrow app pane shows it.
  for (const b of document.querySelectorAll('[data-width]')) {
    b.addEventListener('click', () => {
      document.querySelector('.h-app').style.maxWidth = `${b.dataset.width}px`
      document.querySelectorAll('[data-width]').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
    })
  }

  const memory = new Map()
  __plugin.register({ storage: { get: (k, d) => (memory.has(k) ? memory.get(k) : d), set: (k, v) => memory.set(k, v) }, registerMany: () => {}, onDispose: () => {} })

  QP.mount(QP.jsx(StatusChip, {}), document.getElementById('chip'))
  QP.mount(QP.jsx(UsagePage, {}), document.getElementById('page'))
  // "#today+card" opens the chip's hover card, for screenshots.
  const [hashId, hashFlag] = location.hash.slice(1).split('+')
  apply(SCENARIOS.find(s => s.id === hashId) || SCENARIOS[0])
  // Headless Chrome resizes the viewport before capturing, which closes the
  // card, so it is reopened after every resize.
  if (hashFlag === 'card') {
    const openCard = () => {
      const chip = document.querySelector('#chip .qp-chip')
      if (!chip) return
      window.scrollTo(0, document.documentElement.scrollHeight)
      setTimeout(() => chip.dispatchEvent(new MouseEvent('mouseenter')), 120)
    }
    setTimeout(openCard, 300)
    window.addEventListener('resize', () => setTimeout(openCard, 50))
  }
})()
