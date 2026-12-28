export function renderPage({ title, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<meta name="theme-color" content="#080a0c" />
<title>${escapeHtml(title)} · GhostFrame Admin</title>
<style>
  :root {
    color-scheme: dark;
    --bg: #080a0c;
    --surface: #10141a;
    --surface-raised: #141920;
    --surface-hover: #171d25;
    --border: #1d242d;
    --border-strong: #2a3440;
    --text: #eef1f4;
    --text-soft: #c3cbd5;
    --muted: #8a95a3;
    --faint: #5d6877;
    --accent: #5ee7c9;
    --accent-bright: #7af0d6;
    --accent-soft: rgba(94, 231, 201, 0.1);
    --accent-line: rgba(94, 231, 201, 0.22);
    --danger: #ff7b7b;
    --warn: #ffae70;
    --info: #7ab8ff;
    --radius: 12px;
    --radius-sm: 8px;
    --sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --mono: "IBM Plex Mono", ui-monospace, "SFMono-Regular", Consolas, monospace;
  }

  * { box-sizing: border-box; }
  html { -webkit-text-size-adjust: 100%; }
  body {
    margin: 0;
    min-height: 100vh;
    background:
      radial-gradient(1100px 520px at 50% -180px, rgba(94, 231, 201, 0.07), transparent 65%),
      var(--bg);
    color: var(--text);
    font-family: var(--sans);
    font-size: 14px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  a { color: var(--accent); }
  button, input { font: inherit; }
  button { cursor: pointer; }
  svg { display: block; }

  /* ---------- App shell ---------- */
  .app-header {
    position: sticky;
    top: 0;
    z-index: 30;
    background: rgba(8, 10, 12, 0.82);
    border-bottom: 1px solid var(--border);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
  }
  .app-header-inner {
    max-width: 1360px;
    margin: 0 auto;
    min-height: 64px;
    padding: 0 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: var(--text);
    text-decoration: none;
    min-width: 0;
  }
  .brand-mark {
    width: 32px;
    height: 32px;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    border-radius: 9px;
    color: #06110f;
    background: linear-gradient(145deg, var(--accent-bright), #42c9ae);
    box-shadow: 0 0 0 1px rgba(94, 231, 201, 0.25), 0 6px 18px rgba(94, 231, 201, 0.12);
  }
  .brand-name { font-size: 15px; font-weight: 650; letter-spacing: -0.01em; white-space: nowrap; }
  .brand-tag {
    padding: 3px 6px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    color: var(--muted);
    font-family: var(--mono);
    font-size: 9.5px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    line-height: 1;
  }
  .header-right { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .admin-nav { display: flex; align-items: center; gap: 4px; margin-left: 8px; }
  .nav-link {
    padding: 7px 11px;
    border-radius: 7px;
    color: var(--muted);
    font-size: 12.5px;
    font-weight: 550;
    text-decoration: none;
    white-space: nowrap;
    transition: color 0.15s ease, background 0.15s ease;
  }
  .nav-link:hover { color: var(--text); background: var(--surface-hover); }
  .nav-link.active { color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent-line); }
  .btn-danger { border-color: rgba(255, 123, 123, 0.35); color: #ffb3b3; background: rgba(255, 123, 123, 0.07); }
  .btn-danger:hover { border-color: var(--danger); color: #ffd0d0; background: rgba(255, 123, 123, 0.14); }
  .btn-sm { padding: 6px 10px; font-size: 11.5px; }
  .btn-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .notice {
    margin-bottom: 16px;
    padding: 10px 12px;
    border: 1px solid var(--accent-line);
    border-radius: var(--radius-sm);
    background: var(--accent-soft);
    color: var(--accent-bright);
    font-size: 12.5px;
  }
  .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 18px; }
  .form-grid .field.full { grid-column: 1 / -1; }
  .form-actions { display: flex; align-items: center; gap: 10px; margin-top: 8px; flex-wrap: wrap; }
  .form-actions .btn-primary { width: auto; }
  .check-field { display: flex; align-items: center; gap: 9px; margin: 8px 0 14px; color: var(--text-soft); font-size: 12.5px; }
  .check-field input { width: 16px; height: 16px; accent-color: var(--accent); }
  select.input { appearance: auto; }
  .search-row { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
  .search-row .input { max-width: 320px; }
  .stat-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; background: var(--faint); vertical-align: 1px; }
  .stat-dot.online { background: var(--accent); box-shadow: 0 0 0 3px rgba(94, 231, 201, 0.12); }
  .mini-list { margin: 0; padding: 0; list-style: none; font-size: 11px; color: var(--muted); }
  .mini-list li { margin: 2px 0; }
  .user-chip {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
    color: var(--muted);
    font-size: 12.5px;
  }
  .user-avatar {
    width: 28px;
    height: 28px;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--surface-raised);
    border: 1px solid var(--border-strong);
    color: var(--text-soft);
    font-size: 11px;
    font-weight: 650;
    text-transform: uppercase;
  }
  .user-name {
    max-width: 160px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-soft);
  }

  .page { max-width: 1360px; margin: 0 auto; padding: 34px 28px 80px; }
  .page-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    margin-bottom: 26px;
  }
  .eyebrow {
    margin: 0 0 8px;
    color: var(--accent);
    font-family: var(--mono);
    font-size: 10.5px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .page-title {
    margin: 0;
    font-size: clamp(26px, 3vw, 32px);
    font-weight: 650;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }
  .page-sub { margin: 8px 0 0; color: var(--muted); font-size: 13px; }
  .toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

  /* ---------- Buttons & controls ---------- */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 8px 13px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface-raised);
    color: var(--text-soft);
    font-size: 12.5px;
    font-weight: 550;
    line-height: 1.2;
    text-decoration: none;
    transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
  }
  .btn:hover { border-color: #3d4a59; color: var(--text); background: var(--surface-hover); }
  .btn:focus-visible,
  .segmented a:focus-visible,
  .tab-btn:focus-visible,
  .input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .btn-icon { padding: 8px; }
  .btn-primary {
    width: 100%;
    padding: 11px 16px;
    border-color: var(--accent);
    background: var(--accent);
    color: #04110e;
    font-size: 13.5px;
    font-weight: 650;
  }
  .btn-primary:hover { border-color: var(--accent-bright); background: var(--accent-bright); color: #04110e; }

  .segmented {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
  }
  .segmented a {
    padding: 6px 11px;
    border-radius: 7px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 550;
    text-decoration: none;
    white-space: nowrap;
    transition: color 0.15s ease, background 0.15s ease;
  }
  .segmented a:hover { color: var(--text); }
  .segmented a.active {
    background: var(--accent-soft);
    color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent-line);
  }

  /* ---------- Cards & stats ---------- */
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: 0 1px 0 rgba(255, 255, 255, 0.02) inset;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }
  .stat-card {
    position: relative;
    min-height: 122px;
    padding: 15px 15px 14px;
    overflow: hidden;
    background: linear-gradient(180deg, #12171e 0%, #0e1217 100%);
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  .stat-card::after {
    content: "";
    position: absolute;
    inset: 0 0 auto 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.07), transparent);
  }
  .stat-card.primary {
    border-color: rgba(94, 231, 201, 0.2);
    background: linear-gradient(180deg, rgba(94, 231, 201, 0.075) 0%, #0e1217 80%);
  }
  .stat-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .stat-label { color: var(--muted); font-size: 11.5px; font-weight: 550; }
  .stat-icon {
    width: 26px;
    height: 26px;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: #151b22;
    color: var(--muted);
  }
  .stat-card.primary .stat-icon { color: var(--accent); border-color: var(--accent-line); background: var(--accent-soft); }
  .stat-value {
    margin-top: 12px;
    color: var(--text);
    font-size: 27px;
    font-weight: 650;
    letter-spacing: -0.035em;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  .stat-card.primary .stat-value { color: var(--accent); }
  .stat-note { margin-top: 4px; color: var(--faint); font-size: 10.5px; }

  /* ---------- Section cards ---------- */
  .section { margin-bottom: 18px; }
  .card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    padding: 18px 20px 0;
  }
  .card-title { margin: 0; font-size: 14px; font-weight: 620; letter-spacing: -0.005em; }
  .card-sub { margin: 4px 0 0; color: var(--muted); font-size: 12px; }
  .card-body { padding: 16px 20px 20px; }
  .card-meta {
    color: var(--muted);
    font-family: var(--mono);
    font-size: 10.5px;
    white-space: nowrap;
    padding-top: 2px;
  }

  .chart-card .card-body { padding-top: 8px; }
  .chart {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 190px;
    padding-top: 12px;
    border-bottom: 1px solid var(--border);
    background-image: repeating-linear-gradient(
      to bottom,
      transparent 0,
      transparent calc(25% - 1px),
      rgba(255, 255, 255, 0.035) calc(25% - 1px),
      rgba(255, 255, 255, 0.035) 25%
    );
  }
  .bar-col {
    position: relative;
    display: flex;
    align-items: flex-end;
    flex: 1 1 0;
    min-width: 4px;
    height: 100%;
  }
  .bar {
    width: 100%;
    max-width: 44px;
    margin: 0 auto;
    min-height: 2px;
    border-radius: 4px 4px 0 0;
    background: linear-gradient(180deg, var(--accent) 0%, rgba(94, 231, 201, 0.28) 100%);
    opacity: 0.72;
    transition: opacity 0.15s ease, filter 0.15s ease;
  }
  .bar-col:hover .bar { opacity: 1; filter: brightness(1.12); }
  .chart-axis {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 9px;
    color: var(--faint);
    font-family: var(--mono);
    font-size: 10px;
  }
  .chart-legend {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-top: 12px;
    color: var(--muted);
    font-size: 11px;
  }
  .legend-dot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; background: var(--accent); margin-right: 6px; vertical-align: 0; }

  .insights-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    margin-bottom: 18px;
  }
  .insight-card { display: flex; flex-direction: column; min-width: 0; }
  .insight-card .card-body { padding: 8px 20px 12px; flex: 1; }
  .rank-list { list-style: none; margin: 0; padding: 0; }
  .rank-row {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 10px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.045);
  }
  .rank-row:last-child { border-bottom: 0; padding-bottom: 6px; }
  .rank-num {
    color: var(--faint);
    font-family: var(--mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }
  .rank-main { min-width: 0; }
  .rank-label {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-soft);
    font-size: 12.5px;
  }
  .rank-bar {
    height: 3px;
    margin-top: 6px;
    overflow: hidden;
    border-radius: 2px;
    background: #1a2028;
  }
  .rank-bar span { display: block; height: 100%; border-radius: 2px; background: var(--accent); opacity: 0.55; }
  .rank-side { text-align: right; }
  .rank-count {
    color: var(--text);
    font-family: var(--mono);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
  }
  .rank-sub {
    margin-top: 2px;
    color: var(--faint);
    font-family: var(--mono);
    font-size: 9.5px;
    white-space: nowrap;
  }

  /* ---------- Activity tabs & tables ---------- */
  .activity-card { overflow: hidden; }
  .activity-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    padding: 18px 20px 12px;
    flex-wrap: wrap;
  }
  .tabs {
    display: flex;
    gap: 2px;
    padding: 0 12px;
    overflow-x: auto;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
    background: rgba(255, 255, 255, 0.012);
  }
  .tab-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 12px 12px 11px;
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: transparent;
    color: var(--muted);
    font-size: 12.5px;
    font-weight: 550;
    white-space: nowrap;
    transition: color 0.15s ease, border-color 0.15s ease;
  }
  .tab-btn:hover { color: var(--text); }
  .tab-btn.active { color: var(--text); border-bottom-color: var(--accent); }
  .tab-count {
    padding: 1px 6px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: #151b22;
    color: var(--muted);
    font-family: var(--mono);
    font-size: 9.5px;
    line-height: 1.5;
  }
  .tab-btn.active .tab-count { color: var(--accent); border-color: var(--accent-line); background: var(--accent-soft); }
  .tab-panel[hidden] { display: none; }
  .table-wrap { overflow-x: auto; }
  table.data { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .data th {
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
    background: rgba(255, 255, 255, 0.018);
    color: var(--faint);
    font-size: 10px;
    font-weight: 650;
    letter-spacing: 0.08em;
    text-align: left;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .data td {
    padding: 11px 16px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.045);
    color: var(--text-soft);
    white-space: nowrap;
    vertical-align: middle;
  }
  .data tbody tr:last-child td { border-bottom: 0; }
  .data tbody tr:hover td { background: rgba(255, 255, 255, 0.018); }
  .cell-time { color: var(--muted); font-family: var(--mono); font-size: 11px; }
  .cell-mono { font-family: var(--mono); font-size: 11.5px; }
  .cell-strong { color: var(--text); }
  .cell-muted { color: var(--faint); }
  .cell-clip { max-width: 280px; overflow: hidden; text-overflow: ellipsis; }

  .tag {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    background: var(--surface-raised);
    color: var(--muted);
    font-family: var(--mono);
    font-size: 10px;
    line-height: 1.5;
    white-space: nowrap;
  }
  .tag.accent { color: var(--accent); border-color: var(--accent-line); background: var(--accent-soft); }
  .tag.warn { color: var(--warn); border-color: rgba(255, 174, 112, 0.25); background: rgba(255, 174, 112, 0.08); }
  .tag.info { color: var(--info); border-color: rgba(122, 184, 255, 0.25); background: rgba(122, 184, 255, 0.08); }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 36px 20px;
    color: var(--faint);
    font-size: 12.5px;
    text-align: center;
  }
  .empty strong { color: var(--muted); font-weight: 550; }
  .empty-compact { padding: 28px 10px; }
  .empty-icon {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    margin-bottom: 2px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
    color: var(--faint);
  }

  /* ---------- Auth screens ---------- */
  .auth-shell {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 28px 18px;
    background:
      radial-gradient(700px 380px at 50% 0%, rgba(94, 231, 201, 0.09), transparent 70%),
      linear-gradient(rgba(255, 255, 255, 0.015) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255, 255, 255, 0.015) 1px, transparent 1px),
      var(--bg);
    background-size: auto, 48px 48px, 48px 48px, auto;
  }
  .auth-card {
    width: 100%;
    max-width: 400px;
    padding: 30px;
    background: rgba(16, 20, 26, 0.94);
    border: 1px solid var(--border-strong);
    border-radius: 16px;
    box-shadow: 0 28px 70px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.03) inset;
  }
  .auth-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 26px; }
  .auth-title { margin: 0; font-size: 22px; font-weight: 650; letter-spacing: -0.025em; }
  .auth-sub { margin: 8px 0 22px; color: var(--muted); font-size: 12.5px; line-height: 1.55; }
  .field { margin-bottom: 14px; }
  .field label { display: block; margin-bottom: 6px; color: var(--muted); font-size: 11.5px; font-weight: 550; }
  .input {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: #0b0f14;
    color: var(--text);
    font-size: 13.5px;
    outline: none;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .input::placeholder { color: #4e5968; }
  .input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(94, 231, 201, 0.11); }
  .field-hint { margin-top: 6px; color: var(--faint); font-size: 10.5px; }
  .alert-error {
    margin-bottom: 16px;
    padding: 10px 12px;
    border: 1px solid rgba(255, 123, 123, 0.28);
    border-radius: var(--radius-sm);
    background: rgba(255, 123, 123, 0.08);
    color: #ffb3b3;
    font-size: 12.5px;
  }
  .auth-foot { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border); color: var(--faint); font-size: 10.5px; text-align: center; }
  .muted { color: var(--muted); }

  /* ---------- Responsive ---------- */
  @media (max-width: 1120px) {
    .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .insights-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .insight-card:last-child { grid-column: 1 / -1; }
  }
  @media (max-width: 760px) {
    .app-header-inner { padding: 0 16px; min-height: 58px; flex-wrap: wrap; }
    .admin-nav { order: 3; width: 100%; margin: 0 0 8px; overflow-x: auto; }
    .form-grid { grid-template-columns: 1fr; }
    .page { padding: 24px 16px 64px; }
    .brand-tag { display: none; }
    .user-name { display: none; }
    .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .stat-card { min-height: 112px; padding: 14px; }
    .stat-value { font-size: 24px; }
    .insights-grid { grid-template-columns: 1fr; }
    .insight-card:last-child { grid-column: auto; }
    .card-head, .activity-head { padding-left: 16px; padding-right: 16px; }
    .card-body { padding-left: 16px; padding-right: 16px; }
    .chart { height: 150px; gap: 2px; }
    .auth-card { padding: 24px 20px; }
  }
  @media (max-width: 420px) {
    .stats-grid { grid-template-columns: 1fr 1fr; }
    .stat-label { font-size: 10.5px; }
    .segmented a { padding: 6px 8px; font-size: 11.5px; }
  }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; scroll-behavior: auto !important; }
  }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
