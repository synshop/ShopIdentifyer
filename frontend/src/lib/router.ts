import { useCallback } from 'react'
import { useNavigate } from 'react-router'

type FollowDetail = { href?: string; external?: boolean }

// Cloudscape links, buttons and navigation render real <a href> elements. This
// turns a plain left-click into a client-side navigation, so the page isn't
// reloaded, while ctrl/cmd-click still opens a new tab.
export function useFollow(): (event: CustomEvent<FollowDetail>) => void {
  const navigate = useNavigate()
  return useCallback(
    (event: CustomEvent<FollowDetail>) => {
      const { href, external } = event.detail
      if (!href || external || !href.startsWith('/')) return
      event.preventDefault()
      navigate(href)
    },
    [navigate],
  )
}
