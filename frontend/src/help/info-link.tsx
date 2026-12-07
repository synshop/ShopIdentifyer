import Link from '@cloudscape-design/components/link'

import { useHelp } from '@/help/help-context'
import type { TopicId } from '@/help/topics'

// The "Info" link beside a heading or form field label. Opens the help panel at
// `topic`, or at the current page's topic when none is given.
export function InfoLink({ topic, ariaLabel }: { topic?: TopicId; ariaLabel?: string }) {
  const { openHelp } = useHelp()
  return (
    <Link variant="info" ariaLabel={ariaLabel ?? 'Help for this page'} onFollow={() => openHelp(topic)}>
      Info
    </Link>
  )
}
