import Box from '@cloudscape-design/components/box'
import ColumnLayout from '@cloudscape-design/components/column-layout'
import Container from '@cloudscape-design/components/container'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'

import { RouterButton } from '@/components/links'
import { Loaded } from '@/components/page'
import { InfoLink } from '@/help/info-link'
import type { Stats } from '@/lib/types'
import { useApi } from '@/lib/use-api'

// A labelled number. In the "Needs attention" row, counts above zero are flagged.
function Stat({ label, count, attention = false }: { label: string; count: number; attention?: boolean }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box variant="awsui-value-large" color={attention && count > 0 ? 'text-status-warning' : undefined}>
        {count}
      </Box>
    </div>
  )
}

export function LandingPage() {
  const stats = useApi<Stats>('/api/public_stats')

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink />}
          description="Member records, RFID door access and onboarding for SYN Shop, the Las Vegas hackerspace."
        >
          SYN Shop Identity Management
        </Header>
      }
    >
      <Loaded state={stats}>
        {(s) => (
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Members</Header>}>
              <ColumnLayout columns={3} variant="text-grid">
                <Stat label="Active" count={s.total_vetted + s.total_not_vetted} />
                <Stat label="Vetted" count={s.total_vetted} />
                <Stat label="Regular" count={s.total_not_vetted} />
              </ColumnLayout>
            </Container>
            <Container header={<Header variant="h2">Needs attention</Header>}>
              <ColumnLayout columns={3} variant="text-grid">
                <Stat label="Need onboarding" count={s.total_need_onboarding} attention />
                <Stat label="Need offboarding" count={s.total_need_offboarding} attention />
                <Stat label="Need reactivation" count={s.total_need_reactivation} attention />
              </ColumnLayout>
            </Container>
          </SpaceBetween>
        )}
      </Loaded>
      <Box margin={{ top: 'l' }}>
        <Container
          header={
            <Header
              variant="h2"
              description="How ShopIdentifyer works and how to do each task. No login needed."
              actions={<RouterButton href="/help">Read the User guide</RouterButton>}
            >
              Help
            </Header>
          }
        />
      </Box>
    </ContentLayout>
  )
}
