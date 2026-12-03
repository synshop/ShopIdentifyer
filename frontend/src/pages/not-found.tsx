import Box from '@cloudscape-design/components/box'
import SpaceBetween from '@cloudscape-design/components/space-between'

import { RouterButton } from '@/components/links'

export function NotFoundPage() {
  return (
    <Box textAlign="center" padding={{ vertical: 'xxxl' }}>
      <SpaceBetween size="m">
        <Box variant="h1">Page not found</Box>
        <Box color="text-body-secondary">That page doesn't exist.</Box>
        <div>
          <RouterButton variant="primary" href="/admin">
            Back to the dashboard
          </RouterButton>
        </div>
      </SpaceBetween>
    </Box>
  )
}
