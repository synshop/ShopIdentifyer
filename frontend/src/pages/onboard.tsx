import Alert from '@cloudscape-design/components/alert'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import Link from '@cloudscape-design/components/link'
import SpaceBetween from '@cloudscape-design/components/space-between'
import StatusIndicator from '@cloudscape-design/components/status-indicator'

import { type Column, DataTable } from '@/components/data-table'
import { RouterLink } from '@/components/links'
import { CacheRebuilt, Loaded, Mono } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import { upper } from '@/lib/format'
import type { OnboardEntry, Stats } from '@/lib/types'
import { useApi } from '@/lib/use-api'

type OnboardData = { members: OnboardEntry[]; stats: Stats; stripe_cache_rebuild: string | null }

const isPaused = (m: OnboardEntry) => upper(m.stripe_subscription_description) === 'PAUSED MEMBERSHIP'

const columns: Column<OnboardEntry>[] = [
  {
    id: 'stripe',
    header: 'Stripe ID',
    // Paused members can't be onboarded, so they get no link
    cell: (m) =>
      isPaused(m) ? (
        <Mono>{m.stripe_id}</Mono>
      ) : (
        <RouterLink href={`/member/new/${encodeURIComponent(m.stripe_id)}`}>{m.stripe_id}</RouterLink>
      ),
  },
  { id: 'name', header: 'Full name', cell: (m) => m.drupal_legal_name ?? '', sortingField: 'drupal_legal_name' },
  { id: 'email', header: 'Stripe email', cell: (m) => m.stripe_email ?? '', sortingField: 'stripe_email' },
  {
    id: 'plan',
    header: 'Subscription plan',
    cell: (m) =>
      isPaused(m) ? (
        <StatusIndicator type="warning">PAUSED - can't onboard yet</StatusIndicator>
      ) : (
        upper(m.stripe_subscription_description)
      ),
  },
  { id: 'payment', header: 'Payment status', cell: (m) => upper(m.stripe_last_payment_status) },
]

export function OnboardPage() {
  const state = useApi<OnboardData>('/api/onboard')

  return (
    <ContentLayout header={<Header variant="h1" info={<InfoLink />}>Onboard new members</Header>}>
      <SpaceBetween size="l">
        <Alert type="info">
          New members are pulled in from our payment processor every 30 minutes. If you can't find the person you're
          trying to onboard and they just created their account, give it a few minutes and check back. Otherwise email{' '}
          <Link href="mailto:brian@synshop.org">brian@synshop.org</Link> and he will look into it.{' '}
          <strong>
            Onboarded members must have an active subscription plan and it cannot be Paused. Ask them to fix that
            first.
          </strong>
        </Alert>

        <Loaded state={state}>
          {({ members, stats, stripe_cache_rebuild }) => (
            <DataTable
              items={members}
              columns={columns}
              title={`${stats.total_need_onboarding} members need onboarding`}
              description={<CacheRebuilt value={stripe_cache_rebuild} />}
              trackBy="stripe_id"
              empty="No members currently need onboarding"
              filterPlaceholder="Search new members"
              hideCounter
            />
          )}
        </Loaded>
      </SpaceBetween>
    </ContentLayout>
  )
}
