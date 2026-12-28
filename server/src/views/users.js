import { renderPage, escapeHtml } from "./layout.js";
import { renderAdminHeader } from "./chrome.js";
import { PLAN_ORDER, PLANS } from "../plans.js";

const NOTICES = {
  created: "User created.",
  updated: "User updated.",
  deleted: "User deleted.",
};

function when(value) {
  if (!value) return "—";
  const text = String(value).replace("T", " ");
  return text.length > 16 ? text.slice(0, 16) : text;
}

export function renderUsersList({ username, users, q = "", notice = "", error = "" }) {
  const rows = users.length
    ? users
        .map(
          (u) => `<tr>
  <td>
    <div class="cell-strong">${escapeHtml(u.email || u.name || "Unnamed user")}</div>
    <div class="cell-muted cell-mono" title="${escapeHtml(u.id)}">${escapeHtml(u.id)}</div>
  </td>
  <td>${escapeHtml(u.name || "—")}</td>
  <td><span class="tag ${u.plan === "max" ? "accent" : u.plan === "premium" ? "info" : ""}">${escapeHtml(u.plan || "free")}</span></td>
  <td>${escapeHtml(u.plan_status || "active")}</td>
  <td class="cell-mono">$${(Number(u.credit_balance_cents || 0) / 100).toFixed(2)}</td>
  <td>${u.auto_renew ? "on" : `<span class="cell-muted">off</span>`}</td>
  <td>${escapeHtml(when(u.created_at))}</td>
  <td>
    <div class="btn-row">
      <a class="btn btn-sm" href="/ghostframemedia-admin/users/${encodeURIComponent(u.id)}">Edit</a>
      <form method="post" action="/ghostframemedia-admin/users/${encodeURIComponent(u.id)}/delete" onsubmit="return confirm('Delete this user and all related sessions, usage, and team links?');">
        <button class="btn btn-sm btn-danger" type="submit">Delete</button>
      </form>
    </div>
  </td>
</tr>`
        )
        .join("")
    : `<tr><td colspan="8"><div class="empty empty-compact"><strong>No users found</strong><span>Create the first account or clear the search.</span></div></td></tr>`;

  return renderPage({
    title: "Users",
    body: `
${renderAdminHeader({ username, active: "users" })}
<main class="page">
  <div class="page-head">
    <div>
      <p class="eyebrow">Accounts</p>
      <h1 class="page-title">Users</h1>
      <p class="page-sub">Create, inspect, edit, and delete GhostFrame accounts.</p>
    </div>
    <div class="toolbar">
      <a class="btn btn-primary" href="/ghostframemedia-admin/users/new">New user</a>
    </div>
  </div>
  ${notice && NOTICES[notice] ? `<div class="notice" role="status">${escapeHtml(NOTICES[notice])}</div>` : ""}
  ${error ? `<div class="alert-error" role="alert">${escapeHtml(error)}</div>` : ""}
  <section class="card section">
    <div class="card-body">
      <form class="search-row" method="get" action="/ghostframemedia-admin/users">
        <input class="input" name="q" value="${escapeHtml(q)}" placeholder="Search email, name, or id" aria-label="Search users" />
        <button class="btn" type="submit">Search</button>
        ${q ? `<a class="btn" href="/ghostframemedia-admin/users">Clear</a>` : ""}
      </form>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>User</th><th>Name</th><th>Plan</th><th>Status</th><th>Credits</th><th>Auto-renew</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  </section>
</main>`,
  });
}

export function renderUserForm({ username, user, mode, error = "", notice = "" }) {
  const isEdit = mode === "edit";
  const planOptions = PLAN_ORDER.map(
    (id) =>
      `<option value="${id}"${String(user?.plan || "free") === id ? " selected" : ""}>${escapeHtml(PLANS[id]?.name || id)} ($${escapeHtml(PLANS[id]?.priceMonthly ?? 0)}/mo)</option>`
  ).join("");
  const statuses = ["active", "expired", "cancelled", "past_due"];
  const statusOptions = statuses
    .map(
      (s) =>
        `<option value="${s}"${String(user?.plan_status || "active") === s ? " selected" : ""}>${escapeHtml(s)}</option>`
    )
    .join("");
  const credit = (Number(user?.credit_balance_cents || 0) / 100).toFixed(2);
  return renderPage({
    title: isEdit ? "Edit user" : "New user",
    body: `
${renderAdminHeader({ username, active: "users" })}
<main class="page">
  <div class="page-head">
    <div>
      <p class="eyebrow">Accounts</p>
      <h1 class="page-title">${isEdit ? "Edit user" : "New user"}</h1>
      <p class="page-sub">${isEdit ? "Update plan, status, credits, and renewal state." : "Create a GhostFrame account."}</p>
    </div>
    <div class="toolbar"><a class="btn" href="/ghostframemedia-admin/users">Back to users</a></div>
  </div>
  ${notice && NOTICES[notice] ? `<div class="notice" role="status">${escapeHtml(NOTICES[notice])}</div>` : ""}
  ${error ? `<div class="alert-error" role="alert">${escapeHtml(error)}</div>` : ""}
  <section class="card section">
    <div class="card-body">
      <form method="post" action="${isEdit ? `/ghostframemedia-admin/users/${encodeURIComponent(user.id)}` : "/ghostframemedia-admin/users"}">
        <div class="form-grid">
          <div class="field">
            <label for="u-email">Email</label>
            <input class="input" id="u-email" name="email" type="email" value="${escapeHtml(user?.email || "")}" placeholder="user@example.com" />
          </div>
          <div class="field">
            <label for="u-name">Name</label>
            <input class="input" id="u-name" name="name" value="${escapeHtml(user?.name || "")}" placeholder="Display name" />
          </div>
          <div class="field">
            <label for="u-plan">Plan</label>
            <select class="input" id="u-plan" name="plan">${planOptions}</select>
          </div>
          <div class="field">
            <label for="u-status">Plan status</label>
            <select class="input" id="u-status" name="plan_status">${statusOptions}</select>
          </div>
          <div class="field">
            <label for="u-renews">Plan renews at</label>
            <input class="input" id="u-renews" name="plan_renews_at" value="${escapeHtml(user?.plan_renews_at || "")}" placeholder="2027-01-01T00:00:00.000Z or blank" />
          </div>
          <div class="field">
            <label for="u-credit">Credit balance (USD)</label>
            <input class="input" id="u-credit" name="credit_balance" type="number" step="0.01" min="0" value="${escapeHtml(credit)}" />
            <div class="field-hint">Stored in cents; enter dollars (for example 14.99).</div>
          </div>
          <div class="field full">
            <label class="check-field"><input type="checkbox" name="auto_renew" value="1"${user?.auto_renew ? " checked" : ""} /> Auto-renew from credit balance</label>
          </div>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">${isEdit ? "Save changes" : "Create user"}</button>
          <a class="btn" href="/ghostframemedia-admin/users">Cancel</a>
        </div>
      </form>
      ${isEdit ? `<form method="post" action="/ghostframemedia-admin/users/${encodeURIComponent(user.id)}/delete" onsubmit="return confirm('Delete this user and all related sessions, usage, and team links?');" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);"><button class="btn btn-danger" type="submit">Delete user</button></form>` : ""}
    </div>
  </section>
</main>`,
  });
}
