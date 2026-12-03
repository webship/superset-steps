'use strict';

// A dashboard: opened by its title, its charts drawn, a chart's value and rows (a canvas chart's through its menu's
// "View as table"), and its filters set and cleared. Every step waits for each chart to have drawn ("Waiting on …"
// gone), as a filter applied loads them all again.

const { When, Then } = require('@cucumber/cucumber');
const { failure, excerpt } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

/**
 * Open a dashboard from the dashboards list, by its title (narrowed with the list's search box). Waits until each of
 * its charts has drawn.
 *
 * Example #1: When I open the dashboard "Webship shop" from the dashboards list
 * Example #2: When we open the dashboard "Sales" from the dashboards list
 * Example #3: Given I open the dashboard "Webship shop" from the dashboards list
 * Example #4: And I open the dashboard "Orders" from the dashboards list
 * Example #5: And we open the dashboard "Webship shop" from the dashboards list
 *
 */
When(/^(?:I|we) open the dashboard "([^"]+)" from the dashboards list$/, async function (title) {
  const page = this.page;
  const kind = h.kindOf('dashboard');
  await h.openList(this, kind, title);
  const row = h.rowOf(page, title).first();
  if (!(await row.count())) {
    const names = await h.listedNames(page);
    throw failure(page, `Expected to open the dashboard "${title}", but the dashboards list has no row for it.`, {
      found: names.length ? names.map((n) => `"${n}"`).join(', ') : 'no row',
      hint: 'Name the dashboard by its title, as a whole.',
    });
  }
  await row.getByRole('link', { name: title, exact: true }).first().click();
  await page.waitForURL(/\/superset\/dashboard\//, { timeout: h.WAIT.page }).catch(() => {});
  await page.locator('.dashboard-component-chart-holder').first().waitFor({ timeout: h.WAIT.page }).catch(() => {});
  await h.chartsDrawn(this);
});

/**
 * The open dashboard shows a chart, by its title, drawn.
 *
 * Example #1: Then the dashboard should show the chart "All orders"
 * Example #2: And the dashboard should show the chart "Orders by region"
 * Example #3: Then the dashboard should show the chart "Orders by product"
 * Example #4: But the dashboard should show the chart "All orders"
 * Example #5: * the dashboard should show the chart "Revenue"
 *
 */
Then(/^the dashboard should show the chart "([^"]+)"$/, async function (name) {
  await h.drawnHolder(this, name);
});

/**
 * A chart of the open dashboard shows a text among what it draws (a Big Number's number, a cell of a Table chart, a
 * legend's label): as a whole word, letter case and white space aside. Its header (title, filter badge) does not
 * count. A canvas chart draws its values out of the page: read them with "should show the rows:".
 *
 * Example #1: Then the chart "All orders" should show "25"
 * Example #2: And the chart "Orders by product" should show "Notebook"
 * Example #3: Then the chart "All orders" should show "12"
 * Example #4: But the chart "Revenue" should show "1.2k"
 * Example #5: * the chart "Orders by product" should show "Backpack"
 *
 */
Then(/^the chart "([^"]+)" should show "([^"]*)"$/, async function (name, text) {
  const page = this.page;
  const holder = await h.drawnHolder(this, name);
  const body = h.normal(await h.chartBody(holder).innerText().catch(() => ''));
  const wanted = h.normal(text);
  if (new RegExp(`(^|\\s)${h.escapeRegex(wanted)}(\\s|$)`).test(body)) return;
  const canvas = await holder.locator('canvas').count();
  throw failure(page, `Expected the chart "${name}" to show "${text}", but it does not.`, {
    found: body ? `"${excerpt(body, 200)}"` : 'no text',
    hint: canvas ? 'It draws on a canvas, out of the page: read its values with Then the chart "…" should show the rows:' : 'Name the text as the chart draws it, as a whole word (its number as formatted).',
  });
});

/**
 * A chart of the open dashboard shows the rows of the table, and no other: a Table chart's own rows, any other chart's
 * through its menu ("More Options", "View as table", the dialog "Chart Data: …"), which is then closed. The table's
 * first row names the columns. Letter case and white space do not count.
 *
 * Example #1: Then the chart "Orders by product" should show the rows:
 * Example #2: And the chart "Orders by region" should show the rows:
 * Example #3: Then the chart "Orders by region" should show the rows:
 * Example #4: But the chart "Orders by product" should show the rows:
 * Example #5: * the chart "Revenue by month" should show the rows:
 *
 */
Then(/^the chart "([^"]+)" should show the rows:$/, async function (name, table) {
  const page = this.page;
  const holder = await h.drawnHolder(this, name);
  let grid = await h.gridOf(h.chartBody(holder));
  let where = 'its own rows';
  if (grid.kind === 'none') {
    where = 'its data, as a table';
    await holder.hover();
    await holder.getByRole('button', { name: 'More Options', exact: true }).click();
    const item = page.getByRole('menuitem', { name: 'View as table', exact: true });
    if (!(await item.waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
      throw failure(page, `The chart "${name}"'s menu has no "View as table".`, { hint: 'The account may not be allowed to see the chart\'s data.' });
    }
    await item.click();
    const dialog = page.getByRole('dialog').filter({ hasText: `Chart Data: ${name}` }).last();
    await dialog.waitFor({ timeout: h.WAIT.data });
    const deadline = Date.now() + h.WAIT.data;
    grid = await h.gridOf(dialog);
    while (!grid.rows.length && Date.now() < deadline) { await h.pause(150); grid = await h.gridOf(dialog); }
    await dialog.getByRole('button', { name: 'Close', exact: true }).first().click().catch(() => page.keyboard.press('Escape'));
    await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.dialog }).catch(() => {});
  }
  const problem = h.compareRows(grid, table);
  if (problem) throw failure(page, `Expected the chart "${name}" to show the table's rows (${where}), but ${problem.what}.`, { found: h.rowsLine(grid.header, grid.rows), hint: problem.hint });
});

/**
 * Set a filter of the dashboard's filter bar, by its name ("Region"), to a value, and apply the filters. Waits until
 * every chart has drawn again.
 *
 * Example #1: When I filter the dashboard's "Region" by "north"
 * Example #2: When we filter the dashboard's "Product" by "Pencil"
 * Example #3: And I filter the dashboard's "Region" by "east"
 * Example #4: Given I filter the dashboard's "Country" by "Jordan"
 * Example #5: And we filter the dashboard's "Region" by "south"
 *
 */
When(/^(?:I|we) filter the dashboard's "([^"]+)" by "([^"]+)"$/, async function (name, value) {
  const page = this.page;
  await h.chartsDrawn(this);
  const filter = h.filterOf(page, name);
  if (!(await filter.count())) {
    throw failure(page, `The dashboard's filter bar has no filter "${name}".`, { hint: 'Name the filter as its label says it; the filter bar must be open (it is, at first).' });
  }
  await h.choose(page, filter.getByRole('combobox').first(), value, `the filter "${name}"`);
  await page.keyboard.press('Escape');
  await h.applyFilters(this);
});

/**
 * Clear every filter of the dashboard ("Clear all"), and apply that. Waits until every chart has drawn again.
 *
 * Example #1: When I clear the dashboard's filters
 * Example #2: When we clear the dashboard's filters
 * Example #3: And I clear the dashboard's filters
 * Example #4: Then I clear the dashboard's filters
 * Example #5: And we clear the dashboard's filters
 *
 */
When(/^(?:I|we) clear the dashboard's filters$/, async function () {
  const page = this.page;
  await h.chartsDrawn(this);
  const clear = page.getByRole('button', { name: 'Clear all', exact: true });
  if (!(await clear.isVisible().catch(() => false))) {
    throw failure(page, 'The dashboard has no "Clear all" in its filter bar.', { hint: 'Open a dashboard with filters first: When I open the dashboard "…" from the dashboards list' });
  }
  if (await clear.isEnabled().catch(() => false)) {
    await clear.click();
    await h.applyFilters(this);
  }
  await h.chartsDrawn(this);
});
