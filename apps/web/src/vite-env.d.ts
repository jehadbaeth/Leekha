/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of apps/server's socket.io endpoint. Defaults to http://localhost:8080 in dev, or the page's own origin in production. */
  readonly VITE_SERVER_URL?: string;
  /**
   * Hex SHA-256 of the secret that unlocks changing the server in the native
   * apps. Set by apps/mobile/scripts/build-web.mjs from LEEKHA_SERVER_SWITCH_TOKEN;
   * unset means the server can't be changed at all.
   */
  readonly VITE_SERVER_SWITCH_TOKEN_SHA256?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
