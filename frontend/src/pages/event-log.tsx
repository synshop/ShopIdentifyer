import Alert from '@cloudscape-design/components/alert'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'

import { type Column, DataTable } from '@/components/data-table'
import { EventTable } from '@/components/event-table'
import { RouterLink } from '@/components/links'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { memberUrl } from '@/lib/format'
import type { EventLogEntry, TopLogin } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type EventLogData = { entries: EventLogEntry[]; top_logins: TopLogin[]; year: number }

type RankedLogin = TopLogin & { rank: number }

const topColumns: Column<RankedLogin>[] = [
  { id: 'rank', header: 'Rank', cell: (t) => t.rank },
  { id: 'name', header: 'Member name', cell: (t) => <RouterLink href={memberUrl(t.stripe_id)}>{t.full_name}</RouterLink> },
  { id: 'swipes', header: 'Door swipes', cell: (t) => t.logins },
  { id: 'days', header: 'Days visited', cell: (t) => t.days_visited },
  { id: 'last', header: 'Last swipe', cell: (t) => t.last_login },
]

export function EventLogPage() {
  const state = useApi<EventLogData>('/api/eventlog')

  return (
    <ContentLayout
      header={
        <Header
          variant="h1" info={<InfoLink />}
          description="Electric Badger, the door controller, sends every badge swipe here as it happens. It decides whether to open the door; this page only records the result."
        >
          Access control event log
        </Header>
      }
    >
      <Loaded state={state}>
        {({ entries, top_logins, year }) => (
          <SpaceBetween size="l">
            <DataTable
              items={top_logins.map((t, i) => ({ ...t, rank: i + 1 }))}
              columns={topColumns}
              title={`Top 10 members by door swipes for ${year}`}
              description="Granted door swipes since January 1st. Days visited counts each day once, however many times they swiped."
              trackBy="stripe_id"
              empty="No door swipes yet this year"
              hideCounter
            />

            <EventTable
              entries={entries}
              title="Recent events"
              description="The last 1,000 swipes, newest first. ACCESS_GRANT means the door opened and ACCESS_DENY means it didn't."
              searchable
            />

            <Alert type="info" header="UNREGISTERED BADGE">
              The badge isn't attached to a member in this system. Check{' '}
              <RouterLink href="/admin/dooraccess">RFID token management</RouterLink> if it was let in.
            </Alert>
          </SpaceBetween>
        )}
      </Loaded>
    </ContentLayout>
  )
}
