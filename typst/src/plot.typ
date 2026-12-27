// A figure drawn from numbers (docs/specs/plots.md): the grid of a coordinate system with a number at its grid lines,
// two axes, lines, points and their labels. The CLI has done the mathematics (src/plot/geometry.ts): the IR gives
// every place in cells from the lower left corner of the grid, every line cut to the grid and every number as printed.
// Here it is only scaled to the width of the figure, and the labels find their places, which needs measured text.
//
// By default the numbers stand below and left of the grid. A theme can instead put them at the axes, leaving
// the whole width for the grid, and can replace grid lines with dots. A cell is square. All
// colours, strokes and text sizes are tokens: the grid is figure.grid with stroke.hairline, the axes are color.text
// with stroke.rule, lines take figure.stroke and the colours of color.figure-series in turn, text figure.font-size.
//
// The drawing is a `figure` element with the author's alt text, so the tagged PDF holds one figure, announced as the
// author describes it, not a heap of numbers.

#import "tokens.typ": paint, rule, size
#import "ruled.typ": dotted-line
#import "text.typ": inline-text, measurable
#import "markers.typ": plot-misfit, too-wide

/// The least size of a cell: closer grid lines cannot be told apart in a copy. A spec value, not a token.
#let least-cell = 2mm

/// The space between a number, a label or a tick and what it stands beside.
#let gap = 2pt

/// The arrow head of an axis, relative to its stroke: its length and half its width (as in ruled.typ).
#let arrow = (length: 7, half: 2.5)

/// A line is this much wider than figure.stroke, so it stands out from the axes, and a point's radius this multiple.
#let line-weight = 1.5
#let point-radius = 2.75

/// The dashes of line 1, 2, 3, … in multiples of its thickness: lines are told apart in a grey print too.
#let dashes = (none, (5, 2.5), (1, 2), (7, 2, 1, 2))

/// A label of the x axis up to this share of the figure stands beside the arrow, a longer one below the numbers.
/// Whether a tall one has room beside it is told in `drawing`.
#let beside-share = 1 / 8

/// Prefer half and whole multiples of π when the grid permits. A short range can still show smaller fractions.
#let intervals(axis) = {
  let usual = (1, 2, 5, 10, 20, 50)
  if "major" not in axis { return usual }
  let major = (1, 2, 4, 8, 16, 32).map(n => n * axis.major)
  major.filter(n => n <= axis.cells) + usual
}

/// The grid lines of `axis` that have a number, when every `every`-th step from 0 has one.
#let numbered(axis, every) = if every == none { () } else {
  range(axis.cells + 1).filter(index => calc.rem-euclid(axis.first + index, every) == 0)
}

/// Of every how many grid lines one has a number, so that neighbours that need `needed` each do not touch.
#let thinning(axis, needed, cell) = intervals(axis).find(every => (
  every * cell >= needed and ("major" not in axis or numbered(axis, every).len() >= 2)
))

/// The grid line where the other axis crosses `axis`: at 0, or where 0 is not in its range, at its first one, beside
/// the numbers.
#let crossing(axis) = if axis.first <= 0 and -axis.first <= axis.cells { -axis.first } else { 0 }

/// Numbered ticks inside the grid. Leave the crossing and the edges free for the axes and their arrows.
/// Prefer room to write between numbers. A short axis can have closer neighbours if they still fit.
/// Measure only the numbers that will be printed: intermediate steps can be much wider than whole ones.
#let axis-ticks(axis, cell, horizontal) = {
  let compact = ()
  for every in intervals(axis) {
    let indices = numbered(axis, every).filter(i => i > 0 and i < axis.cells and i != crossing(axis))
    if indices.len() < 2 { continue }
    let ticks = indices.map(i => {
      let number = axis.numbers.at(i).replace(regex("[,.]0+$"), "")
      let (width, height) = measure(number)
      (i: i, number: number, width: width, height: height)
    })
    let room = every * cell
    let extent = calc.max(..ticks.map(tick => if horizontal { tick.width } else { tick.height }))
    if extent + 2 * gap > room { continue }
    if ticks.any(tick => {
      let free = calc.min(tick.i, axis.cells - tick.i, calc.abs(tick.i - crossing(axis))) * cell
      free < (if horizontal { tick.width } else { tick.height }) / 2 + gap
    }) { continue }
    if room >= 2.25em.to-absolute() { return ticks }
    if compact.len() == 0 { compact = ticks }
  }
  compact
}

// Boxes are `(left, top, right, bottom)` and points `(x, y)`, in points (1pt) from the upper left corner of the grid.

/// Whether the segment from `a` to `b` meets `box`: they overlap along both axes and across the segment.
#let meets(box, a, b) = {
  let (left, top, right, bottom) = box
  let ((ax, ay), (bx, by)) = (a, b)
  if calc.max(ax, bx) < left or calc.min(ax, bx) > right { return false }
  if calc.max(ay, by) < top or calc.min(ay, by) > bottom { return false }
  let (dx, dy) = (bx - ax, by - ay)
  let across = dx * ((top + bottom) / 2 - ay) - dy * ((left + right) / 2 - ax)
  calc.abs(across) <= (right - left) / 2 * calc.abs(dy) + (bottom - top) / 2 * calc.abs(dx)
}

/// Whether two boxes overlap.
#let overlap(a, b) = a.at(0) < b.at(2) and b.at(0) < a.at(2) and a.at(1) < b.at(3) and b.at(1) < a.at(3)

/// The eight places for a label `width` by `height` around `at`, `away` from it: the corners first, then the sides.
#let places-around(at, width, height, away) = {
  let (x, y) = at
  let near = away * 0.7
  let (left, right) = (x - near - width, x + near)
  let (above, below) = (y - near - height, y + near)
  let (middle, centre) = (y - height / 2, x - width / 2)
  (
    (right, above),
    (left, above),
    (right, below),
    (left, below),
    (x + away, middle),
    (x - away - width, middle),
    (centre, y - away - height),
    (centre, y + away),
  )
}

/// `box`, larger by `by` on every side.
#let grown(box, by) = (box.at(0) - by, box.at(1) - by, box.at(2) + by, box.at(3) + by)

/// The corners `path` without those a straight stretch only passes through, and without repeated ones.
#let bends(path, sampled: false) = {
  let on((x, y), (ax, ay), (bx, by)) = {
    let across = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    let between = (x - ax) * (x - bx) + (y - ay) * (y - by)
    calc.abs(across) <= 0.01 * (calc.abs(bx - ax) + calc.abs(by - ay)) and between <= 0.01
  }
  // The curved functions already share a sampling grid. A tolerance applied one point at a time
  // could flatten a shallow curve. Only reduce a sampled piece if every point lies on its chord.
  if sampled {
    let (a, b) = (path.first(), path.last())
    return if path.all(point => on(point, a, b)) { (a, b) } else { path }
  }
  let kept = ()
  for corner in path {
    while kept.len() > 1 and on(kept.last(), kept.at(-2), corner) { kept = kept.slice(0, -1) }
    kept.push(corner)
  }
  kept
}

/// Whether two lines, given by their `bends`, lie on each other from end to end, whichever way they run: only then is
/// a label beside one right for the other too. Lines that share a stretch and part, or of which one is a piece of the
/// other, do not.
#let coincide(one, other) = {
  let same(a, b) = a.zip(b).all((((ax, ay), (bx, by))) => calc.abs(ax - bx) <= 0.01 and calc.abs(ay - by) <= 0.01)
  one.len() == other.len() and one.zip(other).all(((a, b)) => (
    a.len() == b.len() and (same(a, b) or same(a, b.rev()))
  ))
}

/// A line's label stands `label-gap` from a spot on its line at most, and `clearance` from every other line at least.
#let label-gap = 4
#let clearance = 6

/// The cost of a place too close to another line, above all other costs together.
#let ambiguous = 100000

/// The place of a label among `places`, the first of the least cost, as `(cost, box)`: too close to one of `others`,
/// the segments of the lines it must not be read with, costs most (`ambiguous`), then outside the grid (`width` by `height`), then on
/// another label or a point, then close to one of `rivals`, then on a line, then on an axis. `taken` are the boxes of
/// labels and points, `rivals` those it could be read with: for a point's label the other points, for a line's the
/// other labels. `lines` groups segments by line (for a line's label its own). Eight places in turn lie around one spot (`places-around`), so only the lines near it
/// are held against them: a plot with many points and labels would take several times as long otherwise.
#let best-place(places, label, width, height, taken, rivals, lines, others, axes) = {
  let best = none
  for spot in places.chunks(8) {
    // Never outside: a label no wider than the grid is moved in.
    let boxes = spot.map(((x, y)) => {
      let left = calc.max(0, calc.min(x, width - label.width))
      let top = calc.max(0, calc.min(y, height - label.height))
      (left, top, left + label.width, top + label.height)
    })
    let (west, north) = (calc.min(..boxes.map(box => box.at(0))), calc.min(..boxes.map(box => box.at(1))))
    let (east, south) = (calc.max(..boxes.map(box => box.at(2))), calc.max(..boxes.map(box => box.at(3))))
    let near(segments, (left, top, right, bottom)) = segments.filter((((ax, ay), (bx, by))) => (
      (ax >= left or bx >= left)
        and (ax <= right or bx <= right)
        and (ay >= top or by >= top)
        and (ay <= bottom or by <= bottom)
    ))
    let around = (west, north, east, south)
    let near-lines = lines.map(line => (line.sampled, near(line.parts, around)))
    let near-others = near(others, grown(around, clearance))
    for ((x, y), box) in spot.zip(boxes) {
      let cost = if box.at(0) != x or box.at(1) != y { 20 } else { 0 }
      cost += 10 * taken.filter(other => overlap(box, other)).len()
      if best == none or cost < best.cost {
        cost += 5 * rivals.filter(other => overlap(grown(box, label-gap), other)).len()
        // A denser sample of the same curve must not outweigh a point or another label.
        for (sampled, parts) in near-lines {
          let hit((a, b)) = meets(box, a, b)
          if sampled {
            if parts.any(hit) { cost += 4 }
          } else {
            cost += 4 * parts.filter(hit).len()
          }
        }
        cost += axes.filter(((a, b)) => meets(box, a, b)).len()
      }
      if best == none or cost < best.cost {
        if near-others.any(((a, b)) => meets(grown(box, clearance), a, b)) { cost += ambiguous }
      }
      if best == none or cost < best.cost { best = (cost: cost, box: box) }
      if best.cost == 0 { return best }
    }
  }
  best
}

/// The segments of the corners `path`.
#let segments(path) = path.slice(0, -1).zip(path.slice(1))

/// The point at the share `t` along the visible segments. Gaps between pieces have no segment.
#let along(parts, t) = {
  let at = t * parts.len()
  let index = calc.min(calc.floor(at), parts.len() - 1)
  let ((ax, ay), (bx, by)) = parts.at(index)
  (ax + (at - index) * (bx - ax), ay + (at - index) * (by - ay))
}

/// A scale inside the grid. Numbers sit below x and left of y where possible, on the other side at an
/// edge or near a marked point. If neither side has room the outer scales keep the numbers legible.
/// Short axis names can sit across the arrow. Leave a line beyond the grid for a longer name.
#let inside-scales(item, width, x-label, y-label, radius, theme) = {
  if theme.figure.at("numbers", default: "outside") != "axes" { return none }
  // If both arrows point at the same corner, each needs its own space beyond the grid.
  if crossing(item.x) == item.x.cells and crossing(item.y) == item.y.cells { return none }
  let cell = width / item.x.cells
  let height = cell * item.y.cells
  let across = axis-ticks(item.x, cell, true)
  let up = axis-ticks(item.y, cell, false)
  if across.len() == 0 or up.len() == 0 { return none }
  let (x, y) = (cell * crossing(item.x), height - cell * crossing(item.y))
  let marks = item.points.map(point => {
    let (a, b) = (point.at.first() * cell, height - point.at.last() * cell)
    grown((a / 1pt, b / 1pt, a / 1pt, b / 1pt), radius / 1pt)
  })
  let clear(label, others) = {
    let (l, t, r, b) = label.box
    let halo = grown(label.box, gap / 1pt)
    (
      l >= 0 and t >= 0 and r <= width / 1pt and b <= height / 1pt
      and not marks.any(mark => overlap(halo, mark))
      and not others.any(other => overlap(halo, other.box))
    )
  }
  // White behind the writing keeps it legible where a line crosses it.
  let badge(x, y, item, body) = (
    box: (x / 1pt, y / 1pt, (x + item.width) / 1pt, (y + item.height) / 1pt),
    body: box(fill: white, outset: gap / 3, radius: gap / 2, body),
  )
  // Keep the halo strictly outside a point on the tick, even after converting lengths to points.
  let offset = calc.max(2.5 * gap, radius + gap + 0.1pt)
  let muted(tick) = text(fill: paint(theme.color.text-muted), tick.number)
  for below in (true, false) {
    let horizontal = across.map(tick => badge(
      tick.i * cell - tick.width / 2,
      if below { y + offset } else { y - offset - tick.height },
      tick, muted(tick),
    ))
    if not horizontal.all(entry => clear(entry, ())) { continue }
    for to-left in (true, false) {
      let vertical = up.map(tick => badge(
        if to-left { x - offset - tick.width } else { x + offset },
        height - tick.i * cell - tick.height / 2,
        tick, muted(tick),
      ))
      if not vertical.all(entry => clear(entry, horizontal)) { continue }
      let labels = horizontal + vertical
      let inside-x = false
      let inside-y = false
      if x-label != none and x-label.width <= width * beside-share and width - x >= x-label.width + 3 * gap {
        let name = badge(width - gap - x-label.width, y - 2 * gap - x-label.height, x-label, x-label.body)
        inside-x = clear(name, labels)
        if inside-x { labels.push(name) }
      }
      if y-label != none and y-label.width <= width * beside-share and y >= y-label.height + 3 * gap {
        let name = badge(x + 2 * gap, gap, y-label, y-label.body)
        inside-y = clear(name, labels)
        if inside-y { labels.push(name) }
      }
      return (across: across, up: up, labels: labels, x: inside-x, y: inside-y)
    }
  }
}

/// The drawing of the plot `item`, `width` wide, without its alt text and caption. `at` names the figure in the
/// layout markers (markers.typ, `plot-misfit`). Needs a context.
#let drawing(item, width, theme, at) = {
  let ink = paint(theme.color.text)
  let axis-stroke = rule(theme.stroke.rule, theme.color.text)
  let head = arrow.length * size(theme.stroke.rule)
  let half = arrow.half * size(theme.stroke.rule)
  let grid-stroke = rule(theme.stroke.hairline, theme.figure.grid)
  let radius = point-radius * size(theme.figure.stroke)

  // One line of text, its box as wide as the line with a hair for Typst's rounding.
  let line-of(root) = {
    let body = inline-text(root, theme, boxed: true)
    let (width, height) = measure(body)
    (width: width, height: height, body: box(width: width + 0.01pt, body))
  }
  // A label of an axis: one line, or as many as it takes in the figure's width. `misfit` marks a word wider than that.
  let axis-label(name) = if "label" in item.at(name) {
    let root = item.at(name).label
    let label = line-of(root)
    if label.width <= width { return label }
    let piece = too-wide(measurable(root.children, theme), width)
    let misfit = if piece != none { plot-misfit(at, name, piece, width) }
    let body = block(width: width, align(if name == "x" { right } else { left }, inline-text(root, theme)))
    (width: width, height: measure(body).height, body: misfit + body)
  }
  let numbers(axis) = axis.numbers.map(number => measure(number))
  let (x-numbers, y-numbers) = (numbers(item.x), numbers(item.y))
  let (x-label, y-label) = (axis-label("x"), axis-label("y"))
  let (columns, rows) = (item.x.cells, item.y.cells)
  let scales = inside-scales(item, width, x-label, y-label, radius, theme)
  let on-axes = scales != none
  let inside-x = on-axes and scales.x
  let inside-y = on-axes and scales.y
  let widest(sizes) = calc.max(..sizes.map(size => size.width))
  let line-height = calc.max(..x-numbers.map(size => size.height))

  // What stands around the grid. A tick of the length `gap` leads to each number.
  // A tall label stands below too where it would reach the y axis's label or the last number, if that one is long
  // enough to end under it. The size of a cell depends on the outcome, so its least size counts here.
  let fits-beside(label) = {
    let (up, down) = (item.y.cells - crossing(item.y), crossing(item.y))
    let clears-number = label.height / 2 <= down * least-cell + 2 * gap or x-numbers.last().width / 2 <= head
    label.width <= width * beside-share and label.height / 2 <= up * least-cell + head and clears-number
  }
  let beside = x-label != none and fits-beside(x-label)
  let west = calc.max(widest(y-numbers) + 2 * gap, x-numbers.first().width / 2)
  let east = calc.max(head + if beside { gap + x-label.width } else { 0pt }, x-numbers.last().width / 2)
  let north = head + if y-label != none { y-label.height + gap }
  let south = 2.5 * gap + line-height + if x-label != none and not beside { gap + x-label.height }

  if on-axes {
    (west, east) = (0pt, 0pt)
    north = if y-label != none and not inside-y { y-label.height + gap } else { 0pt }
    south = if x-label != none and not inside-x { x-label.height + gap } else { 0pt }
  }
  let room = (width - west - east) / item.x.cells
  if room < least-cell { plot-misfit(at, "cell", least-cell, calc.max(room, 0pt)) }
  let cell = calc.max(room, least-cell)
  let (grid-width, grid-height) = (columns * cell, rows * cell)
  let (origin-x, origin-y) = (crossing(item.x) * cell, grid-height - crossing(item.y) * cell)

  // With white between them: numbers that only just do not touch are hard to read.
  let x-needed = widest(x-numbers) + 0.6em.to-absolute()
  let y-needed = line-height + gap
  let x-shown = numbered(item.x, thinning(item.x, x-needed, cell))
  let y-shown = numbered(item.y, thinning(item.y, y-needed, cell))
  // One number alone gives no scale.
  if not on-axes and x-shown.len() < 2 { plot-misfit(at, "x-numbers", x-needed, cell) }
  if not on-axes and y-shown.len() < 2 { plot-misfit(at, "y-numbers", y-needed, cell, side: "height") }

  // Places in points, for the search of the labels' places.
  let unit = cell / 1pt
  let place-of((x, y)) = (x * unit, (rows - y) * unit)
  let (w, h) = (grid-width / 1pt, grid-height / 1pt)
  let paths = item.lines.map(line => (
    (line.path,) + line.at("pieces", default: ())
  ).map(path => path.map(place-of)))
  let marks = item.points.map(point => place-of(point.at))
  let line-segments = paths.map(pieces => pieces.map(segments).join())
  let obstacles = item.lines.zip(line-segments).map(((line, parts)) => (
    sampled: "pieces" in line, parts: parts,
  ))
  let line-bends = paths.zip(obstacles).map(((pieces, line)) => (
    pieces.map(path => bends(path, sampled: line.sampled))
  ))
  let all-but(entries, nth) = entries.slice(0, nth) + entries.slice(nth + 1)
  let axes = (
    ((0, origin-y / 1pt), (w, origin-y / 1pt)),
    ((origin-x / 1pt, 0), (origin-x / 1pt, h)),
  )
  let r = radius / 1pt
  let taken = marks.map(((x, y)) => (x - r, y - r, x + r, y + r))
  // Reserve the scales before placing the names of points and lines.
  if on-axes { taken += scales.labels.map(entry => grown(entry.box, gap / 1pt)) }
  let labels = ()
  // The points' labels first: a line's label has the whole line to choose from.
  let wanted = item.points.zip(marks).enumerate().map(((index, (point, mark))) => (
    what: "point",
    nth: index + 1,
    root: point.at("label", default: none),
    places: label => places-around(mark, label.width, label.height, r + 2),
    rivals: all-but(taken, index),
    lines: obstacles,
    others: (),
  ))
  wanted += item.lines.zip(line-segments).enumerate().map(((index, (line, parts))) => (
    what: "line",
    nth: index + 1,
    root: line.at("label", default: none),
    places: label => (0.93, 0.07, 0.8, 0.2, 0.65, 0.35, 0.5, 0.97, 0.03)
      .map(t => places-around(along(parts, t), label.width, label.height, label-gap))
      .join(),
    rivals: (),
    lines: (obstacles.at(index),),
    others: line-segments
      .zip(line-bends)
      .filter(((_, other)) => not coincide(line-bends.at(index), other))
      .map(((segments, _)) => segments)
      .join(default: ()),
  ))
  for (what, nth, root, places, rivals, lines, others) in wanted.filter(entry => entry.root != none) {
    let label = line-of(root)
    let (wide, high) = (label.width > grid-width, label.height > grid-height)
    if wide { plot-misfit(at, what, label.width, grid-width, nth: nth) }
    if high { plot-misfit(at, what, label.height, grid-height, side: "height", nth: nth) }
    let extent = (width: label.width / 1pt, height: label.height / 1pt)
    let rivals = rivals + if what == "line" { labels.map(label => label.box) }
    let (cost, box) = best-place(places(extent), extent, w, h, taken, rivals, lines, others, axes)
    // A name beside the wrong line would make an answer wrong.
    if cost >= ambiguous and not wide and not high {
      plot-misfit(at, "line-place", clearance * 1pt, 0pt, nth: nth)
    }
    taken.push(box)
    labels.push((box: box, body: label.body, straight: what == "line" and lines.first().parts.len() == 1))
  }

  block(width: width, height: north + grid-height + south, {
    let put(x, y, body) = place(top + left, dx: x, dy: y, body)
    place(top + left, dx: west, dy: north, block(width: grid-width, height: grid-height, {
      if theme.figure.at("grid-style", default: "lines") == "dots" {
        let dots = dotted-line(grid-width, cell, size(theme.stroke.hairline), paint(theme.figure.grid))
        for row in range(rows + 1) { put(0pt, row * cell, dots) }
      } else {
        for column in range(columns + 1) {
          put(column * cell, 0pt, line(angle: 90deg, length: grid-height, stroke: grid-stroke))
        }
        for row in range(rows + 1) { put(0pt, row * cell, line(length: grid-width, stroke: grid-stroke)) }
      }
      // The labels stand on white, so no grid line runs through them, but below the lines and the axes, which they
      // never hide where the plot is too crowded for a free place. Only the name of a straight line may interrupt it:
      // it is never on another line but one that lies on its own, and a straight line has no corner to lose.
      let backing(labels) = for (box, ..) in labels {
        let (x0, y0, x1, y1) = box
        put(x0 * 1pt, y0 * 1pt, rect(width: (x1 - x0) * 1pt, height: (y1 - y0) * 1pt, fill: white))
      }
      backing(labels.filter(label => not label.straight))
      // Clear grid dots beside the digits without hiding any more of the plotted curves.
      if on-axes and theme.figure.at("grid-style", default: "lines") == "dots" {
        // A rectangle can end in the middle of a dot. Move that edge just past the dot.
        let pitch = cell / 1pt
        let dot = (1.5 * size(theme.stroke.hairline) + 0.1pt) / 1pt
        let low(v) = calc.min(v, calc.ceil((v - dot) / pitch) * pitch - dot)
        backing(scales.labels.map(label => {
          let (l, t, r, b) = grown(label.box, gap / 1pt)
          (box: (low(l), low(t), -low(-r), -low(-b)))
        }))
      }

      if on-axes {
        for tick in scales.across {
          put(tick.i * cell, origin-y - gap, line(angle: 90deg, length: 2 * gap, stroke: axis-stroke))
        }
        for tick in scales.up {
          put(origin-x - gap, grid-height - tick.i * cell, line(length: 2 * gap, stroke: axis-stroke))
        }
      } else {
        for index in x-shown {
          put(index * cell, grid-height, line(angle: 90deg, length: gap, stroke: grid-stroke))
          let number = x-numbers.at(index)
          put(index * cell - number.width / 2, grid-height + 2.5 * gap, box(item.x.numbers.at(index)))
        }
        for index in y-shown {
          let y = grid-height - index * cell
          put(-gap, y, line(length: gap, stroke: grid-stroke))
          let number = y-numbers.at(index)
          put(-2 * gap - number.width, y - number.height / 2, box(item.y.numbers.at(index)))
        }
      }

      let right-tip = if on-axes { grid-width } else { grid-width + head }
      let top-tip = if on-axes { 0pt } else { -head }
      put(0pt, 0pt, line(start: (0pt, origin-y), end: (right-tip - head, origin-y), stroke: axis-stroke))
      put(0pt, 0pt, line(start: (origin-x, grid-height), end: (origin-x, top-tip + head), stroke: axis-stroke))
      put(0pt, 0pt, polygon(
        fill: ink,
        (right-tip, origin-y),
        (right-tip - head, origin-y - half),
        (right-tip - head, origin-y + half),
      ))
      put(0pt, 0pt, polygon(
        fill: ink,
        (origin-x, top-tip),
        (origin-x - half, top-tip + head),
        (origin-x + half, top-tip + head),
      ))

      let series = theme.color.figure-series
      let thickness = line-weight * size(theme.figure.stroke)
      for (index, pieces) in paths.enumerate() {
        let dash = dashes.at(calc.rem(index, dashes.len()))
        let moves = pieces.map(path => {
          let (first, ..others) = path.map(((x, y)) => (x * 1pt, y * 1pt))
          (curve.move(first), ..others.map(corner => curve.line(corner)))
        }).join()
        put(0pt, 0pt, curve(
          stroke: (
            paint: paint(series.at(calc.rem(index, series.len()))),
            thickness: thickness,
            join: "round",
            dash: if dash != none { (array: dash.map(length => length * thickness), phase: 0pt) },
          ),
          ..moves,
        ))
      }
      backing(labels.filter(label => label.straight))
      if on-axes {
        for (box, body) in scales.labels { put(box.at(0) * 1pt, box.at(1) * 1pt, body) }
      }
      for (x, y) in marks { put(x * 1pt - radius, y * 1pt - radius, circle(radius: radius, fill: ink)) }
      for (box, body, ..) in labels { put(box.at(0) * 1pt, box.at(1) * 1pt, body) }
    }))

    if y-label != none and not inside-y {
      let centred = west + origin-x - y-label.width / 2
      put(calc.max(0pt, calc.min(centred, width - y-label.width)), 0pt, y-label.body)
    }
    if beside and not on-axes {
      put(west + grid-width + head + gap, north + origin-y - x-label.height / 2, x-label.body)
    } else if x-label != none and not inside-x {
      put(
        calc.max(0pt, west + grid-width - x-label.width),
        north + grid-height + south - x-label.height,
        x-label.body,
      )
    }
  })
}

/// The plot `item` at `width`, one figure with the author's alt text in the tagged PDF.
#let plot-area(item, width, theme, at) = {
  set text(size: size(theme.figure.font-size), hyphenate: false)
  set par(justify: false, leading: 0pt, spacing: 0pt)
  figure(
    alt: item.alt,
    kind: "sheetsmith-plot",
    supplement: none,
    numbering: none,
    outlined: false,
    context align(left, drawing(item, width, theme, at)),
  )
}
