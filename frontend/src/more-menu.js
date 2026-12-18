export function dismissOnFocusExit(menu, relatedTarget) {
  if (relatedTarget && !menu.contains(relatedTarget)) menu.open = false
}

export function dismissOnOutsidePointer(menu, target) {
  if (!menu.contains(target)) menu.open = false
}
