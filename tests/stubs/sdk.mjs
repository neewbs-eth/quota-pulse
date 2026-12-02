// Minimal stand-in for @hermes/plugin-sdk, for unit tests only.
export function atom(initial) {
  let value = initial
  const subs = new Set()
  return {
    get: () => value,
    set: next => {
      value = next
      subs.forEach(fn => fn(next))
    },
    subscribe: fn => {
      subs.add(fn)
      fn(value)
      return () => subs.delete(fn)
    },
    listen: fn => {
      subs.add(fn)
      return () => subs.delete(fn)
    }
  }
}

export const host = {
  request: (method, params) => globalThis.__qpRequest(method, params),
  navigate: path => {
    globalThis.__qpNavigated = path
  },
  state: {
    gateway: atom('open'),
    focusedSessionId: atom(''),
    activeSessionId: atom('')
  }
}

export const useValue = store => store.get()
// Tests swap these in through globals; by default the query is inert.
export const useQuery = opts =>
  globalThis.__qpUseQuery ? globalThis.__qpUseQuery(opts) : { data: undefined, error: null, isFetching: false, refetch: () => {} }
export const gatewayActivationEpoch = () => globalThis.__qpEpoch || 0
export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'sidebar.nav'
export const PALETTE_AREA = 'palette'
export const STATUSBAR_AREAS = { left: 'statusBar.left', right: 'statusBar.right' }
