import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { GoogleOAuthShell } from './components/GoogleOAuthShell.tsx'
import './index.css'

// Restore persisted single-hue theme preference (obsidian dark default, crisp slate light optional)
const savedTheme = localStorage.getItem('finsight_theme') === 'light' ? 'light' : 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
document.body.classList.toggle('light', savedTheme === 'light');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GoogleOAuthShell>
      <App />
    </GoogleOAuthShell>
  </StrictMode>,
)

