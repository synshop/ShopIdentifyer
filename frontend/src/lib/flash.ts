import type { FlashbarProps } from '@cloudscape-design/components/flashbar'
import { createContext, type ReactNode, useContext } from 'react'

export type Notify = (type: 'success' | 'error' | 'warning' | 'info', content: ReactNode) => void

export const FlashContext = createContext<{ items: FlashbarProps.MessageDefinition[]; notify: Notify } | null>(null)

// Show a message above the page content (see FlashProvider)
export function useNotify(): Notify {
  const ctx = useContext(FlashContext)
  if (!ctx) throw new Error('useNotify must be used inside <FlashProvider>')
  return ctx.notify
}
