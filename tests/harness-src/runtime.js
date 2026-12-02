// Tiny stand-in for react + react/jsx-runtime + @hermes/plugin-sdk, used ONLY by
// the offline visual harness. It is not React: it re-renders the whole tree on
// any state change and patches the DOM by position. Good enough to look at the
// plugin's components with mock data, with nothing downloaded.
const QP = (() => {
  const SVG_NS = 'http://www.w3.org/2000/svg'
  const instances = new Map()
  const roots = []
  let current = null
  let hookIndex = 0
  let visited = new Set()
  let pendingEffects = []
  let scheduled = false

  const jsx = (type, props, key) => ({ type, props: props || {}, key: key === undefined ? null : key })
  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

  function schedule() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(flush)
  }

  function useState(initial) {
    const inst = current
    const i = hookIndex++
    if (!inst.hooks[i]) {
      const cell = { value: typeof initial === 'function' ? initial() : initial }
      cell.set = next => {
        const value = typeof next === 'function' ? next(cell.value) : next
        if (Object.is(value, cell.value)) return
        cell.value = value
        schedule()
      }
      inst.hooks[i] = cell
    }
    return [inst.hooks[i].value, inst.hooks[i].set]
  }

  function useRef(initial) {
    const inst = current
    const i = hookIndex++
    if (!inst.hooks[i]) inst.hooks[i] = { current: initial }
    return inst.hooks[i]
  }

  function useMemo(fn, deps) {
    const inst = current
    const i = hookIndex++
    const cell = inst.hooks[i]
    if (cell && same(cell.deps, deps)) return cell.value
    const value = fn()
    inst.hooks[i] = { value, deps }
    return value
  }

  function useEffect(fn, deps) {
    const inst = current
    const i = hookIndex++
    const cell = inst.hooks[i] || (inst.hooks[i] = { effect: true, deps: undefined, cleanup: null, ran: false })
    if (cell.ran && deps && same(cell.deps, deps)) return
    cell.deps = deps
    pendingEffects.push(() => {
      if (cell.cleanup) cell.cleanup()
      const out = fn()
      cell.cleanup = typeof out === 'function' ? out : null
      cell.ran = true
    })
  }

  function resolve(node, path, out) {
    if (node === null || node === undefined || node === false || node === true) return
    if (Array.isArray(node)) {
      node.forEach((child, i) => resolve(child, `${path}/${child && child.key != null ? `k${child.key}` : i}`, out))
      return
    }
    if (typeof node === 'string' || typeof node === 'number') {
      out.push({ text: String(node) })
      return
    }
    if (typeof node.type === 'function') {
      const id = `${path}<${node.type.name}>`
      let inst = instances.get(id)
      if (!inst) {
        inst = { hooks: [] }
        instances.set(id, inst)
      }
      visited.add(id)
      const prevInst = current
      const prevIndex = hookIndex
      current = inst
      hookIndex = 0
      let result
      try {
        result = node.type(node.props)
      } finally {
        current = prevInst
        hookIndex = prevIndex
      }
      resolve(result, id, out)
      return
    }
    const kids = []
    const children = node.props.children
    resolve(Array.isArray(children) ? children : [children], `${path}/${node.type}`, kids)
    out.push({ tag: node.type, props: node.props, kids, key: node.key })
  }

  const ATTR = { className: 'class', tabIndex: 'tabindex', fillRule: 'fill-rule', clipRule: 'clip-rule', stopColor: 'stop-color', stopOpacity: 'stop-opacity' }
  const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex'])

  function setStyle(el, next, prev) {
    for (const key of Object.keys(prev)) {
      if (key in next) continue
      if (key.startsWith('--')) el.style.removeProperty(key)
      else el.style[key] = ''
    }
    for (const [key, raw] of Object.entries(next)) {
      if (prev[key] === raw) continue
      const value = typeof raw === 'number' && !UNITLESS.has(key) ? `${raw}px` : String(raw)
      if (key.startsWith('--')) el.style.setProperty(key, value)
      else el.style[key] = value
    }
  }

  function setProps(el, props) {
    const prev = el.__p
    for (const key of Object.keys(prev)) {
      if (key in props || key === 'children' || key === 'ref') continue
      if (key === 'style') setStyle(el, {}, prev.style || {})
      else if (/^on[A-Z]/.test(key)) delete el.__h[key.slice(2).toLowerCase()]
      else el.removeAttribute(ATTR[key] || key)
    }
    for (const [key, value] of Object.entries(props)) {
      if (key === 'children') continue
      if (key === 'ref') {
        if (value) value.current = el
        continue
      }
      if (key === 'style') {
        setStyle(el, value || {}, prev.style || {})
        continue
      }
      if (/^on[A-Z]/.test(key)) {
        const type = key.slice(2).toLowerCase()
        if (!(type in el.__h)) el.addEventListener(type, event => el.__h[type] && el.__h[type](event))
        el.__h[type] = value
        continue
      }
      const name = ATTR[key] || key
      const aria = name.startsWith('aria-')
      if (key === 'checked') el.checked = Boolean(value)
      if (value === null || value === undefined || (value === false && !aria)) {
        el.removeAttribute(name)
        continue
      }
      const text = value === true ? (aria ? 'true' : '') : String(value)
      if (el.getAttribute(name) !== text) el.setAttribute(name, text)
    }
    el.__p = props
  }

  function patchChildren(parent, list, ns) {
    const existing = Array.from(parent.childNodes)
    list.forEach((v, i) => {
      let dom = existing[i]
      if (v.text !== undefined) {
        if (dom && dom.nodeType === 3) {
          if (dom.nodeValue !== v.text) dom.nodeValue = v.text
        } else {
          const text = document.createTextNode(v.text)
          if (dom) parent.replaceChild(text, dom)
          else parent.appendChild(text)
        }
        return
      }
      const childNs = v.tag === 'svg' ? SVG_NS : ns
      if (!dom || dom.nodeType !== 1 || dom.__tag !== v.tag || dom.__key !== v.key) {
        const el = childNs ? document.createElementNS(childNs, v.tag) : document.createElement(v.tag)
        el.__tag = v.tag
        el.__key = v.key
        el.__p = {}
        el.__h = {}
        if (dom) parent.replaceChild(el, dom)
        else parent.appendChild(el)
        dom = el
      }
      setProps(dom, v.props)
      patchChildren(dom, v.kids, childNs)
    })
    for (let i = existing.length - 1; i >= list.length; i--) parent.removeChild(existing[i])
  }

  function flush() {
    scheduled = false
    visited = new Set()
    pendingEffects = []
    roots.forEach((root, i) => {
      const out = []
      resolve(root.vnode, `r${i}`, out)
      patchChildren(root.el, out, null)
    })
    for (const [id, inst] of instances) {
      if (visited.has(id)) continue
      inst.hooks.forEach(cell => cell && cell.effect && cell.cleanup && cell.cleanup())
      instances.delete(id)
    }
    const run = pendingEffects
    pendingEffects = []
    run.forEach(fn => fn())
  }

  function mount(vnode, el) {
    roots.push({ vnode, el })
    schedule()
  }

  // ── @hermes/plugin-sdk stand-in ──
  function atom(initial) {
    let value = initial
    const subs = new Set()
    return {
      get: () => value,
      set: next => {
        value = next
        subs.forEach(fn => fn(next))
      },
      listen: fn => {
        subs.add(fn)
        return () => subs.delete(fn)
      }
    }
  }

  function useValue(store) {
    const [, force] = useState(0)
    useEffect(() => store.listen(() => force(n => n + 1)), [store])
    return store.get()
  }

  // The harness drives this atom; the plugin reads it through useQuery.
  const $query = atom({ data: undefined, error: null, isFetching: false })
  let onRefetch = () => {}
  function useQuery() {
    const state = useValue($query)
    return { ...state, refetch: () => onRefetch() }
  }

  const log = []
  const sdk = {
    atom,
    useValue,
    useQuery,
    host: {
      request: () => Promise.reject(new Error('the harness has no gateway')),
      navigate: path => {
        log.push(`navigate ${path}`)
        const node = document.getElementById('log')
        if (node) node.textContent = `host.navigate("${path}") called`
      },
      state: { gateway: atom('open'), focusedSessionId: atom('harness-session'), activeSessionId: atom(''), connectionId: atom('harness'), profile: atom('default') }
    },
    ROUTES_AREA: 'routes',
    SIDEBAR_NAV_AREA: 'sidebar.nav',
    PALETTE_AREA: 'palette',
    STATUSBAR_AREAS: { left: 'statusBar.left', right: 'statusBar.right' }
    // Button, SegmentedControl, Switch, Tip and Popover are left out on purpose:
    // the plugin falls back to its own plain controls, which is what you see here.
  }

  return {
    sdk,
    react: { useState, useEffect, useMemo, useRef, jsx, jsxs: jsx },
    mount,
    jsx,
    $query,
    setRefetch: fn => {
      onRefetch = fn
    },
    log
  }
})()
