import HelpPanel from '@cloudscape-design/components/help-panel'
import Link from '@cloudscape-design/components/link'

import { TopicLinkContext } from '@/help/help-context'
import { topics, type TopicId } from '@/help/topics'

// The help panel on the right of every admin page
export function TopicHelpPanel({
  topic,
  onTopic,
  onOpenGuide,
}: {
  topic: TopicId
  // Show another topic in the panel
  onTopic: (topic: TopicId) => void
  // Go to this topic in the User guide
  onOpenGuide: (topic: TopicId) => void
}) {
  const { title, body, related = [] } = topics[topic]
  return (
    <HelpPanel
      header={<h2>{title}</h2>}
      footer={
        <div>
          <h3>Learn more</h3>
          <ul>
            {related.map((id) => (
              <li key={id}>
                <Link
                  href={`/admin/help#${id}`}
                  onFollow={(e) => {
                    e.preventDefault()
                    onTopic(id)
                  }}
                >
                  {topics[id].title}
                </Link>
              </li>
            ))}
            {topic !== 'user-guide' && (
              <li>
                <Link
                  href={`/admin/help#${topic}`}
                  onFollow={(e) => {
                    e.preventDefault()
                    onOpenGuide(topic)
                  }}
                >
                  Read this in the full User guide
                </Link>
              </li>
            )}
          </ul>
        </div>
      }
    >
      <TopicLinkContext.Provider value={onTopic}>{body}</TopicLinkContext.Provider>
    </HelpPanel>
  )
}
