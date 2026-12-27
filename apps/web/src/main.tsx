import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router-dom'
import { App } from '@/app/App'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { currentProgress, store } from '@/features/progress/progressStore'
import { endSplash } from '@/shared/logo/splash'
import { loadTheme } from '@/shared/theme/theme'
import './styles/index.css'

loadTheme()
currentProgress() // fills the Redux store before the first screen

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </Provider>
  </StrictMode>,
)
endSplash()
