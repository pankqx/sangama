// The map view: camera, picking, dragging. Places come from layout.js.
import { chat, save, settings } from './store.js'
import { h, icon, iconButton, menu, nameOf, download, toast } from './ui.js'
import { arrange, bounds, rivers, childrenOf, S } from './layout.js'
import { headline, plain, toDom } from './markdown.js'
import { answerOf, pathTo } from './prompts.js'
import { busy } from './engine.js'

const NS = 'http://www.w3.org/2000/svg'
let root, world, lines, zoomText, at = {}, cam = { x: 0, y: 0, z: 1 }, hooks, mine = false, shown = ''
const cards = new Map()

export function mapView(h_) {
  hooks = h_
  lines = document.createElementNS(NS, 'svg'); lines.setAttribute('class', 'lines')
  world = h('div', { class: 'world' }, lines)
  zoomText = h('button', { type: 'button', title: 'Real size', onclick: () => zoomTo(1) }, '100%')
  root = h('div', { class: 'map', tabindex: '0', 'aria-label': 'Map of this chat. Arrow keys walk between turns.' }, world,
    h('div', { class: 'zoom' }, iconButton('minus', 'Zoom out', () => zoomTo(cam.z / 1.25)), zoomText, iconButton('plus', 'Zoom in', () => zoomTo(cam.z * 1.25)), iconButton('scan', 'See everything (F)', fit)))
  root.addEventListener('wheel', wheel, { passive: false })
  root.addEventListener('pointerdown', down)
  root.addEventListener('keydown', walk)
  new ResizeObserver(() => { if (!mine) frame() }).observe(root)
  return root
}

function camera(glide) {
  world.classList.toggle('glide', !!glide)
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`
  // Zoom changes what a card says: all of its text, then its headline and a taste, then the headline alone
  world.dataset.zoom = cam.z > .72 ? 'near' : cam.z > .4 ? 'mid' : 'far'
  zoomText.textContent = Math.round(cam.z * 100) + '%'
}
const clampZoom = z => Math.min(1.8, Math.max(.1, z))
function zoomTo(z, px = root.clientWidth / 2, py = root.clientHeight / 2, glide = true) {
  z = clampZoom(z); mine = true
  cam = { x: px - (px - cam.x) * z / cam.z, y: py - (py - cam.y) * z / cam.z, z }
  camera(glide)
}
export function fit() { show(bounds(at), 1); mine = false }
function show(b, most) {
  if (!root.clientWidth) return
  const z = clampZoom(Math.min(most, (root.clientWidth - 64) / b.w, (root.clientHeight - 88) / b.h))
  cam = { z, x: (root.clientWidth - b.w * z) / 2 - b.x * z, y: Math.max(24, (root.clientHeight - 40 - b.h * z) / 2) - b.y * z }
  camera(true)
}
// Bring the current turn into view, with its parent when both fit
function frame() {
  const b = at[chat?.cur]; if (!b) return fit()
  const p = at[chat.turns[chat.cur].parent]
  const both = p && bounds({ p, b })
  show(both && Math.min(root.clientWidth / both.w, root.clientHeight / both.h) > .62 ? both : b, .95)
}

// What follows the headline, so that it is not said twice
const rest = (text, box) => { const p = plain(text), top = box ? headline(text) : ''; return (p.startsWith(top) ? p.slice(top.length) : p).trim().slice(0, 260) }

function tile(turn, t) {
  const box = t.part === 'final' ? turn.final : t.part === 'wait' ? turn.map : /^c/.test(t.part) ? null : answerOf(turn, t.part)
  const card = box ? null : turn.cards?.[+t.part.slice(1)]
  const text = box?.text || card?.text || '', river = /^c|wait|final/.test(t.part) ? 'final' : t.part
  const on = chat.cur === turn.id && (chat.part === t.part || (chat.part === 'both' && t.part !== 'final'))
  const e = h('div', { class: `tile river-${river} ${on ? 'on' : ''} ${box?.status || ''}${card ? ' card' : ''}`, role: 'button', data: { part: t.part }, title: 'Click to ask from here. Double-click to read.' },
    h('b', null, box ? (t.part === 'final' ? 'Joint answer' : t.part === 'wait' ? 'Drawing the map' : nameOf(box, turn)) : card.title),
    h('strong', null, card ? '' : text ? headline(text) : box?.error || 'waiting'),
    h('p', null, rest(text, box)),
    h('div', { class: 'prose' }, text ? toDom(text.slice(0, 900)) : box?.error || ''))
  Object.assign(e.style, { left: t.x + 'px', top: t.y + 'px', width: t.w + 'px', height: t.h + 'px' })
  return e
}

export function renderMap(newest) {
  if (!root || !chat) return
  at = arrange(chat.turns)
  const path = new Set(pathTo(chat.turns, chat.cur).map(t => t.id))
  for (const [k, e] of cards) if (!at[k]) { e.remove(); cards.delete(k) }
  for (const [k, b] of Object.entries(at)) {
    const turn = chat.turns[k], kids = childrenOf(chat.turns, k).length
    let e = cards.get(k)
    if (!e) { e = h('div', { class: 'block', data: { id: k } }); cards.set(k, e); world.append(e) }
    e.className = 'block' + (path.has(k) ? ' path' : '') + (chat.cur === k ? ' cur' : '')
    Object.assign(e.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' })
    e.replaceChildren(h('div', { class: 'ask' }, h('span', null, turn.q || turn.files?.[0]?.name || ''), iconButton('ellipsis', 'More', ev => { ev.stopPropagation(); more(ev.currentTarget, turn) })), ...b.tiles.map(t => tile(turn, t)))
    if (kids) e.append(h('button', { type: 'button', class: 'fold', title: turn.fold ? 'Show what grew from here' : 'Fold what grew from here', onclick: () => fold(turn) }, turn.fold ? '+' + kids : icon('minus')))
  }
  const box = bounds(at)
  lines.setAttribute('viewBox', `${box.x - 40} ${box.y - 40} ${box.w + 80} ${box.h + 80}`)
  Object.assign(lines.style, { left: box.x - 40 + 'px', top: box.y - 40 + 'px', width: box.w + 80 + 'px', height: box.h + 80 + 'px' })
  lines.replaceChildren(...rivers(chat.turns, at).map(r => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', r.d); p.setAttribute('class', `river-${r.river}${path.has(r.id) ? ' path' : ''}${busy(chat.turns[r.id]) ? ' live' : ''}`); return p }))
  if (newest || shown !== chat.id) { mine = false; shown = chat.id; frame() } else camera()
}
let later
export const streamMap = () => { later ||= setTimeout(() => { later = 0; if (root?.offsetParent && !drag) renderMap() }, 300) }

const fold = turn => { turn.fold = !turn.fold; save(); renderMap() }
const more = (anchor, turn) => menu(anchor, [
  { name: 'Read this branch', icon: 'text', act: () => hooks.read(turn) },
  { name: 'Summarise this branch as a map', icon: 'map', note: '1 request', act: () => hooks.summarise(turn) },
  (turn.dx || turn.dy) && { name: 'Put back in place', icon: 'refresh-cw', act: () => { turn.dx = turn.dy = 0; save(); renderMap() } },
  { name: 'Delete with everything below', icon: 'trash-2', act: () => hooks.drop(turn) }])

function wheel(e) {
  e.preventDefault()
  const r = root.getBoundingClientRect(), k = e.deltaMode === 1 ? 18 : 1
  if (e.ctrlKey || e.metaKey) return zoomTo(cam.z * Math.exp(-e.deltaY * k * (Math.abs(e.deltaY) < 40 ? .01 : .0022)), e.clientX - r.left, e.clientY - r.top, false)
  mine = true
  cam.x -= (e.shiftKey ? e.deltaY : e.deltaX) * k; cam.y -= (e.shiftKey ? 0 : e.deltaY) * k; camera()
}

let drag = null
const fingers = new Map()
function down(e) {
  if (e.button || e.target.closest('button')) return
  const block = e.target.closest('.block'), part = e.target.closest('.tile')?.dataset.part || 'both'
  fingers.set(e.pointerId, e)
  root.setPointerCapture(e.pointerId)
  if (fingers.size === 2) { const [p, q] = [...fingers.values()]; drag = { pinch: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), z: cam.z } }
  else drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, turn: chat.turns[block?.dataset.id], part }
  const t = drag.turn; if (t) { drag.dx = t.dx || 0; drag.dy = t.dy || 0 }
  root.onpointermove = move; root.onpointerup = root.onpointercancel = up
}
function move(e) {
  if (!drag) return
  fingers.set(e.pointerId, e)
  if (drag.pinch) {
    const [p, q] = [...fingers.values()], r = root.getBoundingClientRect()
    if (q) zoomTo(drag.z * Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY) / drag.pinch, (p.clientX + q.clientX) / 2 - r.left, (p.clientY + q.clientY) / 2 - r.top, false)
    return
  }
  const x = e.clientX - drag.x, y = e.clientY - drag.y
  if (!drag.moved && Math.hypot(x, y) < 6) return
  drag.moved = true; mine = true
  // A turn moves by its question bar, and what grew from it comes along. Anywhere else moves the map.
  if (drag.turn && drag.part === 'both') { drag.turn.dx = drag.dx + x / cam.z; drag.turn.dy = drag.dy + y / cam.z; renderMap() }
  else { cam.x = drag.cx + x; cam.y = drag.cy + y; camera() }
}
let last = { t: 0 }
function up(e) {
  fingers.delete(e.pointerId)
  const d = drag; if (fingers.size) return
  drag = null; root.onpointermove = null
  if (!d || d.pinch || e.type === 'pointercancel') return
  if (d.moved) { if (d.turn && d.part === 'both') save(); return }
  if (!d.turn) return hooks.pick(null)
  const twice = last.id === d.turn.id && last.part === d.part && Date.now() - last.t < 400
  last = { id: d.turn.id, part: d.part, t: Date.now() }
  twice ? hooks.open(d.turn, d.part) : hooks.pick(d.turn, d.part)
}
function walk(e) {
  if (e.target !== root || !chat.turns[chat.cur]) return
  const t = chat.turns[chat.cur], peers = childrenOf(chat.turns, t.parent), i = peers.indexOf(t)
  const to = { ArrowUp: chat.turns[t.parent], ArrowDown: childrenOf(chat.turns, t.id)[0], ArrowLeft: peers[i - 1], ArrowRight: peers[i + 1] }[e.key]
  if (e.key === 'Enter') hooks.read(t)
  if (to) { e.preventDefault(); hooks.pick(to, 'both'); mine = false; frame() }
}
export function tidy() { for (const t of Object.values(chat.turns)) { t.dx = t.dy = 0; t.fold = false } save(); renderMap(); fit() }

// The map as a picture, drawn again on a canvas so it is sharp at any size
export function picture() {
  const place = arrange(chat.turns), b = bounds(place)
  if (!Object.keys(place).length) return toast('There is nothing on this map yet.')
  const pad = 60, foot = 44, k = Math.min(2, 8000 / (b.w + 2 * pad), 8000 / (b.h + 2 * pad + foot))
  const c = h('canvas', null); c.width = (b.w + 2 * pad) * k; c.height = (b.h + 2 * pad + foot) * k
  const g = c.getContext('2d'), css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue('--' + n).trim()
  g.scale(k, k); g.fillStyle = v('bg'); g.fillRect(0, 0, c.width, c.height); g.translate(pad - b.x, pad - b.y)
  const write = (text, x, y, w, lines, size, weight, colour, display) => {
    g.font = `${weight} ${size}px ${display ? 'Bricolage' : 'Hanken'}, sans-serif`; g.fillStyle = colour
    let line = '', n = 0
    for (const word of (text || '').split(/\s+/)) {
      if (g.measureText(line + word).width > w && line) { if (++n === lines) { g.fillText(line.trim() + '…', x, y); return n }; g.fillText(line, x, y); y += size * 1.35; line = '' }
      line += word + ' '
    }
    g.fillText(line, x, y); return n + 1
  }
  g.lineWidth = 3; g.lineCap = 'round'
  for (const r of rivers(chat.turns, place)) { g.strokeStyle = v(r.river); g.stroke(new Path2D(r.d)) }
  for (const [id, p] of Object.entries(place)) {
    const t = chat.turns[id]
    g.fillStyle = v('ink'); g.beginPath(); g.roundRect(p.x, p.y, p.w, S.HEAD, 14); g.fill()
    write(t.q, p.x + 18, p.y + 31, p.w - 50, 2, 18, 700, v('bg'), true)
    for (const q of p.tiles) {
      const box = q.part === 'final' ? t.final : q.part === 'wait' ? t.map : /^c/.test(q.part) ? null : answerOf(t, q.part), card = box ? null : t.cards[+q.part.slice(1)]
      const x = p.x + q.x, y = p.y + q.y
      g.fillStyle = v('panel'); g.beginPath(); g.roundRect(x, y, q.w, q.h, 12); g.fill()
      g.fillStyle = v(/^[ab]$/.test(q.part) ? q.part : 'c'); g.beginPath(); g.roundRect(x, y, q.w, 5, 3); g.fill()
      const n = write(box ? (q.part === 'final' ? 'Joint answer' : nameOf(box, t)) : card.title, x + 16, y + 32, q.w - 32, 2, 16, 700, v('text'), true)
      write(plain(box?.text || card?.text || box?.error || ''), x + 16, y + 34 + n * 22, q.w - 32, q.part === 'final' ? 5 : 7 - n, 14, 400, v('muted'))
    }
  }
  write('Made with Sangama', b.x, b.y + b.h + 60, 400, 1, 16, 700, v('muted'), true)
  c.toBlob(blob => blob ? download('sangama-map.png', blob) : toast('This map is too large for one picture. Fold a branch and try again.'), 'image/png')
}
