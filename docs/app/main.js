import { settings, set, load, open, save, remove, chats, chat, blank, on, emit, keys, setKey, catalog, usedToday, id } from './store.js'
import { loadProviders, everyProvider, provider, connected, refresh, finishOpenRouter, local } from './ai.js'
import { h, icon, button, iconButton, drawing, toast, menu, dialog, sure, download, shortModel, calm } from './ui.js'
import { renderRead, streamRead, pick } from './read.js'
import { mapView, renderMap, streamMap, fit, picture, tidy } from './map.js'
import { settingsPage, PAGES } from './settings.js'
import { send, stop, busy, requests, branchText, drop } from './engine.js'
import { ROLES, answerOf, usable, partText } from './prompts.js'
import { sample } from './sample.js'

const $ = {}
const MODES = [
  { id: 'both', name: 'Two answers', note: 'Each model answers alone', icon: 'columns-2' },
  { id: 'meeting', name: 'Meeting', note: 'They answer, check each other, then one writes the joint answer', icon: 'users' },
  { id: 'map', name: 'Summary map', note: 'A topic, long text or file becomes short cards. The lead draws it', icon: 'map' }]
let files = [], view = settings.view

// ---- frame ----------------------------------------------------------
async function build() {
  document.body.append(
    $.side = h('aside', { class: 'side', 'aria-label': 'Chats' },
      h('div', { class: 'brand' }, $.logo = h('span', { class: 'logo' }), h('b', null, 'Sangama'), h('span', { class: 'gap' }), iconButton('panel-left', 'Hide the chats (Ctrl+B)', side)),
      button('New chat', fresh, { icon: 'plus', class: 'main wide' }),
      $.search = h('input', { type: 'search', placeholder: 'Search chats', 'aria-label': 'Search chats', oninput: listChats }),
      $.list = h('nav', { class: 'chats' }),
      $.today = h('div', { class: 'today' }),
      h('a', { class: 'side-link', href: '#settings/connections' }, icon('sliders-horizontal'), 'Settings')),
    $.main = h('main', null,
      h('header', { class: 'top' }, iconButton('panel-left', 'Chats (Ctrl+B)', side, { class: 'show-side' }),
        $.title = h('button', { type: 'button', class: 'title', title: 'Rename', onclick: () => rename(chat) }),
        h('span', { class: 'gap' }),
        $.views = h('div', { class: 'segments', role: 'radiogroup', 'aria-label': 'View' }),
        iconButton('search', 'Find anything (Ctrl+K)', palette), iconButton('ellipsis', 'More', e => more(e.currentTarget))),
      $.stage = h('div', { class: 'stage' }, $.map = mapView({ pick: pickCard, read: t => { pick(t, 'both'); setView('read') }, open: openCard, summarise, drop: dropTurn }), $.read = h('div', { class: 'read' }), $.welcome = h('div', { class: 'welcome' })),
      composer()),
    $.settings = h('div', { class: 'settings', hidden: true }))
  drawing('icon').then(d => $.logo.append(d))
}

function composer() {
  $.text = h('textarea', { rows: 1, 'aria-label': 'Your question', placeholder: 'Ask both models anything', oninput: grow, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing && !e.shiftKey && (settings.enter || e.ctrlKey || e.metaKey)) { e.preventDefault(); go() } } })
  $.file = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => { attach([...$.file.files]); $.file.value = '' } })
  return $.composer = h('form', { class: 'composer', onsubmit: e => { e.preventDefault(); go() } },
    $.from = h('div', { class: 'from' }),
    h('div', { class: 'box' }, $.files = h('div', { class: 'files' }), $.text,
      h('div', { class: 'tools' }, $.file, iconButton('paperclip', 'Add a file: text, code or PDF', () => $.file.click()), $.mode = h('button', { type: 'button', class: 'button', onclick: e => modes(e.currentTarget) }), $.blind = h('button', { type: 'button', class: 'button blind', title: 'Shuffle the sides and hide the names until you vote', onclick: () => set({ blind: !settings.blind }) }),
        h('span', { class: 'gap' }), $.a = h('button', { type: 'button', class: 'button pick river-a', onclick: () => choose('a') }), $.b = h('button', { type: 'button', class: 'button pick river-b', onclick: () => choose('b') }),
        $.send = h('button', { type: 'submit', class: 'send' }))),
    $.cost = h('small', { class: 'cost' }))
}
const grow = () => { $.text.style.height = 'auto'; $.text.style.height = Math.min($.text.scrollHeight, innerHeight * .32) + 'px' }

function look() {
  const d = document.documentElement, dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  Object.assign(d.dataset, { theme: dark ? 'dark' : 'light', rivers: settings.rivers, font: settings.font, width: settings.width, calm: calm() ? 'yes' : 'no', side: settings.sidebar ? 'open' : 'shut' })
  d.style.setProperty('--size', settings.size + 'px')
}

// ---- drawing the state ----------------------------------------------
const spec = s => settings[s] && provider(settings[s].provider) && connected(provider(settings[s].provider)) ? settings[s] : null

function controls() {
  const empty = !Object.keys(chat.turns).length, live = busy(chat.turns[chat.cur]), mode = MODES.find(m => m.id === settings.mode) || MODES[0]
  $.title.textContent = chat.title
  $.views.replaceChildren(...[['read', 'Read', 'text'], ['both', 'Both', 'columns-2'], ['map', 'Map', 'map']].map(([k, name, i]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(view === k), class: view === k ? 'on' : '', onclick: () => setView(k) }, icon(i), h('span', null, name))))
  $.mode.replaceChildren(icon(mode.icon), h('span', null, mode.name), icon('chevron-down'))
  $.blind.replaceChildren(icon('sun'), h('span', null, settings.blind ? 'Blind on' : 'Blind'))
  $.blind.querySelector('use').setAttribute('href', 'app/icons.svg#' + (settings.blind ? 'moon' : 'sun'))
  $.blind.classList.toggle('on', settings.blind); $.blind.setAttribute('aria-pressed', String(settings.blind)); $.blind.hidden = mode.id === 'map'
  const pool = settings.blind && mode.id !== 'map' && drawable().length > 2
  for (const s of ['a', 'b']) {
    const now = spec(s), r = [...ROLES, ...settings.roles].find(x => x.id === (s === 'a' ? settings.roleA : settings.roleB))
    $[s].replaceChildren(h('i', { class: 'dot' }), h('span', null, pool ? 'Drawn by lot' : now ? shortModel(now.model) : 'Pick a model', !pool && r && r.id !== 'plain' && h('small', null, r.name)))
    $[s].title = pool ? 'Two of your favourites are drawn at random' : now ? `${now.model} from ${provider(now.provider).name}` : 'Pick a model'
    $[s].hidden = mode.id === 'map' && settings.lead !== s
  }
  $.send.replaceChildren(icon(live ? 'square' : 'arrow-up')); $.send.title = live ? 'Stop (Esc)' : 'Send'; $.send.setAttribute('aria-label', $.send.title); $.send.classList.toggle('live', live)
  const n = requests(mode.id)
  $.cost.textContent = live ? 'You can read, scroll and look at the map while they write.' : `${n} request${n > 1 ? 's' : ''}. AI can be wrong: check what matters.`
  const t = chat.turns[chat.cur], part = chat.part, label = !t ? '' : part === 'both' ? t.q : part === 'final' ? 'the joint answer' : /^c/.test(part) ? t.cards?.[+part.slice(1)]?.title : `the ${part === 'a' ? 'left' : 'right'} answer`
  const quick = (name, i, q) => button(name, () => { $.text.value = q; go() }, { icon: i, class: 'quiet' })
  $.from.hidden = empty
  $.from.replaceChildren(...(t && !live ? [h('span', { class: 'from-what' }, 'From ', h('b', null, label || t.q)), h('span', { class: 'gap' }), quick('Go deeper', 'shovel', 'Go deeper into this: what matters most that has not been said yet?'), quick('Simpler', 'feather', 'Say this more simply, in everyday words.'), quick('Example', 'lightbulb', 'Give me one concrete example of this.'), button('New topic', () => { chat.cur = ''; chat.part = 'both'; emit('open', true); $.text.focus() }, { icon: 'plus', class: 'quiet' })]
    : !t && !empty ? [h('span', { class: 'from-what' }, 'A new topic on the same map')] : []))
  $.files.replaceChildren(...files.map((f, i) => h('span', null, icon('file-text'), f.name, iconButton('x', 'Remove ' + f.name, () => { files.splice(i, 1); controls() }))))
  $.logo.classList.toggle('a', live && lens('a')); $.logo.classList.toggle('b', live && lens('b'))
  const used = everyProvider().filter(p => usedToday(p.id)).map(p => h('div', null, h('span', null, p.name), h('b', null, usedToday(p.id))))
  $.today.replaceChildren(...(used.length ? [h('small', null, 'Requests today'), ...used] : []))
}
const lens = s => { const t = chat.turns[chat.cur]; return t && [...t.answers, ...(t.reviews || []), t.final, t.map].some(x => x?.status === 'live' && (x.slot === s || !/^[ab]$/.test(x.slot))) }

function draw(newest) {
  const empty = !Object.keys(chat.turns).length
  $.main.dataset.view = empty ? 'welcome' : view
  if (empty) welcome(); else { if (view !== 'map') renderRead($.read); if (view !== 'read') renderMap(newest) }
  controls()
}
function setView(v) { view = v; draw(true); if (v !== 'map') toTurn() }
const toTurn = () => document.getElementById('turn-' + chat.cur)?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })

async function welcome() {
  const any = everyProvider().some(connected), both = spec('a') && spec('b')
  const bank = s => { const now = spec(s); return h('button', { type: 'button', class: 'bank river-' + s, onclick: () => any ? choose(s) : location.hash = 'settings/connections' }, h('small', null, s === 'a' ? 'Left river' : 'Right river'), h('b', null, now ? shortModel(now.model) : 'Pick a model'), h('span', null, now ? provider(now.provider).name : any ? 'Any model you connected' : 'Connect a free one first')) }
  const tries = [['Which is better for a first job: a big company or a startup?', 'both'], ['Plan a three-day trip to Hampi on a small budget', 'meeting'], ['How does UPI work, from tap to bank?', 'map']]
  $.welcome.replaceChildren(
    h('div', { class: 'hero' }, h('div', { class: 'hero-text' }, h('h1', null, 'Two rivers, one answer.'), h('p', null, 'Ask any two AI models at once. Read them side by side, let them check each other, and follow every thought on a map.'),
      !both && h('div', { class: 'row' }, button(any ? 'Pick your two models' : 'Connect a free model', () => any ? choose(spec('a') ? 'b' : 'a') : location.hash = 'settings/connections', { class: 'main big' }), button('Look at a sample', () => { chats.sample = sample(); open('sample'); setView('map') }, { class: 'big' }))),
      $.hero = h('div', { class: 'hero-art' })),
    h('div', { class: 'banks' }, bank('a'), bank('b')),
    !both ? '' : h('div', { class: 'tries' }, tries.map(([q, m]) => h('button', { type: 'button', onclick: () => { set({ mode: m }); $.text.value = q; grow(); $.text.focus() } }, icon(MODES.find(x => x.id === m).icon), q))))
  const place = $.hero; place.append(await drawing('hero'))
}

function listChats() {
  const words = $.search.value.toLowerCase().split(/\s+/).filter(Boolean)
  const all = Object.values(chats).filter(c => Object.keys(c.turns).length).sort((x, y) => y.changed - x.changed)
  const hits = words.length ? all.filter(c => { const s = (c.title + ' ' + Object.values(c.turns).map(t => t.q + ' ' + (t.answers || []).map(a => a.text).join(' ')).join(' ')).toLowerCase(); return words.every(w => s.includes(w)) }) : all
  const day = t => { const n = Math.floor((new Date().setHours(24, 0, 0, 0) - t) / 864e5); return n < 1 ? 'Today' : n < 2 ? 'Yesterday' : n < 7 ? 'This week' : 'Earlier' }
  let head = ''
  $.list.replaceChildren(...hits.flatMap(c => {
    const d = day(c.changed), row = h('div', { class: 'chat' + (c === chat ? ' on' : '') }, h('button', { type: 'button', onclick: () => { location.hash = ''; open(c.id); if (innerWidth < 800) set({ sidebar: false }) } }, c.title), iconButton('ellipsis', 'More', e => menu(e.currentTarget, [{ name: 'Rename', icon: 'pencil', act: () => rename(c) }, { name: 'Delete', icon: 'trash-2', act: () => bin(c) }])))
    if (d === head) return [row]
    head = d; return [h('small', null, d), row]
  }), hits.length ? '' : h('p', { class: 'muted' }, words.length ? 'No chat has these words.' : 'Your chats will be listed here.'))
}

// ---- doing things ---------------------------------------------------
const drawable = () => settings.stars.map(k => { const [p, ...m] = k.split('|'); return { provider: p, model: m.join('|') } }).filter(s => provider(s.provider) && connected(provider(s.provider)))

async function go() {
  const now = chat.turns[chat.cur]
  if (busy(now)) return stop(now)
  const q = $.text.value.trim()
  if (!q && !files.length) return $.text.focus()
  const mode = settings.mode, map = mode === 'map'
  let a = spec('a'), b = spec('b')
  const pool = drawable()
  if (settings.blind && !map && pool.length > 2) [a, b] = pool.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).slice(0, 2).map(x => x[1])
  const missing = map ? !(settings.lead === 'b' ? b : a) && settings.lead : !a ? 'a' : !b ? 'b' : ''
  if (missing) return everyProvider().some(connected) ? choose(missing) : (toast('Connect a model first. Free ones work.'), location.hash = 'settings/connections')
  if (!map && a.provider === b.provider && a.model === b.model) { toast('Both sides are the same model. Pick a different one for the right side.'); return choose('b') }
  if (chat.id === 'sample') { chat.id = id(); delete chats.sample }
  $.text.value = ''; grow()
  const given = files; files = []
  await send({ q: q || (map ? 'Summarise this' : 'Read this file and tell me what matters in it.'), files: given, mode, parent: chat.cur, from: chat.part, a, b })
}

function summarise(turn) {
  if (turn.sample) return toast('This is a sample. Start your own chat to use this.')
  const lead = spec(settings.lead); if (!lead) return choose(settings.lead)
  send({ q: 'Summary of this branch', files: [{ name: 'This branch', text: branchText(turn.id) }], mode: 'map', parent: '', a: lead, b: lead })
}
function pickCard(turn, part) {
  if (!turn) { chat.cur = ''; chat.part = 'both' } else { chat.cur = turn.id; chat.part = /^c|^final$|^[ab]$/.test(part) && partText(turn, part) ? part : 'both' }
  draw(false); save(); if (view === 'both') toTurn()
}
function openCard(turn, part) { pick(turn, partText(turn, part) ? part : 'both'); if (view === 'map') setView('read') }
function dropTurn(turn) { const undo = drop(turn); toast('Deleted with what grew from it.', 'Undo', undo) }

function fresh() { location.hash = ''; const c = blank(); chats[c.id] = c; for (const k of Object.keys(chats)) if (k !== c.id && !Object.keys(chats[k].turns).length) delete chats[k]; open(c.id); $.text.focus(); if (innerWidth < 800) set({ sidebar: false }) }
function side() { set({ sidebar: !settings.sidebar }) }
function rename(c) {
  const input = h('input', { value: c.title, 'aria-label': 'Name', maxlength: '200' })
  const ok = () => { c.title = input.value.trim() || c.title; save(c); controls(); d.close() }
  input.onkeydown = e => { if (e.key === 'Enter') ok() }
  const d = dialog('small', h('h2', null, 'Rename this chat'), input, h('div', { class: 'row end' }, button('Cancel', () => d.close()), button('Rename', ok, { class: 'main' }))); input.select()
}
async function bin(c) {
  for (const t of Object.values(c.turns)) stop(t)
  await remove(c.id)
  if (c === chat) fresh()
  toast(`“${c.title}” is deleted.`, 'Undo', () => { save(c); open(c.id) })
}
function markdown() {
  const out = ['# ' + chat.title]
  for (const t of Object.values(chat.turns).sort((x, y) => x.at - y.at)) {
    out.push('## ' + t.q)
    for (const a of t.answers || []) if (usable(a)) out.push(`### ${t.hidden && !t.vote ? (a.slot === 'a' ? 'Left' : 'Right') : a.model}`, a.text)
    for (const c of t.cards || []) out.push('### ' + c.title, c.text)
    if (usable(t.final)) out.push('### Joint answer', t.final.text)
  }
  download(chat.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50) + '.md', out.join('\n\n') + '\n', 'text/markdown')
}
const more = anchor => menu(anchor, [
  { name: 'Save the map as a picture', icon: 'map', act: picture }, { name: 'Save the chat as Markdown', icon: 'download', act: markdown },
  { name: 'Tidy up the map', icon: 'refresh-cw', act: () => { setView(view === 'read' ? 'map' : view); tidy() } },
  { name: 'Rename', icon: 'pencil', act: () => rename(chat) }, { name: 'Delete this chat', icon: 'trash-2', act: () => bin(chat) },
  { name: settings.theme === 'dark' ? 'Light theme' : 'Dark theme', icon: settings.theme === 'dark' ? 'sun' : 'moon', act: () => set({ theme: settings.theme === 'dark' ? 'light' : 'dark' }) }])
const modes = anchor => menu(anchor, MODES.map(m => ({ ...m, note: `${m.note}. ${requests(m.id)} request${requests(m.id) > 1 ? 's' : ''}.`, on: settings.mode === m.id, act: () => set({ mode: m.id }) })))

async function attach(list) {
  for (const f of list) {
    try {
      if (f.size > 20e6) throw new Error('it is larger than 20 MB')
      let text
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        const pdf = await import('../vendor/pdf.min.mjs')
        pdf.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href
        const doc = await pdf.getDocument({ data: await f.arrayBuffer(), useWasm: false }).promise, pages = []
        for (let n = 1; n <= doc.numPages; n++) pages.push(`[Page ${n}]\n` + (await (await doc.getPage(n)).getTextContent()).items.map(i => i.str + (i.hasEOL ? '\n' : '')).join(''))
        text = pages.join('\n\n')
        if (text.replace(/\[Page \d+\]|\s/g, '').length < 20) throw new Error('it is a scan without readable text')
      } else {
        const bytes = new Uint8Array(await f.arrayBuffer())
        if (bytes.subarray(0, 4000).includes(0)) throw new Error('only text, code and PDF files can be read')
        text = new TextDecoder().decode(bytes)
      }
      if (text.length > 200000) { text = text.slice(0, 200000); toast(`${f.name} is long: only its first 200,000 characters are used.`) }
      else if (text.length > 30000) toast(`${f.name} is about ${Math.round(text.length / 4000)}k tokens. Small free tiers may refuse that.`)
      files.push({ name: f.name, text })
    } catch (e) { toast(`${f.name} was not added: ${e.message}.`) }
  }
  controls()
}

function choose(slot) {
  const other = slot === 'a' ? 'b' : 'a', roleKey = slot === 'a' ? 'roleA' : 'roleB'
  const list = everyProvider().filter(connected).flatMap(p => [...(catalog[p.id] || []), ...(p.suggest || []).filter(m => !(catalog[p.id] || []).some(x => x.id === m)).map(m => ({ id: m }))].map(m => ({ p, m })))
  const box = h('div', { class: 'model-list pickable' })
  const take = (pid, model) => { set({ [slot]: { provider: pid, model } }); d.close(); if (!spec(other)) choose(other); else $.text.focus() }
  const search = h('input', { type: 'search', placeholder: `Search ${list.length} models`, 'aria-label': 'Search models', oninput: () => fill(), onkeydown: e => { if (e.key === 'Enter') box.querySelector('button')?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); box.querySelector('button')?.focus() } } })
  const star = ({ p, m }) => settings.stars.includes(p.id + '|' + m.id)
  const fill = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
    const hits = list.filter(({ p, m }) => words.every(w => `${m.id} ${m.name || ''} ${p.name} ${m.free ? 'free' : ''}`.toLowerCase().includes(w))).sort((x, y) => star(y) - star(x))
    const typed = search.value.trim()
    box.replaceChildren(...hits.slice(0, 100).map(x => { const { p, m } = x, on = settings[slot]?.provider === p.id && settings[slot]?.model === m.id
      return h('button', { type: 'button', class: on ? 'on' : '', onclick: () => take(p.id, m.id) }, star(x) && icon('check'), h('b', null, shortModel(m.id)), h('small', null, p.name), h('span', { class: 'gap' }), m.free && h('span', { class: 'tag free' }, 'Free')) }),
    ...(typed && !hits.some(x => x.m.id === typed) ? everyProvider().filter(p => connected(p) && p.kind !== 'cli').map(p => h('button', { type: 'button', onclick: () => take(p.id, typed) }, h('b', null, `Use “${typed}”`), h('small', null, 'on ' + p.name))) : []))
    if (!list.length) box.replaceChildren(h('p', { class: 'muted' }, 'No model is connected yet.'))
  }
  fill()
  const d = dialog('picker river-' + slot, h('header', null, h('i', { class: 'dot' }), h('h2', null, slot === 'a' ? 'Left model' : 'Right model'), h('span', { class: 'gap' }), iconButton('x', 'Close', () => d.close())), search, box,
    h('footer', null, h('label', null, 'Role ', h('select', { onchange: e => set({ [roleKey]: e.target.value }) }, [...ROLES, ...settings.roles].map(r => h('option', { value: r.id, selected: settings[roleKey] === r.id }, r.name)))), h('span', { class: 'gap' }), button('Swap sides', () => { set({ a: settings.b, b: settings.a, roleA: settings.roleB, roleB: settings.roleA }); d.close() }, { class: 'quiet' }), button('Connect more', () => { d.close(); location.hash = 'settings/connections' }, { icon: 'plus', class: 'quiet' })))
  search.focus()
}

function palette() {
  if (document.querySelector('dialog.palette')) return
  const acts = [['New chat', 'plus', fresh], ['Pick the left model', 'box', () => choose('a')], ['Pick the right model', 'box', () => choose('b')], ...MODES.map(m => ['Mode: ' + m.name, m.icon, () => set({ mode: m.id })]), ['View: Read', 'text', () => setView('read')], ['View: Both', 'columns-2', () => setView('both')], ['View: Map', 'map', () => setView('map')], ['Light theme', 'sun', () => set({ theme: 'light' })], ['Dark theme', 'moon', () => set({ theme: 'dark' })], ['Save the map as a picture', 'download', picture], ['Save the chat as Markdown', 'download', markdown], ...PAGES.map(([k, n]) => ['Settings: ' + n, 'sliders-horizontal', () => { location.hash = 'settings/' + k }]),
    ...Object.values(chats).filter(c => Object.keys(c.turns).length).sort((x, y) => y.changed - x.changed).map(c => [c.title, 'message-square', () => { location.hash = ''; open(c.id) }])]
  const box = h('div', { class: 'model-list pickable' }), input = h('input', { type: 'search', placeholder: 'Find a chat or an action', 'aria-label': 'Find', oninput: () => fill() })
  const fill = () => { const w = input.value.toLowerCase().split(/\s+/); box.replaceChildren(...acts.filter(([n]) => w.every(x => n.toLowerCase().includes(x))).slice(0, 40).map(([n, i, act]) => h('button', { type: 'button', onclick: () => { d.close(); act() } }, icon(i), h('b', null, n)))) }
  const d = dialog('palette', input, box); fill(); input.focus()
  d.onkeydown = e => { const list = [input, ...box.querySelectorAll('button')], i = list.indexOf(document.activeElement), step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step) { e.preventDefault(); list[(i + step + list.length) % list.length].focus() } else if (e.key === 'Enter' && i === 0) { e.preventDefault(); list[1]?.click() } }
}

function route() {
  const m = /^#settings(?:\/(\w+))?/.exec(location.hash)
  $.settings.hidden = !m; $.main.hidden = !!m
  if (m) settingsPage($.settings, m[1], x => { location.hash = x }); else if (chat) draw(true)
}

addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)
  if (document.querySelector('dialog[open], .menu')) return
  const act = mod && e.key === 'k' ? palette : e.altKey && e.code === 'KeyN' ? fresh : mod && e.key === 'b' ? side : mod && e.key === ',' ? () => { location.hash = 'settings/connections' }
    : mod && '123'.includes(e.key) ? () => { location.hash = ''; setView(['read', 'both', 'map'][e.key - 1]) } : e.key === 'Escape' && busy(chat.turns[chat.cur]) ? () => stop(chat.turns[chat.cur])
    : e.key === 'f' && !mod && !typing && view !== 'read' && !$.main.hidden ? fit : null
  if (act) { e.preventDefault(); act() }
})
addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault() })
addEventListener('drop', e => { if (e.dataTransfer.files.length && !$.main.hidden) { e.preventDefault(); attach([...e.dataTransfer.files]) } })
addEventListener('beforeunload', e => { if (busy()) e.preventDefault() })
addEventListener('hashchange', route)
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', look)

on('settings', c => { look(); if (!chat) return; if (c.view) view = c.view; if ($.main.hidden) return; if (c.sidebar != null) return; draw(false) })
on('open', keep => { if (!$.main.hidden) draw(!keep); listChats(); if (!keep) requestAnimationFrame(toTurn) })
on('list', () => listChats())
on('added', turn => { draw(true); listChats(); requestAnimationFrame(toTurn) })
on('answer', (turn, box) => { if (chat.turns[turn.id] !== turn || $.main.hidden) return; if (view !== 'map') streamRead(box); if (view !== 'read') streamMap() })
on('turn', turn => { if (chat.turns[turn.id] === turn && !$.main.hidden) draw(false) })
on('busy', () => { if (chat && !$.main.hidden) controls() })
on('usage', () => { if (chat && !$.main.hidden) controls() })
on('trouble', text => toast(text))

look()
await build()
await loadProviders()
try { await load() } catch { toast('This browser does not let Sangama store chats (a private window?). They will be lost when you close the tab.') }
fresh(); route(); listChats()
try {
  const key = await finishOpenRouter()
  if (key) { setKey('openrouter', key); const list = await refresh(provider('openrouter')); toast(`OpenRouter is connected: ${list.filter(m => m.free).length} free models.`); choose(spec('a') ? 'b' : 'a') }
} catch (e) { toast(e.message) }
if (local && provider('ollama') && !catalog.ollama) refresh(provider('ollama')).catch(() => {})
