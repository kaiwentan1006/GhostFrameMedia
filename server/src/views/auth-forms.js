import { renderPage, escapeHtml } from "./layout.js";

export function renderSetup({ error } = {}) {
  return renderPage({
    title: "Create admin account",
    body: `
<div class="wrap">
  <div class="form-box card">
    <h2>Create the admin account</h2>
    <p class="muted" style="margin-top:-6px;">No admin account exists yet. This is a one-time setup.</p>
    ${error ? `<div class="error">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/ghostframemedia-admin/setup">
      <input name="username" placeholder="Username" autocomplete="username" required />
      <input name="password" type="password" placeholder="Password (min 10 chars)" autocomplete="new-password" minlength="10" required />
      <input name="password2" type="password" placeholder="Confirm password" autocomplete="new-password" minlength="10" required />
      <button type="submit">Create account &amp; sign in</button>
    </form>
  </div>
</div>`,
  });
}

export function renderLogin({ error } = {}) {
  return renderPage({
    title: "Admin login",
    body: `
<div class="wrap">
  <div class="form-box card">
    <h2>GhostFrame admin</h2>
    ${error ? `<div class="error">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/ghostframemedia-admin/login">
      <input name="username" placeholder="Username" autocomplete="username" required />
      <input name="password" type="password" placeholder="Password" autocomplete="current-password" required />
      <button type="submit">Sign in</button>
    </form>
  </div>
</div>`,
  });
}
