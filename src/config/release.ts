// Release data for the download page, JSON-LD and /releases/manifest.json.
//
// At build time this reads the latest published GitHub Release, so a new release needs no manual edit here:
// publish the release, and the site rebuild (.github/workflows/redeploy-on-release.yml) picks it up.
// src/data/release-fallback.json is used only when GitHub can't be reached during the build.
import fallback from "../data/release-fallback.json";

export const releaseRepo = (process.env.GHOSTFRAME_RELEASE_REPO || "kaiwentan1006/GhostFrameMedia").trim();
export const installerFileName = "GhostFrame-Setup.exe";

/** Same-site path every download button uses. It forwards to the real installer, so the asset URL is never a link. */
export const downloadPath = "/download/windows/";

export type Release = {
  version: string;
  released: string;
  installerUrl: string;
  sha256: string;
  sizeBytes: number;
  notes: string;
  source: "github" | "fallback";
};

type GhAsset = { name?: string; state?: string; size?: number; digest?: string | null; browser_download_url?: string };
type GhRelease = { tag_name?: string; published_at?: string; draft?: boolean; prerelease?: boolean; assets?: GhAsset[] };

async function fromGitHub(): Promise<Release | null> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "ghostframe-landing" };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.github.com/repos/${releaseRepo}/releases/latest`, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as GhRelease;
      if (data.draft || data.prerelease) return null;
      const asset = data.assets?.find(
        (a) => a.name?.toLowerCase() === installerFileName.toLowerCase() && (a.state ?? "uploaded") === "uploaded",
      );
      if (!asset?.browser_download_url || !data.tag_name) return null;
      return {
        version: data.tag_name.replace(/^v/i, ""),
        released: (data.published_at ?? "").slice(0, 10),
        installerUrl: asset.browser_download_url,
        sha256: (asset.digest ?? "").replace(/^sha256:/i, ""),
        sizeBytes: asset.size ?? 0,
        notes: (fallback as { release_notes?: string }).release_notes ?? "",
        source: "github",
      };
    } catch (err) {
      if (attempt === 3) console.warn(`[release] GitHub lookup failed (${(err as Error).message}); using release-fallback.json`);
      else await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  return null;
}

function fromFallback(): Release {
  const f = fallback as Record<string, unknown>;
  return {
    version: String(f.version ?? ""),
    released: String(f.released ?? ""),
    installerUrl: String(f.installer_url ?? f.download_url ?? f.installer_path ?? ""),
    sha256: String(f.sha256 ?? ""),
    sizeBytes: Number(f.size_bytes ?? 0),
    notes: String(f.release_notes ?? ""),
    source: "fallback",
  };
}

export const release: Release = (await fromGitHub()) ?? fromFallback();
console.log(`[release] v${release.version} from ${release.source}`);

export const bundledReleaseVersion = release.version;
export const bundledReleaseDate = release.released;
export const bundledSha256 = release.sha256;
export const bundledReleaseNotes = release.notes;

/**
 * Where /download/windows/ sends the browser. Defaults to GitHub's "latest" alias, so it serves the newest
 * installer even before the site has been rebuilt. PUBLIC_APP_DOWNLOAD_URL overrides it (e.g. a CDN).
 */
export function installerRedirectUrl(): string {
  return (
    import.meta.env.PUBLIC_APP_DOWNLOAD_URL?.trim() ||
    `https://github.com/${releaseRepo}/releases/latest/download/${installerFileName}`
  );
}

/** Human-readable installer size in binary MB (1 MB = 1,048,576 bytes), matching Windows Explorer and GitHub. */
export function installerSizeLabel(): string {
  return release.sizeBytes ? `${Math.round(release.sizeBytes / 1_048_576)} MB` : "";
}

/** Formats YYYY-MM-DD as e.g. "10 Dec 2026" without timezone drift. */
export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, mo, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[mo - 1]} ${y}`;
}
