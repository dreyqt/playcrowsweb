import App from './App'
import { AdminApp } from './admin/AdminApp'
import { EventCenter } from './events/EventCenter'
import { EventAdmin } from './events/EventAdmin'
import { V2BetaAdmin } from './beta/V2BetaAdmin'
import { V3BetaAdmin } from './beta/V3BetaAdmin'
import ResearchAdmin from './research/ResearchAdmin'

export default function ShopPage({ path, isAdminRoute }: { path: string; isAdminRoute: boolean }) {
  const RootComponent =
    path === '/admin/research'
      ? ResearchAdmin
      : path === '/admin/v3-beta-claims' || path.startsWith('/admin/v3-beta-claims/')
        ? V3BetaAdmin
        : path === '/admin/v2-beta-claims' || path.startsWith('/admin/v2-beta-claims/')
          ? V2BetaAdmin
          : path === '/admin/events' || path.startsWith('/admin/events/')
            ? EventAdmin
            : isAdminRoute
              ? AdminApp
              : path === '/v2-beta-claim' || path.startsWith('/v2-beta-claim/') ||
                path === '/events' || path.startsWith('/events/')
                ? EventCenter
                : App

  return <RootComponent />
}
