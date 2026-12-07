import Link from '@cloudscape-design/components/link'
import { useContext, type ReactNode } from 'react'

import { TopicLinkContext } from '@/help/help-context'
import type { TopicId } from '@/help/topics'

// A link from one help topic to another
export function TopicLink({ topic, children }: { topic: TopicId; children: ReactNode }) {
  const follow = useContext(TopicLinkContext)
  if (follow) {
    return (
      <Link
        href={`/admin/help#${topic}`}
        onFollow={(e) => {
          e.preventDefault()
          follow(topic)
        }}
      >
        {children}
      </Link>
    )
  }
  return <a href={`#${topic}`}>{children}</a>
}
