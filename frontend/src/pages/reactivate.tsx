import Alert from '@cloudscape-design/components/alert'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'

import { type Column, DataTable } from '@/components/data-table'
import { ExternalLink, RouterLink } from '@/components/links'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { memberUrl, stripeCustomerUrl, text, upper } from '@/lib/format'
import type { InactiveMember } from '@/lib/types'
import { useApi } from '@/lib/use-api'

const withSubColumns: Column<InactiveMember>[] = [
  {
    id: 'name',
    header: 'Full name',
    // Only members whose subscription is active can be reactivated
    cell: (m) =>
      m.subscription_status === 'active' ? (
        <RouterLink href={`${memberUrl(m.stripe_id)}/edit`}>{m.full_name}</RouterLink>
      ) : (
        m.full_name
      ),
    sortingField: 'full_name',
  },
  { id: 'discord', header: 'Discord', cell: (m) => text(m.discord_username) },
  {
    id: 'plan',
    header: 'Subscription plan',
    cell: (m) => <ExternalLink href={stripeCustomerUrl(m.stripe_id)}>{text(m.subscription_description)}</ExternalLink>,
  },
  { id: 'status', header: 'Subscription status', cell: (m) => upper(m.subscription_status), sortingField: 'subscription_status' },
  { id: 'changed', header: 'Record last modified', cell: (m) => text(m.changed_on), sortingField: 'changed_on' },
]

const noSubColumns: Column<InactiveMember>[] = [
  {
    id: 'name',
    header: 'Full name',
    cell: (m) => <RouterLink href={memberUrl(m.stripe_id)}>{m.full_name}</RouterLink>,
    sortingField: 'full_name',
  },
  { id: 'discord', header: 'Discord', cell: (m) => text(m.discord_username) },
  { id: 'stripe', header: 'Stripe', cell: (m) => <ExternalLink href={stripeCustomerUrl(m.stripe_id)}>NO SUBSCRIPTION</ExternalLink> },
  { id: 'changed', header: 'Record last modified', cell: (m) => text(m.changed_on), sortingField: 'changed_on' },
]

export function ReactivatePage() {
  const state = useApi<InactiveMember[]>('/api/reactivate')

  return (
    <ContentLayout header={<Header variant="h1" info={<InfoLink />}>Reactivate members</Header>}>
      <SpaceBetween size="l">
        <Alert type="info">
          To reactivate a member, click their name and change their Member status to Active (and update any other
          information). Only members with <strong>active</strong> Stripe subscriptions can be reactivated.
        </Alert>

        <Loaded state={state}>
          {(members) => {
            const withSub = members.filter((m) => m.subscription_id)
            const noSub = members.filter((m) => !m.subscription_id)
            return (
              <SpaceBetween size="l">
                <DataTable
                  items={withSub}
                  columns={withSubColumns}
                  title={`${withSub.length} member(s) need reactivation`}
                  description="Inactive members who have a subscription in Stripe."
                  trackBy="stripe_id"
                  empty="No inactive members currently have a subscription"
                  hideCounter
                />
                <DataTable
                  items={noSub}
                  columns={noSubColumns}
                  title={`${noSub.length} member(s) with no subscription`}
                  description="Inactive members with no subscription in Stripe. They can't be reactivated until they resubscribe."
                  trackBy="stripe_id"
                  empty="None"
                  filterPlaceholder="Search members"
                  hideCounter
                />
              </SpaceBetween>
            )
          }}
        </Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}
