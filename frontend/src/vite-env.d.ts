/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the API when the site is hosted apart from it (host only). See .env.example. */
  readonly VITE_API_BASE_URL?: string
  /** Previous name of VITE_API_BASE_URL, still accepted. */
  readonly VITE_API_URL?: string
}
