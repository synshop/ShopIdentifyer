import Flashbar, { type FlashbarProps } from '@cloudscape-design/components/flashbar'
import { type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react'

import { FlashContext, type Notify } from '@/lib/flash'

// Success messages clear themselves; anything else stays until dismissed
const AUTO_DISMISS_MS = 8000

// Page-level messages ("Member updated"), shown above the page content by the
// app shell. They survive navigation, so a form can save and then redirect.
export function FlashProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<FlashbarProps.MessageDefinition[]>([])
  const nextId = useRef(0)

  const notify = useCallback<Notify>((type, content) => {
    const id = String(nextId.current++)
    const dismiss = () => setItems((current) => current.filter((i) => i.id !== id))
    setItems((current) => [{ id, type, content, dismissible: true, onDismiss: dismiss }, ...current])
    if (type === 'success') setTimeout(dismiss, AUTO_DISMISS_MS)
  }, [])

  const value = useMemo(() => ({ items, notify }), [items, notify])
  return <FlashContext.Provider value={value}>{children}</FlashContext.Provider>
}

export function Flashes() {
  const ctx = useContext(FlashContext)
  return <Flashbar items={ctx?.items ?? []} stackItems={(ctx?.items.length ?? 0) > 2} />
}
