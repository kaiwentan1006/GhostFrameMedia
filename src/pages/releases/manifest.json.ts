import type { APIRoute } from "astro";
import { release } from "@/config/release";

export const prerender = true;

// Generated at build time from the latest GitHub Release (see src/config/release.ts).
// The desktop app's updater reads this file; it needs a direct, versioned installer URL whose SHA-256 matches.
export const GET: APIRoute = () => {
  const manifest = {
    version: release.version,
    released: release.released,
    installer_path: release.installerUrl,
    installer_url: release.installerUrl,
    download_url: release.installerUrl,
    sha256: release.sha256,
    size_bytes: release.sizeBytes,
    min_version: "0.5.0",
    release_notes: release.notes,
  };
  return new Response(`${JSON.stringify(manifest, null, 2)}\n`, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
