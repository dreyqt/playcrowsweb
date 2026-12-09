import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { MaintenancePage } from './components/MaintenancePage'

const ShopPage = lazy(() => import('./ShopPage'))
const WEBSHOP_MAINTENANCE = import.meta.env.VITE_PLAYCROWS_SHOP_MAINTENANCE !== 'off'

const path = window.location.pathname.replace(/\/+$/, '') || '/'
const isAdminRoute = path === '/admin' || path.startsWith('/admin/')
const showMaintenance = WEBSHOP_MAINTENANCE && !isAdminRoute
const retiredV3BetaPage = path === '/v3-beta' || path.startsWith('/v3-beta/') ||
  path === '/v3-beta-claim' || path.startsWith('/v3-beta-claim/')
const retiredResearchPage = path === '/research' || path.startsWith('/research/')
const destination = retiredV3BetaPage ? '/events?server=v3' : retiredResearchPage ? '/' : null

if (destination && !showMaintenance) {
  window.location.replace(destination)
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {showMaintenance ? <MaintenancePage /> : (
        <Suspense fallback={null}>
          <ShopPage path={path} isAdminRoute={isAdminRoute} />
        </Suspense>
      )}
    </StrictMode>
  )
}
