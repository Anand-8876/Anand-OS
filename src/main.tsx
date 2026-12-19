import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { installApps } from './apps'
import { App } from './App'
import './styles.css'

installApps()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
