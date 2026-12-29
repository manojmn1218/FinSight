import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import App from './App.tsx'
import './index.css'

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || 'FINSIGHT_PLACEHOLDER_CLIENT_ID';

// Restore persisted single-hue theme preference (obsidian dark default, crisp slate light optional)
const savedTheme = localStorage.getItem('finsight_theme') === 'light' ? 'light' : 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
document.body.classList.toggle('light', savedTheme === 'light');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={googleClientId}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>,
)

