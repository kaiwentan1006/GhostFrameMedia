import { renderPage, escapeHtml } from "./layout.js";

function filterLink(days, label, current) {
  const active = String(days) === String(current) ? " active" : "";
  return `<a class="filters${active}" href="?days=${days}">${label}</a>`;
}

function row(cells) {
  return `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
}

function emptyRow(colspan, label = "No data yet") {
  return `<tr><td class="muted" colspan="${colspan}">${label}</td></tr>`;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function shortId(value) {
  if (!value) return "—";
  return `${String(value).slice(0, 8)}…`;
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
}) {
  const filterBar = `
<div class="filters">
  ${filterLink(1, "24h", days)}
  ${filterLink(7, "7d", days)}
  ${filterLink(30, "30d", days)}
  ${filterLink(90, "90d", days)}
  ${filterLink(36500, "all", days)}
</div>`;

  const statCards = [
    ["Page views", stats.pageviews],
    ["Unique visitors", stats.uniqueVisitors],
    ["Downloads", stats.downloads],
    ["Installs", stats.installs],
    ["App activity events", stats.activity],
    ["VPN / hosting traffic", `${stats.vpnPct}%`],
  ]
    .map(
      ([label, value]) =>
        `<div class="card stat"><div class="label">${label}</div><div class="value">${escapeHtml(value)}</div></div>`
    )
    .join("");

  const dailyRows = [...(daily ?? [])].reverse();
  const maxDaily = Math.max(1, ...dailyRows.map((d) => num(d.pageviews)));
  const dailyTable =
    dailyRows.length === 0
      ? emptyRow(4)
      : dailyRows
          .map((d) => {
            const pv = num(d.pageviews);
            const pct = Math.max(2, Math.round((pv / maxDaily) * 100));
            return row([
              escapeHtml(d.day),
              `<div class="meter" title="${pv} page views"><span style="width:${pct}%"></span></div>`,
              pv,
              num(d.visitors),
            ]);
          })
          .join("");

  const countryRows =
    topCountries.length === 0
      ? emptyRow(3)
      : topCountries
          .map((c) => row([escapeHtml(c.country ?? "Unknown"), num(c.n), num(c.visitors)]))
          .join("");

  const pageRows =
    topPages.length === 0
      ? emptyRow(3)
      : topPages
          .map((p) => row([escapeHtml(p.path ?? "Unknown"), num(p.n), num(p.visitors)]))
          .join("");

  const referrerRows =
    topReferrers.length === 0
      ? emptyRow(2)
      : topReferrers
          .map((r) => row([escapeHtml(r.referrer ?? "direct"), num(r.n)]))
          .join("");

  const downloadRows =
    recentDownloads.length === 0
      ? emptyRow(3)
      : recentDownloads
          .map((d) =>
            row([escapeHtml(d.created_at), escapeHtml(d.ip ?? "—"), escapeHtml(d.country ?? "—")])
          )
          .join("");

  const visitorRows =
    recentVisitors.length === 0
      ? emptyRow(8)
      : recentVisitors
          .map((v) =>
            row([
              escapeHtml(v.created_at),
              escapeHtml(shortId(v.visitor_id)),
              escapeHtml(v.ip ?? "—"),
              escapeHtml([v.city, v.country].filter(Boolean).join(", ") || "—"),
              escapeHtml(v.isp ?? "—"),
              v.is_proxy ? `<span class="tag vpn">VPN/hosting</span>` : "",
              escapeHtml(v.path ?? "—"),
              escapeHtml(v.referrer ?? "direct"),
            ])
          )
          .join("");

  const appRows =
    recentAppEvents.length === 0
      ? emptyRow(9)
      : recentAppEvents
          .map((e) =>
            row([
              escapeHtml(e.created_at),
              `<span class="tag">${escapeHtml(e.event_type)}</span>`,
              escapeHtml(e.install_id?.slice(0, 10) ?? "—"),
              escapeHtml(e.app_version ?? "—"),
              escapeHtml(e.os_version ?? "—"),
              escapeHtml(e.cpu_model ?? "—"),
              escapeHtml(e.gpu_model ?? "—"),
              e.ram_gb ? `${e.ram_gb} GB` : "—",
              escapeHtml(e.country ?? "—"),
            ])
          )
          .join("");

  return renderPage({
    title: "Dashboard",
    body: `
<div class="wrap">
  <header class="top">
    <h1>GhostFrame admin — signed in as ${escapeHtml(username)}</h1>
    <form method="post" action="/ghostframemedia-admin/logout">
      <button type="submit" class="btn">Sign out</button>
    </form>
  </header>

  ${filterBar}
  <div class="grid">${statCards}</div>

  <div class="card">
    <h2>Daily traffic</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Day</th><th>Page views</th><th></th><th>Unique visitors</th></tr></thead>
        <tbody>${dailyTable}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>Top pages</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Path</th><th>Views</th><th>Unique visitors</th></tr></thead>
        <tbody>${pageRows}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>Top referrers</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Referrer</th><th>Visits</th></tr></thead>
        <tbody>${referrerRows}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>Top countries</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Country</th><th>Views</th><th>Unique visitors</th></tr></thead>
        <tbody>${countryRows}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>Recent downloads</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Time</th><th>IP</th><th>Country</th></tr></thead>
        <tbody>${downloadRows}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>Recent site visitors</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Time</th><th>Visitor</th><th>IP</th><th>Location</th><th>ISP</th><th></th><th>Path</th><th>Referrer</th></tr></thead>
        <tbody>${visitorRows}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2>Recent app activity</h2>
    <p class="muted" style="margin-top:-8px; font-size:12px;">
      Reported by the desktop app itself (install_id is anonymous, generated on first run).
    </p>
    <div class="scroll">
      <table>
        <thead><tr><th>Time</th><th>Event</th><th>Install</th><th>Version</th><th>OS</th><th>CPU</th><th>GPU</th><th>RAM</th><th>Location</th></tr></thead>
        <tbody>${appRows}</tbody>
      </table>
    </div>
  </div>
</div>`,
  });
}
