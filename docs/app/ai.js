// One question to one model, streamed. A failure is thrown with the maker's own words; nothing is
// retried and no other model steps in.
import { settings, keys, count, saveCatalog, catalog } from './store.js'

const mark = document.querySelector('meta[name=launcher]')?.content || ''
export const TOKEN = mark === 'SESSION_' + 'TOKEN' ? '' : mark        // filled in by chat.py
export const local = !!TOKEN
export const PROVIDERS = []

export async function loadProviders() {
  PROVIDERS.push(...await (await fetch('providers.json')).json())
  if (!local) return
  try {
    const found = await (await fetch('/status')).json()
    const cli = [['claude', 'Claude Code', 'Uses the Claude subscription you are signed in to on this computer.'], ['gpt', 'Codex', 'Uses the ChatGPT subscription you are signed in to on this computer.']]
    PROVIDERS.unshift(...cli.map(([member, name, note]) => ({ id: 'cli-' + member, member, name, note, kind: 'cli', tier: 'plan', nokey: true, model: found[member].model, installed: found[member].installed })))
    for (const p of PROVIDERS) if (p.kind === 'cli') catalog[p.id] = p.installed ? [{ id: p.model, name: p.model }] : []
  } catch { /* the launcher was stopped; calls will say so */ }
}
export const provider = id => PROVIDERS.find(p => p.id === id) || settings.custom.find(p => p.id === id)
export const everyProvider = () => [...PROVIDERS, ...settings.custom]
export const connected = p => p.kind === 'cli' ? !!p.installed : p.nokey ? (catalog[p.id] || []).length > 0 : !!keys[p.id]

// Reads "data:" lines however the network cuts them up
export function sse(onData) {
  let rest = ''
  return chunk => {
    const lines = (rest + chunk).split(/\r?\n/)
    rest = lines.pop()
    for (const l of lines) if (l.startsWith('data:')) onData(l.slice(5).trim())
  }
}

function target(p, path) {
  const headers = { 'Content-Type': 'application/json' }
  const key = keys[p.id] || ''
  if (local && !p.custom) {
    if (key) headers['X-Key'] = key
    headers['X-Sangama'] = TOKEN
    return { url: `/proxy/${p.id}/${path}`, headers }
  }
  if (p.kind === 'anthropic') Object.assign(headers, { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' })
  else if (key) headers.Authorization = 'Bearer ' + key
  return { url: path === 'models' && p.models ? p.models : p.base.replace(/\/+$/, '') + '/' + path, headers }
}

function sayWhy(status, body, p, headers) {
  let said = ''
  try { let d = JSON.parse(body); if (Array.isArray(d)) d = d[0]; said = d.error?.message || d.message || d.detail || (typeof d.error === 'string' ? d.error : '') } catch { /* not JSON */ }
  said = String(typeof said === 'string' ? said : JSON.stringify(said)).slice(0, 400)
  const wait = headers?.get('retry-after')
  const lead = status === 401 || status === 403 ? `${p.name} refused the key.`
    : status === 402 ? `${p.name} says there is no credit left.`
    : status === 404 ? `${p.name} does not know this model or address.`
    : status === 413 ? `This was too long for ${p.name}. Lower “How much it remembers” in Settings, or start a new topic.`
    : status === 429 ? `${p.name}’s limit is reached.${wait ? ` Try again in ${wait} seconds.` : ' Try again later or pick another model.'}`
    : status >= 500 ? `${p.name} is having trouble (${status}).` : `${p.name} answered with an error (${status}).`
  return new Error(said ? `${lead} It said: ${said}` : lead)
}

async function call(p, path, options) {
  const { url, headers } = target(p, path)
  let r
  try { r = await fetch(url, { ...options, headers, referrerPolicy: 'no-referrer', credentials: local ? 'same-origin' : 'omit' }) }
  catch (e) {
    if (e.name === 'AbortError') throw e
    if (local && !p.custom) throw new Error('The local Sangama program is not running any more. Start python3 chat.py again and reload.')
    throw new Error(!navigator.onLine ? 'You are offline.' : p.web ? `${p.name} could not be reached. Check your connection or a blocker extension.`
      : `${p.name} could not be reached from a web page. It probably does not allow that. The local version of Sangama can reach it: see Settings, On your computer.`)
  }
  if (!r.ok) throw sayWhy(r.status, await r.text().catch(() => ''), p, r.headers)
  return r
}

const NOT_CHAT = /embed|whisper|tts|speech|audio|image|imagen|veo|lyria|rerank|moderation|guard|dall-e|sora|transcri|realtime|aqa|robotics|computer-use|ocr/i
export function readModels(d) {
  const list = Array.isArray(d) ? d : d.data || d.models || []
  return list.map(m => {
    if (typeof m === 'string') m = { id: m }
    const mid = String(m.id || m.name || '').replace(/^models\//, '')
    const price = m.pricing
    return { id: mid, name: String(m.display_name || (m.id && m.name) || mid), free: /:free$/.test(mid) || (!!price && +price.prompt === 0 && +price.completion === 0) }
  }).filter(m => m.id && !NOT_CHAT.test(m.id)).sort((x, y) => y.free - x.free || x.id.localeCompare(y.id))
}
export async function refresh(p) {
  if (p.kind === 'cli') return catalog[p.id]
  const list = readModels(await (await call(p, 'models', {})).json())
  if (!list.length) throw new Error(`${p.name} sent no list of chat models. You can still type a model’s name when you pick one.`)
  saveCatalog(p.id, list)
  return list
}

export async function ask({ provider: pid, model, system, messages, signal, onText, onThink }) {
  const p = provider(pid)
  if (!p) throw new Error('This connection no longer exists. Pick another model.')
  if (p.kind === 'cli') return askCli(p, system, messages, signal)
  if (!p.nokey && !p.custom && !keys[pid]) throw new Error(`Add your ${p.name} key in Settings first.`)
  const warm = settings.temperature === '' ? {} : { temperature: +settings.temperature }
  let path = 'chat/completions', body
  if (p.kind === 'anthropic') { path = 'messages'; body = { model, max_tokens: 16000, system, messages, stream: true, ...warm } }
  else {
    // Gemma has no system role: put the instructions in front of the first question
    const list = /gemma/i.test(model) ? messages.map((m, i) => i ? m : { ...m, content: system + '\n\n' + m.content }) : [{ role: 'system', content: system }, ...messages]
    body = { model, messages: list, stream: true, ...warm }
  }
  count(pid)
  const r = await call(p, path, { method: 'POST', body: JSON.stringify(body), signal })
  let text = '', ended = '', trouble = ''
  const take = sse(line => {
    if (line === '[DONE]') { ended ||= 'stop'; return }
    let d; try { d = JSON.parse(line) } catch { return }
    if (d.error) { trouble = d.error.message || 'The answer broke off.'; return }
    if (p.kind === 'anthropic') {
      if (d.delta?.text) onText?.(text += d.delta.text)
      else if (d.delta?.thinking) onThink?.()
      if (d.delta?.stop_reason) ended = d.delta.stop_reason
      return
    }
    const c = d.choices?.[0]
    if (!c) return
    const piece = c.delta?.content ?? c.message?.content
    if (typeof piece === 'string' && piece) onText?.(text += piece)
    else if (c.delta?.reasoning || c.delta?.reasoning_content) onThink?.()
    if (c.finish_reason) ended = c.finish_reason
  })
  const reader = r.body.getReader(), decode = new TextDecoder()
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; take(decode.decode(value, { stream: true })) } }
  catch (e) { if (e.name === 'AbortError') throw e; trouble ||= 'The connection dropped before the answer was finished.' }
  take(decode.decode() + '\n')
  if (trouble) throw Object.assign(new Error(`${p.name}: ${String(trouble).slice(0, 400)}`), { text })
  if (!text.trim()) throw new Error(/filter|refusal|safety/i.test(ended) ? `${p.name} declined to answer this.` : `${p.name} sent an empty answer.`)
  if (!ended) throw Object.assign(new Error('The connection ended before the answer was finished.'), { text })
  return { text, cut: /length|max_tokens/.test(ended) }
}

async function askCli(p, system, messages, signal) {
  count(p.id)
  const past = []
  for (let i = 0; i + 1 < messages.length; i += 2) past.push({ user: messages[i].content, answer: messages[i + 1].content })
  while (past.length > 6 || (past.length && JSON.stringify(past).length > 30000)) past.shift()
  let r
  try { r = await fetch('/ask', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-Sangama': TOKEN }, body: JSON.stringify({ member: p.member, history: past, question: system + '\n\n' + messages.at(-1).content }) }) }
  catch (e) { if (e.name === 'AbortError') throw e; throw new Error('The local Sangama program is not running any more. Start python3 chat.py again and reload.') }
  const d = await r.json().catch(() => ({}))
  if (!d.text) throw new Error(`${p.name}: ${d.error || 'no usable reply.'}`)
  return { text: d.text }
}

// OpenRouter lets people connect with a click instead of copying a key (OAuth with PKCE)
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export async function startOpenRouter() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48))), state = b64(crypto.getRandomValues(new Uint8Array(16)))
  sessionStorage.setItem('sangama.pkce', JSON.stringify({ verifier, state }))
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  const back = location.origin + location.pathname
  // The key it makes can spend at most $1 and dies after a month, in case it leaks
  location.href = 'https://openrouter.ai/auth?' + new URLSearchParams({ callback_url: back, code_challenge: challenge, code_challenge_method: 'S256', key_label: 'Sangama', limit: '1', expiration: '1-month', state })
}
export async function finishOpenRouter() {
  const q = new URLSearchParams(location.search), code = q.get('code')
  if (!code) return null
  history.replaceState(null, '', location.pathname + location.hash)
  const kept = JSON.parse(sessionStorage.getItem('sangama.pkce') || 'null')
  sessionStorage.removeItem('sangama.pkce')
  if (!kept || q.get('state') !== kept.state) throw new Error('That sign-in did not start here, so it was ignored. Try Connect again.')
  const r = await fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, referrerPolicy: 'no-referrer', body: JSON.stringify({ code, code_verifier: kept.verifier, code_challenge_method: 'S256' }) })
  const d = await r.json().catch(() => ({}))
  if (!d.key) throw new Error('OpenRouter did not hand over a key. Try again, or paste one.')
  return d.key
}
