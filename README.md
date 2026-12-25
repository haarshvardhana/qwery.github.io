# Qwery · SQL & Pandas Practice

Qwery contains two independent practice tracks: 200 PostgreSQL questions and 200 Pandas questions, plus separate SQL and Pandas learning libraries.

## Cloudflare deployment
Upload the extracted folder contents to the existing Worker using the same static asset upload flow as the previous QueryLab deployment. Keep the same origin/Worker URL so existing browser storage remains available.

## Important data preservation
The PostgreSQL database remains at `idb://querylab-postgres-v2` and SQL progress remains under `querylab-progress-v2`. Pandas progress is stored separately as `reharsh-pandas-progress-v1`. Do not clear browser site data or uninstall the existing app during the update.

## Pandas runtime and offline use
Pandas runs in the browser using Pyodide. On first use, connect to the internet and open Pandas Practice, then run a sample exercise and wait for “Python + Pandas ready”. The service worker caches successful CORS-enabled Pyodide runtime and package requests for later offline use. Offline behaviour still needs a browser test on the target laptop/browser after first runtime setup.

## Verification notes
Question bank counts and JSON structure, app JavaScript syntax, service worker syntax, and archive integrity should be checked before deployment. A live browser/PWA test is still required to confirm runtime loading, grading and offline relaunch.

## Python runtime setup (updated)
The Pyodide 0.26.2 core runtime is bundled locally under `vendor/pyodide/` and precached by the service worker. Pandas and its binary dependencies are loaded from the official Pyodide 0.26.2 CDN package repository on first use and then cached by the service worker when the browser permits. Therefore, the first Pandas setup still requires internet access; later offline use is intended but must be tested in the target browser. This avoids bundling the 284 MB full distribution.

The Pandas sample dataset is loaded from `data/pandas_sales.json`. The solution control opens a separate reference panel, with optional copy/load-to-editor actions.

## Pyodide package-loader correction
Pyodide 0.26.2 uses `indexURL` to locate its runtime assets AND package wheels. The unsupported `packageBaseUrl` option has been removed. Pandas is loaded with `await py.loadPackage(['pandas'])`, then verified with `import pandas as pd` before the editor runs code. This uses the official Pyodide CDN for first-load runtime and Pandas assets; the local core bundle is retained as a backup asset set but is not used as the package index.
