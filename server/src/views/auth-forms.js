import { renderPage, escapeHtml } from "./layout.js";

const BRAND = `
<a class="brand" href="/ghostframemedia-admin">
  <span class="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M5 10.2a7 7 0 0 1 14 0v9c0 .8-.9 1.25-1.5.75l-1.7-1.35-1.55 1.3c-.4.34-.95.34-1.35 0L11.35 18.6 9.8 19.9c-.4.34-.95.34-1.35 0L6.9 18.6l-1.15.95c-.6.5-1.5.05-1.5-.75v-8.6Z"/>
      <circle cx="9.2" cy="10" r="1.15" fill="#06110f"/>
      <circle cx="14.8" cy="10" r="1.15" fill="#06110f"/>
    </svg>
  </span>
  <span class="brand-name">GhostFrame</span>
  <span class="brand-tag">Admin</span>
</a>`;

export function renderSetup({ error } = {}) {
  return renderPage({
    title: "Create admin account",
    body: `
<main class="auth-shell">
  <section class="auth-card">
    <div class="auth-brand">${BRAND}</div>
    <h1 class="auth-title">Create admin account</h1>
    <p class="auth-sub">No admin account exists yet. This one-time setup creates the first account for the visitor analytics dashboard.</p>
    ${error ? `<div class="alert-error" role="alert">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/ghostframemedia-admin/setup">
      <div class="field">
        <label for="setup-username">Username</label>
        <input class="input" id="setup-username" name="username" placeholder="Choose a username" autocomplete="username" required autofocus />
      </div>
      <div class="field">
        <label for="setup-password">Password</label>
        <input class="input" id="setup-password" name="password" type="password" placeholder="At least 10 characters" autocomplete="new-password" minlength="10" required />
        <div class="field-hint">Use at least 10 characters. Store it safely.</div>
      </div>
      <div class="field">
        <label for="setup-password2">Confirm password</label>
        <input class="input" id="setup-password2" name="password2" type="password" placeholder="Repeat your password" autocomplete="new-password" minlength="10" required />
      </div>
      <button class="btn btn-primary" type="submit">Create account &amp; sign in</button>
    </form>
    <div class="auth-foot">Private area · Authorized admins only</div>
  </section>
</main>`,
  });
}

export function renderLogin({ error } = {}) {
  return renderPage({
    title: "Admin login",
    body: `
<main class="auth-shell">
  <section class="auth-card">
    <div class="auth-brand">${BRAND}</div>
    <h1 class="auth-title">Sign in to admin</h1>
    <p class="auth-sub">Visitor analytics and anonymous desktop app activity for ghostframe.media.</p>
    ${error ? `<div class="alert-error" role="alert">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/ghostframemedia-admin/login">
      <div class="field">
        <label for="login-username">Username</label>
        <input class="input" id="login-username" name="username" placeholder="Enter your username" autocomplete="username" required autofocus />
      </div>
      <div class="field">
        <label for="login-password">Password</label>
        <input class="input" id="login-password" name="password" type="password" placeholder="Enter your password" autocomplete="current-password" required />
      </div>
      <button class="btn btn-primary" type="submit">Sign in</button>
    </form>
    <div class="auth-foot">Private area · Authorized admins only</div>
  </section>
</main>`,
  });
}
