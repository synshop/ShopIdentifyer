import Alert from '@cloudscape-design/components/alert'
import Badge from '@cloudscape-design/components/badge'
import Button from '@cloudscape-design/components/button'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Select from '@cloudscape-design/components/select'
import SpaceBetween from '@cloudscape-design/components/space-between'
import { type ReactNode, useState } from 'react'

import { type Column, DataTable } from '@/components/data-table'
import { RouterButton, RouterLink } from '@/components/links'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { memberUrl, text } from '@/lib/format'
import type { Badge as BadgeType, BadgeHolder, ReportMember } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type Report = { name: string; description: string; action: ReactNode }

// Shared by the reports list and each report's page heading
const NAMES = {
  vettedList: 'Vetted Member List',
  missingForm: 'Members without a Vetted Membership Form',
  missingWaiver: 'Members without a Liability Waiver',
  badges: 'Member Badges',
}

// A report page's heading and browser tab title
function ReportHeader({ name }: { name: string }) {
  return (
    <>
      <title>{`SYN Shop Admin Interface - ${name}`}</title>
      <Header variant="h1" info={<InfoLink />}>{name}</Header>
    </>
  )
}

const reports: Report[] = [
  {
    name: NAMES.vettedList,
    description: 'The full name of every active, vetted member, in alphabetical order.',
    action: (
      <Button href="/admin/reports/vetted-member-list.pdf" target="_blank" iconName="external" iconAlign="right">
        PDF
      </Button>
    ),
  },
  {
    name: NAMES.missingForm,
    description: 'Active, vetted members who have no signed Vetted Membership Form on file.',
    action: <RouterButton href="/admin/reports/missing-vetted-membership-form">View</RouterButton>,
  },
  {
    name: NAMES.missingWaiver,
    description: 'Active members who have no signed electronic liability waiver on file.',
    action: <RouterButton href="/admin/reports/missing-liability-waiver">View</RouterButton>,
  },
  {
    name: NAMES.badges,
    description: 'Who holds each badge, such as a VCarve Pro license or a Mentor badge.',
    action: <RouterButton href="/admin/reports/badges">View</RouterButton>,
  },
]

const reportColumns: Column<Report>[] = [
  { id: 'name', header: 'Report', cell: (r) => <strong>{r.name}</strong> },
  { id: 'description', header: 'Description', cell: (r) => r.description },
  { id: 'open', header: 'Open', cell: (r) => r.action },
]

export function ReportsPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink />} description="Reports are generated from the current data each time you run one.">
          System reports
        </Header>
      }
    >
      <DataTable items={reports} columns={reportColumns} title="Reports" trackBy="name" empty="No reports" hideCounter />
    </ContentLayout>
  )
}

function ReportPage({
  name,
  title,
  intro,
  apiPath,
  columns,
  empty,
}: {
  name: string
  title: (count: number) => string
  intro: ReactNode
  apiPath: string
  columns: Column<ReportMember>[]
  empty: string
}) {
  const state = useApi<ReportMember[]>(apiPath)
  return (
    <ContentLayout header={<ReportHeader name={name} />}>
      <SpaceBetween size="l">
        <Alert type="info">{intro}</Alert>
        <Loaded state={state}>
          {(members) => (
            <DataTable
              items={members}
              columns={columns}
              title={title(members.length)}
              trackBy="stripe_id"
              empty={empty}
              filterPlaceholder="Search members"
              defaultSort={{ column: columns[0] }}
              hideCounter
            />
          )}
        </Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}

export function MissingVettedFormReportPage() {
  return (
    <ReportPage
      name={NAMES.missingForm}
      title={(n) => `${n} member(s) without a Vetted Membership Form`}
      intro="These active, vetted members have no signed Vetted Membership Form on file. To attach one, click the member's name and upload the form on their edit page."
      apiPath="/api/reports/missing-vetted-membership-form"
      empty="Every active, vetted member has a form on file"
      columns={[
        {
          id: 'name',
          header: 'Full name',
          cell: (m) => <RouterLink href={`${memberUrl(m.stripe_id)}/edit`}>{m.full_name}</RouterLink>,
          sortingField: 'full_name',
        },
        { id: 'email', header: 'Email', cell: (m) => text(m.email), sortingField: 'email' },
      ]}
    />
  )
}

export function MissingWaiverReportPage() {
  return (
    <ReportPage
      name={NAMES.missingWaiver}
      title={(n) => `${n} member(s) without a liability waiver`}
      intro="These active members have no signed electronic liability waiver on file. Waivers are signed during Stripe signup and appear here after the next Stripe cache rebuild."
      apiPath="/api/reports/missing-liability-waiver"
      empty="Every active member has a signed waiver on file"
      columns={[
        {
          id: 'name',
          header: 'Full name',
          cell: (m) => <RouterLink href={memberUrl(m.stripe_id)}>{m.full_name}</RouterLink>,
          sortingField: 'full_name',
        },
        { id: 'email', header: 'Email', cell: (m) => text(m.email), sortingField: 'email' },
        { id: 'discord', header: 'Discord', cell: (m) => text(m.discord_username) },
      ]}
    />
  )
}

const ALL_BADGES = { label: 'All badges', value: '' }

const badgeHolderColumns: Column<BadgeHolder>[] = [
  { id: 'badge', header: 'Badge', cell: (h) => h.badge_name, sortingField: 'badge_name' },
  {
    id: 'name',
    header: 'Full name',
    cell: (h) => <RouterLink href={memberUrl(h.stripe_id)}>{text(h.full_name)}</RouterLink>,
    sortingField: 'full_name',
  },
  { id: 'email', header: 'Email', cell: (h) => text(h.email), sortingField: 'email' },
  {
    id: 'status',
    header: 'Member status',
    cell: (h) => <Badge color={h.member_status === 'ACTIVE' ? 'green' : 'grey'}>{h.member_status}</Badge>,
    sortingField: 'member_status',
  },
  { id: 'given_on', header: 'Given on', cell: (h) => text(h.awarded_on).slice(0, 10), sortingField: 'awarded_on' },
  { id: 'given_by', header: 'Given by', cell: (h) => text(h.awarded_by) },
]

function BadgeHoldersTable({ badges, holders }: { badges: BadgeType[]; holders: BadgeHolder[] }) {
  const [badge, setBadge] = useState(ALL_BADGES)
  const shown = badge.value ? holders.filter((h) => String(h.badge_id) === badge.value) : holders
  return (
    <DataTable
      items={shown}
      columns={badgeHolderColumns}
      title={`${shown.length} badge(s) held`}
      trackBy={(h) => `${h.badge_id}:${h.stripe_id}`}
      empty={badge.value ? `Nobody holds the ${badge.label} badge` : 'Nobody holds a badge yet'}
      filterPlaceholder="Search members"
      filterFields={['badge_name', 'full_name', 'email']}
      filterControls={
        <Select
          selectedOption={badge}
          options={[ALL_BADGES, ...badges.map((b) => ({ label: b.name, value: String(b.badge_id) }))]}
          onChange={({ detail }) =>
            setBadge({ label: detail.selectedOption.label ?? '', value: detail.selectedOption.value ?? '' })
          }
          ariaLabel="Filter by badge"
        />
      }
      hideCounter
    />
  )
}

export function BadgeReportPage() {
  const state = useApi<{ badges: BadgeType[]; holders: BadgeHolder[] }>('/api/reports/badges')
  return (
    <ContentLayout header={<ReportHeader name={NAMES.badges} />}>
      <SpaceBetween size="l">
        <Alert type="info">
          Members keep their badges when they're offboarded, so check the member status column for licenses held by
          inactive members. To give or remove a badge, open the member and edit them.
        </Alert>
        <Loaded state={state}>{({ badges, holders }) => <BadgeHoldersTable badges={badges} holders={holders} />}</Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}
