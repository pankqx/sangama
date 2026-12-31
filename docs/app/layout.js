// Where everything goes on the map. Sizes are fixed, so a place never depends on how far you zoomed
// or on which text has arrived. Rivers run down: what grows from a turn stands below it.

export const S = { W: 300, H: 196, GAP: 20, HEAD: 76, RIVER: 44, FINAL: 176, DOWN: 96, SIDE: 72 }

export function shape(turn) {
  const tiles = []
  const top = S.HEAD + S.RIVER
  if (turn.mode === 'map') {
    const n = turn.cards?.length || 3, cols = Math.min(3, n)
    const w = cols * S.W + (cols - 1) * S.GAP
    for (let i = 0; i < n; i++) tiles.push({ part: turn.cards ? 'c' + i : 'wait', x: (i % cols) * (S.W + S.GAP), y: top + Math.floor(i / cols) * (S.H + S.GAP), w: S.W, h: S.H })
    return { w, h: top + Math.ceil(n / cols) * (S.H + S.GAP) - S.GAP, tiles }
  }
  const w = 2 * S.W + S.GAP
  tiles.push({ part: 'a', x: 0, y: top, w: S.W, h: S.H }, { part: 'b', x: S.W + S.GAP, y: top, w: S.W, h: S.H })
  if (!turn.final) return { w, h: top + S.H, tiles }
  tiles.push({ part: 'final', x: 0, y: top + S.H + S.RIVER, w, h: S.FINAL })
  return { w, h: top + S.H + S.RIVER + S.FINAL, tiles }
}

// What grew from the left answer stands left, from the right answer right, so lines do not cross
const side = t => ({ a: 0, b: 2 })[t.from] ?? 1
export const childrenOf = (turns, id) => Object.values(turns).filter(t => (t.parent || '') === (id || '')).sort((x, y) => side(x) - side(y) || x.at - y.at)

export function arrange(turns) {
  const at = {}
  const measure = t => {
    const s = shape(t), kids = t.fold ? [] : childrenOf(turns, t.id).map(measure)
    const below = kids.reduce((n, k) => n + k.span, 0) + Math.max(0, kids.length - 1) * S.SIDE
    return { t, s, kids, below, span: Math.max(s.w, below) }
  }
  const put = (m, left, top, dx, dy) => {
    dx += m.t.dx || 0; dy += m.t.dy || 0
    at[m.t.id] = { x: left + (m.span - m.s.w) / 2 + dx, y: top + dy, ...m.s }
    let x = left + (m.span - m.below) / 2
    for (const k of m.kids) { put(k, x, top + m.s.h + S.DOWN, dx, dy); x += k.span + S.SIDE }
  }
  let x = 0
  for (const root of childrenOf(turns, '').map(measure)) { put(root, x, 0, 0, 0); x += root.span + S.SIDE * 2 }
  return at
}

export function bounds(at) {
  const all = Object.values(at)
  if (!all.length) return { x: 0, y: 0, w: 1, h: 1 }
  const x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y))
  return { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x, h: Math.max(...all.map(b => b.y + b.h)) - y }
}

export const bend = (x1, y1, x2, y2) => { const m = (y1 + y2) / 2; return `M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}` }

// Lines inside a turn (question to answers to joint answer) and from it to what grew below
export function rivers(turns, at) {
  const out = []
  for (const [id, b] of Object.entries(at)) {
    const t = turns[id], mid = b.x + b.w / 2, head = b.y + S.HEAD
    if (t.mode !== 'map') {
      const [a, c, f] = b.tiles
      out.push({ id, river: 'a', d: bend(mid - 5, head, b.x + a.w / 2, b.y + a.y) }, { id, river: 'b', d: bend(mid + 5, head, b.x + c.x + c.w / 2, b.y + c.y) })
      if (f) out.push({ id, river: 'a', d: bend(b.x + a.w / 2, b.y + a.y + a.h, mid - 5, b.y + f.y) }, { id, river: 'b', d: bend(b.x + c.x + c.w / 2, b.y + c.y + c.h, mid + 5, b.y + f.y) })
    } else out.push({ id, river: 'c', d: bend(mid, head, mid, b.y + b.tiles[0].y) })
    const p = turns[t.parent], pb = at[t.parent]
    if (!p || !pb) continue
    const tile = pb.tiles.find(x => x.part === t.from)
    const x1 = pb.x + (tile ? tile.x + tile.w / 2 : pb.w / 2), y1 = pb.y + (tile ? tile.y + tile.h : pb.h)
    if (tile && p.final && /^[ab]$/.test(t.from)) {             // around the joint answer, not through it
      const o = t.from === 'a' ? -1 : 1, edge = pb.x + (o < 0 ? 0 : pb.w), y = pb.y + tile.y + tile.h / 2, low = pb.y + pb.h
      out.push({ id, river: t.from, d: `M${edge} ${y}C${edge + o * 50} ${y} ${edge + o * 44} ${y + 50} ${edge + o * 44} ${y + 90}V${low - 10}C${edge + o * 44} ${low + 60} ${mid} ${low + 20} ${mid} ${b.y}` })
    } else if (t.from === 'a' || t.from === 'b') out.push({ id, river: t.from, d: bend(x1, y1, mid, b.y) })
    else if (tile || p.mode === 'map' || p.final) out.push({ id, river: 'c', d: bend(x1, y1, mid, b.y) })
    else out.push({ id, river: 'a', d: bend(x1 - 5, y1, mid - 5, b.y) }, { id, river: 'b', d: bend(x1 + 5, y1, mid + 5, b.y) })
  }
  return out
}
