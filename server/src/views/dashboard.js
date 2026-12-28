import { renderPage, escapeHtml } from "./layout.js";
import { renderAdminHeader } from "./chrome.js";

const ICONS = {
  ghost: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M5 10.2a7 7 0 0 1 14 0v9c0 .8-.9 1.25-1.5.75l-1.7-1.35-1.55 1.3c-.4.34-.95.34-1.35 0L11.35 18.6 9.8 19.9c-.4.34-.95.34-1.35 0L6.9 18.6l-1.15.95c-.6.5-1.5.05-1.5-.75v-8.6Z"/><circle cx="9.2" cy="10" r="1.15" fill="#06110f"/><circle cx="14.8" cy="10" r="1.15" fill="#06110f"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7"/></svg>`,
  users: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 20v-1.8A3.2 3.2 0 0 0 12.8 15H6.2A3.2 3.2 0 0 0 3 18.2V20"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M21 20v-1.8a3.2 3.2 0 0 0-2.4-3.1M15.5 4.1a3.5 3.5 0 0 1 0 6.8"/></svg>`,
  download: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4.2-4.2M12 15l-4.2-4.2"/><path d="M4 17v2.2A1.8 1.8 0 0 0 5.8 21h12.4a1.8 1.8 0 0 0 1.8-1.8V17"/></svg>`,
  install: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="M9.5 9.2 12 11.7l2.5-2.5M12 6.8v4.7"/></svg>`,
  activity: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l2.5-6 4.5 12 2.5-6H21"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.3c0 4.4 3.2 8.2 7.5 9.7 4.3-1.5 7.5-5.3 7.5-9.7V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  link: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.4 1.4"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.4-1.4"/></svg>`,
  page: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>`,
  inbox: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13.5 6.2 5A2 2 0 0 1 8.1 3.5h7.8A2 2 0 0 1 17.8 5L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.5Z"/><path d="M4 13.5h4l1.2 2.2h5.6l1.2-2.2h4"/></svg>`,
};

const FILTERS = [
  [1, "24h"],
  [7, "7d"],
  [30, "30d"],
  [90, "90d"],
  [36500, "All"],
];

const RANGE_LABELS = {
  1: "Last 24 hours",
  7: "Last 7 days",
  30: "Last 30 days",
  90: "Last 90 days",
  36500: "All time",
};

function icon(name) {
  return ICONS[name] ?? "";
}

function filterLink(days, label, current) {
  const active = String(days) === String(current) ? " active" : "";
  const aria = active ? ` aria-current="page"` : "";
  return `<a class="filters${active}" href="?days=${days}"${aria}>${label}</a>`;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmt(value) {
  return num(value).toLocaleString("en-US");
}

function shortId(value) {
  if (!value) return "—";
  return `${String(value).slice(0, 8)}…`;
}

function formatWhen(value) {
  if (!value) return "—";
  const text = String(value).replace("T", " ");
  return text.length > 16 ? text.slice(0, 16) : text;
}

function whenCell(value) {
  if (!value) return `<span class="cell-muted">—</span>`;
  return `<time class="cell-time" datetime="${escapeHtml(value)}" title="${escapeHtml(value)}">${escapeHtml(formatWhen(value))}</time>`;
}

function formatDay(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function emptyBlock(message, detail = "Data will appear here after visitors or app users report activity.", compact = false) {
  return `
<div class="empty${compact ? " empty-compact" : ""}">
  <div class="empty-icon">${icon("inbox")}</div>
  <strong>${escapeHtml(message)}</strong>
  <span>${escapeHtml(detail)}</span>
</div>`;
}

function rankRow(index, label, count, sub, max) {
  const pct = Math.max(4, Math.round((num(count) / max) * 100));
  return `
<li class="rank-row">
  <span class="rank-num">${String(index + 1).padStart(2, "0")}</span>
  <div class="rank-main">
    <span class="rank-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
    <div class="rank-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
  </div>
  <div class="rank-side">
    <div class="rank-count">${escapeHtml(fmt(count))}</div>
    ${sub ? `<div class="rank-sub">${escapeHtml(sub)}</div>` : ""}
  </div>
</li>`;
}

function eventTag(type) {
  const value = String(type ?? "");
  const cls = value === "install" ? "accent" : value === "launch" ? "info" : "";
  return `<span class="tag ${cls}">${escapeHtml(value || "event")}</span>`;
}

function cell(value, fallback = "—") {
  if (value === null || value === undefined || value === "") {
    return `<span class="cell-muted">${escapeHtml(fallback)}</span>`;
  }
  return escapeHtml(value);
}

export function renderDashboard({
  days,
  username,
  stats,
  topCountries,
  topPages,
  topReferrers,
  daily,
  recentDownloads,
  recentVisitors,
  recentAppEvents,
  recentPresence = [],
}) {
  const rangeLabel = RANGE_LABELS[days] ?? `${days} days`;

  const filterBar = `
<nav class="segmented" aria-label="Date range">
  ${FILTERS.map(([value, label]) => filterLink(value, label, days)).join("")}
</nav>`;

  const statCards = [
    { label: "Page views", value: fmt(stats.pageviews), note: "Landing page visits", icon: "eye", primary: true },
    { label: "Unique visitors", value: fmt(stats.uniqueVisitors), note: "Distinct browsers", icon: "users" },
    { label: "Downloads", value: fmt(stats.downloads), note: "Installer starts", icon: "download" },
    { label: "Installs", value: fmt(stats.installs), note: "Unique desktop installs", icon: "install" },
    { label: "App events", value: fmt(stats.activity), note: "Desktop launches and activity", icon: "activity" },
    { label: "Online now", value: fmt(stats.onlineNow ?? 0), note: "Background agent heartbeats", icon: "globe" },
    { label: "App active", value: fmt(stats.activeApp ?? 0), note: "GhostFrame open or processing", icon: "users" },
    { label: "VPN / hosting", value: `${escapeHtml(stats.vpnPct)}%`, note: "Share of page views", icon: "shield" },
  ]
    .map(
      (stat) => `
<div class="stat-card${stat.primary ? " primary" : ""}">
  <div class="stat-top">
    <span class="stat-label">${escapeHtml(stat.label)}</span>
    <span class="stat-icon">${icon(stat.icon)}</span>
  </div>
  <div class="stat-value">${stat.value}</div>
  <div class="stat-note">${escapeHtml(stat.note)}</div>
</div>`
    )
    .join("");

  const dailyRows = [...(daily ?? [])].sort((a, b) => String(a.day).localeCompare(String(b.day)));
  const maxDaily = Math.max(1, ...dailyRows.map((d) => num(d.pageviews)));
  const firstDay = dailyRows[0]?.day;
  const lastDay = dailyRows[dailyRows.length - 1]?.day;
  const dailyViews = dailyRows.reduce((sum, d) => sum + num(d.pageviews), 0);
  const chartBody =
    dailyRows.length === 0
      ? emptyBlock("No traffic in this period", "Try a wider date range to see daily traffic.")
      : `
<div class="chart" role="img" aria-label="Daily page views chart">
  ${dailyRows
    .map((d) => {
      const pv = num(d.pageviews);
      const visitors = num(d.visitors);
      const pct = Math.max(3, Math.round((pv / maxDaily) * 100));
      return `<div class="bar-col" title="${escapeHtml(d.day)} · ${fmt(pv)} page views · ${fmt(visitors)} unique visitors"><div class="bar" style="height:${pct}%"></div></div>`;
    })
    .join("")}
</div>
<div class="chart-axis">
  <span>${escapeHtml(formatDay(firstDay))}</span>
  <span>${dailyRows.length > 2 ? escapeHtml(formatDay(dailyRows[Math.floor(dailyRows.length / 2)]?.day)) : ""}</span>
  <span>${escapeHtml(formatDay(lastDay))}</span>
</div>
<div class="chart-legend">
  <span><span class="legend-dot"></span>Page views per day</span>
  <span class="cell-muted">${escapeHtml(fmt(dailyViews))} views · hover a bar for details</span>
</div>`;

  const topPagesRows =
    topPages.length === 0
      ? emptyBlock("No page views yet", "", true)
      : (() => {
          const max = Math.max(1, ...topPages.map((p) => num(p.n)));
          return `<ul class="rank-list">${topPages
            .map((p, i) =>
              rankRow(i, p.path ?? "Unknown", p.n, `${fmt(p.visitors)} unique`, max)
            )
            .join("")}</ul>`;
        })();

  const topCountriesRows =
    topCountries.length === 0
      ? emptyBlock("No country data yet", "", true)
      : (() => {
          const max = Math.max(1, ...topCountries.map((c) => num(c.n)));
          return `<ul class="rank-list">${topCountries
            .map((c, i) =>
              rankRow(i, c.country ?? "Unknown", c.n, `${fmt(c.visitors)} unique`, max)
            )
            .join("")}</ul>`;
        })();

  const topReferrersRows =
    topReferrers.length === 0
      ? emptyBlock("No referrer data yet", "", true)
      : (() => {
          const max = Math.max(1, ...topReferrers.map((r) => num(r.n)));
          return `<ul class="rank-list">${topReferrers
            .map((r, i) => rankRow(i, r.referrer ?? "direct", r.n, "", max))
            .join("")}</ul>`;
        })();

  const downloadRows =
    recentDownloads.length === 0
      ? `<tr><td colspan="3">${emptyBlock("No downloads in this period", "", true)}</td></tr>`
      : recentDownloads
          .map(
            (d) => `<tr>
  <td>${whenCell(d.created_at)}</td>
  <td class="cell-mono">${cell(d.ip)}</td>
  <td>${cell(d.country)}</td>
</tr>`
          )
          .join("");

  const visitorRows =
    recentVisitors.length === 0
      ? `<tr><td colspan="8">${emptyBlock("No site visitors in this period", "", true)}</td></tr>`
      : recentVisitors
          .map((v) => {
            const location = [v.city, v.country].filter(Boolean).join(", ");
            return `<tr>
  <td>${whenCell(v.created_at)}</td>
  <td class="cell-mono" title="${escapeHtml(v.visitor_id ?? "")}">${escapeHtml(shortId(v.visitor_id))}</td>
  <td class="cell-mono">${cell(v.ip)}</td>
  <td>${cell(location)}</td>
  <td class="cell-muted">${cell(v.isp)}</td>
  <td>${v.is_proxy ? `<span class="tag warn">VPN/hosting</span>` : `<span class="cell-muted">—</span>`}</td>
  <td class="cell-clip" title="${escapeHtml(v.path ?? "")}">${cell(v.path)}</td>
            <td class="cell-clip" title="${escapeHtml(v.referrer || "direct")}">${escapeHtml(v.referrer || "direct")}</td>
</tr>`;
          })
          .join("");

  const appRows =
    recentAppEvents.length === 0
      ? `<tr><td colspan="8">${emptyBlock("No app activity in this period", "", true)}</td></tr>`
      : recentAppEvents
          .map((e) => {
            const cpu = e.cpu_model || "Unknown CPU";
            const gpu = e.gpu_model || "Unknown GPU";
            return `<tr>
  <td>${whenCell(e.created_at)}</td>
  <td>${eventTag(e.event_type)}</td>
  <td class="cell-mono" title="${escapeHtml(e.install_id ?? "")}">${escapeHtml(e.install_id ? `${String(e.install_id).slice(0, 10)}…` : "—")}</td>
  <td>${cell(e.app_version)}</td>
  <td>${cell(e.os_version)}</td>
  <td>
    <div class="cell-strong">${escapeHtml(cpu)}</div>
    <div class="cell-muted" style="font-size:11px;">${escapeHtml(gpu)}</div>
  </td>
  <td class="cell-mono">${e.ram_gb ? `${escapeHtml(e.ram_gb)} GB` : `<span class="cell-muted">—</span>`}</td>
  <td>${cell(e.country)}</td>
</tr>`;
          })
          .join("");

  const presenceRows =
    recentPresence.length === 0
      ? `<tr><td colspan="7">${emptyBlock("No live presence yet", "Installed copies appear here after their background agent checks in.", true)}</td></tr>`
      : recentPresence
          .map((p) => {
            const online = Boolean(p.online);
            return `<tr>
  <td><span class="stat-dot${online ? " online" : ""}"></span>${online ? `<span class="tag accent">online</span>` : `<span class="tag">offline</span>`}</td>
  <td class="cell-mono" title="${escapeHtml(p.install_id ?? "")}">${escapeHtml(shortId(p.install_id))}</td>
  <td>${p.app_active ? `<span class="tag accent">active</span>` : p.busy ? `<span class="tag info">busy</span>` : `<span class="cell-muted">idle</span>`}</td>
  <td>${cell(p.current_mode)}</td>
  <td>${cell(p.app_version)}</td>
  <td>${cell(p.update_state)}</td>
  <td>${whenCell(p.last_seen)}</td>
</tr>`;
          })
          .join("");

  return renderPage({
    title: "Dashboard",
    body: `
${renderAdminHeader({ username, active: "overview" })}

<main class="page">
  <div class="page-head">
    <div>
      <p class="eyebrow">Analytics</p>
      <h1 class="page-title">Overview</h1>
      <p class="page-sub">Site traffic and desktop app activity · ${escapeHtml(rangeLabel)}</p>
    </div>
    <div class="toolbar">
      ${filterBar}
      <a class="btn btn-icon" href="?days=${days}" title="Refresh data" aria-label="Refresh data">${icon("refresh")}</a>
    </div>
  </div>

  <section class="stats-grid" aria-label="Summary metrics">${statCards}</section>

  <section class="card section chart-card">
    <div class="card-head">
      <div>
        <h2 class="card-title">Daily traffic</h2>
        <p class="card-sub">Page views per day · latest 30 active days in range</p>
      </div>
      ${dailyRows.length ? `<span class="card-meta">${escapeHtml(formatDay(firstDay))} — ${escapeHtml(formatDay(lastDay))}</span>` : ""}
    </div>
    <div class="card-body">${chartBody}</div>
  </section>

  <section class="insights-grid" aria-label="Traffic breakdown">
    <article class="card insight-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Top pages</h2>
          <p class="card-sub">Most visited pages</p>
        </div>
        <span class="card-meta">${icon("page")}</span>
      </div>
      <div class="card-body">${topPagesRows}</div>
    </article>

    <article class="card insight-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Top countries</h2>
          <p class="card-sub">Visitors by location</p>
        </div>
        <span class="card-meta">${icon("globe")}</span>
      </div>
      <div class="card-body">${topCountriesRows}</div>
    </article>

    <article class="card insight-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Top referrers</h2>
          <p class="card-sub">Where visitors come from</p>
        </div>
        <span class="card-meta">${icon("link")}</span>
      </div>
      <div class="card-body">${topReferrersRows}</div>
    </article>
  </section>

  <section class="card section activity-card">
    <div class="activity-head">
      <div>
        <h2 class="card-title">Recent activity</h2>
        <p class="card-sub">Latest events inside the selected date range</p>
      </div>
    </div>

    <div class="tabs" role="tablist" aria-label="Recent activity">
      <button class="tab-btn active" type="button" role="tab" id="tab-visitors" aria-controls="panel-visitors" aria-selected="true" data-tab="visitors">
        Site visitors <span class="tab-count">${recentVisitors.length}</span>
      </button>
      <button class="tab-btn" type="button" role="tab" id="tab-downloads" aria-controls="panel-downloads" aria-selected="false" data-tab="downloads">
        Downloads <span class="tab-count">${recentDownloads.length}</span>
      </button>
      <button class="tab-btn" type="button" role="tab" id="tab-app" aria-controls="panel-app" aria-selected="false" data-tab="app">
        App activity <span class="tab-count">${recentAppEvents.length}</span>
      </button>
      <button class="tab-btn" type="button" role="tab" id="tab-presence" aria-controls="panel-presence" aria-selected="false" data-tab="presence">
        Live presence <span class="tab-count">${recentPresence.length}</span>
      </button>
    </div>

    <div class="tab-panel" id="panel-visitors" role="tabpanel" aria-labelledby="tab-visitors" data-panel="visitors">
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>Time</th><th>Visitor</th><th>IP</th><th>Location</th><th>ISP</th><th>Type</th><th>Path</th><th>Referrer</th></tr>
          </thead>
          <tbody>${visitorRows}</tbody>
        </table>
      </div>
    </div>

    <div class="tab-panel" id="panel-downloads" role="tabpanel" aria-labelledby="tab-downloads" data-panel="downloads" hidden>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>Time</th><th>IP</th><th>Country</th></tr>
          </thead>
          <tbody>${downloadRows}</tbody>
        </table>
      </div>
    </div>

    <div class="tab-panel" id="panel-app" role="tabpanel" aria-labelledby="tab-app" data-panel="app" hidden>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>Time</th><th>Event</th><th>Install</th><th>Version</th><th>OS</th><th>Hardware</th><th>RAM</th><th>Location</th></tr>
          </thead>
          <tbody>${appRows}</tbody>
        </table>
      </div>
    </div>

    <div class="tab-panel" id="panel-presence" role="tabpanel" aria-labelledby="tab-presence" data-panel="presence" hidden>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>Status</th><th>Install</th><th>App</th><th>Mode</th><th>Version</th><th>Update</th><th>Last seen</th></tr>
          </thead>
          <tbody>${presenceRows}</tbody>
        </table>
      </div>
    </div>
  </section>
</main>

<script>
(() => {
  const buttons = Array.from(document.querySelectorAll("[data-tab]"));
  const panels = Array.from(document.querySelectorAll("[data-panel]"));
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const target = button.dataset.tab;
      for (const item of buttons) {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-selected", active ? "true" : "false");
      }
      for (const panel of panels) {
        panel.hidden = panel.dataset.panel !== target;
      }
    });
  }
})();
</script>`,
  });
}
