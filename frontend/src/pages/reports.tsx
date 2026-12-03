import Alert from '@cloudscape-design/components/alert'
import Button from '@cloudscape-design/components/button'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import type { ReactNode } from 'react'

import { type Column, DataTable } from '@/components/data-table'
import { RouterButton, RouterLink } from '@/components/links'
import { Loaded } from '@/components/page'
import { memberUrl, text } from '@/lib/format'
import type { ReportMember } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type Report = { name: string; description: string; action: ReactNode }

const reports: Report[] = [
  {
    name: 'Vetted Member List',
    description: 'The full name of every active, vetted member, in alphabetical order.',
    action: (
      <Button href="/admin/reports/vetted-member-list.pdf" target="_blank" iconName="external" iconAlign="right">
        PDF
      </Button>
    ),
  },
  {
    name: 'Members without a Vetted Membership Form',
    description: 'Active, vetted members who have no signed Vetted Membership Form on file.',
    action: <RouterButton href="/admin/reports/missing-vetted-membership-form">View</RouterButton>,
  },
  {
    name: 'Members without a Liability Waiver',
    description: 'Active members who have no signed electronic liability waiver on file.',
    action: <RouterButton href="/admin/reports/missing-liability-waiver">View</RouterButton>,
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
        <Header variant="h1" description="Reports are generated from the current data each time you run one.">
          System reports
        </Header>
      }
    >
      <DataTable items={reports} columns={reportColumns} title="Reports" trackBy="name" empty="No reports" hideCounter />
    </ContentLayout>
  )
}

function ReportPage({
  title,
  intro,
  apiPath,
  columns,
  empty,
}: {
  title: (count: number) => string
  intro: ReactNode
  apiPath: string
  columns: Column<ReportMember>[]
  empty: string
}) {
  const state = useApi<ReportMember[]>(apiPath)
  return (
    <ContentLayout header={<Header variant="h1">Report</Header>}>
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
