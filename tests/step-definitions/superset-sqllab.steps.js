'use strict';

// SQL Lab: a query run on a database, its rows and how many. Its editor (Ace) takes its text in a hidden textarea; its
// Run button is named after its icon on 6.x ("caret-right Run"), so it is found by its text.

const { When, Then } = require('@cucumber/cucumber');
const { failure, gotoUrl, excerpt } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

/**
 * Run a query in SQL Lab on a database: SQL Lab opened (a tab opened when it has none), the database chosen when
 * another is, the editor's text replaced by the query, then Run. Waits for the platform's answer and for its rows; a
 * refusal says the platform's message (a syntax error, a table it does not know).
 *
 * Example #1: When I run the query "SELECT region, count(*) AS orders FROM orders GROUP BY region" on the database "Webship shop"
 * Example #2: When we run the query "SELECT name FROM products ORDER BY name" on the database "Webship shop"
 * Example #3: And I run the query "SELECT count(*) FROM orders WHERE region = 'north'" on the database "Webship shop"
 * Example #4: Given I run the query "SELECT * FROM customers" on the database "Analytics"
 * Example #5: And we run the query "SELECT product, sum(quantity) FROM orders GROUP BY product" on the database "Webship shop"
 *
 */
When(/^(?:I|we) run the query "(.+)" on the database "([^"]+)"$/, async function (sql, database) {
  const page = this.page;
  await gotoUrl(page, h.absolute(this, '/sqllab/'));
  const editor = page.locator('.ace_editor').first();
  const empty = page.getByText('Add a new tab', { exact: true });
  const shown = await h.firstVisible([editor, empty], h.WAIT.page);
  if (!shown) throw failure(page, 'SQL Lab did not open: no editor, and no way to open one.', { hint: 'The account may not be allowed to use SQL Lab.' });
  if (!(await editor.isVisible().catch(() => false))) {
    await empty.first().click();
    await editor.waitFor({ timeout: h.WAIT.page });
  }
  // The tab's database: shown in its left bar (a combobox on 5.0, a button on 6.1); another is chosen in the combobox.
  const shownDatabase = page.getByText(database, { exact: true }).first();
  if (!(await shownDatabase.waitFor({ timeout: 5000 }).then(() => true).catch(() => false))) {
    const databases = page.getByRole('combobox', { name: /^Select database/ }).first();
    if (!(await databases.isVisible().catch(() => false))) {
      throw failure(page, `SQL Lab's tab is not on the database "${database}", and has no list to choose it in.`, { hint: 'Choose it in SQL Lab first, or open a new tab on it.' });
    }
    await h.choose(page, databases, database, 'the databases of SQL Lab', 'end');
  }
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type(sql);
  await page.keyboard.press('Escape');
  const typed = await editor.evaluate((el) => (el.env && el.env.editor ? el.env.editor.getValue() : null)).catch(() => null);
  if (typed !== null && typed !== sql) {
    throw failure(page, 'SQL Lab\'s editor did not take the query as typed.', { found: `"${excerpt(typed, 200)}"`, hint: 'Its autocompletion can take a key: close its list (Escape) before Enter or Tab.' });
  }
  const ran = h.answerTo(page, /^\/api\/v1\/sqllab\/execute\/?$/, 'POST', h.WAIT.data);
  await page.locator('button').filter({ hasText: /^\s*Run\s*$/ }).first().click();
  const answer = await ran;
  if (!answer || answer.status !== 200) {
    throw failure(page, `The platform did not run the query: ${answer ? `it answered ${answer.status} ${excerpt(h.refusal(answer.data), 240)}` : `no answer within ${h.WAIT.data / 1000} s`}.`, { hint: 'Check the query against the database\'s own SQL, and its tables.' });
  }
  if (!(await h.queryResults(page).waitFor({ timeout: h.WAIT.data }).then(() => true).catch(() => false))) {
    throw failure(page, 'The platform ran the query, but SQL Lab shows no rows for it.', { hint: 'A query that makes no rows (an INSERT) shows none: SQL Lab is for queries that read.' });
  }
});

/**
 * The results of SQL Lab's last query show the rows of the table, and no other: the table's first row names the
 * columns (as the query names them). Letter case and white space do not count.
 *
 * Example #1: Then the query's results should show:
 * Example #2: And the query's results should show:
 * Example #3: Then the query's results should show:
 * Example #4: But the query's results should show:
 * Example #5: * the query's results should show:
 *
 */
Then(/^the query's results should show:$/, async function (table) {
  const page = this.page;
  const results = h.queryResults(page);
  if (!(await results.isVisible().catch(() => false))) throw failure(page, 'SQL Lab shows no results.', { hint: 'Run a query first: When I run the query "…" on the database "…"' });
  let grid = await h.gridOf(results);
  const deadline = Date.now() + h.WAIT.page;
  while (!grid.rows.length && Date.now() < deadline) { await h.pause(150); grid = await h.gridOf(results); }
  const problem = h.compareRows(grid, table);
  if (problem) throw failure(page, `Expected the query's results to show the table's rows, but ${problem.what}.`, { found: h.rowsLine(grid.header, grid.rows), hint: problem.hint });
});

/**
 * SQL Lab's last query returned a number of rows, as its results say it ("3 rows").
 *
 * Example #1: Then the query should return 3 rows
 * Example #2: And the query should return 1 row
 * Example #3: Then the query should return 25 rows
 * Example #4: But the query should return 0 rows
 * Example #5: * the query should return 12 rows
 *
 */
Then(/^the query should return (\d+) rows?$/, async function (wanted) {
  const page = this.page;
  const count = await h.rowCount(h.queryResults(page));
  if (count === null) throw failure(page, 'SQL Lab shows no results, so no count of rows.', { hint: 'Run a query first: When I run the query "…" on the database "…"' });
  if (count !== Number(wanted)) throw failure(page, `Expected the query to return ${wanted} row(s), but it returned ${count}.`, { hint: 'SQL Lab counts the rows of the query\'s answer (up to its limit, 1000 at first).' });
});
