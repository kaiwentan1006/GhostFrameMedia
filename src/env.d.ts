/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly SITE_URL?: string;
  /** Optional full URL to the Windows installer; overrides the release manifest link. */
  readonly PUBLIC_APP_DOWNLOAD_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
