// Runs a turn. The order matters: both first answers are finished and saved before either model
// sees the other's words.
import { settings, chat, chats, save, emit, id } from './store.js'
import { ask } from './ai.js'
import { systemPrompt, questionText, history, answerOf, usable, reviewPrompt, mergePrompt, mapPrompt, parseCards, visible, pathTo } from './prompts.js'

const running = new Map()                                            // turn id -> AbortController
export const busy = turn => turn ? running.has(turn.id) : running.size > 0
export const stop = turn => { for (const [k, c] of running) if (!turn || turn.id === k) c.abort() }
export const requests = mode => ({ both: 2, meeting: 5, map: 1 })[mode]

// The chat a turn belongs to, which need not be the one on screen. Gone when it was deleted meanwhile.
const home = turn => Object.values(chats).find(c => c.turns[turn.id] === turn)
const keep = async turn => { const c = home(turn); if (c) await save(c) }

async function run(turn, spec, box, messages) {
  const start = performance.now()
  Object.assign(box, { provider: spec.provider, model: spec.model, role: spec.role || '', status: 'live', text: '', error: '', cut: false, ms: 0 })
  emit('answer', turn, box)
  const ctl = running.get(turn.id)
  try {
    const got = await ask({ ...spec, system: systemPrompt(settings, spec.role), messages, signal: ctl.signal,
      onText: t => { box.text = visible(t); box.thinking = !box.text; emit('answer', turn, box) }, onThink: () => { if (!box.thinking) { box.thinking = true; emit('answer', turn, box) } } })
    box.text = visible(got.text); box.cut = !!got.cut
    if (!box.text.trim()) throw new Error('Only its private thinking came back, no answer.')
    box.status = 'done'
  } catch (e) {
    box.status = ctl.signal.aborted ? 'stopped' : 'failed'
    box.error = ctl.signal.aborted ? 'Stopped.' : e.message
    if (e.text) box.text = visible(e.text)
  }
  delete box.thinking
  box.ms = Math.round(performance.now() - start)
  emit('answer', turn, box)
  await keep(turn)
}

async function working(turn, job) {
  if (running.has(turn.id)) return
  running.set(turn.id, new AbortController()); emit('busy')
  try { await job() } catch (e) { emit('trouble', e.message) } finally { running.delete(turn.id); emit('busy'); emit('turn', turn) }
}
const stopped = turn => running.get(turn.id)?.signal.aborted
const specOf = (turn, slot) => { const a = answerOf(turn, slot); return { provider: a.provider, model: a.model, role: a.role } }

export async function send({ q, files = [], mode, parent = '', from = 'both', a, b }) {
  const turn = { id: id(), parent, from, q, files, mode, at: Date.now(), answers: [], reviews: [] }
  const past = slot => history(chat.turns, parent, from, slot, +settings.memory)
  if (mode === 'map') turn.map = { slot: 'map' }
  else {
    const pair = [{ slot: 'a', ...a, role: settings.roleA }, { slot: 'b', ...b, role: settings.roleB }]
    if (settings.blind) { turn.hidden = true; if (Math.random() < .5) { [pair[0].slot, pair[1].slot] = ['b', 'a']; pair.reverse() } }
    turn.answers = pair.map(p => ({ ...p, status: 'live', text: '' }))
  }
  const first = !Object.keys(chat.turns).length
  chat.turns[turn.id] = turn; chat.cur = turn.id; chat.part = 'both'
  if (first && chat.title === 'New chat') chat.title = q.replace(/\s+/g, ' ').trim().slice(0, 60) || files[0]?.name || 'New chat'
  const before = { a: past('a'), b: past('b') }
  emit('added', turn)
  save().catch(() => {})
  working(turn, async () => {
    const messages = slot => [...before[slot], { role: 'user', content: questionText(turn) }]
    if (mode === 'map') return drawMap(turn, settings.lead === 'b' ? b : a, before.a)
    await Promise.all(turn.answers.map(x => run(turn, specOf(turn, x.slot), x, messages(x.slot))))
    // Nobody can vote when one side failed, and its error names the maker, so stop pretending to be blind
    if (turn.hidden && !ready(turn)) { turn.hidden = false; await keep(turn) }
    if (mode === 'meeting' && ready(turn) && !stopped(turn)) { await reviews(turn); if (!stopped(turn)) await merge(turn) }
  })
  return turn
}

async function drawMap(turn, spec, past) {
  await run(turn, { provider: spec.provider, model: spec.model, role: '' }, turn.map, [...past, { role: 'user', content: mapPrompt(questionText(turn)) }])
  if (turn.map.status !== 'done') return
  const cards = parseCards(turn.map.text)
  if (cards) turn.cards = cards
  else { turn.map.status = 'failed'; turn.map.error = 'The model did not answer in cards. Its text is below; try again or pick another model.' }
  await keep(turn)
}

export const ready = turn => usable(answerOf(turn, 'a')) && usable(answerOf(turn, 'b'))

async function reviews(turn) {
  turn.reviews = ['a', 'b'].map(slot => ({ slot, status: 'live', text: '' }))
  emit('turn', turn)
  await Promise.all(turn.reviews.map(r => {
    const other = r.slot === 'a' ? 'b' : 'a'
    return run(turn, { ...specOf(turn, r.slot), role: '' }, r, [{ role: 'user', content: reviewPrompt(turn, answerOf(turn, r.slot).text, answerOf(turn, other).text) }])
  }))
}
async function merge(turn) {
  turn.final = { slot: 'final', status: 'live', text: '' }
  emit('turn', turn)
  const lead = turn.hidden ? 'a' : settings.lead
  await run(turn, { ...specOf(turn, lead), role: '' }, turn.final, [{ role: 'user', content: mergePrompt(turn, answerOf(turn, 'a').text, answerOf(turn, 'b').text, turn.reviews.filter(usable).map(r => r.text)) }])
}
export const crossCheck = turn => ready(turn) && working(turn, () => reviews(turn))
export const join = turn => ready(turn) && working(turn, () => merge(turn))

export function again(turn, box) {
  if (box === turn.final) return join(turn)
  if (box === turn.map) return working(turn, () => { delete turn.cards; return drawMap(turn, turn.map, history(chat.turns, turn.parent, turn.from, 'a', +settings.memory)) })
  if (turn.reviews.includes(box)) return crossCheck(turn)
  return working(turn, () => run(turn, specOf(turn, box.slot), box, [...history(chat.turns, turn.parent, turn.from, box.slot, +settings.memory), { role: 'user', content: questionText(turn) }]))
}

// The whole branch as text, so it can be turned into a summary map
export const branchText = turnId => pathTo(chat.turns, turnId).map(t => {
  const part = t.cards ? t.cards.map(c => c.title + ': ' + c.text).join('\n') : usable(t.final) ? t.final.text : t.answers.filter(usable).map(a => a.text).join('\n\n---\n\n')
  return `Question: ${t.q}\n\n${part}`
}).join('\n\n======\n\n')

export function drop(turn) {
  const gone = [turn.id]
  for (let i = 0; i < gone.length; i++) for (const t of Object.values(chat.turns)) if (t.parent === gone[i]) gone.push(t.id)
  const taken = gone.map(k => chat.turns[k])
  for (const t of taken) { stop(t); delete chat.turns[t.id] }
  chat.cur = chat.turns[turn.parent] ? turn.parent : Object.keys(chat.turns).pop() || ''; chat.part = 'both'
  save(); emit('open')
  return () => { for (const t of taken) chat.turns[t.id] = t; chat.cur = turn.id; save(); emit('open') }
}
