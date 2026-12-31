// The reading view: the path to where you are, each turn as wide as the window allows
import { settings, chat, set, save, emit } from './store.js'
import { h, button, iconButton, icon, copy, dialog, nameOf, makerOf, seconds, toast } from './ui.js'
import { toDom } from './markdown.js'
import { pathTo, usable, answerOf } from './prompts.js'
import { again, busy, crossCheck, join, ready } from './engine.js'

const live = new Map()                                               // answer object -> its card, for streaming
const paint = new Map()                                              // answer object -> pending timer

export const LABELS = { a: 'Left river', b: 'Right river', final: 'Joint answer', map: 'Map' }

function body(box) {
  const e = h('div', { class: 'prose' })
  if (box.text) e.append(toDom(box.text, copy))
  if (box.status === 'live') e.append(h('div', { class: 'flow', role: 'status' }, h('i'), h('span', null, box.text ? 'writing' : box.thinking ? 'thinking' : 'waiting for the first words')))
  if (box.error) e.append(h('p', { class: 'trouble' }, icon('triangle-alert'), h('span', null, box.error)))
  if (box.cut) e.append(h('p', { class: 'trouble' }, icon('triangle-alert'), h('span', null, 'The model ran out of room, so this answer is cut short.')))
  return e
}

export function reader(turn, box) {
  const d = dialog('reader river-' + (box.slot || 'final'),
    h('header', null, h('b', null, box.slot === 'final' ? LABELS.final : nameOf(box, turn)), h('small', null, makerOf(box, turn)), h('span', { class: 'gap' }), iconButton('copy', 'Copy', () => copy(box.text)), iconButton('x', 'Close', () => d.close())),
    body(box))
}

function answerCard(turn, box, kind = 'answer') {
  const e = h('article', { class: `answer river-${box.slot} ${kind}`, data: { slot: box.slot } })
  const fill = () => {
    const idle = !busy(turn)
    e.replaceChildren(
      h('header', null,
        h('i', { class: 'dot' }), h('b', null, kind === 'review' ? `${nameOf(box, turn)} on the other answer` : box.slot === 'final' ? LABELS.final : nameOf(box, turn)),
        h('small', null, [box.slot === 'final' ? 'written by ' + nameOf({ ...box, slot: settings.lead }, turn) : makerOf(box, turn), seconds(box.ms)].filter(Boolean).join(' · ')),
        h('span', { class: 'gap' }),
        box.status !== 'live' && idle && !turn.sample && iconButton('rotate-ccw', 'Try again', () => again(turn, box)),
        box.text && iconButton('copy', 'Copy', () => copy(box.text)),
        box.text && iconButton('maximize-2', 'Read at full size', () => reader(turn, box))),
      body(box),
      usable(box) && idle && kind === 'answer' && h('footer', null, button(chat.cur === turn.id && chat.part === box.slot ? 'Next question grows from here' : 'Continue from this', () => pick(turn, box.slot), { icon: 'message-square', class: 'quiet' + (chat.cur === turn.id && chat.part === box.slot ? ' on' : '') })) || '')
  }
  fill(); live.set(box, { e, fill })
  return e
}

export function pick(turn, part) { chat.cur = turn.id; chat.part = part; save(); emit('open', true) }

function vote(turn) {
  if (!ready(turn) || turn.sample) return null
  const [a, b] = ['a', 'b'].map(s => answerOf(turn, s))
  const cast = v => {
    const again = turn.vote
    turn.vote = v; save()
    const entry = { turn: turn.id, at: Date.now(), a: a.provider + '|' + a.model, b: b.provider + '|' + b.model, v, blind: !!turn.hidden }
    set({ votes: [...settings.votes.filter(x => x.turn !== turn.id), entry] })
    emit('open', true)
    if (!again && turn.hidden) toast(`Left was ${nameOf(a, turn)}, right was ${nameOf(b, turn)}.`)
  }
  return h('div', { class: 'vote', role: 'group', 'aria-label': 'Which answer is better?' }, h('span', null, turn.vote ? 'Your vote' : 'Which is better?'),
    [['a', 'Left'], ['tie', 'Equal'], ['b', 'Right'], ['bad', 'Neither']].map(([v, name]) => h('button', { type: 'button', class: turn.vote === v ? 'on' : '', 'aria-pressed': String(turn.vote === v), onclick: () => cast(v) }, name)))
}

function turnView(turn) {
  const e = h('section', { class: 'turn', id: 'turn-' + turn.id })
  e.append(h('div', { class: 'question' }, turn.sample && h('small', null, 'Sample, written by hand'), h('p', null, turn.q), turn.files?.length > 0 && h('div', { class: 'files' }, turn.files.map(f => h('span', null, icon('file-text'), f.name)))))
  if (turn.mode === 'map') {
    if (turn.cards) e.append(h('div', { class: 'cards' }, turn.cards.map((c, i) => h('article', { class: 'summary' + (chat.cur === turn.id && chat.part === 'c' + i ? ' on' : '') }, h('h3', null, c.title), h('div', { class: 'prose' }, toDom(c.text, copy)), h('footer', null, button('Ask about this', () => pick(turn, 'c' + i), { class: 'quiet', icon: 'message-square' }))))))
    else if (turn.map) e.append(answerCard(turn, turn.map, 'map'))
  } else {
    const pair = h('div', { class: 'pair ' + settings.answers }, turn.answers.map(a => answerCard(turn, a)))
    if (settings.answers === 'columns' && turn.answers.length === 2) { pair.style.setProperty('--split', settings.split); pair.append(divider(pair)) }
    e.append(pair)
    if (!busy(turn) && !turn.sample) e.append(h('div', { class: 'after' }, vote(turn), h('span', { class: 'gap' }),
      ready(turn) && !turn.reviews.length && button('Let them check each other', () => crossCheck(turn), { icon: 'scale', title: '2 requests' }),
      ready(turn) && !turn.final && button('Join into one answer', () => join(turn), { icon: 'feather', title: '1 request' })))
    if (turn.reviews?.length) e.append(h('details', { class: 'reviews', open: turn.reviews.some(r => r.status !== 'done') || !turn.final }, h('summary', null, 'What they said about each other'), h('div', { class: 'pair ' + settings.answers }, turn.reviews.map(r => answerCard(turn, r, 'review')))))
    if (turn.final) e.append(h('div', { class: 'meet' }), answerCard(turn, turn.final))
  }
  return e
}

function divider(pair) {
  const place = v => { const x = Math.min(75, Math.max(25, v)); for (const p of document.querySelectorAll('.pair.columns')) p.style.setProperty('--split', x); return x }
  const d = h('div', { class: 'divider', role: 'separator', tabindex: '0', 'aria-label': 'Width of the left answer', 'aria-valuenow': String(settings.split), title: 'Drag to make one side wider. Double-click for equal.' })
  d.onpointerdown = e => { d.setPointerCapture(e.pointerId); d.onpointermove = m => { const r = pair.getBoundingClientRect(); d.now = place((m.clientX - r.left) / r.width * 100) } }
  d.onpointerup = () => { d.onpointermove = null; if (d.now) set({ split: Math.round(d.now) }) }
  d.ondblclick = () => set({ split: place(50) })
  d.onkeydown = e => { const s = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (s) { e.preventDefault(); set({ split: place(settings.split + s) }) } }
  return d
}

export function renderRead(root) {
  live.clear()
  root.replaceChildren(...pathTo(chat.turns, chat.cur).map(turnView))
}
// While text streams in, only its own card is painted again, at most 12 times a second
export function streamRead(box) {
  if (paint.has(box)) return
  paint.set(box, setTimeout(() => {
    paint.delete(box)
    const card = live.get(box)
    if (!card?.e.isConnected) return
    if (box.status === 'live' && getSelection().toString() && card.e.contains(getSelection().anchorNode)) return
    if (box.status === 'live' && card.e.querySelector('.flow') && !card.e.querySelector('.trouble')) card.e.querySelector('.prose').replaceWith(body(box))
    else card.fill()
  }, 80))
}
