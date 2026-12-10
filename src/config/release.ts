import { statSync } from "node:fs";
import { join } from "node:path";
import manifest from "../../public/releases/manifest.json";
import { siteOrigin } from "./site";

type ReleaseManifest = {
  version: string;
  released?: string;
  installer_path?: string;
  installer_url?: string;
  sha256?: string;
  size_bytes?: number;
  min_version?: string;
  release_notes?: string;
};

const m = manifest as ReleaseManifest;

/** Version baked in at site build time (updated by publish_desktop_release.py). */
export const bundledReleaseVersion = m.version;
export const bundledReleaseDate = m.released ?? "";
export const bundledSha256 = m.sha256 ?? "";
export const bundledReleaseNotes = m.release_notes ?? "";
export const installerFileName = "GhostFrame-Setup.exe";

export function installerDownloadHref(): string {
  const override = import.meta.env.PUBLIC_APP_DOWNLOAD_URL?.trim();
  if (override) return override;

  const path = m.installer_path || "/downloads/GhostFrame-Setup.exe";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;

  const origin = siteOrigin();
  return origin ? `${origin}${path}` : path;
}

/** Human-readable installer size: from manifest size_bytes, else the file in public/ at build time. */
// Binary megabytes (1 MB = 1,048,576 bytes), matching what Windows Explorer and GitHub show.
export function installerSizeLabel(): string {
  if (m.size_bytes) return `${Math.round(m.size_bytes / 1_048_576)} MB`;
  const path = m.installer_path;
  if (!path || path.startsWith("http")) return "";
  try {
    // Bundled code runs from a build chunk, so resolve from the project root, not import.meta.url.
    const file = join(process.cwd(), "public", path);
    const bytes = statSync(file).size;
    if (!bytes) return "";
    return `${Math.round(bytes / 1_048_576)} MB`;
  } catch {
    return "";
  }
}

/** Formats YYYY-MM-DD as e.g. "10 Dec 2026" without timezone drift. */
export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, mo, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[mo - 1]} ${y}`;
}
