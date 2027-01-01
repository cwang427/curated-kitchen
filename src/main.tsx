import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import { isConfigured } from './lib/firebaseConfig'
import SetupNotice from './components/SetupNotice'
import './index.css'

const root = createRoot(document.getElementById('root')!)

if (!isConfigured) {
  // Render the setup steps without importing anything that touches Firebase —
  // initializing it with an empty config throws before React can mount.
  root.render(
    <StrictMode>
      <SetupNotice />
    </StrictMode>,
  )
} else {
  Promise.all([
    import('react-router-dom'),
    import('./App'),
    import('./auth/AuthProvider'),
    import('./components/Moved'),
  ]).then(([{ BrowserRouter }, { default: App }, { AuthProvider }, { default: Moved }]) => {
    root.render(
      <StrictMode>
        {/* BASE_URL is / on Cloudflare and /curated-kitchen/ on GitHub Pages,
            so routes resolve correctly at both. */}
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <AuthProvider>
            <App />
            <Moved />
          </AuthProvider>
        </BrowserRouter>
      </StrictMode>,
    )
  })
}
