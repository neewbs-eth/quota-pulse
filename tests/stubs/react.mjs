// Inert stand-in for react, for unit tests only (no component is rendered).
export const useState = initial => [typeof initial === 'function' ? initial() : initial, () => {}]
export const useEffect = () => {}
export const useMemo = fn => fn()
export const useRef = current => ({ current })
