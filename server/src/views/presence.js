import { renderPage, escapeHtml } from "./layout.js";
import { renderAdminHeader } from "./chrome.js";

function when(value) {
  if (!value) return "—";
  const text = String(value).replace("T", " ");
  return text.length > 16 ? text.slice(0, 16) : text;
}

function runningApps(value) {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    if (!Array.isArray(parsed)) return "";
    return parsed
      .map((app) => {
        const flags = [app.active ? "active" : "", app.busy ? "busy" : ""].filter(Boolean).join(", ");
        return `<li>${escapeHtml(app.name || app.id || "app")} ${escapeHtml(app.version || "")}${flags ? ` · ${escapeHtml(flags)}` : ""}${app.mode ? ` · ${escapeHtml(app.mode)}` : ""}</li>`;
      })
      .join("");
  } catch {
    return "";
  }
}

export function renderPresence({ username, rows, stats }) {
  const body = rows.length
    ? rows
        .map((p) => {
          const online = Boolean(p.online);
          return `<tr>
  <td><span class="stat-dot${online ? " online" : ""}"></span>${online ? `<span class="tag accent">online</span>` : `<span class="tag">offline</span>`}</td>
  <td>
    <div class="cell-strong">${escapeHtml(p.app_version || "unknown")}</div>
    <div class="cell-muted cell-mono" title="${escapeHtml(p.install_id)}">${escapeHtml(p.install_id)}</div>
  </td>
  <td>${p.app_active ? `<span class="tag accent">active</span>` : p.app_running ? `<span class="tag info">open</span>` : `<span class="cell-muted">closed</span>`}${p.busy ? ` <span class="tag info">busy</span>` : ""}</td>
  <td>${escapeHtml(p.current_mode || "—")}<div class="cell-muted">${escapeHtml(p.current_stage || "")}</div></td>
  <td>
    <div class="cell-strong">${escapeHtml(p.os_version || "Unknown OS")}</div>
    <div class="cell-muted">${escapeHtml(p.cpu_model || "Unknown CPU")}</div>
    <div class="cell-muted">${escapeHtml(p.gpu_model || "No GPU")} · ${p.ram_gb ? `${escapeHtml(p.ram_gb)} GB` : "—"}</div>
  </td>
  <td>
    <div class="cell-strong">${escapeHtml(p.update_state || "idle")}</div>
    <div class="cell-muted">${p.available_version ? `→ ${escapeHtml(p.available_version)}` : ""}</div>
    <div class="cell-muted">${p.service_running ? "service running" : "service stopped"}${p.autostart_registered ? " · autostart" : ""}</div>
  </td>
  <td>
    <div class="cell-muted">setup: ${escapeHtml(p.background_setup_state || "none")}</div>
    ${runningApps(p.running_apps)}
  </td>
  <td>${escapeHtml(when(p.last_seen))}</td>
  <td>
    <form method="post" action="/ghostframemedia-admin/presence/${encodeURIComponent(p.install_id)}/delete" onsubmit="return confirm('Remove this presence record?');">
      <button class="btn btn-sm btn-danger" type="submit">Delete</button>
    </form>
  </td>
</tr>`;
        })
        .join("")
    : `<tr><td colspan="9"><div class="empty empty-compact"><strong>No presence records yet</strong><span>Installed copies appear here after the background agent sends a heartbeat.</span></div></td></tr>`;

  return renderPage({
    title: "Live presence",
    body: `
${renderAdminHeader({ username, active: "presence" })}
<main class="page">
  <div class="page-head">
    <div>
      <p class="eyebrow">Live status</p>
      <h1 class="page-title">Presence</h1>
      <p class="page-sub">Online state, active app sessions, running apps, hardware, setup, and update status.</p>
    </div>
    <div class="toolbar">
      <a class="btn btn-icon" href="/ghostframemedia-admin/presence" title="Refresh" aria-label="Refresh">↻</a>
    </div>
  </div>
  <section class="stats-grid">
    <div class="stat-card primary"><div class="stat-label">Online now</div><div class="stat-value">${Number(stats.online || 0).toLocaleString("en-US")}</div><div class="stat-note">Heartbeat in the last 150 seconds</div></div>
    <div class="stat-card"><div class="stat-label">App active</div><div class="stat-value">${Number(stats.active || 0).toLocaleString("en-US")}</div><div class="stat-note">GhostFrame open or working</div></div>
    <div class="stat-card"><div class="stat-label">Total devices</div><div class="stat-value">${Number(stats.total || 0).toLocaleString("en-US")}</div><div class="stat-note">Distinct install ids</div></div>
    <div class="stat-card"><div class="stat-label">Service running</div><div class="stat-value">${Number(stats.service || 0).toLocaleString("en-US")}</div><div class="stat-note">Background update agents online</div></div>
  </section>
  <section class="card section">
    <div class="card-head">
      <div><h2 class="card-title">Devices</h2><p class="card-sub">Newest heartbeat first · refreshes every 15 seconds</p></div>
    </div>
    <div class="card-body">
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Status</th><th>App / install</th><th>Running</th><th>Mode</th><th>Hardware</th><th>Update / service</th><th>Apps &amp; setup</th><th>Last seen</th><th></th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>
  </section>
</main>
<script>setTimeout(() => location.reload(), 15000);</script>`,
  });
}
