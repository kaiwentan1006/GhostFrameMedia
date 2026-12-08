import manifest from "../../public/releases/manifest.json";
import { siteOrigin } from "./site";

type ReleaseManifest = {
  version: string;
  released?: string;
  installer_path?: string;
  installer_url?: string;
};

const m = manifest as ReleaseManifest;

/** Version baked in at site build time (updated by publish_desktop_release.py). */
export const bundledReleaseVersion = m.version;
export const bundledReleaseDate = m.released ?? "";
export const installerFileName = "GhostFrame-Setup.exe";

export function installerDownloadHref(): string {
  const override = import.meta.env.PUBLIC_APP_DOWNLOAD_URL?.trim();
  if (override) return override;

  const path = m.installer_path || "/downloads/GhostFrame-Setup.exe";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;

  const origin = siteOrigin();
  return origin ? `${origin}${path}` : path;
}