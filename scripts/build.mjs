// Quota Pulse build: src/plugin.src.js + design/logos-sanitized.json -> dist/quota-pulse/plugin.js
// Stdlib only. Run: node scripts/build.mjs
//
// The logos are parsed here, at build time, into plain data (tag / attributes /
// children) through a strict allowlist. The plugin renders that data with
// jsx() calls, so no SVG or HTML string is ever injected at runtime.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(root, 'src', 'plugin.src.js')
const LOGOS = join(root, 'design', 'logos-sanitized.json')
const OUT = join(root, 'dist', 'quota-pulse', 'plugin.js')

const TAGS = new Set(['svg', 'path', 'defs', 'linearGradient', 'stop'])
// source attribute -> React prop name (null = drop)
const ATTRS = {
  xmlns: null,
  'aria-hidden': null,
  viewBox: 'viewBox',
  d: 'd',
  fill: 'fill',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  id: 'id',
  gradientUnits: 'gradientUnits',
  x1: 'x1',
  x2: 'x2',
  y1: 'y1',
  y2: 'y2',
  offset: 'offset',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity'
}
const VALUE_RULES = {
  viewBox: /^[\d.\s-]+$/,
  d: /^[MmZzLlHhVvCcSsQqTtAa\d.,\s+-]+$/,
  fill: /^(#[0-9a-fA-F]{3,8}|currentColor|none|url\(#[\w-]+\))$/,
  fillRule: /^(evenodd|nonzero)$/,
  clipRule: /^(evenodd|nonzero)$/,
  id: /^[\w-]+$/,
  gradientUnits: /^(userSpaceOnUse|objectBoundingBox)$/,
  x1: /^-?[\d.]+%?$/,
  x2: /^-?[\d.]+%?$/,
  y1: /^-?[\d.]+%?$/,
  y2: /^-?[\d.]+%?$/,
  offset: /^-?[\d.]+%?$/,
  stopColor: /^#[0-9a-fA-F]{3,8}$/,
  stopOpacity: /^[\d.]+$/
}

export function parseSvg(name, text) {
  const tokens = String(text).match(/<[^>]+>|[^<]+/g) || []
  const stack = [{ tag: '#root', attrs: {}, children: [] }]
  for (const token of tokens) {
    if (!token.startsWith('<')) {
      if (token.trim()) throw new Error(`${name}: unexpected text content`)
      continue
    }
    const close = /^<\/\s*([A-Za-z]+)\s*>$/.exec(token)
    if (close) {
      const top = stack.pop()
      if (!top || top.tag !== close[1]) throw new Error(`${name}: mismatched </${close[1]}>`)
      continue
    }
    const open = /^<([A-Za-z]+)((?:\s+[A-Za-z:_-][\w:.-]*="[^"<>]*")*)\s*(\/?)>$/.exec(token)
    if (!open) throw new Error(`${name}: unparseable tag ${token.slice(0, 40)}`)
    const [, tag, rawAttrs, selfClose] = open
    if (!TAGS.has(tag)) throw new Error(`${name}: tag <${tag}> is not allowed`)
    const attrs = {}
    for (const m of rawAttrs.matchAll(/([A-Za-z:_-][\w:.-]*)="([^"]*)"/g)) {
      const [, key, value] = m
      if (!(key in ATTRS)) throw new Error(`${name}: attribute ${key} is not allowed`)
      const prop = ATTRS[key]
      if (!prop) continue
      if (!VALUE_RULES[prop].test(value)) throw new Error(`${name}: bad value for ${key}`)
      attrs[prop] = value
    }
    const node = { tag, attrs, children: [] }
    stack[stack.length - 1].children.push(node)
    if (!selfClose) stack.push(node)
  }
  if (stack.length !== 1) throw new Error(`${name}: unclosed tag`)
  const [svg, ...rest] = stack[0].children
  if (!svg || svg.tag !== 'svg' || rest.length) throw new Error(`${name}: expected a single <svg> root`)
  const compact = node => [node.tag, node.attrs, node.children.map(compact)]
  return compact(svg)
}

export function build({ write = true } = {}) {
  const source = readFileSync(SRC, 'utf8')
  const raw = JSON.parse(readFileSync(LOGOS, 'utf8'))
  const logos = {}
  for (const name of Object.keys(raw).sort()) {
    if (!/^[a-z]+$/.test(name)) throw new Error(`bad logo name ${name}`)
    logos[name] = parseSvg(name, raw[name])
  }
  const marker = '__QP_LOGOS__'
  if (source.split(marker).length !== 2) throw new Error(`src must contain ${marker} exactly once`)
  const out = source.replace(marker, () => JSON.stringify(logos))

  const allowed = new Set(['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
  const specifiers = [...out.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)].map(m => m[1])
  for (const s of specifiers) if (!allowed.has(s)) throw new Error(`forbidden import: ${s}`)
  if (/\bimport\s*\(/.test(out)) throw new Error('dynamic import is not allowed')
  for (const banned of [/\beval\s*\(/, /new\s+Function\b/, /innerHTML/, /dangerouslySetInnerHTML/, /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/]) {
    if (banned.test(out)) throw new Error(`banned construct in output: ${banned}`)
  }
  if (write) {
    mkdirSync(dirname(OUT), { recursive: true })
    writeFileSync(OUT, out)
    // Installable copy: Hermes loads desktop/plugin.js from the package root.
    mkdirSync(join(root, 'desktop'), { recursive: true })
    writeFileSync(join(root, 'desktop', 'plugin.js'), out)
  }
  return { out, specifiers, logos: Object.keys(logos), sha256: createHash('sha256').update(out).digest('hex') }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = build()
  console.log(`built ${OUT}`)
  console.log(`  bytes   ${Buffer.byteLength(result.out)}`)
  console.log(`  sha256  ${result.sha256}`)
  console.log(`  imports ${result.specifiers.join(', ')}`)
  console.log(`  logos   ${result.logos.join(', ')}`)
}
