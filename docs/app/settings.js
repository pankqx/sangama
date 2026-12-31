// The settings page: everything that can be changed, in one place
import { settings, set, keys, setKey, saveKeys, usedToday, catalog, backup, cleanChat, chats, save, remove, DEFAULTS, id, emit } from './store.js'
import { PROVIDERS, provider, connected, refresh, startOpenRouter, local, everyProvider } from './ai.js'
import { h, button, iconButton, icon, toast, sure, download, copy, shortModel, menu } from './ui.js'
import { ROLES } from './prompts.js'

export const PAGES = [['connections', 'Connections'], ['models', 'Models'], ['answers', 'Answers'], ['look', 'Look'], ['score', 'Scoreboard'], ['keys', 'Shortcuts'], ['data', 'Your data'], ['computer', 'On your computer']]

const field = (name, note, control) => h('div', { class: 'field' }, h('div', null, h('b', null, name), note && h('small', null, note)), control)
const choice = (key, options, after) => h('div', { class: 'segments', role: 'radiogroup' }, options.map(([v, name]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(settings[key] === v), class: settings[key] === v ? 'on' : '', onclick: () => { set({ [key]: v }); after?.(); again() } }, name)))
const toggle = (key, after) => h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(!!settings[key]), onclick: () => { set({ [key]: !settings[key] }); after?.(); again() } }, h('i'))
let again = () => {}

export function settingsPage(root, page, go) {
  again = () => { const y = root.querySelector('.settings-body')?.scrollTop; settingsPage(root, page, go); const b = root.querySelector('.settings-body'); if (b) b.scrollTop = y || 0 }
  const name = PAGES.find(p => p[0] === page) ? page : 'connections'
  root.replaceChildren(
    h('nav', { class: 'settings-nav', 'aria-label': 'Settings' }, button('Back to chat', () => go(''), { icon: 'arrow-left', class: 'quiet' }), PAGES.map(([k, label]) => h('a', { href: '#settings/' + k, class: k === name ? 'on' : '', 'aria-current': k === name ? 'page' : null }, label))),
    h('div', { class: 'settings-body' }, h('h1', null, PAGES.find(p => p[0] === name)[1]), views[name]()))
}

function connection(p) {
  const on = connected(p), state = h('p', { class: 'state', role: 'status' })
  const test = async () => {
    state.textContent = 'Asking for its models…'; state.className = 'state'
    try { const list = await refresh(p); toast(`${p.name} is connected: ${list.length} chat models.`); again() } catch (e) { state.textContent = e.message; state.className = 'state bad' }
  }
  const input = !p.nokey && h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: on ? 'Key saved. Paste a new one to replace it' : 'Paste your key', 'aria-label': p.name + ' key', onkeydown: e => e.key === 'Enter' && keep() })
  const keep = () => { const v = input.value.trim(); if (!v) return input.focus(); setKey(p.id, v); test() }
  return h('article', { class: 'connection' + (on ? ' on' : '') },
    h('header', null, h('h3', null, p.name), h('span', { class: 'tag ' + p.tier }, { free: 'Free tier', paid: 'Paid', local: 'Your computer', plan: 'Your subscription' }[p.tier]), on && h('span', { class: 'tag good' }, icon('check'), 'Connected'), h('span', { class: 'gap' }), usedToday(p.id) > 0 && h('small', null, `${usedToday(p.id)} sent today`)),
    h('p', null, p.note, ' ', p.privacy && h('span', { class: 'muted' }, p.privacy)),
    !local && p.web === false && h('p', { class: 'state' }, 'Works in the local version only: this maker does not accept calls from a web page.'),
    p.kind === 'cli' ? !p.installed && h('p', { class: 'state' }, `Install ${p.name} on this computer, sign in, and restart Sangama.`)
      : h('div', { class: 'row' }, p.oauth && !on && button('Connect with one click', () => startOpenRouter().catch(e => toast(e.message)), { class: 'main' }), input, input && button('Save', keep, { class: p.oauth ? '' : 'main' }),
        (on || p.nokey) && button(p.nokey && !on ? 'Look for models' : 'Test', test, { icon: 'refresh-cw' }), on && !p.nokey && button('Forget key', () => { setKey(p.id, ''); again() }, { class: 'quiet' }), p.keys && h('a', { href: p.keys, target: '_blank', rel: 'noopener noreferrer' }, 'Get a key', icon('external-link'))),
    state)
}

const views = {
  connections: () => {
    const name = h('input', { placeholder: 'Name', 'aria-label': 'Name' }), base = h('input', { placeholder: 'https://…/v1', 'aria-label': 'Address' }), key = h('input', { type: 'password', placeholder: 'Key, if it needs one', 'aria-label': 'Key', autocomplete: 'off' })
    const add = () => {
      let u; try { u = new URL(base.value.trim()) } catch { return toast('That address is not complete. It starts with https:// and usually ends in /v1.') }
      if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) return toast('Use an https address, so your key is not sent in the open.')
      const p = { id: 'own-' + id(), name: name.value.trim() || u.hostname, base: u.href.replace(/\/+$/, ''), kind: 'openai', tier: 'local', custom: true, note: u.href }
      set({ custom: [...settings.custom, p] }); if (key.value.trim()) setKey(p.id, key.value.trim()); again()
      refresh(p).then(() => again(), e => toast(e.message))
    }
    const groups = [['Through this computer', p => p.tier === 'plan' || (p.id === 'ollama' && local)], ['Free tiers', p => p.tier === 'free'], ['Paid by use', p => p.tier === 'paid']]
    return [
      h('p', { class: 'lead' }, 'Sangama has no server. Your keys and chats stay in this browser, and each question goes straight to the makers of the two models you picked.'),
      field('Remember keys on this device', settings.remember ? 'Keys are kept in this browser until you remove them. Do not use this on a shared computer.' : 'Keys are forgotten when you close this tab.', toggle('remember', saveKeys)),
      groups.map(([title, f]) => { const list = PROVIDERS.filter(f); return list.length > 0 && [h('h2', null, title), list.map(connection)] }),
      h('h2', null, 'Your own address'), h('p', { class: 'muted' }, 'Any service that speaks the OpenAI format and allows calls from web pages.'),
      settings.custom.map(p => h('article', { class: 'connection on' }, h('header', null, h('h3', null, p.name), h('small', null, p.base), h('span', { class: 'gap' }), button('Test', () => refresh(p).then(l => { toast(`${l.length} models found.`); again() }, e => toast(e.message))), button('Remove', () => { setKey(p.id, ''); set({ custom: settings.custom.filter(x => x.id !== p.id) }); again() }, { class: 'quiet' })))),
      h('div', { class: 'row' }, name, base, key, button('Add', add)),
      h('h2', null, 'Not here on purpose'), h('p', { class: 'muted' }, 'Duck.ai and LMArena have no public interface for apps, and their terms forbid automatic use. The blind vote in Sangama gives you the arena idea with your own models.'),
    ]
  },
  models: () => {
    const list = everyProvider().filter(connected).flatMap(p => (catalog[p.id] || []).map(m => ({ p, m })))
    const box = h('div', { class: 'model-list' }), search = h('input', { type: 'search', placeholder: `Search ${list.length} models`, 'aria-label': 'Search models', oninput: () => fill() })
    const fill = () => {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
      const hit = list.filter(({ p, m }) => words.every(w => `${m.id} ${m.name} ${p.name} ${m.free ? 'free' : ''}`.toLowerCase().includes(w)))
      box.replaceChildren(...hit.slice(0, 80).map(({ p, m }) => {
        const k = p.id + '|' + m.id, on = settings.stars.includes(k)
        return h('label', null, h('input', { type: 'checkbox', checked: on, onchange: () => set({ stars: settings.stars.includes(k) ? settings.stars.filter(x => x !== k) : [...settings.stars, k] }) }), h('b', null, shortModel(m.id)), h('small', null, p.name), m.free && h('span', { class: 'tag free' }, 'Free'))
      }), hit.length > 80 ? h('p', { class: 'muted' }, `${hit.length - 80} more. Search to narrow it down.`) : '')
    }
    fill()
    return [field('Who leads', 'The lead writes joint answers and maps.', choice('lead', [['a', 'Left model'], ['b', 'Right model']])),
      field('Blind by default', 'Sides are shuffled and names stay hidden until you vote. With three or more favourites, two of them are drawn at random.', toggle('blind')),
      h('h2', null, 'Favourites'), h('p', { class: 'muted' }, 'Ticked models come first when you pick, and take part in blind rounds.'), list.length ? [search, box] : h('p', null, 'Connect a maker first. ', h('a', { href: '#settings/connections' }, 'Open connections'))]
  },
  answers: () => {
    const roleName = h('input', { placeholder: 'Role name', 'aria-label': 'Role name' }), roleText = h('textarea', { rows: 2, placeholder: 'How it should answer', 'aria-label': 'Role instructions' })
    return [
      h('label', { class: 'tall' }, h('b', null, 'What both models should always know'), h('small', null, 'About you, your work, or how you like answers. Sent with every question.'), h('textarea', { rows: 5, value: settings.instructions, placeholder: 'For example: I am a developer in India. Use simple English and give prices in rupees.', onchange: e => set({ instructions: e.target.value }) })),
      field('Answer length', null, choice('length', [['short', 'Short'], ['normal', 'Up to the model'], ['long', 'Thorough']])),
      field('Answer language', 'Empty means the language you write in.', h('input', { value: settings.language, placeholder: 'For example Kannada', onchange: e => set({ language: e.target.value.trim().slice(0, 40) }) })),
      field('How much it remembers', 'Of the cards your question grew from. Small fits the tightest free tiers.', choice('memory', [[8000, 'Small'], [24000, 'Medium'], [100000, 'Large']])),
      field('Temperature', 'Higher is more varied. Some models refuse it, so empty is safest.', h('input', { type: 'number', min: '0', max: '2', step: '0.1', value: String(settings.temperature), placeholder: 'Default', onchange: e => set({ temperature: e.target.value === '' ? '' : Math.min(2, Math.max(0, +e.target.value)) }) })),
      field('Send with Enter', 'Off: Ctrl+Enter sends.', toggle('enter')),
      h('h2', null, 'Roles'), h('p', { class: 'muted' }, 'Give each side its own way of thinking, such as a builder on the left and a sceptic on the right.'),
      h('dl', null, [...ROLES.slice(1), ...settings.roles].map(r => [h('dt', null, r.name, r.own && iconButton('trash-2', 'Delete ' + r.name, () => { set({ roles: settings.roles.filter(x => x.id !== r.id), roleA: settings.roleA === r.id ? 'plain' : settings.roleA, roleB: settings.roleB === r.id ? 'plain' : settings.roleB }); again() })), h('dd', null, r.text)])),
      h('div', { class: 'stack' }, roleName, roleText, button('Add role', () => { if (!roleName.value.trim() || !roleText.value.trim()) return toast('Give the role a name and say how it should answer.'); set({ roles: [...settings.roles, { id: 'own-' + id(), own: true, name: roleName.value.trim().slice(0, 40), text: roleText.value.trim() }] }); again() }))]
  },
  look: () => [
    field('Theme', null, choice('theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']])),
    field('River colours', 'The two models keep these colours everywhere.', choice('rivers', [['sangam', 'Sangam'], ['monsoon', 'Monsoon'], ['kaveri', 'Kaveri'], ['ink', 'Ink']])),
    field('Text size', 'Of answers in the reading view.', h('div', { class: 'row' }, h('input', { type: 'range', min: '14', max: '26', value: String(settings.size), 'aria-label': 'Text size', oninput: e => { set({ size: +e.target.value }); e.target.nextSibling.textContent = settings.size + ' px' } }), h('output', null, settings.size + ' px'))),
    field('Answers', 'You can drag the line between two columns.', choice('answers', [['columns', 'Side by side'], ['stacked', 'One below the other']])),
    field('Page width', null, choice('width', [['full', 'Whole window'], ['calm', 'Narrower']])),
    field('Reading font', null, choice('font', [['clean', 'Hanken'], ['serif', 'Serif'], ['system', 'System']])),
    field('Start in', null, choice('view', [['read', 'Read'], ['both', 'Both'], ['map', 'Map']])),
    field('Movement', null, choice('motion', [['system', 'System'], ['on', 'On'], ['off', 'Off']])),
    button('Reset the look', () => { const { theme, rivers, size, width, answers, split, font, view, motion } = DEFAULTS; set({ theme, rivers, size, width, answers, split, font, view, motion }); again() }),
  ],
  score: () => {
    const board = {}
    for (const v of settings.votes) if (v.v !== 'bad') for (const s of ['a', 'b']) { const r = board[v[s]] ||= { k: v[s], n: 0, won: 0, tie: 0 }; r.n++; if (v.v === s) r.won++; if (v.v === 'tie') r.tie++ }
    const rows = Object.values(board).sort((x, y) => (y.won + y.tie / 2) / y.n - (x.won + x.tie / 2) / x.n || y.n - x.n)
    const blind = settings.votes.filter(v => v.blind).length
    return [h('p', { class: 'lead' }, 'Which models do best on your questions. It counts your own votes and stays on this device.'),
      rows.length ? [h('div', { class: 'table' }, h('table', null, h('thead', null, h('tr', null, ['Model', 'Rounds', 'Won', 'Equal', 'Score'].map(x => h('th', null, x)))), h('tbody', null, rows.map(r => { const [pid, ...m] = r.k.split('|'); return h('tr', null, h('td', null, h('b', null, shortModel(m.join('|'))), ' ', h('small', null, provider(pid)?.name || '')), h('td', null, r.n), h('td', null, r.won), h('td', null, r.tie), h('td', null, Math.round((r.won + r.tie / 2) / r.n * 100) + '%')) })))),
        h('p', { class: 'muted' }, `${settings.votes.length} votes, ${blind} of them blind. Blind votes are the fair ones, and a score from fewer than about 20 rounds is mostly luck.`), button('Clear the scoreboard', async () => { if (await sure('Clear all votes?', 'This cannot be undone.', 'Clear')) { set({ votes: [] }); again() } })]
        : h('p', null, 'No votes yet. Under each pair of answers, choose which is better.')]
  },
  keys: () => h('dl', { class: 'keys' }, [['Enter', 'Send. Shift+Enter starts a new line'], ['Ctrl K', 'Find a chat, model or action'], ['Alt N', 'New chat'], ['Ctrl 1, 2, 3', 'Read, Both, Map'], ['Ctrl B', 'Hide or show the chats'], ['Ctrl ,', 'Settings'], ['Esc', 'Stop the answers'], ['F', 'See the whole map'], ['Arrows', 'Walk between cards on the map'], ['Ctrl + scroll', 'Zoom the map']].map(([k, v]) => [h('dt', null, h('kbd', null, k)), h('dd', null, v)])),
  data: () => {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      try {
        const d = JSON.parse(await file.files[0].text()), list = (d.chats || []).map(cleanChat).filter(Boolean)
        if (!list.length) throw 0
        for (const c of list) { if (chats[c.id]) { c.id = id(); c.title += ' (imported)' } await save(c) }
        toast(`${list.length} chats added.`)
      } catch { toast('That file is not a Sangama backup.') }
    } })
    return [h('p', { class: 'lead' }, `${Object.keys(chats).length} chats, stored in this browser only. Clearing the browser’s data deletes them, so export now and then.`),
      field('Export everything', 'Chats and settings as one file. Keys are left out.', button('Export', () => download('sangama-backup.json', JSON.stringify(backup(), null, 1), 'application/json'), { icon: 'download' })),
      field('Import a backup', 'Adds its chats to yours. Nothing is replaced.', [file, button('Choose a file', () => file.click(), { icon: 'folder-open' })]),
      field('Delete everything', 'All chats, settings, votes and keys on this device.', button('Delete', async () => {
        if (!await sure('Delete everything?', 'Chats, settings, votes and keys are removed from this browser. This cannot be undone.', 'Delete everything')) return
        for (const k of Object.keys(chats)) await remove(k)
        for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith('sangama.')) s.removeItem(k)
        location.href = location.pathname
      }, { class: 'danger', icon: 'trash-2' }))]
  },
  computer: () => {
    const cmd = 'git clone https://github.com/pankqx/sangama.git\ncd sangama\npython3 chat.py'
    return local ? h('p', { class: 'lead' }, 'You are using the local version. Every maker works here, and so do the Claude Code and Codex subscriptions signed in on this computer, and Ollama.')
      : [h('p', { class: 'lead' }, 'The same app, started on your own computer, can do more: use your Claude and ChatGPT subscriptions through Claude Code and Codex, your Ollama models, and makers that refuse calls from web pages.'),
        h('div', { class: 'code' }, h('div', { class: 'code-bar' }, h('span', null, 'Terminal'), h('button', { type: 'button', onclick: e => copy(cmd, e.currentTarget) }, 'Copy')), h('pre', null, cmd)), h('p', null, 'It opens at http://127.0.0.1:8766 and needs only Python 3.10 or newer. Chats on this page and in the local version are separate: move them with Export and Import.')]
  },
}
