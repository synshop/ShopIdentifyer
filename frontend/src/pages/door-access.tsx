import Box from '@cloudscape-design/components/box'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import StatusIndicator from '@cloudscape-design/components/status-indicator'

import { type Column, DataTable } from '@/components/data-table'
import { ExternalLink, RouterButton, RouterLink } from '@/components/links'
import { Loaded, Mono } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { hexToInt, stripeCustomerUrl, text } from '@/lib/format'
import type { AssignedToken, UnassignedToken } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type DoorAccessData = { unassigned: UnassignedToken[]; assigned: AssignedToken[] }

function Hex({ hex }: { hex: string }) {
  return (
    <>
      <Mono>{hex}</Mono>{' '}
      <Box variant="span" color="text-body-secondary">
        ({hexToInt(hex)})
      </Box>
    </>
  )
}

function manageUrl(hex: string) {
  return `/admin/dooraccess/tokenattributes/edit?rfid_token_hex=${encodeURIComponent(hex)}`
}

const unassignedColumns: Column<UnassignedToken>[] = [
  { id: 'eb', header: 'EB ID', cell: (t) => text(t.eb_id), sortingField: 'eb_id' },
  { id: 'status', header: 'EB status', cell: (t) => t.eb_status },
  { id: 'hex', header: 'RFID hex (int)', cell: (t) => <Hex hex={t.rfid_token_hex} /> },
  { id: 'created', header: 'Created on', cell: (t) => t.created_on, sortingField: 'created_on' },
  {
    id: 'action',
    header: 'Action',
    cell: (t) => (
      <RouterLink
        href={`/admin/dooraccess/assign?${new URLSearchParams({ eb_id: text(t.eb_id), rfid_token_hex: t.rfid_token_hex })}`}
      >
        Assign
      </RouterLink>
    ),
  },
]

function assignedColumns(inactive: boolean): Column<AssignedToken>[] {
  return [
    { id: 'eb', header: 'EB ID', cell: (t) => t.eb_id ?? 'NONE', sortingField: 'eb_id' },
    {
      id: 'status',
      header: 'EB status',
      // Marked Active but not on the door controller: worth checking
      cell: (t) =>
        inactive && t.eb_status === 'ACTIVE' ? (
          <StatusIndicator type="warning">
            {t.eb_status} / {t.status}
          </StatusIndicator>
        ) : (
          `${t.eb_status} / ${t.status}`
        ),
    },
    { id: 'hex', header: 'RFID hex (int)', cell: (t) => <Hex hex={t.rfid_token_hex} /> },
    { id: 'comment', header: 'Comment', cell: (t) => text(t.rfid_token_comment) },
    {
      id: 'member',
      header: 'Attached to',
      cell: (t) => <ExternalLink href={stripeCustomerUrl(t.stripe_id)}>{t.full_name}</ExternalLink>,
      sortingField: 'full_name',
    },
    { id: 'created', header: 'Created on', cell: (t) => t.created_on, sortingField: 'created_on' },
    { id: 'action', header: 'Action', cell: (t) => <RouterLink href={manageUrl(t.rfid_token_hex)}>Manage</RouterLink> },
  ]
}

export function DoorAccessPage() {
  const state = useApi<DoorAccessData>('/api/dooraccess')

  return (
    <ContentLayout
      header={
        <Header
          variant="h1" info={<InfoLink />}
          description="RFID tokens in this system. Changes here don't reach the door controller, so add or remove cards there by hand as well."
        >
          RFID token management
        </Header>
      }
    >
      <Loaded state={state}>
        {({ unassigned, assigned }) => (
          <SpaceBetween size="l">
            <DataTable
              items={unassigned}
              columns={unassignedColumns}
              title="Unassigned RFID tokens"
              description="Tokens not attached to a member. Add a new card, then assign it to a vetted, active member."
              trackBy="rfid_token_hex"
              empty="No unassigned tokens"
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <RouterButton href="/admin/dooraccess/newtokens">Bulk add tokens</RouterButton>
                  <RouterButton variant="primary" href="/admin/dooraccess/newtoken">
                    Add new token
                  </RouterButton>
                </SpaceBetween>
              }
            />
            <DataTable
              items={assigned.filter((t) => t.eb_id !== null)}
              columns={assignedColumns(false)}
              title="Assigned RFID tokens"
              description="Members' tokens that are on the door controller (they have an EB ID)."
              trackBy="rfid_token_hex"
              empty="None"
              filterPlaceholder="Search assigned tokens"
            />
            <DataTable
              items={assigned.filter((t) => t.eb_id === null)}
              columns={assignedColumns(true)}
              title="Inactive RFID tokens"
              description="Tokens still attached to a member but with no EB ID, so they're not on the door controller. Usually the member was offboarded."
              trackBy="rfid_token_hex"
              empty="None"
              filterPlaceholder="Search inactive tokens"
            />
          </SpaceBetween>
        )}
      </Loaded>
    </ContentLayout>
  )
}
