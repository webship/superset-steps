'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions. It holds what the steps share, and what a project can require
// for steps of its own: the settings (worldParameters.superset), the accounts of worldParameters.users, signing in
// and out through the platform's own pages, its lists, the waits for a dashboard's charts, the rows of its result
// grids, and its REST API.
//
// Superset draws everything in the browser: a list fills after the page has loaded, a dashboard's charts each load
// after it ("Waiting on …"), a chart drawn by ECharts is a canvas, so its values are read from the chart's results
// (Explore's Results tab, a dashboard chart's "View as table"), and its result grids are AG Grid on 6.x and a table
// or a list of rows on 5.0. 6.x keeps the data-test hooks of Superset's own tests; 5.0's build takes them out. The
// steps go by roles, names and the texts a person sees, with a class both lines share as the last resort.
//
// Everything builds on webship-js's own helpers (`gotoUrl`, `sendRequest`, `friendly`, `failure`, `excerpt`) and on
// the state of its API steps (`api.steps.js`: the headers), so the steps fail the way the core webship-js steps do,
// and the built-in API steps carry the token this pack signs in with.

const webship = require('webship-js/tests/step-definitions/webship');
const api = require('webship-js/tests/step-definitions/api.steps');

const { friendly, failure, sendRequest, gotoUrl, excerpt } = webship;

// The budgets of the waits (milliseconds): each is a ceiling, not a pause.
// They stay within webship-js's step timeout (45 s at first; WEBSHIP_STEP_TIMEOUT), so a wait that runs out fails the
// step with what the page shows, not with the step's timeout.
const WAIT = {
  page: 20000,    // a page of the platform to draw: a list and its rows, Explore, SQL Lab, the sign-in form
  data: 30000,    // the platform's data to answer and be drawn: every chart of a dashboard, a chart's data, a query
  dialog: 10000,  // a dialog, a menu or a popover to open or close
  quiet: 1000,    // the database form's own check: settled once it has answered and stayed quiet this long
};

// ---------------------------------------------------------------------------
// Settings, addresses and accounts
// ---------------------------------------------------------------------------

/**
 * The settings of the pack, `worldParameters.superset` in cucumber.js, with their defaults:
 * - `provider`: how the REST API signs an account in (POST /api/v1/security/login), 'db' (the platform's own accounts)
 *   or 'ldap'.
 */
function settings(world) {
  const own = (world.parameters && world.parameters.superset) || {};
  return { provider: own.provider || 'db' };
}

/** The platform's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const url = (world.parameters && world.parameters.launchUrl) || world.launchUrl || '';
  if (!url) {
    throw friendly({
      message: 'No launch URL is set, so the data exploration platform has no address.',
      hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment, to its address (http://127.0.0.1:8088).',
    });
  }
  return String(url).replace(/\/+$/, '');
}

/** A path of the platform as a whole address; a whole address as written. */
function absolute(world, where) {
  const text = String(where || '');
  if (/^https?:\/\//i.test(text)) return text;
  return `${base(world)}/${text.replace(/^\/+/, '')}`;
}

/**
 * An account of the users registry in cucumber.js (`worldParameters.users`), by the name a scenario gives it.
 *
 * @returns {{handle: string, username: string, password: string}}
 */
function user(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  const variable = `SUPERSET_${String(handle).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_PASSWORD`;
  if (!entry) {
    throw friendly({
      message: `The account "${handle}" is not in worldParameters.users. Known accounts: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it in cucumber.js: users: { ${handle}: { username: '…', password: process.env.${variable} } }.`,
    });
  }
  if (!entry.username || !entry.password) {
    throw friendly({
      message: `The account "${handle}" has no ${entry.username ? 'password' : 'user name'} in worldParameters.users.`,
      hint: `Set worldParameters.users.${handle}.username and .password in cucumber.js, the password from the environment (${variable}).`,
    });
  }
  return { handle, username: String(entry.username), password: String(entry.password) };
}

/** The value of an environment variable a step names (a password), never shown in a message. */
function secret(variable) {
  const value = process.env[variable];
  if (!value) {
    throw friendly({
      message: `The environment variable ${variable} is not set, so the step has no password to give.`,
      hint: `Set ${variable} in the environment of the run (the test site's build script reads the same one).`,
    });
  }
  return value;
}

/** Letter case and white space do not count. */
function normal(text) {
  return String(text === undefined || text === null ? '' : text).replace(/\s+/g, ' ').trim().toLowerCase();
}

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A text as a whole, letter case aside: "Finish" and "FINISH". */
function wholeText(text) {
  return new RegExp(`^\\s*${escapeRegex(text)}\\s*$`, 'i');
}

function pause(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

/** The first of several locators to be visible within a time, or null. */
async function firstVisible(locators, timeout) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const locator of locators) {
      if (await locator.first().isVisible().catch(() => false)) return locator.first();
    }
    await pause(100);
  }
  return null;
}

/** The next answer of the platform to a request whose address matches, as { status, data }, or null. */
function answerTo(page, pattern, method, timeout) {
  return page.waitForResponse((r) => pattern.test(new URL(r.url()).pathname) && (!method || r.request().method() === method), { timeout: timeout || WAIT.data })
    .then(async (r) => {
      let data = null;
      try { data = await r.json(); } catch (e) { data = null; }
      return { status: r.status(), data };
    })
    .catch(() => null);
}

/** What the platform said in a refusal of its REST API: its message, or its first error's. */
function refusal(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.message === 'string') return data.message;
  if (data.message && typeof data.message === 'object') return JSON.stringify(data.message);
  if (Array.isArray(data.errors) && data.errors.length) return data.errors.map((e) => e.message || JSON.stringify(e)).join('; ');
  return JSON.stringify(data);
}

// ---------------------------------------------------------------------------
// Signing in and out
// ---------------------------------------------------------------------------

/** The sign-in form's fields and button. */
function signInForm(page) {
  return {
    username: page.getByLabel(/^\s*username:?\s*$/i),
    password: page.getByLabel(/^\s*password:?\s*$/i),
    button: page.getByRole('button', { name: /^\s*sign in\s*$/i }),
  };
}

/**
 * Sign an account of the users registry in through the platform's sign-in form, after signing out whoever is signed
 * in. Waits until the platform has left the form; a refusal says the form's own message, never the password.
 */
async function signIn(world, handle) {
  const who = user(world, handle);
  const page = world.page;
  await gotoUrl(page, absolute(world, '/logout/'));
  if (!/\/login\/?$/.test(new URL(page.url()).pathname)) await gotoUrl(page, absolute(world, '/login/'));
  const form = signInForm(page);
  if (!(await form.username.waitFor({ timeout: WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, 'The data exploration platform shows no sign-in form at /login/.', {
      hint: 'Check that the launch URL of cucumber.js (LAUNCH_URL) is the platform\'s address, and that it signs accounts in with its own form (AUTH_DB).',
    });
  }
  await form.username.fill(who.username);
  await form.password.fill(who.password);
  await form.button.click();
  const deadline = Date.now() + WAIT.page;
  while (Date.now() < deadline) {
    if (!/\/login\/?$/.test(new URL(page.url()).pathname)) return;
    const said = await page.getByRole('alert').or(page.locator('.alert, .ant-alert, .toast')).first().innerText({ timeout: 200 }).catch(() => '');
    if (said && /invalid|incorrect|wrong|denied|locked/i.test(said)) {
      throw failure(page, `The data exploration platform refused to sign "${handle}" (${who.username}) in: "${excerpt(said, 160)}".`, {
        hint: `Check worldParameters.users.${handle} in cucumber.js: its password from the environment.`,
      });
    }
    await pause(100);
  }
  throw failure(page, `The data exploration platform did not sign "${handle}" (${who.username}) in within ${WAIT.page / 1000} s: it stayed on its sign-in form.`, {
    hint: `Check worldParameters.users.${handle} in cucumber.js: its user name and its password from the environment.`,
  });
}

/** The top menu "Settings", hovered open: its menu (Security, Data, Manage, User, About). */
async function settingsMenu(page) {
  const trigger = page.getByText('Settings', { exact: true }).first();
  if (!(await trigger.waitFor({ timeout: WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, 'The page has no "Settings" menu: no account is signed in.', {
      hint: 'Sign in first: Given I am signed in to the data exploration platform as "admin"',
    });
  }
  await trigger.hover();
  const menu = page.getByRole('menu').filter({ hasText: 'Logout' }).last();
  if (!(await menu.waitFor({ state: 'visible', timeout: WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, 'The "Settings" menu did not open when hovered.', { hint: 'A dialog or a popover over the page can hide it: close it first.' });
  }
  return menu;
}

// ---------------------------------------------------------------------------
// The lists of databases, datasets, charts and dashboards
// ---------------------------------------------------------------------------

const KINDS = {
  database: { many: 'databases', path: '/databaseview/list/', api: 'database', column: 'database_name' },
  dataset: { many: 'datasets', path: '/tablemodelview/list/', api: 'dataset', column: 'table_name' },
  chart: { many: 'charts', path: '/chart/list/', api: 'chart', column: 'slice_name' },
  dashboard: { many: 'dashboards', path: '/dashboard/list/', api: 'dashboard', column: 'dashboard_title' },
};

/** A kind of object by its name, one or many ("chart", "charts"). */
function kindOf(word) {
  const one = String(word).toLowerCase().replace(/s$/, '');
  const kind = KINDS[one];
  if (!kind) throw friendly({ message: `There is no "${word}" list.`, hint: 'The lists are databases, datasets, charts and dashboards.' });
  return { one, ...kind };
}

/** The row of a list whose cell reads the name, as a whole. */
function rowOf(page, name) {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
}

/** The names a list's rows show, for a message: the text of each row's first cell with text. */
async function listedNames(page) {
  return page.getByRole('row').evaluateAll((rows) => rows.map((row) => {
    const cells = [...row.querySelectorAll('td')].map((cell) => (cell.innerText || '').trim()).filter(Boolean);
    return cells[0] || '';
  }).filter(Boolean)).catch(() => []);
}

/**
 * Open a list, and narrow it to the name with its own search box when it has one (the lists are paged), then wait
 * until its rows have settled: the same twice in a row, and narrowed (each row's name holds the search, or the list
 * says it has none).
 */
async function openList(world, kind, name) {
  const page = world.page;
  const loaded = answerTo(page, new RegExp(`^/api/v1/${kind.api}/$`), 'GET', WAIT.page);
  await gotoUrl(page, absolute(world, kind.path));
  if (!(await loaded)) {
    throw failure(page, `The ${kind.many} list did not load its rows within ${WAIT.page / 1000} s.`, {
      hint: `Check that the account signed in may see the ${kind.many}, and that the platform answers /api/v1/${kind.api}/.`,
    });
  }
  const search = page.getByPlaceholder('Type a value').first();
  const narrowed = Boolean(name) && await search.isVisible().catch(() => false);
  if (narrowed) {
    const asked = answerTo(page, new RegExp(`^/api/v1/${kind.api}/$`), 'GET', WAIT.page);
    await search.fill(name);
    await search.press('Enter');
    await asked;
  }
  // Its empty state: "No data", "No charts yet", or, narrowed, "No results match your filter criteria" (5.0).
  const none = page.getByText(/^(No (data|.+ yet)|No results match your filter criteria)$/i).first();
  const deadline = Date.now() + WAIT.page;
  let before = null;
  while (Date.now() < deadline) {
    const names = await listedNames(page);
    const empty = await none.isVisible().catch(() => false);
    const settled = empty ? !names.length : names.length > 0 && (!narrowed || names.every((n) => normal(n).includes(normal(name))));
    const now = `${empty}|${names.join('\n')}`;
    if (settled && now === before) return;
    before = now;
    await pause(200);
  }
}

/** Whether a list shows a name, the list opened (and narrowed to it) first. */
async function listShows(world, kind, name) {
  await openList(world, kind, name);
  return (await rowOf(world.page, name).count()) > 0;
}

/**
 * Delete an object from its list: its row's delete button (its icon's label: "trash" on 5.0, "delete" on 6.x), the
 * dialog that asks for DELETE to be typed, its Delete; then wait until the platform has answered and the row is gone.
 */
async function deleteFromList(world, kind, name) {
  const page = world.page;
  await openList(world, kind, name);
  const row = rowOf(page, name).first();
  if (!(await row.count())) {
    const names = await listedNames(page);
    throw failure(page, `Expected to delete the ${kind.one} "${name}", but the ${kind.many} list has no row for it.`, {
      found: names.length ? names.map((n) => `"${n}"`).join(', ') : 'no row',
      hint: 'The name must be the one the list shows, as a whole.',
    });
  }
  await row.hover();
  await row.getByRole('button', { name: /^(trash|delete)$/i }).first().click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Type "DELETE" to confirm' }).last();
  if (!(await dialog.waitFor({ timeout: WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, `The ${kind.one} "${name}" has a delete button, but no dialog asked to confirm it.`, { hint: 'The account may not be allowed to delete it.' });
  }
  await dialog.getByRole('textbox').first().fill('DELETE');
  const gone = answerTo(page, new RegExp(`^/api/v1/${kind.api}/(\\d+)?$`), 'DELETE', WAIT.data);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  const answer = await gone;
  if (!answer || answer.status !== 200) {
    throw failure(page, `The platform did not delete the ${kind.one} "${name}": ${answer ? `it answered ${answer.status} ${excerpt(refusal(answer.data), 200)}` : `no answer within ${WAIT.data / 1000} s`}.`, {
      hint: kind.one === 'database' ? 'A database with datasets is not deleted: delete its datasets first (and their charts before them).'
        : kind.one === 'dataset' ? 'Delete the charts made of the dataset first.' : 'The account may not be allowed to delete it.',
    });
  }
  await dialog.waitFor({ state: 'hidden', timeout: WAIT.dialog }).catch(() => {});
  await row.waitFor({ state: 'detached', timeout: WAIT.page }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Comboboxes, popovers and grids
// ---------------------------------------------------------------------------

/** The options of the open dropdown of a combobox. */
function openOptions(page) {
  return page.locator('.ant-select-dropdown:visible .ant-select-item-option');
}

// How an option's text holds the value: as a whole ("public"), at its start (a dataset: "orders Webship shop -
// public"), or at its end (a database, after its engine: "postgresql Webship shop").
const MATCH = {
  whole: (value) => wholeText(value),
  lead: (value) => new RegExp(`^\\s*${escapeRegex(value)}(\\s|$)`),
  end: (value) => new RegExp(`(^|\\s)${escapeRegex(value)}\\s*$`),
};

/**
 * Choose an option of a combobox: opened, the text typed to narrow it, the option whose text holds the value (MATCH:
 * as a whole by default), read as shown (an option's parts, such as a database's engine and name, are apart). Fails
 * with the options it had.
 */
async function choose(page, combobox, value, what, how, timeout) {
  await combobox.click();
  // Typed in to narrow the list. A list that narrows by another text than the one it shows (5.0's saved metrics: by
  // their name, "count", for "COUNT(*)") shows nothing for it: the typing is then taken back, and the option looked
  // for among them all.
  let typed = await combobox.fill(value).then(() => Date.now()).catch(() => null);
  const pattern = (MATCH[how] || MATCH.whole)(value);
  // The list narrows and reloads as it is typed in: an option is taken once the list reads the same twice in a row,
  // and clicked only while it still reads as wanted.
  const read = async () => (await openOptions(page).allInnerTexts().catch(() => [])).map((o) => o.replace(/\s+/g, ' ').trim());
  const deadline = Date.now() + (timeout || WAIT.page);
  let options = [];
  let before = null;
  while (Date.now() < deadline) {
    options = await read();
    if (!options.length && typed && Date.now() - typed > 1500) {
      await combobox.fill('').catch(() => {});
      typed = null;
    }
    const at = options.findIndex((o) => pattern.test(o));
    if (at >= 0 && before === options.join('\n')) {
      const option = openOptions(page).nth(at);
      const still = await option.innerText({ timeout: 1000 }).then((t) => pattern.test(t.replace(/\s+/g, ' ').trim())).catch(() => false);
      if (still && await option.click({ timeout: 3000 }).then(() => true).catch(() => false)) return;
    }
    before = options.join('\n');
    await pause(150);
  }
  await page.keyboard.press('Escape').catch(() => {});
  throw failure(page, `Expected to choose "${value}" in ${what}, but it has no such option.`, {
    found: options.length ? options.map((o) => `"${excerpt(o, 60)}"`).join(', ') : 'no option',
    hint: 'Name the option as the list shows it.',
  });
}

/**
 * The rows of a result grid inside a part of the page, as { kind, header, rows }: AG Grid (6.x: Explore's results,
 * SQL Lab's), a list of rows (5.0's SQL Lab), or a table (a Table chart, 5.0's results, "View as table").
 */
async function gridOf(container) {
  return container.evaluate((root) => {
    const text = (e) => String((e && (e.innerText || e.textContent)) || '').replace(/\s+/g, ' ').trim();
    const byIndex = (attribute) => (a, b) => Number(a.getAttribute(attribute)) - Number(b.getAttribute(attribute));
    const ag = root.querySelector('.ag-root');
    if (ag) {
      // The columns of the grid's centre, the rows' own: a pinned column (6.1's row numbers) has its header and cells
      // apart.
      const centre = ag.querySelectorAll('.ag-header-viewport .ag-header-cell');
      const header = [...(centre.length ? centre : ag.querySelectorAll('.ag-header-row .ag-header-cell'))].sort(byIndex('aria-colindex')).map((h) => text(h.querySelector('.ag-header-cell-text') || h));
      const rows = [...ag.querySelectorAll('.ag-center-cols-container .ag-row')].sort(byIndex('row-index'))
        .map((r) => [...r.querySelectorAll('.ag-cell')].sort(byIndex('aria-colindex')).map(text));
      return { kind: 'AG Grid', header, rows };
    }
    const virtual = root.querySelector('.ReactVirtualized__Table');
    if (virtual) {
      const header = [...virtual.querySelectorAll('.ReactVirtualized__Table__headerColumn')].map(text);
      const rows = [...virtual.querySelectorAll('.ReactVirtualized__Table__row')].map((r) => [...r.querySelectorAll('.ReactVirtualized__Table__rowColumn')].map(text));
      return { kind: 'list of rows', header, rows };
    }
    const tables = [...root.querySelectorAll('table')];
    if (tables.length) {
      const head = tables.map((t) => [...t.querySelectorAll('thead th')]).find((hs) => hs.length) || [];
      const body = tables.map((t) => [...t.querySelectorAll('tbody tr')]).find((rs) => rs.length) || [];
      return { kind: 'table', header: head.map(text), rows: body.map((r) => [...r.querySelectorAll('td')].map(text)).filter((r) => r.some(Boolean)) };
    }
    return { kind: 'none', header: [], rows: [] };
  });
}

/** "region=east, count=5; …", rows for a message. */
function rowsLine(header, rows, limit) {
  const shown = rows.slice(0, limit || 10).map((row) => row.map((cell, i) => (header[i] ? `${header[i]}=${cell}` : cell)).join(', '));
  return `${shown.join('; ')}${rows.length > shown.length ? `; … (${rows.length} rows)` : ''}` || 'no row';
}

/**
 * Compare the rows a grid shows with a Gherkin table (its first row the columns' names, in any order of the grid's
 * columns): the grid shows each row of the table and no other. Letter case and white space do not count. Returns the
 * problem, or null.
 */
function compareRows(grid, table) {
  const [names, ...wanted] = table.raw();
  const columns = names.map((name) => grid.header.findIndex((h) => normal(h) === normal(name)));
  const missingColumns = names.filter((name, i) => columns[i] < 0);
  if (missingColumns.length) return { what: `it has no column ${missingColumns.map((n) => `"${n}"`).join(', ')}`, hint: `Its columns are ${grid.header.map((h) => `"${h}"`).join(', ') || 'none'}.` };
  const shown = grid.rows.map((row) => columns.map((i) => normal(row[i])));
  const left = shown.slice();
  const missing = [];
  for (const row of wanted) {
    const at = left.findIndex((r) => r.every((cell, i) => cell === normal(row[i])));
    if (at < 0) missing.push(row);
    else left.splice(at, 1);
  }
  if (missing.length) return { what: `it does not show ${missing.map((r) => r.join(', ')).join('; ')}`, hint: 'The rows are compared cell by cell, letter case aside: name each value as the grid shows it.' };
  if (left.length) return { what: `it shows ${left.length} more row(s) than the table: ${left.map((r) => r.join(', ')).join('; ')}`, hint: 'The table lists every row the grid shows.' };
  return null;
}

// ---------------------------------------------------------------------------
// Dashboards
// ---------------------------------------------------------------------------

/** The holder of a dashboard's chart, by the chart's name (its data-test-chart-name, kept on both lines). */
function holderOf(page, name) {
  return page.locator('.dashboard-component-chart-holder').filter({ has: page.locator(`[data-test-chart-name=${JSON.stringify(String(name))}]`) });
}

/** The charts a dashboard shows, by name. */
async function chartNames(page) {
  return page.locator('.dashboard-component-chart-holder [data-test-chart-name]').evaluateAll((es) => es.map((e) => e.getAttribute('data-test-chart-name'))).catch(() => []);
}

/**
 * Wait until every chart of the dashboard has drawn: none says "Waiting on …" or "Loading", none shows its loading
 * image, for a moment in a row (a filter applied loads them all again).
 */
async function chartsDrawn(world) {
  const page = world.page;
  const deadline = Date.now() + WAIT.data;
  let steady = 0;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const shown = (e) => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
      const holders = [...document.querySelectorAll('.dashboard-component-chart-holder')];
      const busy = holders.filter((h) => /\b(Waiting on|Loading)\b/.test(h.innerText || '')
        || [...h.querySelectorAll('img.loading, .loading, [role="status"][aria-label="Loading"]')].some(shown));
      return { count: holders.length, busy: busy.length };
    }).catch(() => ({ count: 0, busy: 0 }));
    steady = state.count && !state.busy ? steady + 1 : 0;
    if (steady >= 3) return;
    await pause(150);
  }
  throw failure(page, `The dashboard's charts did not all draw within ${WAIT.data / 1000} s.`, {
    found: (await chartNames(page)).map((n) => `"${n}"`).join(', ') || 'no chart',
    hint: 'A chart that waits on its database keeps "Waiting on …": check that the platform reaches the database.',
  });
}

/** The holder of a chart, drawn; fails with the dashboard's charts when it has none of that name. */
async function drawnHolder(world, name) {
  const page = world.page;
  await chartsDrawn(world);
  const holder = holderOf(page, name).first();
  if (!(await holder.count())) {
    const names = await chartNames(page);
    throw failure(page, `Expected the dashboard to show the chart "${name}", but it has no chart of that name.`, {
      found: names.length ? names.map((n) => `"${n}"`).join(', ') : 'no chart',
      hint: 'Name the chart by its title, as a whole. Open the dashboard first: When I open the dashboard "…" from the dashboards list',
    });
  }
  return holder;
}

/** The body of a chart (what it draws, without its header). */
function chartBody(holder) {
  return holder.locator('.slice_container').first();
}

/** The form item of a dashboard's filter, by the filter's name (its label). */
function filterOf(page, name) {
  return page.locator('.ant-form-item').filter({ has: page.getByText(name, { exact: true }) }).first();
}

/**
 * Apply the filters set in the filter bar ("Apply filters", enabled a moment after a change), and wait for every chart
 * to be asked for its data again and drawn. A line that applies a change itself leaves the button disabled.
 */
async function applyFilters(world) {
  const page = world.page;
  const apply = page.getByRole('button', { name: 'Apply filters', exact: true });
  const deadline = Date.now() + 3000;
  let enabled = false;
  while (Date.now() < deadline && !(enabled = await apply.isEnabled().catch(() => false))) await pause(100);
  if (enabled) {
    const asked = answerTo(page, /^\/api\/v1\/chart\/data$/, 'POST', WAIT.data);
    await apply.click();
    await asked;
  }
  await chartsDrawn(world);
}

// ---------------------------------------------------------------------------
// SQL Lab
// ---------------------------------------------------------------------------

/** The results of SQL Lab's last query: the part of the page that says how many rows it returned. */
function queryResults(page) {
  return page.locator('[role="tabpanel"]:visible').filter({ hasText: /\d[\d,]* rows?/ }).last();
}

/** "3 rows": the number of rows the results of a query or a chart say they have, or null. */
async function rowCount(container) {
  const text = await container.innerText().catch(() => '');
  const found = String(text).match(/\b(\d[\d,]*) rows?\b/);
  return found ? Number(found[1].replace(/,/g, '')) : null;
}

// ---------------------------------------------------------------------------
// The REST API
// ---------------------------------------------------------------------------

/** A Rison string ('…', with ' and ! escaped), for the q= of the REST API. */
function risonString(value) {
  return `'${String(value).replace(/!/g, '!!').replace(/'/g, "!'")}'`;
}

/** A request to the REST API, through webship-js's transport, outside the browser session. */
async function request(world, method, where, options) {
  const { token, json } = options || {};
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let data;
  if (json !== undefined) {
    data = JSON.stringify(json);
    headers['Content-Type'] = 'application/json';
  }
  const url = absolute(world, where);
  try {
    return await sendRequest(world, { method, url, headers, data, session: false });
  } catch (e) {
    throw friendly({
      message: `The data exploration platform did not answer ${method} ${url.replace(/\?.*$/, '')}.`,
      cause: e,
      hint: 'Check that the platform is up at the launch URL of cucumber.js (LAUNCH_URL).',
    });
  }
}

/** Sign an account in through the REST API, and return its access token (a JWT). */
async function apiSignIn(world, handle) {
  const who = user(world, handle);
  const provider = settings(world).provider;
  const answer = await request(world, 'POST', '/api/v1/security/login', { json: { username: who.username, password: who.password, provider, refresh: false } });
  const token = answer.data && typeof answer.data === 'object' ? answer.data.access_token : undefined;
  if (answer.status !== 200 || typeof token !== 'string' || !token) {
    throw friendly({
      message: `The data exploration platform's API refused to sign "${handle}" (${who.username}) in: it answered ${answer.status} ${excerpt(refusal(answer.data), 160)}.`,
      hint: answer.status === 401
        ? `Check worldParameters.users.${handle} in cucumber.js (its password from the environment), and worldParameters.superset.provider (now "${provider}").`
        : 'POST /api/v1/security/login answers a token when FAB_ADD_SECURITY_API is on, as by default.',
    });
  }
  return token;
}

module.exports = {
  WAIT,
  settings,
  base,
  absolute,
  user,
  secret,
  normal,
  escapeRegex,
  wholeText,
  pause,
  firstVisible,
  answerTo,
  refusal,
  signInForm,
  signIn,
  settingsMenu,
  KINDS,
  kindOf,
  rowOf,
  listedNames,
  openList,
  listShows,
  deleteFromList,
  openOptions,
  MATCH,
  choose,
  gridOf,
  rowsLine,
  compareRows,
  holderOf,
  chartNames,
  chartsDrawn,
  drawnHolder,
  chartBody,
  filterOf,
  applyFilters,
  queryResults,
  rowCount,
  risonString,
  request,
  apiSignIn,
  api,
};
