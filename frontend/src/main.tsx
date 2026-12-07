import '@cloudscape-design/global-styles/index.css'
import '@/app.css'

import { applyMode } from '@cloudscape-design/global-styles'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import App from '@/App'
import { FlashProvider } from '@/components/flash'
import { getMode } from '@/lib/theme'

// Apply the saved color mode before the first render so the page doesn't flash light
applyMode(getMode())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FlashProvider>
        <App />
      </FlashProvider>
    </BrowserRouter>
  </StrictMode>,
)
