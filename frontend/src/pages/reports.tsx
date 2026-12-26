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
import { memberUrl, text, tokenManageUrl } from '@/lib/format'
import type { AdminLogEntry, Badge as BadgeType, BadgeHolder, ReportMember } from '@/lib/types'
import { REPORT_NAMES as NAMES } from '@/lib/report-names'
import { useApi } from '@/lib/use-api'
import { ReportHeader } from '@/pages/report-header'

type Report = { name: string; description: string; action: ReactNode }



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
  {
    name: NAMES.busiestTimes,
    description: 'When members come in, by day of the week and hour, from door swipes.',
    action: <RouterButton href="/admin/reports/busiest-times">View</RouterButton>,
  },
  {
    name: NAMES.adminActivity,
    description: 'Who logged in, onboarded, edited, offboarded or changed RFID tokens, and when.',
    action: <RouterButton href="/admin/reports/admin-activity">View</RouterButton>,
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

// Readable names for admin log actions
const ACTION_LABELS: Record<string, string> = {
  login: 'Logged in',
  onboard: 'Onboarded member',
  edit_member: 'Edited member',
  change_badges: 'Changed badges',
  attach_vetting_doc: 'Attached vetting document',
  assign_token: 'Assigned token',
  add_token: 'Added token',
  bulk_add_tokens: 'Bulk added tokens',
  update_token: 'Updated token',
  transfer_token: 'Transferred token',
  offboard: 'Offboarded member',
}

const actionLabel = (action: string) => ACTION_LABELS[action] ?? action

const adminLogColumns: Column<AdminLogEntry & { action_label: string }>[] = [
  { id: 'when', header: 'When', cell: (e) => e.created_on, sortingField: 'created_on' },
  { id: 'admin', header: 'Admin', cell: (e) => e.admin_email, sortingField: 'admin_email' },
  { id: 'action', header: 'Action', cell: (e) => e.action_label, sortingField: 'action_label' },
  {
    id: 'member',
    header: 'Member',
    cell: (e) =>
      e.stripe_id ? <RouterLink href={memberUrl(e.stripe_id)}>{e.full_name ?? e.stripe_id}</RouterLink> : '',
    sortingField: 'full_name',
  },
  {
    id: 'token',
    header: 'RFID token',
    cell: (e) => (e.rfid_token_hex ? <RouterLink href={tokenManageUrl(e.rfid_token_hex)}>{e.rfid_token_hex}</RouterLink> : ''),
  },
  { id: 'details', header: 'Details', cell: (e) => text(e.details) },
]

const ALL_ACTIONS = { label: 'All actions', value: '' }

function AdminLogTable({ entries }: { entries: AdminLogEntry[] }) {
  const [action, setAction] = useState('')
  const rows = entries.map((e) => ({ ...e, action_label: actionLabel(e.action) }))
  const shown = action ? rows.filter((e) => e.action === action) : rows
  // One option per action that appears in the log
  const options = [
    ALL_ACTIONS,
    ...[...new Set(entries.map((e) => e.action))].map((a) => ({ label: actionLabel(a), value: a })),
  ]
  return (
    <DataTable
      items={shown}
      columns={adminLogColumns}
      title={`${shown.length} entries`}
      description="The most recent 1,000 entries, newest first."
      trackBy="log_id"
      empty={action ? `No "${actionLabel(action)}" entries` : 'Nothing has been logged yet'}
      filterPlaceholder="Search by admin, member, token or details"
      filterFields={['admin_email', 'full_name', 'rfid_token_hex', 'details', 'action_label']}
      filterControls={
        <div style={{ flex: '0 0 240px' }}>
          <Select
            selectedOption={options.find((o) => o.value === action) ?? ALL_ACTIONS}
            options={options}
            onChange={({ detail }) => setAction(detail.selectedOption.value ?? '')}
            ariaLabel="Filter by action"
          />
        </div>
      }
      wrapLines={false}
      hideCounter
    />
  )
}

export function AdminActivityReportPage() {
  const state = useApi<AdminLogEntry[]>('/api/reports/admin-activity')
  return (
    <ContentLayout header={<ReportHeader name={NAMES.adminActivity} />}>
      <SpaceBetween size="l">
        <Alert type="info">
          Every admin login and every change made in ShopIdentifyer: onboarding, member edits, badges, vetting documents,
          RFID tokens and offboarding. Phone numbers and emergency contacts are logged as changed, without their values.
        </Alert>
        <Loaded state={state}>{(entries) => <AdminLogTable entries={entries} />}</Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}
