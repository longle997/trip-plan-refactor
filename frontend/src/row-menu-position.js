export function rowMenuPosition(trigger, menu, viewport) {
  const margin = 8
  const left = Math.max(margin, Math.min(trigger.right - menu.width, viewport.width - menu.width - margin))
  const idealTop = trigger.bottom + menu.height <= viewport.height - margin ? trigger.bottom : trigger.top - menu.height
  const top = Math.max(margin, Math.min(idealTop, viewport.height - menu.height - margin))
  return { left, top }
}
