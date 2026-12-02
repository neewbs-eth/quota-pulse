// Loads dist/quota-pulse/plugin.js under Node by pointing its three bare
// imports at the local stubs. The rewritten copy lives in tests/.build/
// (inside this project; never anywhere else).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const ROOT = join(here, '..')
export const DIST = join(ROOT, 'dist', 'quota-pulse', 'plugin.js')

const STUBS = {
  '@hermes/plugin-sdk': 'sdk.mjs',
  react: 'react.mjs',
  'react/jsx-runtime': 'jsx-runtime.mjs'
}

export function distSource() {
  return readFileSync(DIST, 'utf8')
}

export async function loadPlugin() {
  const source = distSource().replace(/^(import\s[^'"]*)['"]([^'"]+)['"]/gm, (line, head, spec) => {
    if (!(spec in STUBS)) throw new Error(`dist imports a forbidden module: ${spec}`)
    return `${head}'${pathToFileURL(join(here, 'stubs', STUBS[spec])).href}'`
  })
  const outDir = join(here, '.build')
  mkdirSync(outDir, { recursive: true })
  const out = join(outDir, 'plugin.under-test.mjs')
  writeFileSync(out, source)
  const mod = await import(pathToFileURL(out).href)
  const sdk = await import(pathToFileURL(join(here, 'stubs', 'sdk.mjs')).href)
  return { plugin: mod.default, t: mod.__internals, sdk }
}
