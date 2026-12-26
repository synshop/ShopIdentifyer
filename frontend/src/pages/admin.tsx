import Badge from '@cloudscape-design/components/badge'
import Box from '@cloudscape-design/components/box'
import ColumnLayout from '@cloudscape-design/components/column-layout'
import Container from '@cloudscape-design/components/container'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Select from '@cloudscape-design/components/select'
import SpaceBetween from '@cloudscape-design/components/space-between'
import StatusIndicator from '@cloudscape-design/components/status-indicator'
import { useState } from 'react'

import { type Column, DataTable } from '@/components/data-table'
import { EventTable } from '@/components/event-table'
import { ExternalLink, RouterButton, RouterLink } from '@/components/links'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { memberUrl, stripeCustomerUrl, upper } from '@/lib/format'
import type { AdminMember, EventLogEntry, Stats } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type AdminData = { members: AdminMember[]; events: EventLogEntry[]; stats: Stats }

function memberWarning(m: AdminMember): string | null {
  // Members with a 100% off coupon aren't charged, so a failed payment isn't an issue
  if (!m.free_coupon && m.last_payment_status !== null && upper(m.last_payment_status) !== 'SUCCEEDED')
    return 'Payment issue'
  return null
}

// A member plus their warning ('' if none), stored as a field so the search box can match it
type MemberRow = AdminMember & { attention: string }

// The Active members table's dropdown
const MEMBER_FILTERS = [
  { label: 'All members', value: 'all' },
  { label: 'Payment issue', value: 'payment-issue' },
]

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box variant="awsui-value-large">{value}</Box>
    </div>
  )
}

// A shortcut to a task, with how many members are waiting on it
function Task({ href, label, count }: { href: string; label: string; count?: number }) {
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <RouterLink href={href} fontSize="heading-s">
        {label}
      </RouterLink>
      {count !== undefined && <Badge color={count > 0 ? 'severity-medium' : 'grey'}>{count}</Badge>}
    </SpaceBetween>
  )
}

const memberColumns: Column<MemberRow>[] = [
  {
    id: 'name',
    header: 'Full name',
    cell: (m) => {
      const warning = m.attention
      return (
        <SpaceBetween direction="horizontal" size="xxs" alignItems="center">
          <RouterLink href={memberUrl(m.stripe_id)}>{m.full_name}</RouterLink>
          {warning && (
            // title gives a hover tooltip; iconAriaLabel is read out by screen readers
            <span title={warning}>
              <StatusIndicator type="warning" iconAriaLabel={warning} />
            </span>
          )}
        </SpaceBetween>
      )
    },
    sortingField: 'full_name',
  },
  { id: 'email', header: 'Email', cell: (m) => m.email ?? '', sortingField: 'email' },
  { id: 'discord', header: 'Discord username', cell: (m) => m.discord_username ?? '', sortingField: 'discord_username' },
  {
    id: 'vetted',
    header: 'Vetted?',
    cell: (m) => (m.is_vetted === 'NOT VETTED' ? <Badge color="grey">NV</Badge> : <Badge color="blue">V</Badge>),
    sortingField: 'is_vetted',
  },
  {
    id: 'plan',
    header: 'Subscription plan',
    cell: (m) =>
      m.subscription_description === null ? (
        'NO SUBSCRIPTION PLAN'
      ) : (
        <ExternalLink href={stripeCustomerUrl(m.stripe_id)}>
          {upper(m.subscription_description)}
          {upper(m.coupon) !== 'NONE' && ` + ${upper(m.coupon)}`}
        </ExternalLink>
      ),
    sortingField: 'subscription_description',
  },
]

export function AdminPage() {
  const state = useApi<AdminData>('/api/admin')
  const [memberFilter, setMemberFilter] = useState('all')

  return (
    <ContentLayout header={<Header variant="h1" info={<InfoLink />}>Dashboard</Header>}>
      <Loaded state={state}>
        {({ members, events, stats }) => (
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Members</Header>}>
              <ColumnLayout columns={5} variant="text-grid" minColumnWidth={120}>
                <Stat label="Active" value={stats.total_active_members} />
                <Stat label="Vetted" value={stats.total_vetted} />
                <Stat label="Not vetted" value={stats.total_not_vetted} />
                <Stat label="Free" value={stats.total_free} />
                <Stat label="Payment issue" value={stats.total_failed_payment} />
              </ColumnLayout>
            </Container>

            <Container header={<Header variant="h2">What do you want to do?</Header>}>
              <ColumnLayout columns={3} variant="text-grid">
                <SpaceBetween size="s">
                  <Task href="/admin/onboard" label="Onboard new members" count={stats.total_need_onboarding} />
                  <Task href="/admin/offboard" label="Offboard cancelled members" count={stats.total_need_offboarding} />
                  <Task href="/admin/reactivate" label="Reactivate members" count={stats.total_need_reactivation} />
                </SpaceBetween>
                <SpaceBetween size="s">
                  <Task href="/admin/dooraccess" label="RFID token management" />
                  <Task href="/admin/eventlog" label="Access control event log" />
                </SpaceBetween>
                <SpaceBetween size="s">
                  <Task href="/admin/reports" label="System reports" />
                </SpaceBetween>
              </ColumnLayout>
            </Container>

            <EventTable
              entries={events}
              title="Last 20 door access events"
              pageSize={5}
              actions={<RouterButton href="/admin/eventlog">View event log</RouterButton>}
            />

            <DataTable
              items={members
                .map((m) => ({ ...m, attention: memberWarning(m) ?? '' }))
                .filter((m) => memberFilter === 'all' || m.attention === 'Payment issue')}
              columns={memberColumns}
              title="Active members"
              wrapLines={false}
              compact
              trackBy="stripe_id"
              empty={memberFilter === 'all' ? 'No active members' : 'No members with a payment issue'}
              filterPlaceholder="Search members"
              filterControls={
                <div style={{ flex: '0 0 220px' }}>
                  <Select
                    selectedOption={MEMBER_FILTERS.find((o) => o.value === memberFilter) ?? MEMBER_FILTERS[0]}
                    onChange={({ detail }) => setMemberFilter(detail.selectedOption.value ?? 'all')}
                    options={MEMBER_FILTERS}
                    ariaLabel="Show members"
                  />
                </div>
              }
              defaultSort={{ column: memberColumns[0] }}
            />
          </SpaceBetween>
        )}
      </Loaded>
    </ContentLayout>
  )
}
