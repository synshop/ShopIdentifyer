import { applyMode, Mode } from '@cloudscape-design/global-styles'

// The chosen color mode is kept in localStorage, so it survives logging out
// and back in on the same browser. With no saved choice, follow the OS setting.
const KEY = 'theme'

export function getMode(): Mode {
  const saved = localStorage.getItem(KEY)
  if (saved === Mode.Dark || saved === Mode.Light) return saved
  return matchMedia('(prefers-color-scheme: dark)').matches ? Mode.Dark : Mode.Light
}

export function setMode(mode: Mode) {
  localStorage.setItem(KEY, mode)
  applyMode(mode)
}
