// Chats live in IndexedDB, settings in localStorage. Keys stay in this tab unless "remember" is on.
// Nothing here talks to the network.

export const DEFAULTS = {
  a: null, b: null, roleA: 'plain', roleB: 'plain', lead: 'a', mode: 'both', view: 'read', blind: false,
  stars: [], custom: [], roles: [], instructions: '', length: 'normal', language: '', memory: 24000, temperature: '',
  theme: 'system', rivers: 'sangam', size: 17, width: 'full', answers: 'columns', split: 50, font: 'clean', motion: 'system',
  enter: true, sidebar: true, remember: false, votes: [], welcomed: false,
}

const read = (store, key, fallback) => { try { return JSON.parse(store.getItem(key)) ?? fallback } catch { return fallback } }
const write = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); return true } catch { return false } }

export const settings = { ...DEFAULTS, ...read(localStorage, 'sangama.settings', {}) }
export const keys = { ...read(localStorage, 'sangama.keys', {}), ...read(sessionStorage, 'sangama.keys', {}) }
export const usage = read(localStorage, 'sangama.usage', {})
export const catalog = read(localStorage, 'sangama.catalog', {})      // provider id -> [{id, name, free}]

const listeners = {}
export const on = (name, f) => { (listeners[name] ||= []).push(f) }
export const emit = (name, ...args) => { for (const f of listeners[name] || []) f(...args) }

export function set(changes) {
  Object.assign(settings, changes)
  write(localStorage, 'sangama.settings', settings)
  emit('settings', changes)
}

export function setKey(id, key) {
  if (key) keys[id] = key; else delete keys[id]
  saveKeys(); emit('settings', { keys: true })
}
export function saveKeys() {
  write(sessionStorage, 'sangama.keys', keys)
  if (settings.remember) write(localStorage, 'sangama.keys', keys); else localStorage.removeItem('sangama.keys')
}

const today = () => new Date().toLocaleDateString('sv')
export const usedToday = id => usage[today()]?.[id] || 0
export function count(id) {
  const day = usage[today()] ||= {}
  day[id] = (day[id] || 0) + 1
  for (const d of Object.keys(usage).sort().slice(0, -30)) delete usage[d]
  write(localStorage, 'sangama.usage', usage); emit('usage')
}
export function saveCatalog(id, list) { catalog[id] = list; write(localStorage, 'sangama.catalog', catalog); emit('catalog', id) }

let opening
const db = () => opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('sangama', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('chats', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
async function tx(mode, work) {
  const d = await db()
  return new Promise((ok, no) => {
    const t = d.transaction('chats', mode), r = work(t.objectStore('chats'))
    t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error)
  })
}

export const chats = {}                                             // everything, by id
export let chat = null
export function open(id) { chat = chats[id] || null; emit('open') }
export const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
export const blank = () => ({ id: id(), title: 'New chat', at: Date.now(), changed: Date.now(), turns: {}, cur: '', part: 'both' })

export async function load() {
  for (const c of await tx('readonly', s => s.getAll())) {
    // A tab that was closed mid-answer leaves work that nobody is doing any more
    for (const t of Object.values(c.turns)) for (const a of [...(t.answers || []), ...(t.reviews || []), t.final, t.map]) if (a?.status === 'live') { a.status = 'stopped'; a.error = 'Stopped: the page was closed.' }
    chats[c.id] = c
  }
}
export async function save(c = chat) {
  if (!c) return
  c.changed = Date.now(); chats[c.id] = c
  try { await tx('readwrite', s => s.put(c)) } catch (e) { emit('trouble', 'This chat could not be saved: ' + (e?.message || 'storage is unavailable') + '. Export it from Settings before you close the page.') }
  emit('list')
}
export async function remove(idGone) { delete chats[idGone]; await tx('readwrite', s => s.delete(idGone)); emit('list') }

export const backup = () => ({ app: 'sangama', version: 1, exported: new Date().toISOString(), settings, chats: Object.values(chats) })

// A backup is somebody's file: take only the shapes this app uses
export function cleanChat(c) {
  if (!c || typeof c.id !== 'string' || typeof c.title !== 'string' || typeof c.turns !== 'object' || !c.turns) return null
  const text = v => typeof v === 'string' ? v : ''
  const num = v => Number.isFinite(v) ? v : 0
  const answer = a => a && typeof a === 'object' ? { slot: text(a.slot), provider: text(a.provider), model: text(a.model), role: text(a.role), text: text(a.text), error: text(a.error), status: a.status === 'done' ? 'done' : 'failed', ms: num(a.ms), cut: !!a.cut } : undefined
  const turns = {}
  for (const [k, t] of Object.entries(c.turns)) {
    if (!t || typeof t.q !== 'string' || k === '__proto__') continue
    turns[k] = {
      id: k, parent: text(t.parent), from: text(t.from) || 'both', q: t.q, at: num(t.at), mode: ['both', 'meeting', 'map'].includes(t.mode) ? t.mode : 'both',
      dx: num(t.dx), dy: num(t.dy), fold: !!t.fold, vote: text(t.vote), hidden: !!t.hidden, sample: !!t.sample,
      files: (Array.isArray(t.files) ? t.files : []).map(f => ({ name: text(f?.name), text: text(f?.text) })),
      answers: (Array.isArray(t.answers) ? t.answers : []).map(answer).filter(Boolean),
      reviews: (Array.isArray(t.reviews) ? t.reviews : []).map(answer).filter(Boolean),
    }
    if (t.final) turns[k].final = answer(t.final)
    if (t.map) turns[k].map = answer(t.map)
    if (Array.isArray(t.cards)) turns[k].cards = t.cards.map(x => ({ title: text(x?.title), text: text(x?.text) }))
  }
  // Every turn needs a parent that exists, and no loops
  for (const t of Object.values(turns)) {
    const seen = new Set([t.id])
    for (let p = t; p; p = turns[p.parent]) if (p.parent && (!turns[p.parent] || seen.has(p.parent))) { p.parent = '' } else seen.add(p.parent)
  }
  return { id: c.id, title: c.title.slice(0, 200), at: num(c.at), changed: num(c.changed), turns, cur: turns[c.cur] ? c.cur : Object.keys(turns).pop() || '', part: 'both' }
}
