export function renderPage({ title, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${escapeHtml(title)} · GhostFrame Admin</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #0b0d10;
    color: #e6e8eb;
    font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace;
    font-size: 14px;
    line-height: 1.5;
  }
  a { color: #5ee7c9; }
  .wrap { max-width: 1100px; margin: 0 auto; padding: 32px 20px 80px; }
  header.top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 28px; }
  header.top h1 { font-size: 18px; margin: 0; letter-spacing: 0.02em; }
  header.top form { margin: 0; }
  .btn, button {
    background: #16191e; color: #e6e8eb; border: 1px solid #2a2f37; border-radius: 6px;
    padding: 8px 14px; font: inherit; cursor: pointer;
  }
  .btn:hover, button:hover { border-color: #5ee7c9; }
  .card {
    background: #11141a; border: 1px solid #1f232b; border-radius: 10px;
    padding: 20px; margin-bottom: 20px;
  }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 14px; margin-bottom: 24px; }
  .stat .label { color: #8a8f99; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
  .stat .value { font-size: 26px; margin-top: 4px; color: #5ee7c9; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid #1f232b; white-space: nowrap; }
  th { color: #8a8f99; font-weight: 500; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em; }
  .tag { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 11px; border: 1px solid #2a2f37; }
  .tag.vpn { color: #ff9b6a; border-color: #4a2f20; background: #1d140c; }
  .filters { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; }
  .filters a { color: #e6e8eb; text-decoration: none; border: 1px solid #2a2f37; border-radius: 6px; padding: 5px 11px; font-size: 12px; }
  .filters a.active { border-color: #5ee7c9; color: #5ee7c9; }
  .scroll { overflow-x: auto; }
  .meter { height: 6px; width: 120px; background: #1f232b; border-radius: 999px; overflow: hidden; }
  .meter span { display: block; height: 100%; background: #5ee7c9; border-radius: 999px; }
  h2 { font-size: 14px; color: #8a8f99; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 14px; }
  .form-box { max-width: 360px; margin: 80px auto; }
  .form-box input { width: 100%; padding: 10px 12px; margin-bottom: 12px; background: #16191e; border: 1px solid #2a2f37; border-radius: 6px; color: #e6e8eb; font: inherit; }
  .form-box button { width: 100%; }
  .error { color: #ff6a6a; margin-bottom: 12px; font-size: 13px; }
  .muted { color: #8a8f99; }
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
