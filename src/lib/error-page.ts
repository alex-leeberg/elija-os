/**
 * Branded catastrophic-SSR fallback page.
 *
 * Returned by `src/server.ts` when either:
 *   - the bundled SSR handler throws before / during dispatch, or
 *   - h3 swallows an in-handler throw into a `{"unhandled":true,"message":"HTTPError"}`
 *     500 response.
 *
 * MUST stay dependency-free. If we imported any app code, the same
 * module-init failure that triggered the airbag could also break the
 * fallback page, leaving the user back at the raw "Internal Server Error"
 * text screen we are trying to prevent.
 */
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#0A192F" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <title>Elija OS</title>
    <style>
      :root { color-scheme: dark; }
      html, body {
        margin: 0;
        padding: 0;
        height: 100%;
        background: #0A192F;
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .wrap {
        min-height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        box-sizing: border-box;
      }
      .card {
        max-width: 420px;
        width: 100%;
        text-align: center;
      }
      h1 {
        font-size: 22px;
        font-weight: 600;
        margin: 0 0 8px;
        letter-spacing: -0.01em;
      }
      p {
        font-size: 15px;
        line-height: 1.5;
        margin: 0 0 24px;
        color: rgba(255, 255, 255, 0.7);
      }
      .row {
        display: flex;
        gap: 10px;
        justify-content: center;
        flex-wrap: wrap;
      }
      button, a.btn {
        appearance: none;
        border: 0;
        border-radius: 12px;
        padding: 12px 18px;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
        text-decoration: none;
        display: inline-block;
        font-family: inherit;
      }
      .primary {
        background: #ffffff;
        color: #0A192F;
      }
      .secondary {
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <h1>Elija OS is restarting</h1>
        <p>Something hiccuped on our side. Reload to try again.</p>
        <div class="row">
          <button class="primary" type="button" onclick="window.location.reload()">Reload</button>
          <a class="secondary btn" href="/">Go home</a>
        </div>
      </div>
    </div>
  </body>
</html>`;
}
