import { escapeHtml } from "./layout.js";

const BRAND = `<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M5 10.2a7 7 0 0 1 14 0v9c0 .8-.9 1.25-1.5.75l-1.7-1.35-1.55 1.3c-.4.34-.95.34-1.35 0L11.35 18.6 9.8 19.9c-.4.34-.95.34-1.35 0L6.9 18.6l-1.15.95c-.6.5-1.5.05-1.5-.75v-8.6Z"/><circle cx="9.2" cy="10" r="1.15" fill="#06110f"/><circle cx="14.8" cy="10" r="1.15" fill="#06110f"/></svg></span>`;

const NAV = [
  ["overview", "Overview", "/ghostframemedia-admin"],
  ["presence", "Live", "/ghostframemedia-admin/presence"],
  ["users", "Users", "/ghostframemedia-admin/users"],
];

export function renderAdminHeader({ username, active = "" }) {
  const initials = String(username ?? "A").trim().slice(0, 2).toUpperCase() || "A";
  const links = NAV.map(
    ([id, label, href]) =>
      `<a class="nav-link${active === id ? " active" : ""}" href="${href}"${
        active === id ? ' aria-current="page"' : ""
      }>${label}</a>`
  ).join("");
  return `
<header class="app-header">
  <div class="app-header-inner">
    <a class="brand" href="/ghostframemedia-admin" aria-label="GhostFrame Admin dashboard">
      ${BRAND}
      <span class="brand-name">GhostFrame</span>
      <span class="brand-tag">Admin</span>
    </a>
    <nav class="admin-nav" aria-label="Admin sections">${links}</nav>
    <div class="header-right">
      <div class="user-chip">
        <span class="user-avatar" aria-hidden="true">${escapeHtml(initials)}</span>
        <span class="user-name" title="${escapeHtml(username)}">${escapeHtml(username)}</span>
      </div>
      <form method="post" action="/ghostframemedia-admin/logout">
        <button type="submit" class="btn">Sign out</button>
      </form>
    </div>
  </div>
</header>`;
}
