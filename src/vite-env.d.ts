/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_RAZORPAY_KEY_ID?: string;
  readonly VITE_ADMIN_EMAIL?: string;
  readonly VITE_SETU_MOCK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
