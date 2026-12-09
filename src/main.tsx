import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AdminApp } from './admin/AdminApp'
import { EventCenter } from './events/EventCenter'
import { EventAdmin } from './events/EventAdmin'
import { V2BetaAdmin } from './beta/V2BetaAdmin'
import { V3BetaAdmin } from './beta/V3BetaAdmin'
import ResearchAdmin from './research/ResearchAdmin'

const path = window.location.pathname.replace(/\/+$/, '') || '/'
const retiredV3BetaPage = path === '/v3-beta' || path.startsWith('/v3-beta/') ||
  path === '/v3-beta-claim' || path.startsWith('/v3-beta-claim/')
const retiredResearchPage = path === '/research' || path.startsWith('/research/')
const destination = retiredV3BetaPage ? '/events?server=v3' : retiredResearchPage ? '/' : null

if (destination) {
  window.location.replace(destination)
} else {
  const RootComponent =
    path === '/admin/research'
      ? ResearchAdmin
      : path === '/admin/v3-beta-claims' || path.startsWith('/admin/v3-beta-claims/')
        ? V3BetaAdmin
        : path === '/admin/v2-beta-claims' || path.startsWith('/admin/v2-beta-claims/')
          ? V2BetaAdmin
          : path === '/admin/events' || path.startsWith('/admin/events/')
            ? EventAdmin
            : path === '/admin' || path.startsWith('/admin/')
              ? AdminApp
              : path === '/v2-beta-claim' || path.startsWith('/v2-beta-claim/') ||
                path === '/events' || path.startsWith('/events/')
                ? EventCenter
                : App

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RootComponent />
    </StrictMode>
  )
}
