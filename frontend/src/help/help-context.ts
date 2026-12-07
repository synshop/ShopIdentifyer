import { createContext, useContext } from 'react'

import type { TopicId } from '@/help/topics'

export type HelpControls = {
  // Open the help panel, at the given topic or the current page's topic
  openHelp: (topic?: TopicId) => void
}

export const HelpContext = createContext<HelpControls>({ openHelp: () => {} })

export function useHelp(): HelpControls {
  return useContext(HelpContext)
}

// How a TopicLink inside a topic body follows a link to another topic: in the
// help panel it switches the panel to that topic; on the User guide page it
// jumps to that topic's section (the default).
export const TopicLinkContext = createContext<((topic: TopicId) => void) | null>(null)
