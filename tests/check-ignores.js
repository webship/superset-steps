#!/usr/bin/env node
'use strict';

// Checks the console errors the suite lets through (IGNORED in cucumber.js), without a browser: on each line, each
// pattern lets through the lines a stock Superset's pages log themselves, as they log them, and no other: the pixel of
// another version or another host, another status of the database form's check or another address, a line of the
// other line, an error of the page's own. The patterns are read the way webship-js reads them: an entry's text, or its
// text and the address it came from ("<text> @ <address>").
//
// Usage: node tests/check-ignores.js   (npm run test:ignores)

const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'http://127.0.0.1:8600';
const PIXEL = (version, host) => `Loading the image 'https://${host || 'apachesuperset.gateway.scarf.sh'}/pixel/0d3461e1-abb1-4691-a0aa-5ed50de66af0/${version}//null' violates the following Content Security Policy directive: "img-src 'self' blob: data: ows.terrestris.de". The action has been blocked.`;
const CHECK = (status, text, where) => ({ message: `Failed to load resource: the server responded with a status of ${status} (${text})`, url: `${SITE}${where || '/api/v1/database/validate_parameters/'}` });
const WORKER = [
  { message: 'A bad HTTP response code (404) was received when fetching the script.', url: `${SITE}/login/` },
  { message: `Service Worker registration failed: TypeError: Failed to register a ServiceWorker for scope ('${SITE}/static/') with script ('${SITE}/static/service-worker.js'): A bad HTTP response code (404) was received when fetching the script.`, url: `${SITE}/login/` },
];
const GRID = [
  { message: 'AG Grid: error #200 Visit https://www.ag-grid.com/react-data-grid/errors/200?_version_=35.0.1&gridId=1&gridScoped=false&rowModelType=clientSide&isUmd=false&moduleName=SharedRowSelection&reasonOrId=rowSelection \nAlternatively register the ValidationModule to see the full message in the console. ', url: `${SITE}/static/assets/8706.entry.js` },
  { message: 'AG Grid: error #200 Visit https://www.ag-grid.com/react-data-grid/errors/200?_version_=35.0.1&gridId=2&gridScoped=false&rowModelType=clientSide&isUmd=false&moduleName=EventApi&reasonOrId=api.addEventListener \nAlternatively register the ValidationModule to see the full message in the console. ', url: `${SITE}/static/assets/8706.entry.js` },
  { message: 'AG Grid: error #16 Visit https://www.ag-grid.com/react-data-grid/errors/16?_version_=35.0.1&expression=node.rowIndex%2B1&params=%7B%7D&e=EvalError%3A+Evaluating+a+string+as+JavaScript+violates+the+following+Content+Security+Policy+directive+because+%27unsafe-eval%27+is+not+an+allowed+source+of+script%3A+script-src+%27self%27+%27strict-dynamic%27+%27nonce-PBu3nPPUG_AZ9d-NAOVlAbWt747p-BZv%27%22.%0A \nAlternatively register the ValidationModule to see the full message in the console. ', url: `${SITE}/static/assets/8706.entry.js` },
];
const FONT = { message: 'Loading the font \'data:font/woff2;charset=utf-8;base64,d09GMgABAAAAABmsAAsAAAAANbQAABlcAAEAAA...ZJErEp5eZYy1Gh0nDaDdpqWqWFqh08M4UG+hLrkNNpacbD3/15a6d1vhy7BwA=\' violates the following Content Security Policy directive: "default-src \'self\'". Note that \'font-src\' was not explicitly set, so \'default-src\' is used as a fallback. The action has been blocked.', url: `${SITE}/sqllab/` };

const LINES = {
  '6.1.0': {
    through: [{ message: PIXEL('6.1.0'), url: `${SITE}/login/` }, CHECK(422, 'UNPROCESSABLE ENTITY'), CHECK(400, 'BAD REQUEST'), ...WORKER, ...GRID],
    caught: [{ message: PIXEL('5.0.0'), url: `${SITE}/login/` }, FONT],
  },
  '5.0.0': {
    through: [{ message: PIXEL('5.0.0'), url: `${SITE}/login/` }, CHECK(422, 'UNPROCESSABLE ENTITY'), CHECK(400, 'BAD REQUEST'), FONT],
    caught: [{ message: PIXEL('6.1.0'), url: `${SITE}/login/` }, ...WORKER, ...GRID],
  },
};
// Caught on both lines.
const ALWAYS = [
  { message: PIXEL('6.1.0', 'pixel.example.org').replace('6.1.0', '5.0.0'), url: `${SITE}/login/` },
  { message: PIXEL('6.1.0', 'pixel.example.org'), url: `${SITE}/login/` },
  CHECK(500, 'INTERNAL SERVER ERROR'),
  CHECK(404, 'NOT FOUND', '/api/v1/dashboard/no-such-dashboard'),
  CHECK(422, 'UNPROCESSABLE ENTITY', '/api/v1/chart/data'),
  { message: 'Uncaught TypeError: Cannot read properties of undefined (reading \'map\')', url: `${SITE}/superset/dashboard/webship-shop/` },
  // Another error of AG Grid's, another module, another version: caught.
  { message: 'AG Grid: error #200 Visit https://www.ag-grid.com/react-data-grid/errors/200?_version_=35.0.1&gridId=1&gridScoped=false&rowModelType=clientSide&isUmd=false&moduleName=ColumnMenu&reasonOrId=columnMenu \nAlternatively register the ValidationModule to see the full message in the console. ', url: `${SITE}/static/assets/8706.entry.js` },
  { message: 'AG Grid: error #200 Visit https://www.ag-grid.com/react-data-grid/errors/200?_version_=36.0.0&gridId=1&gridScoped=false&rowModelType=clientSide&isUmd=false&moduleName=EventApi&reasonOrId=api.addEventListener \nAlternatively register the ValidationModule to see the full message in the console. ', url: `${SITE}/static/assets/8706.entry.js` },
  { message: 'AG Grid: error #239 Theming API and CSS File Themes are both used in the same page.', url: `${SITE}/sqllab/` },
  { message: 'Loading the image \'https://cdn.example.org/a.png\' violates the following Content Security Policy directive: "img-src \'self\'". The action has been blocked.', url: `${SITE}/login/` },
];

function matches(re, entry) {
  return re.test(entry.message) || (!!entry.url && re.test(`${entry.message} @ ${entry.url}`));
}

const problems = [];
let checked = 0;
for (const [line, { through, caught }] of Object.entries(LINES)) {
  process.env.LINE = line;
  delete require.cache[require.resolve(path.join(ROOT, 'cucumber.js'))];
  const config = require(path.join(ROOT, 'cucumber.js')).default;
  const re = new RegExp(config.worldParameters.javascript.ignore);
  for (const entry of through) {
    checked += 1;
    if (!matches(re, entry)) problems.push(`${line}: not let through, though a stock page logs it: ${entry.message.slice(0, 120)}`);
  }
  for (const entry of [...caught, ...ALWAYS]) {
    checked += 1;
    if (matches(re, entry)) problems.push(`${line}: let through, though it must fail the scenario: ${entry.message.slice(0, 120)}${entry.url ? ` @ ${entry.url}` : ''}`);
  }
}
if (problems.length) {
  console.error(`${problems.length} problem(s) in the console errors the suite lets through:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`The console errors the suite lets through: ${checked} lines checked on both lines, each let through or caught as it must be.`);
