import Box from '@cloudscape-design/components/box'
import Select from '@cloudscape-design/components/select'
import StatusIndicator from '@cloudscape-design/components/status-indicator'
import { type ReactNode, useState } from 'react'

import { type Column, DataTable } from '@/components/data-table'
import { RouterLink } from '@/components/links'
import { Mono } from '@/components/page'
import { memberUrl, upper } from '@/lib/format'
import type { EventLogEntry } from '@/lib/types'

export function EventStatus({ type }: { type: string }) {
  const t = upper(type)
  if (t === 'ACCESS_GRANT') return <StatusIndicator type="success">{t}</StatusIndicator>
  if (t === 'ACCESS_DENY') return <StatusIndicator type="error">{t}</StatusIndicator>
  return <StatusIndicator type="info">{t}</StatusIndicator>
}

const columns: Column<EventLogEntry>[] = [
  { id: 'id', header: 'Event ID', cell: (e) => e.event_id, sortingField: 'event_id' },
  { id: 'time', header: 'Timestamp', cell: (e) => e.created_on, sortingField: 'created_on' },
  {
    id: 'member',
    header: 'Member name',
    cell: (e) =>
      e.full_name === null || e.stripe_id === null ? (
        <Box color="text-status-inactive">UNREGISTERED BADGE</Box>
      ) : (
        <RouterLink href={memberUrl(e.stripe_id)}>{e.full_name}</RouterLink>
      ),
    sortingField: 'full_name',
  },
  { id: 'comment', header: 'Comment', cell: (e) => upper(e.rfid_token_comment) },
  { id: 'hex', header: 'RFID hex', cell: (e) => <Mono>{upper(e.rfid_token_hex)}</Mono> },
  { id: 'status', header: 'Event status', cell: (e) => <EventStatus type={e.event_type} />, sortingField: 'event_type' },
]

const ALL_STATUSES = { label: 'All statuses', value: '' }

// Door swipes, shared by the admin dashboard and the event log page.
// `searchable` adds a member name search and an event status dropdown.
export function EventTable({
  entries,
  title,
  description,
  actions,
  searchable = false,
  pageSize = 25,
}: {
  entries: EventLogEntry[]
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  searchable?: boolean
  pageSize?: number
}) {
  // The event status picked in the dropdown; '' means show every status
  const [status, setStatus] = useState('')

  // One dropdown option per status that appears in the events, e.g. ACCESS_GRANT
  const statuses = [...new Set(entries.map((e) => e.event_type))].sort()
  const statusOptions = [ALL_STATUSES, ...statuses.map((s) => ({ label: s, value: s }))]
  const selected = statusOptions.find((o) => o.value === status) ?? ALL_STATUSES

  const shown = status === '' ? entries : entries.filter((e) => e.event_type === status)

  return (
    <DataTable
      items={shown}
      columns={columns}
      title={title}
      description={description}
      actions={actions}
      trackBy="event_id"
      empty={status === '' ? 'No entries here so far' : `No ${status} events`}
      filterPlaceholder={searchable ? 'Search by member name' : undefined}
      filterFields={['full_name']}
      filterControls={
        <div style={{ flex: '0 0 220px' }}>
          <Select
            selectedOption={selected}
            onChange={({ detail }) => setStatus(detail.selectedOption.value ?? '')}
            options={statusOptions}
            ariaLabel="Event status"
          />
        </div>
      }
      pageSize={pageSize}
    />
  )
}
