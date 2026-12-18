// Top-layer popovers keep the widget's theme and React ancestry but are not
// clipped by its scrollport. Coordinates here are viewport pixels, not board units.
export function inspectorBox(area, anchor, width, height) {
  const gap = 8, left = area.left + gap, right = area.right - gap
  const top = area.top + gap, bottom = area.bottom - gap
  const room = Math.max(1, right - left), tall = Math.max(1, bottom - top)
  const before = anchor.left - gap - left, after = right - anchor.right - gap
  const side = Math.max(before, after)
  const alongside = side >= Math.min(width, 256)
  const w = Math.min(width, room, alongside ? side : room)
  const above = anchor.top - gap - top, below = bottom - anchor.bottom - gap
  const vertical = !alongside && Math.max(above, below) >= Math.min(height, 192)
  const maxHeight = Math.min(tall, alongside ? tall : vertical ? Math.max(above, below) : Math.max(164, tall * .64))
  const h = Math.min(height, maxHeight)
  const x = alongside ? (after >= before ? anchor.right + gap : anchor.left - gap - w)
    : (after >= before ? right - w : left)
  const y = alongside ? anchor.top : vertical ? (below >= above ? anchor.bottom + gap : anchor.top - gap - h)
    : (below >= above ? bottom - h : top)
  return { left: Math.max(left, Math.min(x, right - w)), top: Math.max(top, Math.min(y, bottom - h)), width: w, maxHeight }
}

export function useInspector(ref, shown, onClose, { width = 320, trigger, boundary } = {}) {
  const close = React.useRef(onClose)
  React.useLayoutEffect(() => { close.current = onClose })
  React.useLayoutEffect(() => {
    const panel = ref.current
    if (!shown || !panel) return
    const doc = panel.ownerDocument, win = doc.defaultView
    const board = panel.closest('.fb-viewport')
    const clip = panel.closest('.ob-modal-scroll,.ob-scroll') || panel.closest('.obv')
    const anchor = panel.closest('.fb-frame') || trigger?.current || panel.parentElement
    const opener = trigger?.current || doc.activeElement
    const bounds = [board, clip].filter(Boolean)
    const set = (key, value) => { if (panel.style[key] !== value) panel.style[key] = value }
    const place = () => {
      // A top-layer panel escapes *all* clipping, including a hidden host tab
      // or a partially scrolled preset dialog. Stay inside their visible area.
      const area = { left: 0, right: win.innerWidth, top: 0, bottom: win.innerHeight }
      for (const el of bounds) {
        const r = el.getBoundingClientRect()
        area.left = Math.max(area.left, r.left); area.right = Math.min(area.right, r.right)
        area.top = Math.max(area.top, r.top); area.bottom = Math.min(area.bottom, r.bottom)
      }
      if (area.right - area.left <= 16 || area.bottom - area.top <= 16) return set('visibility', 'hidden')
      set('visibility', '')
      const rect = anchor.getBoundingClientRect()
      // Resolve wrapping before measuring the height, even on the first open.
      set('width', `${inspectorBox(area, rect, width, 0).width}px`)
      const box = inspectorBox(area, rect, width, panel.scrollHeight + 2)
      for (const [k,v] of Object.entries(box)) set(k, `${v}px`)
    }
    let resize, move
    if (panel.showPopover) {
      panel.showPopover()
      place()
      resize = new win.ResizeObserver(place)
      for (const el of [...bounds, anchor, panel]) resize.observe(el)
      // Panning and dragging change transforms/positions without a resize.
      move = new win.MutationObserver(place)
      for (const el of [anchor, panel.closest('.fb-world')]) if (el) move.observe(el, { attributeFilter: ['style'] })
      win.addEventListener('resize', place)
    }
    const scroll = e => { if (panel.showPopover && !panel.contains(e.target)) place() }
    const inside = el => panel.contains(el) || boundary?.current?.contains(el) || trigger?.current?.contains(el)
    const outside = e => { if (!inside(e.target)) close.current?.() }
    const escape = e => {
      if (!close.current || e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.key !== 'Escape' ||
        !(inside(e.target) || e.target === opener)) return
      e.preventDefault()
      close.current()
      opener?.focus?.({ preventScroll: true })
    }
    doc.addEventListener('pointerdown', outside, true)
    doc.addEventListener('keydown', escape)
    doc.addEventListener('scroll', scroll, true)
    return () => {
      doc.removeEventListener('pointerdown', outside, true)
      doc.removeEventListener('keydown', escape)
      doc.removeEventListener('scroll', scroll, true)
      win.removeEventListener('resize', place)
      resize?.disconnect(); move?.disconnect()
      if (panel.showPopover && panel.matches(':popover-open')) panel.hidePopover()
    }
  }, [ref, shown, width, trigger, boundary])
}
