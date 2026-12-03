/*
 * Quota Pulse — a usage page for Hermes Desktop.
 *
 * MIT License
 *
 * Copyright (c) 2026 Quota Pulse authors
 * Copyright (c) 2026 Adolanium (Reset Watch: the data layer here, meaning the
 *   session-scoped shell.exec, probe discovery, quoting and snapshot paging,
 *   is ported from Reset Watch 0.2.31, commit 93dff24)
 * Copyright (c) 2023 LobeHub (LobeHub Icons, @lobehub/icons-static-svg
 *   1.107.0: the service logo shapes embedded below)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 *
 * Service names and logos (Claude, OpenAI, ChatGPT, Codex, Grok, Gemini,
 * Cursor, OpenRouter, GitHub Copilot) are trademarks of their owners, used
 * only to identify each service. No affiliation or endorsement.
 *
 * GENERATED FILE when read from dist/ or desktop/: edit src/plugin.src.js and
 * run `node scripts/build.mjs`.
 *
 * What this file does and does not do:
 *  - It runs ONE kind of command through the gateway: the installed Reset Watch
 *    probe, `"<python>" "<probe.py>" <fixed flags>`. Nothing else.
 *  - This file makes no network calls and reads no credentials. The probe it
 *    runs does both: it reads saved vendor logins and asks those vendors for
 *    usage. See SECURITY.md.
 *  - It never builds HTML from data. Logos are fixed constants rendered as
 *    React elements.
 */
import * as sdk from '@hermes/plugin-sdk'
import { useEffect, useMemo, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const PLUGIN_ID = 'quota-pulse'
const PLUGIN_NAME = 'Quota Pulse'
const VERSION = '1.4.1'
const ROUTE = '/quota-pulse'

const MINUTE = 60 * 1000
const PAGE_POLL_MS = 5 * MINUTE
// The status bar chip checks every five minutes while it is shown, and again
// when the window comes back into focus if its numbers are over two minutes old.
const CHIP_POLL_MS = 5 * MINUTE
const CHIP_FOCUS_STALE_MS = 2 * MINUTE
const REFRESH_FLOOR_MS = 60 * 1000
const STALE_AFTER_MS = 15 * MINUTE
const QUERY_KEY = [PLUGIN_ID, 'usage']

const host = sdk.host || {}
const {
  useValue,
  atom,
  useQuery,
  ROUTES_AREA,
  SIDEBAR_NAV_AREA,
  PALETTE_AREA,
  STATUSBAR_AREAS,
  Button,
  SegmentedControl,
  Switch,
  Tip,
  Popover,
  PopoverContent,
  PopoverTrigger
} = sdk

// ───────────────────────────── provider registry ─────────────────────────────
// One entry per main service, in the default order. To add Gemini data
// later: give it `probe: ['<probe provider key>']` and delete `soon: true`.
const PROVIDERS = [
  { id: 'claude', name: 'Claude', logo: 'claude', probe: ['anthropic'] },
  { id: 'codex', name: 'ChatGPT · Codex', logo: 'openai', probe: ['openai-codex'] },
  {
    id: 'grok',
    name: 'Grok',
    logo: 'grok',
    probe: ['grok'],
    linkHelp: [
      'Usage is read from the Grok CLI login, which was not found on this machine.',
      '1. Install the Grok CLI from xAI.',
      '2. Run its sign-in once in a terminal, so ~/.grok/auth.json exists.',
      '3. Come back here and press Refresh.'
    ]
  },
  { id: 'gemini', name: 'Gemini', logo: 'gemini', probe: [], hermes: ['gemini'], soon: true }
]
const MAIN_IDS = PROVIDERS.map(p => p.id)

// Friendly names for "other services" the probe may return.
const EXTRA_LABELS = {
  cursor: 'Cursor',
  copilot: 'GitHub Copilot',
  openrouter: 'OpenRouter',
  nous: 'Nous Portal',
  kimi: 'Kimi',
  deepseek: 'DeepSeek',
  ollama: 'Ollama',
  glm: 'GLM',
  'opencode-go': 'OpenCode Go'
}

const EXTRA_LOGOS = { cursor: 'cursor', openrouter: 'openrouter', copilot: 'copilot' }

// ── services connected in Hermes ──
// Why a service connected in Hermes has no usage numbers. A missing reading
// proves nothing about why (Reset Watch skips services silently), so there is
// one neutral reason; never raw error text, never a guess about the engine.
const CONNECTED_REASONS = {
  unavailable: { short: 'usage unavailable', text: () => 'Reset Watch returned no usage numbers for this service.' }
}
// Extra guidance that is true whatever the cause.
const CONNECTED_HINTS = {
  grok: "Reset Watch uses the Grok CLI login to check limits. If you haven't signed in, run grok login."
}

function connectedReason() {
  return 'unavailable'
}

// Fixed logo data, produced at build time from design/logos-sanitized.json
// (LobeHub icons, MIT). Shape: [tag, props, children].
const LOGOS = {"claude":["svg",{"viewBox":"0 0 24 24"},[["path",{"d":"M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z","fill":"#D97757","fillRule":"nonzero"},[]]]],"codex":["svg",{"viewBox":"0 0 24 24"},[["path",{"d":"M19.503 0H4.496A4.496 4.496 0 000 4.496v15.007A4.496 4.496 0 004.496 24h15.007A4.496 4.496 0 0024 19.503V4.496A4.496 4.496 0 0019.503 0z","fill":"#fff"},[]],["path",{"d":"M9.064 3.344a4.578 4.578 0 012.285-.312c1 .115 1.891.54 2.673 1.275.01.01.024.017.037.021a.09.09 0 00.043 0 4.55 4.55 0 013.046.275l.047.022.116.057a4.581 4.581 0 012.188 2.399c.209.51.313 1.041.315 1.595a4.24 4.24 0 01-.134 1.223.123.123 0 00.03.115c.594.607.988 1.33 1.183 2.17.289 1.425-.007 2.71-.887 3.854l-.136.166a4.548 4.548 0 01-2.201 1.388.123.123 0 00-.081.076c-.191.551-.383 1.023-.74 1.494-.9 1.187-2.222 1.846-3.711 1.838-1.187-.006-2.239-.44-3.157-1.302a.107.107 0 00-.105-.024c-.388.125-.78.143-1.204.138a4.441 4.441 0 01-1.945-.466 4.544 4.544 0 01-1.61-1.335c-.152-.202-.303-.392-.414-.617a5.81 5.81 0 01-.37-.961 4.582 4.582 0 01-.014-2.298.124.124 0 00.006-.056.085.085 0 00-.027-.048 4.467 4.467 0 01-1.034-1.651 3.896 3.896 0 01-.251-1.192 5.189 5.189 0 01.141-1.6c.337-1.112.982-1.985 1.933-2.618.212-.141.413-.251.601-.33.215-.089.43-.164.646-.227a.098.098 0 00.065-.066 4.51 4.51 0 01.829-1.615 4.535 4.535 0 011.837-1.388zm3.482 10.565a.637.637 0 000 1.272h3.636a.637.637 0 100-1.272h-3.636zM8.462 9.23a.637.637 0 00-1.106.631l1.272 2.224-1.266 2.136a.636.636 0 101.095.649l1.454-2.455a.636.636 0 00.005-.64L8.462 9.23z","fill":"url(#cxlobe-icons-codex-_R_0_)"},[]],["defs",{},[["linearGradient",{"gradientUnits":"userSpaceOnUse","id":"cxlobe-icons-codex-_R_0_","x1":"12","x2":"12","y1":"3","y2":"21"},[["stop",{"stopColor":"#B1A7FF"},[]],["stop",{"offset":".5","stopColor":"#7A9DFF"},[]],["stop",{"offset":"1","stopColor":"#3941FF"},[]]]]]]]],"copilot":["svg",{"fill":"currentColor","fillRule":"evenodd","viewBox":"0 0 24 24"},[["path",{"d":"M19.245 5.364c1.322 1.36 1.877 3.216 2.11 5.817.622 0 1.2.135 1.592.654l.73.964c.21.278.323.61.323.955v2.62c0 .339-.173.669-.453.868C20.239 19.602 16.157 21.5 12 21.5c-4.6 0-9.205-2.583-11.547-4.258-.28-.2-.452-.53-.453-.868v-2.62c0-.345.113-.679.321-.956l.73-.963c.392-.517.974-.654 1.593-.654l.029-.297c.25-2.446.81-4.213 2.082-5.52 2.461-2.54 5.71-2.851 7.146-2.864h.198c1.436.013 4.685.323 7.146 2.864zm-7.244 4.328c-.284 0-.613.016-.962.05-.123.447-.305.85-.57 1.108-1.05 1.023-2.316 1.18-2.994 1.18-.638 0-1.306-.13-1.851-.464-.516.165-1.012.403-1.044.996a65.882 65.882 0 00-.063 2.884l-.002.48c-.002.563-.005 1.126-.013 1.69.002.326.204.63.51.765 2.482 1.102 4.83 1.657 6.99 1.657 2.156 0 4.504-.555 6.985-1.657a.854.854 0 00.51-.766c.03-1.682.006-3.372-.076-5.053-.031-.596-.528-.83-1.046-.996-.546.333-1.212.464-1.85.464-.677 0-1.942-.157-2.993-1.18-.266-.258-.447-.661-.57-1.108-.32-.032-.64-.049-.96-.05zm-2.525 4.013c.539 0 .976.426.976.95v1.753c0 .525-.437.95-.976.95a.964.964 0 01-.976-.95v-1.752c0-.525.437-.951.976-.951zm5 0c.539 0 .976.426.976.95v1.753c0 .525-.437.95-.976.95a.964.964 0 01-.976-.95v-1.752c0-.525.437-.951.976-.951zM7.635 5.087c-1.05.102-1.935.438-2.385.906-.975 1.037-.765 3.668-.21 4.224.405.394 1.17.657 1.995.657h.09c.649-.013 1.785-.176 2.73-1.11.435-.41.705-1.433.675-2.47-.03-.834-.27-1.52-.63-1.813-.39-.336-1.275-.482-2.265-.394zm6.465.394c-.36.292-.6.98-.63 1.813-.03 1.037.24 2.06.675 2.47.968.957 2.136 1.104 2.776 1.11h.044c.825 0 1.59-.263 1.995-.657.555-.556.765-3.187-.21-4.224-.45-.468-1.335-.804-2.385-.906-.99-.088-1.875.058-2.265.394zM12 7.615c-.24 0-.525.015-.84.044.03.16.045.336.06.526l-.001.159a2.94 2.94 0 01-.014.25c.225-.022.425-.027.612-.028h.366c.187 0 .387.006.612.028-.015-.146-.015-.277-.015-.409.015-.19.03-.365.06-.526a9.29 9.29 0 00-.84-.044z"},[]]]],"cursor":["svg",{"fill":"currentColor","fillRule":"evenodd","viewBox":"0 0 24 24"},[["path",{"d":"M22.106 5.68L12.5.135a.998.998 0 00-.998 0L1.893 5.68a.84.84 0 00-.419.726v11.186c0 .3.16.577.42.727l9.607 5.547a.999.999 0 00.998 0l9.608-5.547a.84.84 0 00.42-.727V6.407a.84.84 0 00-.42-.726zm-.603 1.176L12.228 22.92c-.063.108-.228.064-.228-.061V12.34a.59.59 0 00-.295-.51l-9.11-5.26c-.107-.062-.063-.228.062-.228h18.55c.264 0 .428.286.296.514z"},[]]]],"gemini":["svg",{"viewBox":"0 0 24 24"},[["path",{"d":"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z","fill":"#3186FF"},[]],["path",{"d":"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z","fill":"url(#gmlobe-icons-gemini-0-_R_0_)"},[]],["path",{"d":"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z","fill":"url(#gmlobe-icons-gemini-1-_R_0_)"},[]],["path",{"d":"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z","fill":"url(#gmlobe-icons-gemini-2-_R_0_)"},[]],["defs",{},[["linearGradient",{"gradientUnits":"userSpaceOnUse","id":"gmlobe-icons-gemini-0-_R_0_","x1":"7","x2":"11","y1":"15.5","y2":"12"},[["stop",{"stopColor":"#08B962"},[]],["stop",{"offset":"1","stopColor":"#08B962","stopOpacity":"0"},[]]]],["linearGradient",{"gradientUnits":"userSpaceOnUse","id":"gmlobe-icons-gemini-1-_R_0_","x1":"8","x2":"11.5","y1":"5.5","y2":"11"},[["stop",{"stopColor":"#F94543"},[]],["stop",{"offset":"1","stopColor":"#F94543","stopOpacity":"0"},[]]]],["linearGradient",{"gradientUnits":"userSpaceOnUse","id":"gmlobe-icons-gemini-2-_R_0_","x1":"3.5","x2":"17.5","y1":"13.5","y2":"12"},[["stop",{"stopColor":"#FABC12"},[]],["stop",{"offset":".46","stopColor":"#FABC12","stopOpacity":"0"},[]]]]]]]],"grok":["svg",{"fill":"currentColor","fillRule":"evenodd","viewBox":"0 0 24 24"},[["path",{"d":"M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815"},[]]]],"openai":["svg",{"fill":"currentColor","fillRule":"evenodd","viewBox":"0 0 24 24"},[["path",{"d":"M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"},[]]]],"openrouter":["svg",{"fill":"currentColor","fillRule":"evenodd","viewBox":"0 0 24 24"},[["path",{"d":"M18.654 3.87a5.087 5.087 0 110 10.174L23.7 19.09c.64.641.187 1.737-.72 1.737H8.48a8.479 8.479 0 010-16.958h10.175zM8.479 7.26a5.087 5.087 0 100 10.176 5.087 5.087 0 000-10.175z"},[]]]]}

// ───────────────────────────── pure helpers ─────────────────────────────

// Keeps the exact value (39.9 stays 39.9). Rounding happens only when a
// number is drawn, in displayPercent().
function clampPercent(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.max(0, Math.min(100, n))
}

function remainingFromUsed(used) {
  const usedPct = clampPercent(used)
  if (usedPct === null) return null
  return Math.max(0, 100 - usedPct)
}

// Health thresholds: green >= 40% left, yellow < 40%, red < 20%.
// Short window names keep the tag on one line: "Current week" -> "weekly".
function shortWindow(label) {
  const w = String(label || '').toLowerCase().replace(/\s+/g, ' ').trim()
  // A model-scoped weekly limit ("Fable week") keeps its model name.
  if (isScopedWindow(w)) return w
  if (/week/.test(w)) return 'weekly'
  if (/session|5 ?h/.test(w)) return 'session'
  if (/month/.test(w)) return 'monthly'
  if (/day|daily/.test(w)) return 'daily'
  return w.replace(/^current /, '').slice(0, 14)
}

function health(left) {
  if (left === null || left === undefined || !Number.isFinite(Number(left))) return 'none'
  const n = Number(left)
  if (n < 20) return 'bad'
  if (n < 40) return 'mid'
  return 'good'
}

function healthLabel(left) {
  const h = health(left)
  return h === 'bad' ? 'low' : h === 'mid' ? 'getting low' : ''
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

function fmtCountdown(ms) {
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return 'resetting'
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${d}d ${pad2(h)}:${pad2(m)}:${pad2(s % 60)}`
}

function fmtWhen(iso) {
  const at = Date.parse(iso || '')
  if (!Number.isFinite(at)) return ''
  return new Date(at).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

function fmtAgo(ms) {
  if (!Number.isFinite(ms)) return ''
  if (ms < 60 * 1000) return 'just now'
  const m = Math.floor(ms / MINUTE)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function freshness(checkedAt, now) {
  if (!Number.isFinite(checkedAt) || checkedAt <= 0) return { text: 'not checked yet', stale: false, known: false }
  const age = Math.max(0, now - checkedAt)
  return { text: `updated ${fmtAgo(age)}`, stale: age > STALE_AFTER_MS, known: true }
}

function cleanText(value, max = 300) {
  if (value === null || value === undefined) return ''
  // eslint-disable-next-line no-control-regex
  return String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)
}

function errorMessage(error, fallback) {
  if (typeof error === 'string' && error && error !== '[object Object]') return error
  if (error && typeof error.message === 'string' && error.message && error.message !== '[object Object]') {
    return error.message
  }
  return fallback
}

function providerKey(name) {
  const key = String(name || '').trim().toLowerCase()
  // Hermes routes Claude through slugs like "claude-subscription-…".
  if (key === 'claude' || /^claude[-_]/.test(key)) return 'anthropic'
  if (key === 'codex') return 'openai-codex'
  if (/^nous\b/.test(key)) return 'nous'
  if (key === 'kimi-coding' || /^kimi[-_]/.test(key)) return 'kimi'
  if (key === 'xai-oauth' || key === 'xai' || key === 'xai-grok-oauth' || key === 'grok-oauth') return 'grok'
  if (key === 'github-copilot' || key === 'copilot-acp') return 'copilot'
  if (key === 'zai') return 'glm'
  if (key === 'ollama-cloud') return 'ollama'
  if (/^minimax[-_]/.test(key)) return 'minimax'
  if (key === 'google-gemini' || key === 'google-ai-studio' || key === 'gemini-oauth') return 'gemini'
  return key
}

// One `model.options` provider row -> a Quota Pulse service key, or '' when
// the row is not a connected subscription (signed out, a custom endpoint, a
// local model, the MoA routing mode).
function connectedKey(row) {
  if (!row || typeof row !== 'object' || row.authenticated === false) return ''
  if (row.is_user_defined === true || row.source === 'local-runtime') return ''
  const slug = String(row.slug || '').trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(slug) || slug === 'moa' || slug === 'local' || /^custom\b/.test(slug)) return ''
  const key = providerKey(slug)
  return key === 'resetwatch' ? '' : key
}

// The connected list kept in memory and storage: service keys and short
// display names only. Nothing else from the row (models, URLs, env names,
// usage) is kept.
function normalizeConnected(list) {
  if (!Array.isArray(list)) return null
  const out = []
  const seen = new Set()
  for (const item of list.slice(0, 64)) {
    const slug = item && typeof item.slug === 'string' ? item.slug : ''
    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(slug) || seen.has(slug)) continue
    seen.add(slug)
    out.push({ slug, name: plainText(item.name, 32) })
  }
  return out
}

function parseConnected(payload) {
  const rows = payload && Array.isArray(payload.providers) ? payload.providers : null
  if (!rows) return null
  return normalizeConnected(rows.map(row => ({ slug: connectedKey(row), name: row && row.name })))
}

function observedMillis(value) {
  const at = Number(value)
  if (!Number.isFinite(at) || at <= 0) return null
  return at > 1e12 ? at : at * 1000
}

// The probe can answer from its own cache, so the oldest vendor observation,
// not the time of this request, is when the shown numbers were checked.
function probeObservedAt(snapshots, now) {
  let oldest = now
  for (const snap of snapshots || []) {
    const at = observedMillis(snap && snap.observed_at)
    if (at && at < oldest) oldest = at
  }
  return oldest
}

// The whole number that is drawn. Values are kept exact everywhere else, and
// the drawn number never rounds across a health line: 39.9 is yellow, so it
// reads 39, not a yellow "40".
function displayPercent(left) {
  if (left === null || left === undefined || !Number.isFinite(Number(left))) return null
  const n = Number(left)
  const rounded = Math.round(n)
  return health(rounded) === health(n) ? rounded : Math.floor(n)
}

// Short plain text only: letters, digits, spaces and a little punctuation.
function plainText(value, max) {
  return cleanText(value, 200).replace(/[^A-Za-z0-9 .+·/()%:-]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
}

const AUTH_STATES = ['ok', 'sign_in', 'expired', 'unknown']
const QUOTA_STATES = ['available', 'limited', 'unknown']
// A provider error is kept as one of these categories, never as its raw text.
const ERROR_TEXT = {
  auth: 'the saved login was rejected',
  rate: 'the usage service is rate limiting checks',
  service: 'the usage service had a problem',
  unknown: 'the check failed'
}

function errorCategory(value) {
  const text = String(value || '').toLowerCase()
  if (!text) return ''
  if (Object.prototype.hasOwnProperty.call(ERROR_TEXT, text)) return text
  if (/rate.?limit|too many|\b429\b/.test(text)) return 'rate'
  if (/sign.?in|log.?in|rejected|expired|unauthor|forbidden|\b40[13]\b|token|credential/.test(text)) return 'auth'
  if (/service|server|\b5\d\d\b|time.?out|timed out|network|connect/.test(text)) return 'service'
  return 'unknown'
}

function resetIso(value) {
  const text = typeof value === 'string' ? value : ''
  return /^[0-9T:.+Z-]{10,35}$/.test(text) && Number.isFinite(Date.parse(text)) ? text : null
}

function bankedResets(details) {
  for (const line of Array.isArray(details) ? details : []) {
    const m = /(\d{1,3})\s+resets?\s+banked/i.exec(String(line))
    if (m) return Number(m[1])
  }
  return 0
}

function hasNumbers(snap) {
  return Boolean(snap && (snap.windows || []).some(w => w.used_percent !== null || w.remaining_percent !== null))
}

// Reduce the probe's answer to structured display values. This is what gets
// cached in plugin storage and what the UI reads: numbers, reset times, a
// short plan name, known states, an error category and a banked-reset count.
// Free text from the probe (details, error lines, account names) is dropped.
function slimSnapshots(list) {
  const out = []
  for (const snap of Array.isArray(list) ? list.slice(0, 64) : []) {
    if (!snap || typeof snap !== 'object') continue
    const provider = String(snap.provider || '').trim().toLowerCase()
    if (!/^[a-z0-9][a-z0-9:_-]{0,39}$/.test(provider) || providerKey(provider) === 'resetwatch') continue
    const windows = []
    for (const w of Array.isArray(snap.windows) ? snap.windows.slice(0, 12) : []) {
      if (!w || typeof w !== 'object') continue
      windows.push({
        label: plainText(w.label, 24) || 'Limit',
        ...(typeof w.model === 'string' && w.model.trim() ? { model: plainText(w.model, 40) } : {}),
        ...(typeof w.scope === 'string' && w.scope.trim() ? { scope: plainText(w.scope, 40) } : {}),
        used_percent: clampPercent(w.used_percent),
        remaining_percent: clampPercent(w.remaining_percent),
        reset_at: resetIso(w.reset_at)
      })
    }
    const banked = Number.isInteger(snap.banked) ? snap.banked : bankedResets(snap.details)
    out.push({
      provider,
      plan: plainText(snap.plan, 24),
      auth_state: AUTH_STATES.includes(snap.auth_state) ? snap.auth_state : '',
      quota_state: QUOTA_STATES.includes(snap.quota_state) ? snap.quota_state : '',
      error: errorCategory(snap.error),
      banked: Math.max(0, Math.min(999, banked || 0)),
      observed_at: observedMillis(snap.observed_at),
      stale: snap.stale === true,
      // Whether the probe sent detail lines (an OpenRouter balance, say). The
      // text itself is dropped; this only keeps such a card off "unavailable".
      has_details: Array.isArray(snap.details) ? snap.details.some(line => typeof line === 'string' && line.trim()) : snap.has_details === true,
      windows
    })
  }
  return out
}

function titleCase(key) {
  return String(key || '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

// ───────────────────────────── preferences ─────────────────────────────

const DEFAULT_PREFS = { view: 'strip', hero: 'claude', order: MAIN_IDS, hidden: [], showExtras: false, chip: true, chipOff: [], chipOn: [], pageOff: [] }

function idList(value, pattern) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(id => typeof id === 'string' && pattern.test(id)))].slice(0, 40)
}

function normalizePrefs(raw) {
  const p = raw && typeof raw === 'object' ? raw : {}
  const order = []
  for (const id of Array.isArray(p.order) ? p.order : []) {
    if (MAIN_IDS.includes(id) && !order.includes(id)) order.push(id)
  }
  for (const id of MAIN_IDS) if (!order.includes(id)) order.push(id)
  const hidden = []
  for (const id of Array.isArray(p.hidden) ? p.hidden : []) {
    if (MAIN_IDS.includes(id) && !hidden.includes(id)) hidden.push(id)
  }
  return {
    view: p.view === 'focus' ? 'focus' : 'strip',
    hero: typeof p.hero === 'string' && /^[a-z0-9:_-]{1,80}$/.test(p.hero) ? p.hero : DEFAULT_PREFS.hero,
    order,
    hidden,
    showExtras: p.showExtras === true,
    chip: p.chip !== false,
    // chipOff: main services switched off for the status bar.
    // chipOn: other services switched on for it. Off unless listed here.
    chipOff: idList(p.chipOff, /^[a-z0-9_-]{1,40}$/),
    chipOn: idList(p.chipOn, /^x:[a-z0-9_-]{1,40}$/),
    // pageOff: other services switched off on the page (connected ones show by default).
    pageOff: idList(p.pageOff, /^x:[a-z0-9_-]{1,40}$/)
  }
}

function moveInOrder(order, id, delta) {
  const list = [...order]
  const from = list.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= list.length) return list
  list.splice(from, 1)
  list.splice(to, 0, id)
  return list
}

// ───────────────────────────── snapshot → service cards ─────────────────────────────

function windowsFromSnapshot(snap, account) {
  const out = []
  for (const w of snap.windows || []) {
    const left = clampPercent(w.remaining_percent) ?? remainingFromUsed(w.used_percent)
    out.push({ label: w.label || 'Limit', left, resetAt: w.reset_at || null, account, ...(w.model ? { model: w.model } : {}), ...(w.scope ? { scope: w.scope } : {}) })
  }
  return out
}

// A model-only limit ("Fable week", "Opus week") stops one model, not the
// service. It gets its own line under the main one, never the main number.
// Unknown labels are general. Only known model families or explicit metadata
// identify model scope; "Calendar week" must never silently lose its limit.
function windowScope(window) {
  const w = typeof window === 'string' ? { label: window } : window || {}
  const label = String(w.label || '').replace(/\s+/g, ' ').trim()
  const model = typeof w.model === 'string' ? plainText(w.model, 40) : ''
  if (model) return model
  const scope = typeof w.scope === 'string' ? plainText(w.scope, 40) : ''
  if (scope) {
    if (/^(all(?: models)?|general|global|service)$/i.test(scope)) return null
    return /^model$/i.test(scope) ? label.replace(/\s+week$/i, '') || 'Model' : scope
  }
  const m = /^((?:fable|opus|sonnet|haiku)(?: \d+(?:\.\d+)*)?) week$/i.exec(label)
  return m ? m[1] : null
}

function isScopedWindow(window) {
  return windowScope(window) !== null
}

const hasNumber = w => w.left !== null && w.left !== undefined

// The main number is the most constraining window that limits every model:
// the lowest remaining. Ties go to the window that resets later (it holds you
// back longer). Model-only windows count only when there is nothing else.
function mostConstraining(windows) {
  const list = (windows || []).filter(hasNumber)
  const general = list.filter(w => !isScopedWindow(w))
  let best = null
  for (const w of general.length ? general : list) {
    if (!best || w.left < best.left) best = w
    else if (w.left === best.left) {
      const a = Date.parse(w.resetAt || '')
      const b = Date.parse(best.resetAt || '')
      if (Number.isFinite(a) && (!Number.isFinite(b) || a > b)) best = w
    }
  }
  return best
}

function serviceFromSnapshots(def, snaps, loaded) {
  const base = {
    id: def.id,
    name: def.name,
    logo: def.logo || '',
    main: def.main !== false,
    connected: def.connected === true,
    reason: '',
    state: 'ok',
    left: null,
    health: 'none',
    plan: '',
    win: '',
    mainScope: null,
    resetAt: null,
    windows: [],
    subs: [],
    details: [],
    banked: 0,
    error: '',
    stale: false,
    observedAt: null,
    help: [],
    tag: { text: '', alert: false }
  }
  const asConnected = reason => {
    const why = CONNECTED_REASONS[reason] || CONNECTED_REASONS.unavailable
    const key = def.key || (def.probe || [])[0] || ''
    const hint = CONNECTED_HINTS[key]
    return {
      ...base,
      state: 'connected',
      reason,
      tag: { text: 'connected · no numbers', alert: false },
      help: ['Connected in Hermes · no usage numbers.', why.text(def.name), ...(hint ? [hint] : [])]
    }
  }
  if (def.soon && !(def.connected && loaded)) {
    return { ...base, state: 'soon', tag: { text: 'soon', alert: false }, details: ['Slot reserved. Usage for this service is not available yet.'] }
  }
  if (!loaded) return { ...base, state: 'waiting', tag: { text: 'waiting', alert: false } }
  if (!snaps.length && def.connected) return asConnected(connectedReason())
  if (!snaps.length) {
    return { ...base, state: 'unlinked', tag: { text: 'not linked', alert: false }, help: def.linkHelp || ['No login for this service was found by Reset Watch.'] }
  }
  const multi = snaps.length > 1
  const windows = snaps.flatMap((snap, i) => windowsFromSnapshot(snap, multi ? `account ${i + 1}` : ''))
  const errors = snaps.map(s => s.error).filter(Boolean)
  const plan = (snaps.find(s => s.plan) || {}).plan || ''
  const mainWindow = mostConstraining(windows)
  const signedOut = snaps.every(s => s.auth_state === 'sign_in' || s.auth_state === 'expired')
  const limited = snaps.some(s => s.quota_state === 'limited')
  const seen = snaps.map(s => s.observed_at).filter(at => Number.isFinite(at) && at > 0)
  // Model-only limits, each on its own line (the main window is never repeated).
  const subs = windows
    .filter(w => w !== mainWindow && hasNumber(w) && isScopedWindow(w))
    .map(w => ({ name: windowScope(w), left: w.left, resetAt: w.resetAt }))
  const svc = {
    ...base,
    subs,
    windows,
    plan,
    banked: snaps.reduce((n, s) => Math.max(n, s.banked || 0), 0),
    error: errors[0] || '',
    stale: snaps.some(s => s.stale),
    observedAt: seen.length ? Math.min(...seen) : null
  }
  const limitTag = { text: 'limited', alert: true }
  if (!mainWindow) {
    if (limited) return { ...svc, state: 'limited', health: 'bad', tag: limitTag }
    if (signedOut) {
      return { ...svc, state: 'unlinked', tag: { text: 'sign in', alert: false }, help: def.linkHelp || ['The saved login has expired. Sign in to this service again, then press Refresh.'] }
    }
    if (errors.length) {
      return { ...svc, state: 'error', tag: { text: 'error', alert: false }, help: def.linkHelp || [] }
    }
    // A connected service with no numeric window is "usage unavailable" unless
    // the reading carries details to show (an OpenRouter balance). A plan name or
    // a reset time alone does not say why the numbers are missing; both are kept.
    if (def.connected && !snaps.some(s => s.has_details)) {
      return { ...asConnected(connectedReason()), plan, windows, observedAt: svc.observedAt, stale: svc.stale }
    }
    return { ...svc, state: 'nodata', tag: { text: plan || 'no numbers', alert: false } }
  }
  // The exact value picks the window and the color; only the drawn number is rounded.
  const left = mainWindow.left
  const win = shortWindow(mainWindow.label)
  const low = healthLabel(left)
  return {
    ...svc,
    left,
    mainScope: windowScope(mainWindow),
    health: limited ? 'bad' : health(left),
    win,
    resetAt: mainWindow.resetAt,
    tag: limited ? limitTag : low ? { text: low, alert: true } : { text: [plan, win].filter(Boolean).join(' · ') || 'linked', alert: false }
  }
}

// Turns the probe's snapshot list + preferences into the ordered list of
// service cards the page draws. `snapshots === null` means "nothing loaded yet".
// What the status bar could show: main services that are not hidden on the
// page (with numbers, or not linked yet and shown as a dash), plus other
// services that have numbers. This is the list under "In the status bar".
function chipCandidates(snapshots, prefsRaw, connected = null) {
  const prefs = normalizePrefs(prefsRaw)
  const { services } = buildServices(snapshots, { ...prefs, showExtras: true }, connected)
  return services.filter(s => s.state !== 'soon' && (s.left !== null || s.state === 'connected' || (s.connected && s.state === 'nodata') || (s.main && s.state === 'unlinked')))
}

function chipShows(prefs, svc) {
  return svc.main ? !prefs.chipOff.includes(svc.id) : prefs.chipOn.includes(svc.id)
}

// What the status bar does show. The chip follows the page: a main service
// hidden on the page is not in the chip, and another service (Cursor,
// OpenRouter, …) appears only after it is switched on for the status bar.
function chipServices(snapshots, prefsRaw, connected = null) {
  const prefs = normalizePrefs(prefsRaw)
  return chipCandidates(snapshots, prefs, connected).filter(s => chipShows(prefs, s))
}

// Service keys a main card covers (probe keys plus Hermes-only aliases).
function mainKeys(def) {
  return [...def.probe, ...(def.hermes || [])]
}

// Every service the page can show, before show/hide: main cards in the saved
// order, then other services. `connected` is the list Hermes reports as
// connected (null when unknown); a connected service always gets a card, and
// Reset Watch numbers win where present. Grok sorts first when it is shown.
function allServices(snapshots, prefsRaw, connectedRaw) {
  const prefs = normalizePrefs(prefsRaw)
  const loaded = Array.isArray(snapshots)
  const connected = normalizeConnected(connectedRaw) || []
  const linked = new Map(connected.map(c => [c.slug, c.name]))
  const byKey = new Map()
  for (const snap of loaded ? snapshots : []) {
    const key = providerKey(snap && snap.provider)
    if (!key || key === 'resetwatch') continue
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(snap)
  }
  const claimed = new Set()
  const mains = []
  for (const id of prefs.order) {
    const def = PROVIDERS.find(p => p.id === id)
    if (!def) continue
    const keys = mainKeys(def)
    const snaps = def.probe.flatMap(key => byKey.get(key) || [])
    keys.forEach(key => claimed.add(key))
    const isConnected = keys.some(key => linked.has(key))
    mains.push(serviceFromSnapshots({ ...def, main: true, connected: isConnected, key: def.probe[0] || keys[0] }, snaps, loaded))
  }
  const extraKeys = [...new Set([...byKey.keys(), ...linked.keys()])].filter(key => !claimed.has(key)).sort()
  const extras = extraKeys.map(key => {
    const def = {
      id: `x:${key}`,
      name: EXTRA_LABELS[key] || linked.get(key) || titleCase(key),
      logo: EXTRA_LOGOS[key] || '',
      probe: [key],
      key,
      main: false,
      connected: linked.has(key)
    }
    return serviceFromSnapshots(def, byKey.get(key) || [], loaded)
  })
  return { mains, extras, prefs }
}

// A service shows on the page unless it is switched off there. Main cards use
// `hidden`; other services use `pageOff` when Hermes reports them connected
// (shown by default) and the "Other services" switch otherwise (as before).
function pageShows(prefs, svc) {
  if (prefs.pageOff.includes(svc.id)) return false
  if (svc.main) return !prefs.hidden.includes(svc.id)
  return svc.state === 'connected' || svc.connected === true || prefs.showExtras
}

// Grok is the main service for many users: when it is present (numbers, or
// connected in Hermes) it goes first, unless the user has set their own order.
function grokFirst(list, prefs) {
  if (prefs.order.join() !== MAIN_IDS.join()) return list
  const at = list.findIndex(s => s.id === 'grok')
  if (at <= 0 || !(list[at].left !== null || list[at].connected)) return list
  return [list[at], ...list.slice(0, at), ...list.slice(at + 1)]
}

function buildServices(snapshots, prefsRaw, connected = null) {
  const { mains, extras, prefs } = allServices(snapshots, prefsRaw, connected)
  const services = grokFirst([...mains, ...extras].filter(s => pageShows(prefs, s)), prefs)
  // "Other services" counts the ones the switch controls: not connected in Hermes.
  const extraCount = extras.filter(s => !s.connected).length
  return { services, extraCount, all: [...mains, ...extras] }
}

// Notes the probe sends about itself (provider "resetwatch"), e.g. a crash line.
function probeNotes(snapshots) {
  const out = []
  for (const snap of Array.isArray(snapshots) ? snapshots : []) {
    if (providerKey(snap && snap.provider) !== 'resetwatch') continue
    for (const line of snap.details || []) if (line && !out.includes(line)) out.push(line)
    if (snap.error && !out.includes(snap.error)) out.push(snap.error)
  }
  return out
}

// What to say above the cards. Nothing here is ever silent: a failed refresh,
// a missing probe, an offline gateway and "no chat open" each get a line.
// Every failure is shown as one of these fixed lines, picked by category. The
// error's own text (which can hold paths or a traceback) is never displayed.
const NOTICE_TEXT = {
  failed: 'Refresh failed.',
  timeout: 'The usage check timed out.',
  refused: 'Hermes refused to run the usage check.',
  unsafe: 'The Hermes folder path has characters that are not safe to run.',
  'no-home': 'Could not find the Hermes home folder.',
  'no-python': 'Could not find a Python that can run the Reset Watch probe.',
  'no-deps': 'The Python that was found cannot run the Reset Watch probe.',
  'no-probe': 'Reset Watch is required — install it first.',
  'no-session': 'Open a chat to refresh.',
  'no-owner': "Can't tell which Hermes profile this is — open a chat in it to refresh."
}

function noticeKind(error) {
  const kind = error && typeof error.kind === 'string' ? error.kind : 'failed'
  if (kind !== 'failed' && (kind === 'superseded' || Object.prototype.hasOwnProperty.call(NOTICE_TEXT, kind))) return kind
  return /time.?out|timed out/i.test(String((error && error.message) || '')) ? 'timeout' : 'failed'
}

// The one command that installs the usage checker with its own page and chip off.
const SETUP_COMMAND = 'hermes plugins install hermes-resetwatch --no-enable'

function SetupHint() {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    const clip = typeof navigator !== 'undefined' && navigator.clipboard
    if (!clip || typeof clip.writeText !== 'function') return
    clip.writeText(SETUP_COMMAND).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600) }, () => {})
  }
  return jsxs('span', {
    className: 'qp-setup',
    children: [
      jsx('span', { children: 'Install Reset Watch first. Quota Pulse uses its usage checker. Run this, then refresh:' }),
      jsxs('span', { className: 'qp-cmd', children: [
        jsx('code', { children: SETUP_COMMAND }),
        jsx('button', { type: 'button', className: 'qp-btn', onClick: copy, children: copied ? 'Copied' : 'Copy' })
      ] })
    ]
  })
}

function deriveNotices({ gateway, sessionId, error, hasData, supported = true, noOwner = false }) {
  const keep = hasData ? ' Showing the last good numbers.' : ''
  const out = []
  if (!supported) {
    out.push({ id: 'unsupported', tone: 'error', text: 'This Hermes version is too old for Quota Pulse (no query client).' + keep, retry: false })
    return out
  }
  const offline = Boolean(gateway) && gateway !== 'open'
  if (offline) out.push({ id: 'offline', tone: 'calm', text: 'Hermes is not connected right now.' + keep, retry: false })
  else if (noOwner) out.push({ id: 'no-owner', tone: 'calm', text: NOTICE_TEXT['no-owner'] + keep, retry: false })
  else if (!sessionId) out.push({ id: 'no-session', tone: 'calm', text: NOTICE_TEXT['no-session'] + keep, retry: false })
  if (error) {
    const kind = noticeKind(error)
    const canRetry = !offline && Boolean(sessionId) && !noOwner
    if (kind === 'superseded') {
      // The profile or connection changed while this check ran; its result was dropped.
    } else if (kind === 'no-owner' || kind === 'no-session') {
      if (!out.length) out.push({ id: kind, tone: 'calm', text: NOTICE_TEXT[kind] + keep, retry: false })
    } else {
      const id = kind === 'no-probe' ? 'no-probe' : 'error'
      out.push({ id, tone: 'error', text: NOTICE_TEXT[kind] + keep, retry: canRetry })
    }
  }
  return out
}

// ───────────────────────────── probe runner (ported from Reset Watch) ─────────────────────────────

function hermesHomeFromConfig(payload) {
  const sections = (payload && payload.sections) || []
  for (const section of sections) {
    for (const row of (section && section.rows) || []) {
      if (row && row[0] === 'Config File' && row[1]) {
        return String(row[1]).replace(/[\\/]+config\.ya?ml$/i, '')
      }
    }
  }
  return ''
}

function hermesHomeCandidates(fromConfig) {
  const out = []
  const text = String(fromConfig || '').trim().replace(/[\\/]+$/, '')
  if (text) out.push(text)
  // Profiles share the base home's plugin install and Python runtime.
  const base = text.replace(/[\\/]profiles[\\/][^\\/]+$/i, '')
  if (base && base !== text) out.push(base)
  return out
}

// The backend shell expands these on purpose: they name Hermes' own interpreter.
const SHELL_RUNTIME_PYTHONS = new Set(['$HERMES_PYTHON', '%HERMES_PYTHON%'])

// shell.exec takes one command string, run by sh on POSIX and cmd.exe on
// Windows. Double quotes are the only quoting both understand, and inside
// them sh still expands $ and backticks while cmd expands %VAR% and !VAR!.
// No escape works in both shells, so any value carrying one of those
// characters (or a quote, newline or NUL) is refused instead of quoted.
function shellSafe(value) {
  const text = String(value)
  // eslint-disable-next-line no-control-regex
  return SHELL_RUNTIME_PYTHONS.has(text) || (text.length > 0 && !/["$`%!\r\n\u0000]/.test(text))
}

function quoteShell(value) {
  if (!shellSafe(value)) throw Object.assign(new Error('A path contains characters that are not safe to run'), { kind: 'unsafe' })
  return `"${String(value)}"`
}

function isAbsolutePath(value) {
  const text = String(value || '')
  return text.startsWith('/') || /^[A-Za-z]:[\\/]/.test(text) || text.startsWith('\\\\')
}

// Hermes home must be an absolute, shell-safe path with no ".." hop.
function safeHome(value) {
  const text = String(value || '')
  return isAbsolutePath(text) && shellSafe(text) && !/(^|[\\/])\.\.([\\/]|$)/.test(text)
}

function probePythonCandidates(home) {
  const root = String(home || '').replace(/[\\/]+$/, '')
  const posix = [`${root}/hermes-agent/.venv/bin/python`, `${root}/hermes-agent/venv/bin/python`]
  const win = [`${root}/hermes-agent/.venv/Scripts/python.exe`, `${root}/hermes-agent/venv/Scripts/python.exe`]
  const isWin = /^[A-Za-z]:[\\/]/.test(root) || root.includes('\\')
  const venv = isWin ? [...win, ...posix] : [...posix, ...win]
  // Hermes' own interpreter when the install says where it is, then the venv,
  // then bare interpreters last (a system Python usually lacks httpx).
  const runtime = [isWin ? '%HERMES_PYTHON%' : '$HERMES_PYTHON']
  const out = []
  for (const item of [...runtime, ...venv, 'python3', 'python']) {
    if (item && !out.includes(item)) out.push(item)
  }
  return out
}

// The only two places the installed Reset Watch probe can live, in try order.
const PROBE_RELATIVE_PATHS = ['plugins/hermes-resetwatch/desktop/probe.py', 'desktop-plugins/hermes-resetwatch/probe.py']

function probePathCandidates(home) {
  const root = String(home || '').replace(/[\\/]+$/, '')
  return PROBE_RELATIVE_PATHS.map(rel => `${root}/${rel}`)
}

// shell.exec returns only the last 4000 characters of stdout, so the probe is
// asked for at most eight snapshots per call.
const PROBE_SLICE = 8
const PIN_RE = /^[a-f0-9]{32}$/

// The ONLY command this plugin ever runs. Every part is either a quoted,
// refused-if-unsafe path or a fixed flag; the token is 32 hex chars and the
// offset a small whole number.
function buildProbeCommand(python, probe, opts = {}) {
  const parts = [quoteShell(python), quoteShell(probe), '--gateway-runtime']
  if (opts.token !== undefined) {
    if (!PIN_RE.test(String(opts.token))) throw Object.assign(new Error('probe returned invalid snapshot pin'), { kind: 'failed' })
    const offset = Number(opts.offset)
    if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw Object.assign(new Error('bad snapshot offset'), { kind: 'failed' })
    parts.push(`--snapshot-token=${opts.token}`, `--slice=${offset}:${PROBE_SLICE}`)
  } else {
    if (opts.fresh) parts.push('--fresh')
    parts.push('--pin-snapshot', `--slice=0:${PROBE_SLICE}`)
  }
  return parts.join(' ')
}

// Python itself reports a missing script this way. Anything else that looks
// like "not found" means the interpreter path is wrong.
function probeFailureKind(result) {
  const err = result && result.stderr ? String(result.stderr) : ''
  if (/can't open file|No such file or directory: '.*probe\.py'/i.test(err)) return 'no-probe'
  if (
    result &&
    (result.code === 126 ||
      result.code === 127 ||
      result.code === 9009 ||
      /is not recognized|not found|No such file or directory|cannot find the path|Permission denied/i.test(err))
  ) {
    return 'no-python'
  }
  return 'failed'
}

// probe.py always exits 0 with a JSON list. When the interpreter lacks httpx
// that list includes a note card saying so: wrong Python, keep looking.
function probeMissingDeps(parsed) {
  if (!Array.isArray(parsed)) return ''
  for (const snap of parsed) {
    if (!snap || String(snap.provider || '').toLowerCase() !== 'resetwatch') continue
    const note = (snap.details || []).find(line => /cannot import httpx/i.test(String(line)))
    if (note) return String(note)
  }
  return ''
}

// probe.py reports a crash as exit 0 plus a "resetwatch" diagnostic card.
// That is a failed run, never data. Returns its first line, or ''.
function probeCrash(list) {
  for (const snap of Array.isArray(list) ? list : []) {
    if (!snap || typeof snap !== 'object' || providerKey(snap.provider) !== 'resetwatch') continue
    const line = (Array.isArray(snap.details) && snap.details[0]) || snap.error
    return cleanText(line, 240) || 'probe failed'
  }
  return ''
}

// On stderr the probe names providers it expected but could not collect.
function incompleteProviders(stderr) {
  const out = []
  const re = /^resetwatch: ([a-z0-9_-]{1,40}) was served in the last complete run/gm
  const text = String(stderr || '').slice(-4000)
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const key = providerKey(m[1])
    if (!out.includes(key)) out.push(key)
  }
  return out
}

// Hermes serves the session-scoped shell.exec ({ session_id, command }). The
// call is ALWAYS scoped to the focused chat session: there is no unscoped
// retry. A backend that refuses the scoped call gets exactly one attempt and
// the refusal is reported; it ends the search for every interpreter and path.
async function shellExec(request, sid, command) {
  const refused = (message, kind = 'refused') => Object.assign(new Error(message), { refused: true, kind })
  if (!sid) throw refused('Open a chat to refresh (a focused local session is needed)', 'no-session')
  try {
    return await request('shell.exec', { command, session_id: sid })
  } catch (error) {
    throw refused(`shell.exec refused: ${cleanText(String((error && error.message) || error || ''), 200)}`)
  }
}

function pinnedPage(text, expectedToken) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('probe returned non-JSON')
  }
  // probe.py reports a crash as a bare card list, even when paging.
  if (Array.isArray(parsed)) {
    if (!expectedToken) return { snapshot_pin: null, snapshots: parsed }
    const crash = parsed.find(snap => snap && snap.provider === 'resetwatch')
    throw new Error((crash && String((crash.details || [])[0] || '')) || 'probe returned invalid snapshot pin')
  }
  // Older probes send snapshot_token.
  const token = parsed && (parsed.snapshot_pin ?? parsed.snapshot_token)
  if (typeof token !== 'string' || !PIN_RE.test(token) || (expectedToken && token !== expectedToken) || !Array.isArray(parsed.snapshots)) {
    throw new Error('probe returned invalid snapshot pin')
  }
  return { snapshot_pin: token, snapshots: parsed.snapshots }
}

async function probeNextSlice(request, sid, python, probe, token, offset) {
  const result = await shellExec(request, sid, buildProbeCommand(python, probe, { token, offset }))
  if (!result || result.code) {
    throw new Error((result && String(result.stderr || '').trim()) || (result ? `probe exit ${result.code}` : 'probe returned nothing'))
  }
  return pinnedPage(String(result.stdout || '').trim(), token).snapshots
}

const PROBE_ERRORS = {
  'no-home': 'Could not find the Hermes home folder',
  'no-probe': 'Reset Watch is required — install it from Plugins',
  'no-python': 'Could not find a Python that can run the Reset Watch probe',
  'no-deps': 'The Python that was found cannot run the Reset Watch probe (httpx is missing)'
}

function fail(kind, message) {
  return { snapshots: null, kind, error: message || PROBE_ERRORS[kind] || 'probe failed' }
}

// Finds and runs the installed Reset Watch probe. Returns
// { snapshots, error, kind }: snapshots on success, otherwise a kind
// ('no-probe' | 'no-python' | 'no-deps' | 'no-home' | 'no-session' |
// 'refused' | 'unsafe' | 'failed') and a plain message.
async function probeUsage(request, opts = {}) {
  const sid = opts.sessionId || ''
  try {
    const shown = await request('config.show', {})
    const found = hermesHomeCandidates(hermesHomeFromConfig(shown))
    if (!found.length) return fail('no-home')
    const homes = found.filter(safeHome)
    if (!homes.length) return fail('unsafe', 'The Hermes home path contains characters that are not safe to run')
    const failures = []
    const deadPythons = new Set()
    const deadProbes = new Set()
    const allProbes = new Set(homes.flatMap(probePathCandidates))
    const pythons = [
      ...new Set(homes.flatMap(probePythonCandidates).filter(item => item !== 'python3' && item !== 'python')),
      'python3',
      'python'
    ]
    for (const home of homes) {
      for (const python of pythons) {
        if (deadPythons.has(python)) continue
        for (const probe of probePathCandidates(home)) {
          if (deadProbes.has(probe)) continue
          try {
            const result = await shellExec(request, sid, buildProbeCommand(python, probe, { fresh: Boolean(opts.fresh) }))
            if (!result || result.code) {
              const err = result && result.stderr ? String(result.stderr).trim() : ''
              const kind = probeFailureKind(result)
              failures.push({ kind, message: err || (result ? `probe exit ${result.code}` : 'probe returned nothing') })
              if (kind === 'no-python') {
                deadPythons.add(python)
                break
              }
              if (kind === 'no-probe') deadProbes.add(probe)
              continue
            }
            const first = pinnedPage(String(result.stdout || '').trim())
            if (probeMissingDeps(first.snapshots)) {
              failures.push({ kind: 'no-deps', message: PROBE_ERRORS['no-deps'] })
              deadPythons.add(python)
              break
            }
            const crash = probeCrash(first.snapshots)
            if (crash) return fail('failed', crash)
            const incomplete = incompleteProviders(result.stderr)
            if (!first.snapshot_pin) return { snapshots: first.snapshots, error: null, kind: null, incomplete }
            try {
              const all = [...first.snapshots]
              let offset = all.length
              // A short page can mean byte-budget exhaustion, not end of list.
              for (let page = 0; offset && page < 256; page++) {
                const next = await probeNextSlice(request, sid, python, probe, first.snapshot_pin, offset)
                if (!next.length) break
                all.push(...next)
                offset += next.length
                if (page === 255) throw new Error('probe returned too many pages')
              }
              const late = probeCrash(all)
              if (late) return fail('failed', late)
              return { snapshots: all, error: null, kind: null, incomplete }
            } catch (error) {
              // A valid first page owns this run. Never restart with another
              // interpreter after a pin fails.
              return fail((error && error.kind) || 'failed', errorMessage(error, 'probe snapshot failed'))
            }
          } catch (error) {
            if (error && error.refused) return fail(error.kind || 'refused', error.message)
            if (error && error.kind === 'unsafe') return fail('unsafe', error.message)
            failures.push({ kind: 'failed', message: errorMessage(error, 'probe failed') })
          }
        }
      }
    }
    // A real probe error (traceback, bad JSON) beats path-guessing noise.
    const real = [...failures].reverse().find(item => item.kind === 'failed')
    if (real) return fail('failed', cleanText(real.message, 400))
    // Every allowed probe path was opened by a working Python and is missing.
    if ([...allProbes].every(path => deadProbes.has(path))) return fail('no-probe')
    if (failures.some(item => item.kind === 'no-deps')) return fail('no-deps')
    return fail('no-python')
  } catch (error) {
    return fail((error && error.kind) || 'failed', errorMessage(error, 'Could not run the Reset Watch probe'))
  }
}

// ───────────────────────────── storage, cache, refresh ─────────────────────────────

let storage = null
const makeAtom =
  typeof atom === 'function'
    ? atom
    : value => {
        let current = value
        const subs = new Set()
        return { get: () => current, set: next => { current = next; subs.forEach(fn => fn(next)) }, subscribe: fn => { subs.add(fn); fn(current); return () => subs.delete(fn) }, listen: fn => { subs.add(fn); return () => subs.delete(fn) } }
      }
const $prefs = makeAtom(normalizePrefs(null))
const $none = makeAtom(null)
const $cooldownUntil = makeAtom(0)
let freshNext = false
// Attempt times, not successful data times: failures consume the floor too.
// Transient and owner-keyed; query data/error/freshness is untouched on a skip.
const usageAttempts = new Map()

function usageDue(scope, now = Date.now()) {
  const last = usageAttempts.get(scopeId(scope))
  return last === undefined || now - last >= REFRESH_FLOOR_MS
}

function usagePollDelay(scope, period, now = Date.now()) {
  const last = usageAttempts.get(scopeId(scope))
  return last === undefined ? period : Math.max(1, period - Math.max(0, now - last))
}

function stored(key, fallback) {
  try {
    return storage ? storage.get(key, fallback) : fallback
  } catch {
    return fallback
  }
}

function remember(key, value) {
  try {
    if (storage) storage.set(key, value)
  } catch {
    // Storage is best effort; the page still works without it.
  }
}

function setPrefs(patch) {
  const next = normalizePrefs({ ...$prefs.get(), ...patch })
  $prefs.set(next)
  remember('prefs', next)
  return next
}

function normalizeCache(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.snapshots)) return null
  const checkedAt = Number(raw.checkedAt)
  if (!Number.isFinite(checkedAt) || checkedAt <= 0) return null
  const fetchedAt = Number(raw.fetchedAt)
  return { snapshots: slimSnapshots(raw.snapshots), checkedAt, fetchedAt: Number.isFinite(fetchedAt) && fetchedAt > 0 ? fetchedAt : checkedAt }
}

// ── whose numbers are these? ──
// One desktop window can talk to several Hermes connections and profiles, and
// each can be signed in to different accounts. The query, the stored cache and
// every probe call are tied to one { connectionId, profile } owner.
function resolveScope({ owner, hasOwner, focusedProfile, connectionId, profile }) {
  if (hasOwner) {
    // A null owner means Desktop could not place the focused chat.
    if (!owner || !owner.connectionId || !owner.profile) return { connectionId: null, profile: '', unresolved: true }
    return { connectionId: String(owner.connectionId), profile: String(owner.profile), unresolved: false }
  }
  if (focusedProfile && profile && focusedProfile !== profile) return { connectionId: null, profile: String(focusedProfile), unresolved: true }
  // No connection id or no profile name: the owner is unknown. Nothing is read,
  // stored or requested under a shared, unnamed key.
  const conn = String(connectionId || '').trim()
  const name = String(focusedProfile || profile || '').trim()
  if (!conn || !name) return { connectionId: null, profile: '', unresolved: true }
  return { connectionId: conn, profile: name, unresolved: false }
}

function noOwnerError() {
  return Object.assign(new Error('owner unknown'), { kind: 'no-owner' })
}

function readScope() {
  const state = host.state || {}
  const get = store => (store && typeof store.get === 'function' ? store.get() : null)
  return resolveScope({
    owner: get(state.focusedSessionOwner),
    hasOwner: Boolean(state.focusedSessionOwner),
    focusedProfile: get(state.focusedSessionProfile),
    connectionId: get(state.connectionId),
    profile: get(state.profile)
  })
}

function scopeId(scope) {
  if (!scope || scope.unresolved) return '?'
  return `${encodeURIComponent(scope.connectionId || '')}:${encodeURIComponent(scope.profile || '')}`
}

function cacheKey(scope) {
  return `cache:${scopeId(scope)}`
}

function queryKeyFor(scope) {
  return [...QUERY_KEY, scopeId(scope)]
}

function readCache(scope) {
  const target = scope || readScope()
  if (target.unresolved || !target.connectionId || !target.profile) return null
  return normalizeCache(stored(cacheKey(target), null))
}

function activationEpoch() {
  return typeof sdk.gatewayActivationEpoch === 'function' ? sdk.gatewayActivationEpoch() : 0
}

// Every call of one refresh (config.show and each probe page) goes through
// the requester returned here, so all of them reach the same owner.
async function requesterFor(scope) {
  // There is no unrouted fallback: without a named owner and a route to it,
  // nothing is sent.
  if (!scope || scope.unresolved || !scope.profile || !scope.connectionId) throw noOwnerError()
  if (typeof host.profileRoutes !== 'function' || typeof host.requestProfile !== 'function') throw noOwnerError()
  const routes = (await host.profileRoutes()) || []
  const mine = routes.filter(item => item && item.connectionId === scope.connectionId)
  const route = mine.find(item => item.profile === scope.profile) || mine.find(item => item.targetProfile === scope.profile)
  if (!route) throw noOwnerError()
  return (method, params = {}, timeoutMs) =>
    timeoutMs ? host.requestProfile(route, method, params, timeoutMs) : host.requestProfile(route, method, params)
}

// ── the connected list ──
// Asked from Hermes with `model.options` (the call the Desktop chat model
// picker makes), through the same owner-routed requester as the probe. Only
// service keys and display names are kept. `refresh` is never sent, but the
// call still has side effects inside Hermes: it can read credentials, contact
// provider and pricing endpoints, refresh credentials, write model caches and
// save discovered models for the selected custom endpoint. So it is asked
// only on Refresh/Retry, or automatically at most once a day per owner while
// the Usage page is open (never from the chip's poll). The attempt time is
// kept whether or not it worked, so a failure also waits a day. A failure
// keeps the last good list, or none (the 1.2 page).
const CONNECTED_RETRY_MS = 24 * 60 * MINUTE
const CONNECTED_TIMEOUT_MS = 15 * 1000

function connectedCacheKey(scope) {
  return `connected:${scopeId(scope)}`
}

function connectedTriedKey(scope) {
  return `connected-tried:${scopeId(scope)}`
}

function lastConnectedAttempt(scope) {
  const at = Number(stored(connectedTriedKey(scope), 0))
  return Number.isFinite(at) && at > 0 ? at : 0
}

// May this check ask Hermes? Refresh/Retry (`fresh`) always may; otherwise
// only the Usage page (`auto`), a day after the last attempt.
function connectedDue(scope, opts = {}) {
  if (opts.fresh) return true
  if (!opts.auto) return false
  const last = lastConnectedAttempt(scope)
  if (!last) return true
  const now = opts.now || Date.now()
  return now - last >= CONNECTED_RETRY_MS
}

function readConnected(scope) {
  const target = scope || readScope()
  if (!target || target.unresolved || !target.connectionId || !target.profile) return null
  const raw = stored(connectedCacheKey(target), null)
  if (!raw || typeof raw !== 'object') return null
  const list = normalizeConnected(raw.list)
  const at = Number(raw.at)
  return list && Number.isFinite(at) && at > 0 ? { list, at } : null
}

async function fetchConnected(request, opts = {}) {
  try {
    const params = { explicit_only: true }
    if (opts.sessionId) params.session_id = opts.sessionId
    const payload = await request('model.options', params, CONNECTED_TIMEOUT_MS)
    return parseConnected(payload)
  } catch {
    return null
  }
}

// Asks Hermes (when due) without saving anything. Returns the list to show
// (new, else the last good one) and a `commit` that stores the attempt time
// and any new list. The caller runs `commit` only after checking the answer
// still belongs to the same owner.
async function loadConnected(request, scope, opts = {}) {
  const now = opts.now || Date.now()
  const cached = readConnected(scope)
  if (!connectedDue(scope, { ...opts, now })) return { list: cached ? cached.list : null, commit: null }
  const list = await fetchConnected(request, opts)
  const commit = () => {
    remember(connectedTriedKey(scope), now)
    if (list) remember(connectedCacheKey(scope), { list, at: now })
  }
  return { list: list || (cached ? cached.list : null), commit }
}

// The list to show, saved straight away (no owner guard; fetchUsage uses
// loadConnected instead).
async function connectedFor(request, scope, opts = {}) {
  const { list, commit } = await loadConnected(request, scope, opts)
  if (commit && opts.save !== false) commit()
  return list
}

function readSessionId() {
  const focused = host.state && host.state.focusedSessionId
  const active = host.state && host.state.activeSessionId
  return (focused && focused.get && focused.get()) || (active && active.get && active.get()) || ''
}

// Joins a new run with the last good one. A provider whose check failed (an
// error card with no numbers, or one the probe says it could not collect)
// keeps its previous reading and that reading's own time, marked stale.
function mergeRun(fresh, previous, now, incomplete = []) {
  const group = list => {
    const map = new Map()
    for (const snap of list || []) {
      const key = providerKey(snap.provider)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(snap)
    }
    return map
  }
  const before = group(previous)
  const kept = (key, error) => (before.get(key) || []).filter(hasNumbers).map(snap => ({ ...snap, stale: true, error }))
  const out = []
  const current = group(fresh)
  for (const [key, snaps] of current) {
    const signedOut = snaps.every(s => s.auth_state === 'sign_in' || s.auth_state === 'expired')
    const failed = !signedOut && snaps.every(s => s.error && !hasNumbers(s))
    const old = failed ? kept(key, snaps[0].error) : []
    if (old.length) out.push(...old)
    else out.push(...snaps.map(snap => ({ ...snap, stale: false, observed_at: snap.observed_at || now })))
  }
  for (const name of incomplete || []) {
    const key = providerKey(name)
    if (!current.has(key)) out.push(...kept(key, 'unknown'))
  }
  return out
}

// One refresh: run the probe, keep the result, or throw an error that carries
// a `kind`. React Query keeps the last good data when this throws, and the
// stored cache is only written after a run that succeeded.
async function fetchUsage(deps = {}) {
  const scope = deps.scope || readScope()
  const epoch = activationEpoch()
  const sessionId = deps.sessionId !== undefined ? deps.sessionId : readSessionId()
  const fresh = deps.fresh !== undefined ? deps.fresh : freshNext
  freshNext = false
  if (!scope || scope.unresolved || !scope.connectionId || !scope.profile) throw noOwnerError()
  if (!sessionId) throw Object.assign(new Error('Open a chat to refresh'), { kind: 'no-session' })
  usageAttempts.set(scopeId(scope), (deps.now || Date.now)())
  let request = deps.request
  if (!request) {
    try {
      request = await requesterFor(scope)
    } catch (error) {
      throw Object.assign(new Error(errorMessage(error, 'Could not reach the Hermes profile')), { kind: (error && error.kind) || 'failed' })
    }
  }
  const result = await probeUsage(request, { sessionId, fresh })
  // The profile or connection changed while the probe ran: this answer
  // belongs to someone else now. Drop it, save nothing.
  if (scopeId(readScope()) !== scopeId(scope) || activationEpoch() !== epoch) {
    throw Object.assign(new Error('The Hermes profile changed during the check'), { kind: 'superseded' })
  }
  if (!result.snapshots) throw Object.assign(new Error(result.error || 'probe failed'), { kind: result.kind || 'failed' })
  const now = (deps.now || Date.now)()
  const previous = readCache(scope)
  const snapshots = mergeRun(slimSnapshots(result.snapshots), previous ? previous.snapshots : [], now, result.incomplete)
  const live = snapshots.filter(snap => !snap.stale)
  const data = { snapshots, checkedAt: probeObservedAt(live, now), fetchedAt: now }
  const connected = await loadConnected(request, scope, { sessionId, fresh, auto: deps.auto === true, now })
  // Same guard again after model.options: if the owner changed, save nothing.
  if (scopeId(readScope()) !== scopeId(scope) || activationEpoch() !== epoch) {
    throw Object.assign(new Error('The Hermes profile changed during the check'), { kind: 'superseded' })
  }
  if (deps.save !== false && !scope.unresolved) {
    remember(cacheKey(scope), data)
    if (connected.commit) connected.commit()
  }
  return connected.list ? { ...data, connected: connected.list } : data
}

function withConnected(cached, scope) {
  if (!cached) return cached
  const known = readConnected(scope)
  return known ? { ...cached, connected: known.list } : cached
}

function useAtomValue(store) {
  return typeof useValue === 'function' ? useValue(store) : store.get()
}

function useUsage(mode) {
  // Re-arm React Query's interval after the attempt floor expires. This clock
  // makes no requests; React Query still owns polling and concurrent dedupe.
  useNow(REFRESH_FLOOR_MS)
  const state = host.state || {}
  const gateway = useAtomValue(state.gateway || $none)
  const focused = useAtomValue(state.focusedSessionId || $none)
  const active = useAtomValue(state.activeSessionId || $none)
  const scope = resolveScope({
    owner: useAtomValue(state.focusedSessionOwner || $none),
    hasOwner: Boolean(state.focusedSessionOwner),
    focusedProfile: useAtomValue(state.focusedSessionProfile || $none),
    connectionId: useAtomValue(state.connectionId || $none),
    profile: useAtomValue(state.profile || $none)
  })
  const sessionId = focused || active || ''
  const supported = typeof useQuery === 'function'
  const offline = Boolean(gateway) && gateway !== 'open'
  const query = supported
    ? useQuery({
        // Keyed by owner, so one profile never shows another profile's numbers.
        queryKey: queryKeyFor(scope),
        // Only the Usage page may ask Hermes for the connected list on its own.
        queryFn: () => fetchUsage({ scope, sessionId, auto: mode === 'page' }),
        initialData: () => withConnected(readCache(scope), scope) || undefined,
        initialDataUpdatedAt: () => {
          const cached = readCache(scope)
          return cached ? cached.fetchedAt : undefined
        },
        // Evaluated by Query before automatic loads/focus/reconnect and when
        // scheduling polls. Manual refetch intentionally bypasses `enabled`.
        enabled: () => !offline && Boolean(sessionId) && !scope.unresolved && usageDue(scope),
        // The chip also refetches on window focus, but only once its data is
        // older than CHIP_FOCUS_STALE_MS (never under the one-minute floor).
        staleTime: mode === 'page' ? REFRESH_FLOOR_MS : Math.max(REFRESH_FLOOR_MS, CHIP_FOCUS_STALE_MS),
        // Retain the five-minute due time when the eligibility clock re-arms
        // a timer suppressed during the floor (including fast failures).
        refetchInterval: () => usagePollDelay(scope, mode === 'page' ? PAGE_POLL_MS : CHIP_POLL_MS),
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: q => {
          const at = q.state.data ? q.state.data.checkedAt : q.state.dataUpdatedAt
          return mode !== 'page' && usageDue(scope) && (!at || Date.now() - at >= CHIP_FOCUS_STALE_MS)
        },
        retry: false
      })
    : { data: withConnected(readCache(scope), scope) || undefined, error: null, isFetching: false, refetch: () => {} }
  return { query, gateway, sessionId, supported, offline, scope, noOwner: Boolean(scope.unresolved) }
}

// Refresh and Retry both come through here: at most one manual check a minute.
function manualRefresh(query) {
  if (!query || query.isFetching || $cooldownUntil.get() > Date.now()) return false
  $cooldownUntil.set(Date.now() + REFRESH_FLOOR_MS)
  freshNext = true
  if (typeof query.refetch === 'function') query.refetch()
  return true
}

// ───────────────────────────── styles ─────────────────────────────
// Theme variables only. The three health colors are the only fixed colors.
const BASE_CSS = `
.qp-root,.qp-chip,.qp-pop{--qp-good:#34d27b;--qp-mid:#f5c518;--qp-bad:#ff4d4f;
--qp-fg:var(--ui-text-primary);--qp-mut:var(--ui-text-tertiary);--qp-bd:var(--ui-stroke-secondary);--qp-cd:var(--ui-bg-secondary,transparent);
--qp-off:color-mix(in srgb,var(--qp-fg) 8%,transparent);--qp-used:color-mix(in srgb,var(--qp-bad) 20%,transparent);
--qp-mono:ui-monospace,"SF Mono","JetBrains Mono",Menlo,monospace;--qp-sans:-apple-system,BlinkMacSystemFont,"SF Pro Display","Inter",system-ui,sans-serif}
@supports (color:light-dark(Canvas,CanvasText)){.qp-root,.qp-chip,.qp-pop{--qp-used:light-dark(color-mix(in srgb,var(--qp-bad) 32%,transparent),color-mix(in srgb,var(--qp-bad) 20%,transparent))}}
.qp-h-good{--qp-h:var(--qp-good)}.qp-h-mid{--qp-h:var(--qp-mid)}.qp-h-bad{--qp-h:var(--qp-bad)}.qp-h-none{--qp-h:var(--qp-mut)}
.qp-ico{width:18px;height:18px;display:inline-flex;flex:none;color:var(--qp-fg)}.qp-ico svg{width:100%;height:100%;display:block}
.qp-ico.qp-letter{align-items:center;justify-content:center;font:600 11px var(--qp-sans);color:var(--qp-mut)}
.qp-chip{display:inline-flex;gap:16px;align-items:center;height:100%;padding:0 8px;border:0;border-radius:6px;background:transparent;color:var(--qp-mut);font:inherit;font-size:0.6875rem;font-variant-numeric:tabular-nums;cursor:pointer}
.qp-chip:hover{background:color-mix(in srgb,var(--qp-fg) 8%,transparent);color:var(--qp-fg)}
.qp-ci{display:inline-flex;gap:5px;align-items:center}.qp-ci .qp-ico{width:12px;height:12px}
.qp-ci.qp-h-bad .qp-pct{color:var(--qp-bad)}.qp-ci.qp-h-mid .qp-pct{color:var(--qp-mid)}
.qp-chip.qp-old>:not(.qp-tipc){opacity:.6}.qp-warn{color:var(--qp-mid)}
.qp-bat{position:relative;display:inline-flex;gap:1px;width:24px;height:11px;padding:1.5px;border:1.5px solid color-mix(in srgb,var(--qp-fg) 38%,transparent);border-radius:3px;box-sizing:border-box;margin-right:2px}
.qp-bat::after{content:"";position:absolute;right:-4px;top:2.5px;width:2px;height:3px;border-radius:0 1px 1px 0;background:color-mix(in srgb,var(--qp-fg) 38%,transparent)}
.qp-bat i{flex:1;border-radius:.5px;background:transparent}.qp-bat i.qp-l{background:var(--qp-h)}
.qp-bat-none{opacity:.5}
.qp-pct{color:var(--qp-fg)}.qp-ci.qp-h-none .qp-pct{color:var(--qp-mut)}
.qp-chip.qp-busy .qp-bat i{animation:qp-cell .9s steps(1) infinite;animation-delay:calc(var(--qp-k) * 90ms)}
.qp-chip.qp-busy .qp-pct{opacity:.55}
@keyframes qp-cell{0%,100%{}12%{background:color-mix(in srgb,var(--qp-fg) 80%,transparent)}}
@keyframes qp-pctin{from{opacity:.3;transform:translateY(2px)}to{opacity:1;transform:none}}
.qp-pct{display:inline-block;animation:qp-pctin .45s cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion:reduce){.qp-chip .qp-bat i,.qp-pct{animation:none!important}}
.qp-mono>.qp-ico{color:var(--qp-fg)}.qp-mono>.qp-ico path{fill:currentColor}
.qp-csub{display:inline-flex;gap:5px;align-items:center;margin-left:3px}
.qp-ci .qp-csub .qp-pct{color:var(--qp-h)}.qp-ci .qp-csub.qp-h-good .qp-pct{color:var(--qp-fg)}
.qp-tipc{position:fixed;left:-9999px;top:0;z-index:2147483000;display:flex;flex-direction:column;gap:7px;width:max-content;min-width:min(260px,calc(100vw - 16px));max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);box-sizing:border-box;overflow:auto;padding:10px 12px 9px;
border:1px solid var(--qp-bd);border-radius:10px;background:var(--ui-bg-elevated,var(--ui-bg-secondary,Canvas));box-shadow:var(--shadow-md,0 10px 30px color-mix(in srgb,black 45%,transparent));
font-family:var(--qp-mono);font-size:11.5px;color:var(--qp-fg);text-align:left;white-space:nowrap;pointer-events:none;
opacity:0;visibility:hidden;transform:translateY(4px);transition:opacity .14s ease,transform .14s ease,visibility 0s linear .14s}
.qp-tipc.qp-tipc-on{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:opacity .14s ease,transform .14s ease,visibility 0s}
.qp-tipc>*{flex-shrink:0}
.qp-tipc-h{display:flex;justify-content:space-between;gap:16px;padding-bottom:6px;border-bottom:1px solid var(--qp-bd);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--qp-mut)}
.qp-tipc-f{text-transform:none;letter-spacing:0}
.qp-tipc-l{display:grid;grid-template-columns:14px minmax(0,1fr) 40px 52px;gap:8px;align-items:center}
.qp-tipc-l .qp-ico{width:13px;height:13px}.qp-tipc-n{overflow:hidden;text-overflow:ellipsis}
.qp-tipc-p{text-align:right;font-weight:600;font-variant-numeric:tabular-nums;color:var(--qp-h)}.qp-tipc-l.qp-h-good .qp-tipc-p{color:var(--qp-fg)}
.qp-tipc-r{text-align:right;color:var(--qp-mut);font-variant-numeric:tabular-nums}
.qp-tipc-t{color:var(--qp-mid);white-space:normal;max-width:300px}
.qp-tipc-k{padding-top:6px;border-top:1px solid var(--qp-bd);font-size:10px;color:var(--qp-mut)}
@media (prefers-reduced-motion:reduce){.qp-tipc,.qp-tipc.qp-tipc-on{transition:none;transform:none}}
`

const PAGE_CSS = `
.qp-root{height:100%;overflow-y:auto;padding:16px;box-sizing:border-box;font-family:var(--qp-mono);color:var(--qp-fg);container-type:inline-size;outline:none}
.qp-root *{box-sizing:border-box}
.qp-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px}
.qp-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.qp-fresh{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--qp-mut)}.qp-fresh.qp-stale{color:var(--qp-mid)}
.qp-seg{display:inline-flex;border:1px solid var(--qp-bd);border-radius:9px;overflow:hidden}
.qp-seg button{font:inherit;font-size:11px;letter-spacing:.08em;text-transform:uppercase;padding:7px 12px;background:transparent;color:var(--qp-mut);border:0;cursor:pointer}
.qp-seg button[aria-pressed=true]{color:var(--qp-fg);background:color-mix(in srgb,var(--qp-fg) 9%,transparent)}
.qp-lbl{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--qp-mut)}
.qp-legend{display:flex;gap:12px;font-size:10px;color:var(--qp-mut);margin:-4px 0 12px;flex-wrap:wrap}
.qp-legend b{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.qp-notes{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
.qp-note{display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:11px;line-height:1.5;padding:8px 12px;border:1px solid var(--qp-bd);border-radius:10px;color:var(--qp-mut);overflow-wrap:anywhere}
.qp-setup{display:flex;flex-direction:column;gap:6px;min-width:0}.qp-cmd{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.qp-cmd code{font-family:var(--qp-mono,ui-monospace,monospace);font-size:11px;padding:3px 7px;border:1px solid var(--qp-bd);border-radius:6px;color:var(--qp-fg);user-select:all}
.qp-note.qp-t-error{color:var(--qp-fg);border-color:color-mix(in srgb,var(--qp-bad) 70%,var(--qp-bd));background:color-mix(in srgb,var(--qp-bad) 6%,transparent)}
.qp-tile{width:40px;height:40px;border-radius:11px;border:1px solid var(--qp-bd);display:grid;place-items:center;background:color-mix(in srgb,var(--qp-fg) 4%,transparent);flex:none}
.qp-tile .qp-ico{width:22px;height:22px}.qp-tile .qp-letter{font-size:15px}
.qp-num{font-family:var(--qp-sans);font-weight:300;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:.9;display:inline-flex;align-items:baseline}
.qp-num .qp-pc{font-size:.32em;font-weight:500;margin-left:.08em;color:var(--qp-mut);letter-spacing:0}
.qp-num.qp-in{animation:qp-numin .7s cubic-bezier(.2,.8,.2,1) both}
.qp-num{transition:opacity .3s,filter .3s}.qp-busy .qp-num{opacity:.45;filter:blur(1.5px)}
.qp-root.qp-busy .qp-grid:not(.qp-dim) i{animation:qp-sweep 1s linear infinite!important;animation-delay:var(--qp-sw)!important}
@keyframes qp-sweep{0%,100%{}8%{background:color-mix(in srgb,var(--qp-fg) 70%,transparent)}}
.qp-rf{display:inline-flex;gap:6px;align-items:center}.qp-rfi{display:inline-block}.qp-spin .qp-rfi{animation:qp-rot .8s linear infinite}
@keyframes qp-rot{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.qp-root.qp-busy .qp-grid i,.qp-spin .qp-rfi{animation:none!important}.qp-busy .qp-num{filter:none}}
@keyframes qp-numin{from{opacity:0;transform:translateY(10px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
.qp-st{font-size:9px;letter-spacing:.14em;padding:2px 6px;border-radius:4px;text-transform:uppercase;border:1px solid var(--qp-bd);color:var(--qp-mut);white-space:nowrap}
.qp-h-mid .qp-st.qp-hs,.qp-h-bad .qp-st.qp-hs{color:var(--qp-h);border-color:var(--qp-h)}
.qp-card{border:1px solid var(--qp-bd);border-radius:14px;background:var(--qp-cd);transition:border-color .4s,box-shadow .4s,background .4s}
.qp-card:focus-visible{outline:2px solid color-mix(in srgb,var(--qp-fg) 55%,transparent);outline-offset:2px}
.qp-card.qp-h-mid,.qp-card.qp-h-bad{border-color:color-mix(in srgb,var(--qp-h) 70%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--qp-h) 12%,transparent);background:color-mix(in srgb,var(--qp-h) 5%,var(--qp-cd))}
.qp-card.qp-h-bad{animation:qp-alarm 1.6s ease-in-out infinite}
@keyframes qp-alarm{50%{box-shadow:0 0 0 5px color-mix(in srgb,var(--qp-h) 18%,transparent)}}
.qp-grid{display:grid;gap:3px}.qp-gw{min-width:0}
.qp-tags{display:flex;flex-wrap:wrap;gap:4px}.qp-st.qp-old{color:var(--qp-mid);border-color:color-mix(in srgb,var(--qp-mid) 60%,transparent)}
.qp-grid i{background:var(--qp-off);border-radius:2px;aspect-ratio:1;transition:background .35s}
.qp-grid i.qp-l{background:var(--qp-h)}.qp-grid i.qp-u{background:var(--qp-used)}
.qp-grid.qp-go i{animation:qp-pop .34s steps(3) both;animation-delay:var(--qp-d)}
.qp-grid.qp-idle i.qp-l{animation:qp-pulse var(--qp-pp,2.6s) ease-in-out infinite;animation-delay:var(--qp-w)}
.qp-h-bad .qp-grid.qp-idle i.qp-l{--qp-pp:1.1s}
.qp-grid.qp-scan.qp-idle i{animation:qp-scan 2.75s linear infinite;animation-delay:var(--qp-s)}
@keyframes qp-pop{0%{opacity:0;transform:scale(.2)}60%{opacity:1;transform:scale(1.18)}100%{opacity:1;transform:scale(1)}}
@keyframes qp-pulse{0%,100%{opacity:1;filter:none}50%{opacity:.55;filter:brightness(1.25)}}
@keyframes qp-scan{0%,4%{background:color-mix(in srgb,var(--qp-fg) 45%,transparent)}5%,100%{background:var(--qp-off)}}
.qp-strip{display:flex;flex-direction:column;gap:8px}
.qp-row{display:grid;grid-template-columns:40px minmax(120px,1fr) 104px minmax(220px,2.3fr) 150px;gap:16px;align-items:center;padding:12px 16px;cursor:pointer}
.qp-nm{font-size:13px;display:flex;flex-direction:column;gap:5px;align-items:flex-start;min-width:0}.qp-nm .qp-st{max-width:100%;overflow:hidden;text-overflow:ellipsis}
.qp-row .qp-num{font-size:46px}
.qp-row .qp-grid{grid-template-columns:repeat(25,1fr)}
.qp-subs{grid-column:2/-1;display:flex;flex-direction:column;gap:6px;border-top:1px solid color-mix(in srgb,var(--qp-bd) 80%,transparent);padding-top:10px}
.qp-sub{display:grid;grid-template-columns:minmax(120px,1fr) 104px minmax(220px,2.3fr) 150px;gap:16px;align-items:center}
.qp-sn{display:flex;align-items:center;gap:8px;min-width:0}.qp-snm{font-size:13px;font-weight:600;color:var(--qp-fg)}
.qp-sp{display:flex;align-items:baseline;justify-content:flex-end;gap:1px;color:var(--qp-h);font-variant-numeric:tabular-nums}
.qp-spn{font-size:20px;font-weight:600;line-height:1}.qp-spu{font-size:12px;opacity:.8}
.qp-sub .qp-grid,.qp-hero .qp-sub .qp-grid{grid-template-columns:repeat(50,1fr);gap:2px}.qp-sub .qp-grid i{border-radius:1.5px}
.qp-sub.qp-h-good .qp-sp{color:var(--qp-fg)}
.qp-hero .qp-subs{grid-column:1/-1}.qp-hero .qp-sub{grid-template-columns:auto auto minmax(0,1fr);row-gap:6px;gap:12px}.qp-hero .qp-sub .qp-sn{grid-column:1;grid-row:1}.qp-hero .qp-sub .qp-sp{grid-column:2;grid-row:1;justify-content:flex-start}.qp-hero .qp-sub .qp-sw{grid-column:3;grid-row:1;text-align:right}.qp-hero .qp-sub .qp-gw{grid-column:1/-1;grid-row:2;width:100%}.qp-hero .qp-sub .qp-grid{gap:3px}
@container (max-width:760px){.qp-sub{grid-template-columns:minmax(128px,1fr) 78px minmax(140px,1.6fr) 120px;gap:12px}.qp-spn{font-size:22px}}
@container (max-width:620px){.qp-sub{grid-template-columns:100px 60px minmax(0,1fr) 104px;gap:10px}.qp-spn{font-size:18px}}
@container (max-width:459px){.qp-sub{grid-template-columns:1fr 60px}.qp-sub .qp-gw,.qp-sub .qp-sw{grid-column:1/-1}}
.qp-more{grid-column:2/-1;font-size:11px;color:var(--qp-mut);line-height:1.6;border-top:1px dashed var(--qp-bd);padding-top:8px;overflow-wrap:anywhere}
.qp-more div+div{margin-top:2px}.qp-more .qp-wl{color:var(--qp-fg)}.qp-more .qp-err{color:var(--qp-bad)}
.qp-cd{font-size:15px;white-space:nowrap;font-variant-numeric:tabular-nums}
.qp-when{font-size:10px;color:var(--qp-mut);margin-top:2px;white-space:nowrap}
.qp-dim{opacity:.4}
.qp-hero{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:center;padding:18px 20px}
.qp-hl{display:flex;flex-direction:column;gap:12px;min-width:0;align-items:flex-start}.qp-hero .qp-hl{flex-direction:row;align-items:center;gap:24px}.qp-hero .qp-hl .qp-hd{flex:1;min-width:0}.qp-hero .qp-hl .qp-cdw{text-align:right;min-width:150px}
.qp-hd{display:flex;gap:10px;align-items:center}
.qp-hero .qp-num{font-size:64px}
.qp-hero .qp-grid{grid-template-columns:repeat(50,1fr);gap:3px}.qp-hero .qp-gw{width:100%}
.qp-hero .qp-more{grid-column:1/-1}
.qp-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:8px}
.qp-tc{display:flex;gap:10px;align-items:center;padding:10px 12px;cursor:pointer;font:inherit;color:inherit;text-align:left}
.qp-tc .qp-num{font-size:26px;margin-left:auto}
.qp-tc>div{min-width:0}.qp-tc .qp-tn{font-size:11px;line-height:1.3;overflow-wrap:anywhere}.qp-tc .qp-when{white-space:normal}
.qp-tc.qp-sel{outline:1px solid color-mix(in srgb,var(--qp-fg) 40%,transparent);outline-offset:-1px}
.qp-swap{animation:qp-swap .4s steps(5) both}
@keyframes qp-swap{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
.qp-empty{font-size:12px;color:var(--qp-mut);padding:24px 4px}
.qp-pop{font-family:var(--qp-mono);font-size:12px;color:var(--qp-fg);display:flex;flex-direction:column;gap:10px;min-width:250px}
.qp-pr{display:flex;gap:8px;align-items:center}.qp-pr .qp-pn{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qp-sep{border-top:1px dashed var(--qp-bd)}
.qp-float{position:relative}.qp-floatp{position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:290px;padding:14px;background:var(--ui-bg-secondary,Canvas)}
.qp-mini{font:inherit;font-size:11px;width:22px;height:22px;border:1px solid var(--qp-bd);border-radius:5px;background:transparent;color:var(--qp-mut);cursor:pointer}
.qp-mini:disabled{opacity:.3;cursor:default}.qp-mini:not(:disabled):hover{color:var(--qp-fg)}
.qp-btn{font:inherit;font-size:11px;padding:6px 10px;border:1px solid var(--qp-bd);border-radius:9px;background:transparent;color:var(--qp-fg);cursor:pointer}
.qp-btn:disabled{opacity:.5;cursor:default}
@container (max-width:760px){.qp-row{grid-template-columns:40px minmax(128px,1fr) 78px minmax(140px,1.6fr) 120px;gap:12px;padding:12px 14px}.qp-row .qp-nm{font-size:12.5px}.qp-row .qp-num{font-size:36px}.qp-row .qp-cd{font-size:13px}.qp-row .qp-st{letter-spacing:.06em;padding:2px 5px}}
@container (max-width:620px){.qp-row{grid-template-columns:34px 100px 60px minmax(0,1fr) 104px;gap:10px;padding:10px 12px}.qp-row .qp-grid{gap:2px}.qp-row .qp-nm{min-width:0;overflow:hidden}.qp-row .qp-nm .qp-st{max-width:100%;overflow:hidden;text-overflow:ellipsis}.qp-row .qp-when{white-space:normal}.qp-row .qp-tile{width:34px;height:34px;border-radius:9px}.qp-row .qp-nm{font-size:12px;white-space:normal;gap:4px}.qp-row .qp-num{font-size:30px}.qp-row .qp-cd{font-size:12px}.qp-row .qp-when{font-size:9px}.qp-row .qp-cdw .qp-lbl{font-size:9px}.qp-row .qp-st{font-size:8.5px;letter-spacing:.04em;padding:1px 4px}}
@container (max-width:459px){.qp-row{grid-template-columns:34px 1fr 72px}.qp-row .qp-gw,.qp-row .qp-cdw,.qp-more{grid-column:1/-1}.qp-row .qp-num{font-size:34px}}
@container (max-width:487px){.qp-hero{grid-template-columns:1fr}.qp-hero .qp-hl{flex-wrap:wrap}.qp-hero .qp-grid{grid-template-columns:repeat(25,1fr)}}
@media (prefers-reduced-motion:reduce){.qp-root,.qp-root *{animation:none!important;transition:none!important}}
`

// ───────────────────────────── small UI pieces ─────────────────────────────

function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}

function reducedMotion() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function useNow(everyMs) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}

function svgNode(node, key) {
  const [tag, props, kids] = node
  return jsx(tag, { ...props, children: kids.length ? kids.map(svgNode) : undefined }, key)
}

function Logo({ name, label, small }) {
  const node = LOGOS[name]
  if (!node) {
    return jsx('span', { className: cx('qp-ico qp-letter', small && 'qp-sm'), 'aria-hidden': true, children: String(label || '?').charAt(0).toUpperCase() })
  }
  return jsx('span', { className: cx('qp-ico', small && 'qp-sm'), 'aria-hidden': true, children: svgNode(node, name) })
}

function StatusTag({ svc }) {
  return jsx('span', { className: cx('qp-st', svc.tag.alert && 'qp-hs'), children: svc.tag.text })
}

// The status tag, plus "out of date" when this service's last check failed
// and the number shown is its previous reading.
function Tags({ svc }) {
  return jsxs('span', {
    className: 'qp-tags',
    children: [jsx(StatusTag, { svc }), svc.stale ? jsx('span', { className: 'qp-st qp-old', children: 'out of date' }) : null]
  })
}

// Big number. Counts up with ease-out; animates from the old value on refresh.
function BigNumber({ value, first = true }) {
  const still = value === null || value === undefined
  const [shown, setShown] = useState(() => (still || reducedMotion() || !first ? value : 0))
  const from = useRef(still || !first ? value : 0)
  useEffect(() => {
    if (still) return undefined
    const start = Number.isFinite(from.current) ? from.current : 0
    from.current = value
    if (start === value || reducedMotion() || typeof requestAnimationFrame !== 'function') {
      setShown(value)
      return undefined
    }
    const ms = start === 0 ? 900 : 450
    const t0 = performance.now()
    let raf = 0
    const step = t => {
      const k = Math.min(1, (t - t0) / ms)
      const eased = 1 - Math.pow(1 - k, 3)
      setShown(Math.round(start + (value - start) * eased))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, still])
  if (still) {
    return jsx('span', { className: 'qp-num qp-dim', 'aria-label': 'no number', children: '—' })
  }
  return jsxs('span', {
    className: cx('qp-num', first && !reducedMotion() && 'qp-in'),
    role: 'img',
    'aria-label': `${value}% left`,
    children: [jsx('span', { 'aria-hidden': true, children: shown }), jsx('span', { className: 'qp-pc', 'aria-hidden': true, children: '%' })]
  })
}

function usageLabel(svc) {
  const left = displayPercent(svc.left)
  if (left === null) {
    return svc.state === 'soon' ? 'coming soon' : svc.state === 'unlinked' ? 'not linked' : svc.state === 'limited' ? 'limit reached' : svc.state === 'connected' ? 'connected, no usage numbers' : 'no usage numbers'
  }
  return `${100 - left}% used · ${left}% left${svc.stale ? ' (out of date)' : ''}`
}

// How many of `total` squares are "left". Never rounds a non-zero amount to 0
// squares, or a not-quite-full amount to all squares.
function leftSquares(left, total) {
  if (left === null || left === undefined) return 0
  let n = Math.round((left / 100) * total)
  if (left > 0 && n === 0) n = 1
  if (left < 100 && n === total) n = total - 1
  return n
}

// Squares: column-major, so "left" reads left to right and "used" sits on the right.
function SquareGrid({ cols, rows, svc }) {
  const total = cols * rows
  const [phase, setPhase] = useState(() => (reducedMotion() ? 'idle' : 'go'))
  useEffect(() => {
    if (phase !== 'go') return undefined
    const id = setTimeout(() => setPhase('idle'), cols * 24 + 500)
    return () => clearTimeout(id)
  }, [phase, cols])
  const n = leftSquares(svc.left, total)
  const cells = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const order = c * rows + r
      const jitter = (c * 37 + r * 53) % 90
      cells.push(
        jsx('i', {
          className: svc.left === null ? undefined : order < n ? 'qp-l' : 'qp-u',
          style: { '--qp-d': `${c * 24 + jitter}ms`, '--qp-w': `${c * 70 + r * 35}ms`, '--qp-s': `${c * 110}ms`, '--qp-sw': `${Math.round((c / cols) * 1000)}ms` }
        }, `${r}:${c}`)
      )
    }
  }
  const label = usageLabel(svc)
  const grid = jsx('div', {
    className: cx('qp-grid', phase === 'go' ? 'qp-go' : 'qp-idle', svc.state === 'unlinked' && 'qp-scan', svc.state === 'soon' && 'qp-dim'),
    role: 'img',
    'aria-label': label,
    title: Tip ? undefined : label,
    children: cells
  })
  // The wrapper is the layout item, whatever the host tooltip renders around the grid.
  return jsx('div', { className: 'qp-gw', children: Tip ? jsx(Tip, { label, children: grid }) : grid })
}

// Five-cell pixel battery for the status bar.
const BATTERY_CELLS = 5

function Battery({ left }) {
  const known = left !== null && left !== undefined
  const n = known ? leftSquares(left, BATTERY_CELLS) : 0
  const cells = []
  for (let i = 0; i < BATTERY_CELLS; i++) cells.push(jsx('i', { className: known && i < n ? 'qp-l' : undefined, style: { '--qp-k': i } }, i))
  return jsx('span', { className: cx('qp-bat', !known && 'qp-bat-none'), 'aria-hidden': true, children: cells })
}

function Countdown({ resetAt }) {
  const now = useNow(1000)
  return jsx('div', { className: 'qp-cd', children: fmtCountdown(Date.parse(resetAt) - now) })
}

function ResetBlock({ svc }) {
  if (svc.resetAt && Number.isFinite(Date.parse(svc.resetAt))) {
    return jsxs('div', {
      className: 'qp-cdw',
      children: [
        jsx('div', { className: 'qp-lbl', children: 'resets in' }),
        jsx(Countdown, { resetAt: svc.resetAt }),
        jsx('div', { className: 'qp-when', children: fmtWhen(svc.resetAt) })
      ]
    })
  }
  const text =
    svc.state === 'soon' ? 'coming soon'
    : svc.state === 'unlinked' ? 'link to track'
    : svc.state === 'connected' ? (CONNECTED_REASONS[svc.reason] || CONNECTED_REASONS.unavailable).short
    : svc.state === 'waiting' ? 'waiting for data'
    : svc.state === 'error' ? 'could not read usage'
    : svc.state === 'limited' ? 'limit reached'
    : 'no reset time'
  return jsx('div', { className: 'qp-cdw', children: jsx('div', { className: 'qp-when', children: text }) })
}

function Details({ svc }) {
  const lines = []
  for (const w of svc.windows) {
    const left = displayPercent(w.left)
    const bits = [left === null ? 'no number' : `${left}% left`, left === null ? '' : `${100 - left}% used`, w.resetAt ? `resets ${fmtWhen(w.resetAt)}` : '', w.account]
    lines.push(jsxs('div', { children: [jsx('span', { className: 'qp-wl', children: w.label }), ' · ', bits.filter(Boolean).join(' · ')] }, `w${lines.length}`))
  }
  if (svc.plan) lines.push(jsx('div', { children: `Plan: ${svc.plan}` }, 'plan'))
  if (svc.banked) lines.push(jsx('div', { children: `${svc.banked} ${svc.banked === 1 ? 'reset' : 'resets'} banked` }, 'banked'))
  if (svc.state === 'limited' || svc.tag.text === 'limited') lines.push(jsx('div', { className: 'qp-err', children: 'The usage limit has been reached.' }, 'limited'))
  const why = ERROR_TEXT[svc.error] || ERROR_TEXT.unknown
  if (svc.stale) {
    const age = Number.isFinite(svc.observedAt) ? fmtAgo(Math.max(0, Date.now() - svc.observedAt)) : 'earlier'
    lines.push(jsx('div', { className: 'qp-err', children: `Out of date: the latest check failed (${why}). This is the last good reading, from ${age}.` }, 'stale'))
  } else if (svc.error) {
    lines.push(jsx('div', { className: 'qp-err', children: `Could not read usage: ${why}.` }, 'err'))
  }
  for (const line of svc.help) lines.push(jsx('div', { children: line }, `h${lines.length}`))
  if (svc.state === 'waiting') lines.push(jsx('div', { children: 'No usage has been read yet.' }, 'wait'))
  if (!lines.length) lines.push(jsx('div', { children: 'Nothing more to show.' }, 'none'))
  return jsx('div', { className: 'qp-more', children: lines })
}

// ── Model limits (Fable, Opus …) ──
// Each sits under the main number: name, a status tag, its own smaller
// number, ONE row of 50 squares (same look as the main grid, and with the
// same gap the pairs line up with the main grid's columns), and when it
// comes back.
const SUB_SQUARES = 50

function sameTime(a, b) {
  const x = Date.parse(a || '')
  const y = Date.parse(b || '')
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= 60000
}

function subTag(left) {
  if (displayPercent(left) === 0) return 'used up'
  const h = health(left)
  return h === 'bad' ? 'low' : h === 'mid' ? 'getting low' : 'model limit'
}

function subWhen(sub, svc) {
  if (!sub.resetAt || !Number.isFinite(Date.parse(sub.resetAt))) return ''
  return sameTime(sub.resetAt, svc.resetAt) ? 'resets with the week' : `back ${fmtWhen(sub.resetAt)}`
}

// Read-out of the model limits, for the card's aria-label.
function subsLabel(svc) {
  return (svc.subs || []).map(sub => ` ${sub.name}: ${displayPercent(sub.left)}% left, ${[subTag(sub.left), subWhen(sub, svc)].filter(Boolean).join(', ')}.`).join('')
}

function SubLimit({ svc, sub }) {
  return jsxs('div', {
    className: cx('qp-sub', `qp-h-${health(sub.left)}`),
    children: [
      jsxs('div', { className: 'qp-sn', children: [jsx('span', { className: 'qp-snm', children: sub.name }), jsx('span', { className: 'qp-st qp-hs', children: subTag(sub.left) })] }),
      jsxs('div', { className: 'qp-sp', children: [jsx('span', { className: 'qp-spn', children: String(displayPercent(sub.left)) }), jsx('span', { className: 'qp-spu', children: '%' })] }),
      jsx(SquareGrid, { cols: SUB_SQUARES, rows: 1, svc: { left: sub.left, state: 'ok', stale: false } }),
      jsx('div', { className: 'qp-when qp-sw', children: subWhen(sub, svc) })
    ]
  })
}

function SubLimits({ svc }) {
  if (!svc.subs || !svc.subs.length) return null
  return jsx('div', { className: 'qp-subs', children: svc.subs.map((sub, i) => jsx(SubLimit, { svc, sub }, `${sub.name}:${i}`)) })
}

function StripRow({ svc, open, onToggle }) {
  return jsxs('div', {
    className: cx('qp-card qp-row', `qp-h-${svc.health}`, open && 'qp-open'),
    role: 'button',
    tabIndex: 0,
    'aria-expanded': open,
    'aria-label': `${svc.name}: ${usageLabel(svc)}. ${svc.tag.text}${subsLabel(svc)}`,
    'data-qp-row': svc.id,
    onClick: onToggle,
    children: [
      jsx('div', { className: cx('qp-tile', svc.state === 'soon' && 'qp-dim'), children: jsx(Logo, { name: svc.logo, label: svc.name }) }),
      jsxs('div', { className: cx('qp-nm', svc.state === 'soon' && 'qp-dim'), children: [jsx('span', { children: svc.name }), jsx(Tags, { svc })] }),
      jsx(BigNumber, { value: displayPercent(svc.left) }),
      jsx(SquareGrid, { cols: 25, rows: 4, svc }),
      jsx(ResetBlock, { svc }),
      jsx(SubLimits, { svc }),
      open ? jsx(Details, { svc }) : null
    ]
  })
}

function FocusView({ services, heroId, onPick }) {
  const hero = services.find(s => s.id === heroId) || services[0]
  const [open, setOpen] = useState(false)
  return jsxs('div', {
    children: [
      jsxs('div', {
        className: cx('qp-card qp-hero', !reducedMotion() && 'qp-swap', `qp-h-${hero.health}`),
        role: 'button',
        tabIndex: 0,
        'aria-expanded': open,
        'aria-label': `${hero.name}: ${usageLabel(hero)}. ${hero.tag.text}${subsLabel(hero)}`,
        'data-qp-row': `hero:${hero.id}`,
        style: { cursor: 'pointer' },
        onClick: () => setOpen(v => !v),
        children: [
          jsxs('div', {
            className: 'qp-hl',
            children: [
              jsxs('div', {
                className: 'qp-hd',
                children: [
                  jsx('div', { className: 'qp-tile', children: jsx(Logo, { name: hero.logo, label: hero.name }) }),
                  jsxs('div', { children: [jsx('div', { style: { fontSize: 13 }, children: hero.name }), jsx('div', { style: { marginTop: 4 }, children: jsx(Tags, { svc: hero }) })] })
                ]
              }),
              jsx(BigNumber, { value: displayPercent(hero.left) }),
              jsx(ResetBlock, { svc: hero })
            ]
          }),
          jsx(SquareGrid, { cols: 50, rows: 4, svc: hero }),
          jsx(SubLimits, { svc: hero }),
          open ? jsx(Details, { svc: hero }) : null
        ]
      }, hero.id),
      jsx('div', {
        className: 'qp-tiles',
        children: services.map(s =>
          jsxs('button', {
            type: 'button',
            className: cx('qp-card qp-tc', `qp-h-${s.health}`, s.id === hero.id && 'qp-sel'),
            'aria-pressed': s.id === hero.id,
            'aria-label': `Show ${s.name}: ${usageLabel(s)}`,
            'data-qp-row': `tile:${s.id}`,
            onClick: () => onPick(s.id),
            children: [
              jsx(Logo, { name: s.logo, label: s.name }),
              jsxs('div', { children: [jsx('div', { className: 'qp-tn', children: s.name }), jsx('div', { className: 'qp-when', children: s.left !== null ? s.plan || s.win || 'linked' : s.tag.text })] }),
              jsx(BigNumber, { value: displayPercent(s.left), first: false })
            ]
          }, s.id)
        )
      })
    ]
  })
}

function ViewToggle({ value, onChange }) {
  const options = [{ id: 'strip', label: 'Strip' }, { id: 'focus', label: 'Focus' }]
  if (SegmentedControl) return jsx(SegmentedControl, { options, value, onChange })
  return jsx('div', {
    className: 'qp-seg',
    role: 'group',
    'aria-label': 'View',
    children: options.map(o => jsx('button', { type: 'button', 'aria-pressed': value === o.id, onClick: () => onChange(o.id), children: o.label }, o.id))
  })
}

function Toggle({ checked, onChange, label }) {
  if (Switch) return jsx(Switch, { checked, onCheckedChange: v => onChange(Boolean(v)), 'aria-label': label })
  return jsx('input', { type: 'checkbox', checked, 'aria-label': label, onChange: e => onChange(Boolean(e.target.checked)) })
}

// Extra props (ref, aria-*, data-*, handlers a popover trigger injects) pass
// straight through to the real button.
function ActionButton({ title, children, ...rest }) {
  if (Button) return jsx(Button, { variant: 'outline', size: 'xs', title, 'aria-label': title, ...rest, children })
  return jsx('button', { type: 'button', className: 'qp-btn', title, 'aria-label': title, ...rest, children })
}

// Retry shares Refresh's once-a-minute floor.
function RetryButton({ query, disabled }) {
  const until = useAtomValue($cooldownUntil)
  const now = useNow(1000)
  const cooling = until > now
  return jsx(ActionButton, {
    disabled: disabled || cooling,
    title: cooling ? 'You can retry once a minute' : 'Try again',
    onClick: () => manualRefresh(query),
    children: 'Retry'
  })
}

// Other services Hermes reports as connected: shown on the page by default,
// each with its own switch (stored in `pageOff`, like the chip's prefs).
function ConnectedRows({ prefs, others }) {
  if (!others.length) return []
  return [
    jsx('div', { className: 'qp-sep' }, 'cs'),
    jsx('div', { className: 'qp-lbl', children: 'Connected in Hermes' }, 'cl'),
    ...others.map(s => {
      const shown = !prefs.pageOff.includes(s.id)
      return jsxs('div', {
        className: 'qp-pr',
        children: [
          jsx(Logo, { name: s.logo, label: s.name }),
          jsx('span', { className: cx('qp-pn', !shown && 'qp-dim'), children: s.name }),
          jsx(Toggle, {
            checked: shown,
            label: `Show ${s.name}`,
            onChange: on => {
              const off = $prefs.get().pageOff.filter(x => x !== s.id)
              setPrefs({ pageOff: on ? off : [...off, s.id] })
            }
          })
        ]
      }, `p-${s.id}`)
    })
  ]
}

function SettingsBody({ prefs, extraCount, chipChoices = [], others = [] }) {
  const rows = prefs.order.map((id, index) => {
    const def = PROVIDERS.find(p => p.id === id)
    const shown = !prefs.hidden.includes(id)
    return jsxs('div', {
      className: 'qp-pr',
      children: [
        jsx(Logo, { name: def.logo, label: def.name }),
        jsx('span', { className: cx('qp-pn', !shown && 'qp-dim'), children: def.name }),
        jsx('button', { type: 'button', className: 'qp-mini', disabled: index === 0, 'aria-label': `Move ${def.name} up`, onClick: () => setPrefs({ order: moveInOrder($prefs.get().order, id, -1) }), children: '↑' }),
        jsx('button', { type: 'button', className: 'qp-mini', disabled: index === prefs.order.length - 1, 'aria-label': `Move ${def.name} down`, onClick: () => setPrefs({ order: moveInOrder($prefs.get().order, id, 1) }), children: '↓' }),
        jsx(Toggle, {
          checked: shown,
          label: `Show ${def.name}`,
          onChange: on => {
            const hidden = $prefs.get().hidden.filter(x => x !== id)
            setPrefs({ hidden: on ? hidden : [...hidden, id] })
          }
        })
      ]
    }, id)
  })
  return jsxs('div', {
    className: 'qp-pop',
    children: [
      jsx('div', { className: 'qp-lbl', children: 'Services' }),
      ...rows,
      ...ConnectedRows({ prefs, others }),
      jsx('div', { className: 'qp-sep' }),
      jsxs('div', {
        className: 'qp-pr',
        children: [
          jsx('span', { className: 'qp-pn', children: `Other services${extraCount ? ` (${extraCount})` : ''}` }),
          jsx(Toggle, { checked: prefs.showExtras, label: 'Show other services', onChange: on => setPrefs({ showExtras: on }) })
        ]
      }),
      jsxs('div', {
        className: 'qp-pr',
        children: [
          jsx('span', { className: 'qp-pn', children: 'Status bar chip' }),
          jsx(Toggle, { checked: prefs.chip, label: 'Show the status bar chip', onChange: on => setPrefs({ chip: on }) })
        ]
      }),
      ...(prefs.chip && chipChoices.length
        ? [jsx('div', { className: 'qp-lbl', children: 'In the status bar' }, 'cl'),
          ...chipChoices.map(s => jsxs('div', {
            className: 'qp-pr',
            children: [
              jsx(Logo, { name: s.logo, label: s.name }),
              jsx('span', { className: 'qp-pn', children: s.name }),
              jsx(Toggle, {
                checked: chipShows(prefs, s),
                label: `Show ${s.name} in the status bar`,
                onChange: on => {
                  const now = $prefs.get()
                  if (s.main) {
                    const off = now.chipOff.filter(x => x !== s.id)
                    setPrefs({ chipOff: on ? off : [...off, s.id] })
                  } else {
                    const shown = now.chipOn.filter(x => x !== s.id)
                    setPrefs({ chipOn: on ? [...shown, s.id] : shown })
                  }
                }
              })
            ]
          }, `c-${s.id}`))]
        : [])
    ]
  })
}

function SettingsButton({ prefs, extraCount, chipChoices, others }) {
  const [open, setOpen] = useState(false)
  if (Popover && PopoverTrigger && PopoverContent) {
    return jsxs(Popover, {
      open,
      onOpenChange: setOpen,
      children: [
        // The trigger's child is the real button element (the SDK Button, which
        // passes ref and props through), so anchoring, focus return and ARIA work.
        jsx(PopoverTrigger, {
          asChild: true,
          children: Button
            ? jsx(Button, { variant: 'outline', size: 'xs', 'aria-label': 'Settings', children: 'Settings' })
            : jsx('button', { type: 'button', className: 'qp-btn', 'aria-label': 'Settings', children: 'Settings' })
        }),
        jsx(PopoverContent, { align: 'end', sideOffset: 6, 'aria-label': 'Usage settings', style: { width: 290, padding: 14 }, children: jsx(SettingsBody, { prefs, extraCount, chipChoices, others }) })
      ]
    })
  }
  // Fallback when the host has no Popover: a small panel that floats under the
  // button, so opening it never moves the header or the rows.
  return jsxs('div', {
    className: 'qp-float',
    children: [
      jsx(ActionButton, { title: 'Settings', 'aria-expanded': open, onClick: () => setOpen(v => !v), children: 'Settings' }),
      open ? jsx('div', { className: 'qp-card qp-floatp', role: 'group', 'aria-label': 'Usage settings', children: jsx(SettingsBody, { prefs, extraCount, chipChoices, others }) }) : null
    ]
  })
}

function Freshness({ checkedAt, fetching }) {
  const now = useNow(30000)
  const f = freshness(checkedAt, now)
  return jsx('span', {
    className: cx('qp-fresh', f.stale && 'qp-stale'),
    role: 'status',
    children: fetching ? 'checking…' : f.stale ? `${f.text} · out of date` : f.text
  })
}

function RefreshButton({ query, disabled }) {
  const until = useAtomValue($cooldownUntil)
  const now = useNow(1000)
  const cooling = until > now
  const busy = Boolean(query.isFetching)
  return jsx(ActionButton, {
    disabled: disabled || busy || cooling,
    title: cooling ? 'You can refresh once a minute' : 'Check usage now',
    onClick: () => manualRefresh(query),
    children: jsxs('span', { className: cx('qp-rf', busy && 'qp-spin'), children: [jsx('span', { className: 'qp-rfi', 'aria-hidden': true, children: '↻' }), busy ? 'Checking…' : 'Refresh'] })
  })
}

function isTyping(target) {
  const tag = String((target && target.tagName) || '').toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target && target.isContentEditable)
}

// ───────────────────────────── page ─────────────────────────────

function UsagePage() {
  const prefs = useAtomValue($prefs)
  const { query, gateway, sessionId, supported, offline, noOwner } = useUsage('page')
  const data = query.data || null
  const snapshots = data ? data.snapshots : null
  const connected = data ? data.connected || null : null
  const { services, extraCount, all } = useMemo(() => buildServices(snapshots, prefs, connected), [snapshots, prefs, connected])
  const chipChoices = useMemo(() => chipCandidates(snapshots, prefs, connected), [snapshots, prefs, connected])
  const others = useMemo(() => all.filter(s => !s.main && s.connected), [all])
  const [openRows, setOpenRows] = useState({})
  const rootRef = useRef(null)

  useEffect(() => {
    const node = rootRef.current
    if (node && typeof node.focus === 'function') node.focus({ preventScroll: true })
  }, [])

  const notices = deriveNotices({ gateway, sessionId, error: query.error, hasData: Boolean(data), supported, noOwner })
  const canRetry = !offline && Boolean(sessionId) && !noOwner && !query.isFetching

  // Shortcuts work only while the page itself or one of its rows has focus:
  // never from the body, the toolbar, a popover or a text field. Switching
  // view with F removes the focused row, so focus is put back on the matching
  // row in the new view (or on the page).
  const wantFocus = useRef(null)
  useEffect(() => {
    const root = rootRef.current
    const id = wantFocus.current
    wantFocus.current = null
    if (id === null || !root || typeof root.querySelectorAll !== 'function') return
    const rows = [...root.querySelectorAll('[data-qp-row]')]
    const named = name => rows.find(row => row.getAttribute('data-qp-row') === name)
    const pick = (id && (named(id) || named(`tile:${id}`))) || root
    if (typeof pick.focus === 'function') pick.focus({ preventScroll: true })
  }, [prefs.view])

  const handleKey = event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
    const root = rootRef.current
    const target = event.target
    if (!root || !target || typeof root.querySelectorAll !== 'function') return
    const rowId = typeof target.getAttribute === 'function' ? target.getAttribute('data-qp-row') : null
    const onRow = typeof rowId === 'string' && root.contains(target)
    if (target !== root && !onRow) return
    const key = event.key
    if (key === 'f' || key === 'F') {
      event.preventDefault()
      wantFocus.current = onRow ? rowId.replace(/^(hero|tile):/, '') : ''
      setPrefs({ view: $prefs.get().view === 'focus' ? 'strip' : 'focus' })
      return
    }
    const rows = [...root.querySelectorAll('[data-qp-row]')]
    const at = rows.indexOf(target)
    const moves = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
    if (key in moves && rows.length) {
      event.preventDefault()
      const next = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + moves[key]))
      rows[next].focus()
    } else if ((key === 'Enter' || key === ' ') && onRow && String(target.tagName).toLowerCase() !== 'button') {
      event.preventDefault()
      target.click()
    }
  }

  let stage
  if (!services.length) {
    stage = jsx('div', { className: 'qp-empty', children: 'Every service is hidden. Open Settings to show one.' })
  } else if (prefs.view === 'focus') {
    stage = jsx(FocusView, { services, heroId: prefs.hero, onPick: id => setPrefs({ hero: id }) })
  } else {
    stage = jsx('div', {
      className: 'qp-strip',
      children: services.map(svc =>
        jsx(StripRow, { svc, open: Boolean(openRows[svc.id]), onToggle: () => setOpenRows(prev => ({ ...prev, [svc.id]: !prev[svc.id] })) }, svc.id)
      )
    })
  }

  return jsxs('div', {
    className: cx('qp-root', query.isFetching && 'qp-busy'),
    ref: rootRef,
    tabIndex: -1,
    'data-qp-version': VERSION,
    onKeyDown: handleKey,
    children: [
      jsx('style', { children: BASE_CSS + PAGE_CSS }),
      jsxs('div', {
        className: 'qp-top',
        children: [
          jsx(ViewToggle, { value: prefs.view, onChange: view => setPrefs({ view }) }),
          jsxs('div', {
            className: 'qp-tools',
            children: [
              jsx(Freshness, { checkedAt: data ? data.checkedAt : NaN, fetching: Boolean(query.isFetching) }),
              jsx(RefreshButton, { query, disabled: offline || !sessionId || !supported }),
              jsx(SettingsButton, { prefs, extraCount, chipChoices, others })
            ]
          })
        ]
      }),
      jsxs('div', {
        className: 'qp-legend',
        'aria-hidden': true,
        children: [
          jsxs('span', { children: [jsx('b', { style: { background: 'var(--qp-good)' } }), 'left · 40%+'] }),
          jsxs('span', { children: [jsx('b', { style: { background: 'var(--qp-mid)' } }), 'left · under 40%'] }),
          jsxs('span', { children: [jsx('b', { style: { background: 'var(--qp-bad)' } }), 'left · under 20%'] }),
          jsxs('span', { children: [jsx('b', { style: { background: 'var(--qp-used)' } }), 'used'] })
        ]
      }),
      notices.length
        ? jsxs('div', {
            className: 'qp-notes',
            children: [
              ...notices.map(n =>
                jsxs('div', {
                  className: cx('qp-note', `qp-t-${n.tone}`),
                  role: n.tone === 'error' ? 'alert' : 'status',
                  children: [n.id === 'no-probe' ? jsx(SetupHint, {}) : jsx('span', { children: n.text }), n.retry ? jsx(RetryButton, { query, disabled: !canRetry }) : null]
                }, n.id)
              )
            ]
          })
        : null,
      stage
    ]
  })
}

// ───────────────────────────── status bar chip ─────────────────────────────

// The chip's query (every five minutes, plus a refetch on window focus once
// the numbers are over two minutes old) and its timers live in ChipBody, which
// is only mounted while the chip is switched on. Chip off = no chip polling.

// Short time-to-reset for the hover card: "42m", "5h 12m", "4d 7h".
function fmtLeftShort(ms) {
  const m = Math.round(ms / 60000)
  if (m < 60) return `${Math.max(1, m)}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

// Hover-card lines: one per service and one per model limit, in chip order.
// A service with model limits draws its logo in one color (`mono`, "all
// models"); each model limit keeps the logo's brand color (`brand`).
function cardLines(services, now) {
  const reset = at => {
    const ms = at ? Date.parse(at) - now : NaN
    return Number.isFinite(ms) && ms > 0 ? fmtLeftShort(ms) : ''
  }
  const lines = []
  for (const s of services || []) {
    const subs = s.subs || []
    const known = s.left !== null && s.left !== undefined
    lines.push({
      key: s.id,
      logo: s.logo,
      label: s.name,
      name: s.mainScope ? `${s.name} · ${s.mainScope}` : subs.length ? `${s.name} · all models` : s.name,
      health: s.health,
      pct: known ? `${displayPercent(s.left)}%` : '—',
      reset: known ? reset(s.resetAt) : s.state === 'unlinked' ? 'sign in' : 'no data',
      mono: !s.mainScope && subs.length > 0,
      brand: Boolean(s.mainScope)
    })
    subs.forEach((sub, i) => {
      lines.push({
        key: `${s.id}:${sub.name}:${i}`,
        logo: s.logo,
        label: sub.name,
        name: `${s.name} · ${sub.name}`,
        health: health(sub.left),
        pct: `${displayPercent(sub.left)}%`,
        reset: reset(sub.resetAt),
        mono: false,
        brand: true
      })
    })
  }
  return lines
}

// The chip's accessible name reads every value the card shows.
function chipLabel(lines, freshText, troubleText) {
  const values = lines.map(l => (l.pct === '—' ? `${l.name} ${l.reset}` : `${l.name} ${l.pct} left${l.reset ? `, resets in ${l.reset}` : ''}`))
  return ['Open Usage', values.join('; '), freshText, troubleText].filter(Boolean).join(' — ')
}

// Where the card goes: above the chip, right edges lined up, kept inside the
// viewport. Fixed positioning, because the Hermes status bar clips its items
// sideways (overflow-x: clip) and the plugin SDK offers no portal.
const CARD_GAP = 8
const CARD_MARGIN = 8

function cardPosition(chip, cardWidth, cardHeight, viewWidth, viewHeight) {
  // A chip scrolled out of view gets no card (it would cover something else).
  if (chip.top >= viewHeight || chip.bottom <= 0) return null
  const width = Math.min(cardWidth, Math.max(0, viewWidth - 2 * CARD_MARGIN))
  const height = Math.min(cardHeight, Math.max(0, viewHeight - 2 * CARD_MARGIN))
  const clamp = (value, max) => Math.max(CARD_MARGIN, Math.min(value, max))
  const left = clamp(chip.right - width, viewWidth - width - CARD_MARGIN)
  const above = chip.top - CARD_GAP - height
  const top = clamp(above >= CARD_MARGIN ? above : chip.bottom + CARD_GAP, viewHeight - height - CARD_MARGIN)
  return { left, top, width, height }
}

function ChipCard({ lines, freshText, troubleText, pos, cardRef }) {
  return jsxs('span', {
    ref: cardRef,
    className: cx('qp-tipc', pos && 'qp-tipc-on'),
    'aria-hidden': true,
    style: pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : undefined,
    children: [
      jsxs('span', { className: 'qp-tipc-h', children: [jsx('span', { children: 'Usage left' }), jsx('span', { className: 'qp-tipc-f', children: freshText })] }, 'head'),
      ...lines.map(l =>
        jsxs('span', {
          className: cx('qp-tipc-l', `qp-h-${l.health}`, l.mono && 'qp-mono'),
          children: [
            jsx(Logo, { name: l.logo, label: l.label }),
            jsx('span', { className: 'qp-tipc-n', children: l.name }),
            jsx('span', { className: 'qp-tipc-p', children: l.pct }),
            jsx('span', { className: 'qp-tipc-r', children: l.reset })
          ]
        }, l.key)
      ),
      troubleText ? jsx('span', { className: 'qp-tipc-t', children: troubleText }, 'trouble') : null,
      jsx('span', { className: 'qp-tipc-k', children: 'Click to open Usage' }, 'hint')
    ]
  })
}

// The card opens on hover and on keyboard focus, not on a mouse click's focus.
function keyboardFocus(el) {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

function StatusChip() {
  const prefs = useAtomValue($prefs)
  return prefs.chip ? jsx(ChipBody, { prefs }) : null
}

function ChipBody({ prefs }) {
  const { query, gateway, sessionId, supported, noOwner } = useUsage('chip')
  const now = useNow(60000)
  const [pos, setPos] = useState(null)
  const cardRef = useRef(null)
  const chipRef = useRef(null)
  const data = query.data || null
  const linked = chipServices(data ? data.snapshots : null, prefs, data ? data.connected || null : null)
  const f = freshness(data ? data.checkedAt : NaN, now)
  const notices = deriveNotices({ gateway, sessionId, error: query.error, hasData: Boolean(data), supported, noOwner })
  const trouble = notices.find(n => n.tone === 'error')
  const troubleText = trouble ? trouble.text : f.stale ? 'These numbers are out of date.' : ''
  const freshText = f.known ? f.text : ''
  const lines = cardLines(linked, now)
  const open = el => {
    if (!el || !lines.length || typeof window === 'undefined' || typeof el.getBoundingClientRect !== 'function') return
    chipRef.current = el
    const box = cardRef.current && cardRef.current.getBoundingClientRect()
    setPos(cardPosition(el.getBoundingClientRect(), box ? box.width : 280, box ? box.height : 160, window.innerWidth, window.innerHeight))
  }
  const close = () => setPos(null)
  // Viewport resize/external scroll closes the card. Content can grow during
  // a refresh while it is open, so remeasure and clamp that change in place.
  const shown = Boolean(pos)
  useEffect(() => {
    if (!shown || typeof window === 'undefined') return undefined
    const hide = event => {
      // Internal card scrolling must not close an oversized list.
      if (event.type === 'scroll' && cardRef.current && cardRef.current.contains(event.target)) return
      setPos(null)
    }
    window.addEventListener('resize', hide)
    window.addEventListener('scroll', hide, true)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const card = cardRef.current
      const chip = chipRef.current
      if (!card || !chip) return
      const box = card.getBoundingClientRect()
      const next = cardPosition(chip.getBoundingClientRect(), box.width, box.height, window.innerWidth, window.innerHeight)
      setPos(prev => !prev || (next && prev.left === next.left && prev.top === next.top) ? prev : next)
    }) : null
    if (observer && cardRef.current) observer.observe(cardRef.current)
    return () => {
      if (observer) observer.disconnect()
      window.removeEventListener('resize', hide)
      window.removeEventListener('scroll', hide, true)
    }
  }, [shown])
  return jsxs('button', {
    type: 'button',
    className: cx('qp-chip', (f.stale || trouble) && 'qp-old', query.isFetching && 'qp-busy'),
    'aria-label': chipLabel(lines, freshText, troubleText),
    onMouseEnter: e => open(e.currentTarget),
    onMouseLeave: close,
    onFocus: e => {
      if (keyboardFocus(e.currentTarget)) open(e.currentTarget)
    },
    onBlur: close,
    onClick: () => {
      close()
      if (typeof sdk.haptic === 'function') sdk.haptic('tap')
      setPrefs({ view: 'focus' })
      if (typeof host.navigate === 'function') host.navigate(ROUTE)
    },
    children: [
      jsx('style', { children: BASE_CSS }, 'css'),
      ...(linked.length
        ? linked.map(s =>
            jsxs('span', {
              className: cx('qp-ci', `qp-h-${s.health}`, !s.mainScope && s.subs.length > 0 && 'qp-mono'),
              children: [
                jsx(Logo, { name: s.logo, label: s.name }),
                jsx(Battery, { left: s.left }),
                jsx('span', { className: 'qp-pct', children: s.left === null ? '—' : `${displayPercent(s.left)}%` }, `p${s.left}`),
                // Model limits: the logo in its brand color, a battery and a number. No name.
                ...s.subs.map((sub, i) =>
                  jsxs('span', {
                    className: cx('qp-csub', `qp-h-${health(sub.left)}`),
                    children: [jsx(Logo, { name: s.logo, label: sub.name }), jsx(Battery, { left: sub.left }), jsx('span', { className: 'qp-pct', children: `${displayPercent(sub.left)}%` }, `p${sub.left}`)]
                  }, `sub:${sub.name}:${i}`)
                )
              ]
            }, s.id)
          )
        : [jsx('span', { children: 'usage —' }, 'none')]),
      lines.length ? jsx(ChipCard, { lines, freshText, troubleText, pos, cardRef }, 'card') : null,
      trouble || f.stale ? jsx('span', { className: 'qp-warn', 'aria-hidden': true, children: '!' }, 'warn') : null
    ]
  })
}

// ───────────────────────────── registration ─────────────────────────────

export default {
  id: PLUGIN_ID,
  name: PLUGIN_NAME,
  description: 'How much of each AI subscription is left, at a glance. Needs the Reset Watch plugin for its data.',
  version: VERSION,
  register(ctx) {
    usageAttempts.clear()
    storage = ctx.storage || null
    $prefs.set(normalizePrefs(stored('prefs', null)))
    const open = () => {
      if (typeof host.navigate === 'function') host.navigate(ROUTE)
    }
    const contributions = [
      { id: 'page', area: ROUTES_AREA || 'routes', data: { path: ROUTE }, render: () => jsx(UsagePage, {}) },
      { id: 'nav', area: SIDEBAR_NAV_AREA || 'sidebar.nav', order: 61, data: { path: ROUTE, label: 'Usage', codicon: 'pulse' } },
      {
        id: 'open',
        area: PALETTE_AREA || 'palette',
        data: { id: `${PLUGIN_ID}.open`, label: 'Open Usage', keywords: ['usage', 'quota', 'limits', 'reset', 'subscription', 'claude', 'codex', 'grok'], run: open }
      },
      { id: 'chip', area: (STATUSBAR_AREAS && STATUSBAR_AREAS.right) || 'statusBar.right', order: 100, render: () => jsx(StatusChip, {}) }
    ]
    if (typeof ctx.registerMany === 'function') ctx.registerMany(contributions)
    else contributions.forEach(c => ctx.register(c))
    if (typeof ctx.onDispose === 'function') ctx.onDispose(() => { storage = null })
  }
}

// Exposed for the unit tests and the visual harness only. The app ignores it.
export const __internals = {
  PROVIDERS, PROBE_RELATIVE_PATHS, PROBE_SLICE, STALE_AFTER_MS, REFRESH_FLOOR_MS, PAGE_POLL_MS, CHIP_POLL_MS, CHIP_FOCUS_STALE_MS, LOGOS,
  isScopedWindow, cardLines, chipLabel, cardPosition, ChipCard, subTag, subWhen, sameTime,
  clampPercent, remainingFromUsed, health, healthLabel, fmtCountdown, fmtWhen, fmtAgo, freshness, providerKey,
  chipServices, chipCandidates, noticeKind, NOTICE_TEXT, Battery, SetupHint, SETUP_COMMAND, slimSnapshots, normalizePrefs, moveInOrder, mostConstraining, bankedResets, buildServices, probeNotes, deriveNotices,
  leftSquares, hermesHomeFromConfig, hermesHomeCandidates, shellSafe, quoteShell, safeHome, probePythonCandidates,
  probePathCandidates, buildProbeCommand, probeFailureKind, shellExec, pinnedPage, probeUsage, fetchUsage, normalizeCache,
  manualRefresh, setPrefs, displayPercent, errorCategory, mergeRun, cacheKey, scopeId, queryKeyFor, resolveScope, readScope,
  usageDue, usagePollDelay,
  readCache, requesterFor, probeCrash, incompleteProviders, useUsage, RetryButton, ChipBody, UsagePage, StatusChip, StripRow, FocusView, $prefs, $cooldownUntil,
  shortWindow, connectedKey, connectedReason, CONNECTED_REASONS, normalizeConnected, parseConnected, fetchConnected, connectedFor, readConnected,
  connectedCacheKey, connectedTriedKey, loadConnected, connectedDue, pageShows, SettingsBody, CONNECTED_RETRY_MS
}
