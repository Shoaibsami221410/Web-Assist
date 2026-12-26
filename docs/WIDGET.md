# Embeddable widget

The dashboard build creates `apps/dashboard/public/widget.js` from the standalone
source in `apps/widget/src/widget.js`. Run `npm run build` before serving the app;
`npm run dev` also builds the loader before starting Next.js. Use
`npm run dev:widget` to rebuild it while editing the source.

## Install

In the dashboard, expand **Install widget** under the website and copy its script
tag into the website HTML before `</body>`. The public website key identifies the
site but is not a secret. The widget loads its configuration and chat API from the
host that serves `widget.js`.

In local development, use **Preview widget** in the same section to launch the
floating chat directly on the dashboard for testing. The preview button is hidden
in production; production embeds should be tested on an allowed customer-site origin.

The page origin must be permitted for that website. New websites allow their HTTPS
domain and its subdomains; the server checks the browser origin on config, chat,
handover, and resume requests. Localhost is accepted only in development.

## Content Security Policy

Allow the WebAssist app host in `script-src` and `connect-src`. The widget keeps its
UI and styles inside a Shadow DOM. If the site requires nonces for inline styles,
add the page's current CSP nonce to the script tag; the widget applies that nonce
to its Shadow DOM stylesheet. Do not copy a fixed nonce into a static HTML file.

## Behavior and accessibility

The launcher and chat panel are keyboard-operable, expose dialog and live-region
semantics, support Escape to close, and respect reduced-motion preferences. The
panel adapts to narrow viewports and safe-area insets. Assistant messages are
rendered as text, never as HTML, and the brand color is validated before use.
After a visitor requests a person, the widget checks the authorized conversation
resume endpoint for new team replies every five seconds while the handover is active.
