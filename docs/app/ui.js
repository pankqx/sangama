// Small pieces every view uses
import { settings } from './store.js'
import { provider } from './ai.js'

export function h(tag, props, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'data') Object.assign(e.dataset, v)
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v
    else if (k === 'value') e.value = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false))
  return e
}
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use')
  u.setAttribute('href', 'app/icons.svg#' + name); s.append(u); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true')
  return s
}
export const button = (label, act, props = {}) => h('button', { type: 'button', onclick: act, ...props, class: 'button ' + (props.class || '') }, props.icon && icon(props.icon), h('span', null, label))
export const iconButton = (name, label, act, props = {}) => h('button', { type: 'button', title: label, 'aria-label': label, onclick: act, ...props, class: 'icon-button ' + (props.class || '') }, icon(name))

const art = {}
export async function drawing(name) {                                // our own SVG files, inlined so CSS can move their parts
  art[name] ||= fetch(`art/${name}.svg`).then(r => r.text())
  const d = new DOMParser().parseFromString(await art[name], 'image/svg+xml').documentElement
  d.setAttribute('aria-hidden', 'true')
  return document.importNode(d, true)
}

let bar, timer
export function toast(text, action, act) {
  bar?.remove(); clearTimeout(timer)
  bar = h('div', { class: 'toast', role: 'status' }, h('span', null, text), action && button(action, () => { bar.remove(); act() }), iconButton('x', 'Close', () => bar.remove()))
  document.body.append(bar)
  const mine = bar
  timer = setTimeout(() => mine.remove(), action ? 9000 : Math.max(4000, text.length * 70))
}
export async function copy(text, from) {
  try { await navigator.clipboard.writeText(text) } catch { return toast('The browser did not allow copying. Select the text and press Ctrl+C.') }
  if (from) { const label = from.querySelector('span') || from, was = label.textContent; if (was === 'Copied') return; label.textContent = 'Copied'; setTimeout(() => { label.textContent = was }, 1400) } else toast('Copied')
}
export function download(name, content, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }))
  h('a', { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function dialog(cls, ...kids) {
  const d = h('dialog', { class: cls, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close() } }, h('div', { class: 'dialog-body' }, ...kids))
  document.body.append(d); d.showModal()
  return d
}
export function sure(title, text, yes) {
  return new Promise(done => {
    let ok = false
    const d = dialog('small', h('h2', null, title), h('p', null, text), h('div', { class: 'row end' }, button('Cancel', () => d.close()), button(yes, () => { ok = true; d.close() }, { class: 'main' })))
    d.addEventListener('close', () => done(ok))
  })
}
export function menu(anchor, items) {
  document.querySelector('.menu')?.remove()
  const m = h('div', { class: 'menu', popover: 'auto', role: 'menu' }, items.filter(Boolean).map(i => h('button', { type: 'button', role: 'menuitem', class: i.on ? 'on' : '', onclick: () => { m.hidePopover(); i.act() } }, i.icon && icon(i.icon), h('span', null, i.name, i.note && h('small', null, i.note)), i.on && icon('check'))))
  m.addEventListener('toggle', e => { if (e.newState === 'closed') { m.remove(); anchor.isConnected && anchor.focus({ preventScroll: true }) } })
  document.body.append(m); m.showPopover()
  const r = anchor.getBoundingClientRect(), w = m.offsetWidth, t = m.offsetHeight
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'
  m.style.top = Math.max(8, r.bottom + t + 6 > innerHeight ? r.top - t - 6 : r.bottom + 6) + 'px'
  const list = [...m.querySelectorAll('button')]
  list[0]?.focus()
  m.onkeydown = e => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step) { e.preventDefault(); list[(list.indexOf(document.activeElement) + step + list.length) % list.length].focus() } }
}

export const shortModel = m => String(m || '').split('/').pop().replace(/:free$/, '')
export const nameOf = (a, turn) => turn?.hidden && !turn.vote ? (a.slot === 'b' ? 'Right river' : 'Left river') : a.provider === 'sample' ? a.model : shortModel(a.model)
export const makerOf = (a, turn) => turn?.hidden && !turn.vote ? 'hidden until you vote' : a.provider === 'sample' ? 'sample' : provider(a.provider)?.name || ''
export const seconds = ms => ms ? (ms < 9950 ? (ms / 1000).toFixed(1) : Math.round(ms / 1000)) + ' s' : ''
export const calm = () => settings.motion === 'off' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches)
