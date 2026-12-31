// Markdown to a small tree, and the tree to DOM nodes. Text from a model is never used as HTML,
// so an answer cannot run code here. Pictures become links: loading one would tell its server you read it.

const INLINE = /(`+)([\s\S]*?[^`])\1(?!`)|!?\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|\*\*(\S(?:[\s\S]*?\S)?)\*\*|__(\S(?:[\s\S]*?\S)?)__|~~(\S(?:[\s\S]*?\S)?)~~|\*(\S(?:[^*\n]*?\S)?)\*|(?<![\w])_(\S(?:[^_\n]*?\S)?)_(?![\w])|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/

export function inline(text) {
  const out = []
  let rest = text
  while (rest) {
    const m = INLINE.exec(rest)
    if (!m) { out.push(rest); break }
    if (m.index) out.push(rest.slice(0, m.index))
    if (m[1]) out.push({ tag: 'code', kids: [m[2].trim()] })
    else if (m[4]) out.push(safeLink(m[4]) ? { tag: 'a', href: m[4], kids: inline(m[3] || m[4]) } : m[0])
    else if (m[5] || m[6]) out.push({ tag: 'strong', kids: inline(m[5] || m[6]) })
    else if (m[7]) out.push({ tag: 'del', kids: inline(m[7]) })
    else if (m[8] || m[9]) out.push({ tag: 'em', kids: inline(m[8] || m[9]) })
    else out.push({ tag: 'a', href: m[10], kids: [m[10]] })
    rest = rest.slice(m.index + m[0].length)
  }
  return out
}

export const safeLink = url => /^(https?:\/\/|mailto:)/i.test(url)

const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/
const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))

export function blocks(text) {
  return parse(String(text).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'))
}

function parse(lines) {
  const out = []
  let i = 0, para = []
  const flush = () => { if (para.length) out.push({ tag: 'p', kids: inline(para.join('\n')) }); para = [] }
  while (i < lines.length) {
    const line = lines[i]
    let m
    if ((m = FENCE.exec(line))) {
      flush()
      const body = []
      const end = new RegExp('^\\s{0,3}' + m[1][0] + '{' + m[1].length + ',}\\s*$')
      for (i++; i < lines.length && !end.test(lines[i]); i++) body.push(lines[i])
      i++
      out.push({ tag: 'pre', lang: m[2], text: body.join('\n') })
    } else if (!line.trim()) { flush(); i++
    } else if ((m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(line))) {
      flush(); out.push({ tag: 'h' + m[1].length, kids: inline(m[2]) }); i++
    } else if (RULE.test(line)) { flush(); out.push({ tag: 'hr' }); i++
    } else if (/^\s{0,3}>/.test(line)) {
      flush()
      const body = []
      for (; i < lines.length && /^\s{0,3}>/.test(lines[i]); i++) body.push(lines[i].replace(/^\s{0,3}> ?/, ''))
      out.push({ tag: 'blockquote', kids: parse(body) })
    } else if (line.includes('|') && /^[\s|:-]*-[\s|:-]*$/.test(lines[i + 1] || '') && lines[i + 1].includes('|')) {
      flush()
      const head = cells(line), rows = []
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) rows.push(cells(lines[i]))
      out.push({ tag: 'table', head: head.map(inline), rows: rows.map(r => head.map((_, k) => inline(r[k] || ''))) })
    } else if ((m = ITEM.exec(line)) && (!para.length || !/^\d/.test(m[2]) || parseInt(m[2]) === 1)) {
      flush()
      const indent = m[1].length, ordered = /\d/.test(m[2]), items = []
      const start = parseInt(m[2]) || 1
      while (i < lines.length) {
        const it = ITEM.exec(lines[i])
        if (!it || it[1].length > indent + 1 || it[1].length < indent || /\d/.test(it[2]) !== ordered) break
        const body = [it[3]]
        const deep = it[1].length + it[2].length + 1
        for (i++; i < lines.length; i++) {
          const l = lines[i], lead = l.length - l.trimStart().length
          if (!l.trim()) {
            const next = lines[i + 1] || ''
            const nextLead = next.length - next.trimStart().length
            if (next.trim() && nextLead > indent + 1) { body.push(''); continue }
            break
          }
          if (lead > indent + 1) body.push(l.slice(Math.min(lead, deep)))
          else if (ITEM.test(l) || RULE.test(l) || FENCE.test(l) || /^\s{0,3}(#{1,6}\s|>)/.test(l) || !body[body.length - 1]) break
          else body.push(l.trim())
        }
        items.push(tight(parse(body)))
        if (!(lines[i] || '').trim() && ITEM.test(lines[i + 1] || '') && ITEM.exec(lines[i + 1])[1].length >= indent) i++
      }
      out.push({ tag: ordered ? 'ol' : 'ul', start, items })
    } else { para.push(line.trim()); i++ }
  }
  flush()
  return out
}

// "- word" should not be a paragraph inside a list item
const tight = list => list[0]?.tag === 'p' ? [{ tag: 'span', kids: list[0].kids }, ...list.slice(1)] : list

export function plain(text) {
  const walk = n => typeof n === 'string' ? n
    : n.tag === 'pre' ? n.text + ' '
    : n.items ? n.items.map(it => it.map(walk).join(' ')).join('; ') + ' '
    : n.head ? n.rows.map(r => r.map(c => c.map(walk).join('')).join(', ')).join('; ') + ' '
    : (n.kids || []).map(walk).join('') + (/^(p|h\d|blockquote)$/.test(n.tag) ? ' ' : '')
  return blocks(text).map(walk).join('').replace(/\s+/g, ' ').trim()
}

// The line that stands for an answer when the map is zoomed out
export function headline(text) {
  const first = blocks(text).find(b => /^h\d$/.test(b.tag))
  const line = first ? first.kids.map(kidText).join('').trim() : plain(text)
  const sentence = first ? line : (/^.{12,}?[.!?](?=\s|$)/.exec(line)?.[0] || line)
  return sentence.length > 96 ? sentence.slice(0, 93).replace(/\s+\S*$/, '') + '…' : sentence
}
const kidText = k => typeof k === 'string' ? k : (k.kids || []).map(kidText).join('')

export function toDom(text, onCopy) {
  const make = n => {
    if (typeof n === 'string') return document.createTextNode(n)
    if (n.tag === 'pre') {
      const box = document.createElement('div'); box.className = 'code'
      const bar = document.createElement('div'); bar.className = 'code-bar'
      const name = document.createElement('span'); name.textContent = n.lang || 'text'
      const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Copy'
      button.onclick = () => onCopy?.(n.text, button)
      bar.append(name, button)
      const pre = document.createElement('pre'), code = document.createElement('code')
      code.textContent = n.text; pre.append(code); box.append(bar, pre)
      return box
    }
    if (n.tag === 'table') {
      const wrap = document.createElement('div'); wrap.className = 'table'
      const table = document.createElement('table')
      const row = (list, tag) => { const tr = document.createElement('tr'); for (const c of list) { const e = document.createElement(tag); e.append(...c.map(make)); tr.append(e) } return tr }
      const head = document.createElement('thead'), body = document.createElement('tbody')
      head.append(row(n.head, 'th')); body.append(...n.rows.map(r => row(r, 'td')))
      table.append(head, body); wrap.append(table)
      return wrap
    }
    const e = document.createElement(n.tag)
    if (n.tag === 'a') { e.href = n.href; e.target = '_blank'; e.rel = 'noopener noreferrer' }
    if (n.items) {
      if (n.tag === 'ol' && n.start > 1) e.start = n.start
      for (const it of n.items) { const li = document.createElement('li'); li.append(...it.map(make)); e.append(li) }
    }
    if (n.kids) e.append(...n.kids.map(make))
    return e
  }
  const f = document.createDocumentFragment()
  f.append(...blocks(text).map(make))
  return f
}
