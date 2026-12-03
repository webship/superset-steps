'use strict';

// A chart in Explore: started from a dataset with its type, its controls set, its data asked for, its results read
// (a chart drawn by ECharts is a canvas: its values are in the Results tab), and saved under a name.

const { When, Then } = require('@cucumber/cucumber');
const { failure, gotoUrl, excerpt } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

/** The labels of Explore's controls, for a message. */
async function controlLabels(page) {
  return page.locator('.Control').evaluateAll((cs) => cs.map((c) => ((c.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean)[0] || '')).filter(Boolean)).catch(() => []);
}

/** The open popover of a control. */
function popoverOf(page) {
  return page.locator('.ant-popover:visible').last();
}

/**
 * Start a chart of a dataset: the platform's chart page (/chart/add), the dataset chosen by its name (each option
 * says its database and schema), the type's tile by its name ("Bar Chart", "Table", "Big Number", "Pie Chart"…), then
 * "Create new chart". Waits for Explore.
 *
 * Example #1: When I start a "Bar Chart" chart of the dataset "products"
 * Example #2: When we start a "Table" chart of the dataset "orders"
 * Example #3: And I start a "Big Number" chart of the dataset "orders"
 * Example #4: Given I start a "Pie Chart" chart of the dataset "products"
 * Example #5: And we start an "Area Chart" chart of the dataset "orders"
 *
 */
When(/^(?:I|we) start an? "([^"]+)" chart of the dataset "([^"]+)"$/, async function (type, dataset) {
  const page = this.page;
  await gotoUrl(page, h.absolute(this, '/chart/add'));
  const datasets = page.getByRole('combobox', { name: /dataset/i }).first();
  if (!(await datasets.waitFor({ timeout: h.WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, 'The chart page has no dataset to choose.', { hint: 'The account may not be allowed to make charts.' });
  }
  await h.choose(page, datasets, dataset, 'the datasets', 'lead');
  const tile = page.getByText(type, { exact: true }).first();
  if (!(await tile.waitFor({ timeout: h.WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, `The chart page has no chart type "${type}".`, { hint: 'Name the type as its tile says it: "Bar Chart", "Table", "Big Number", "Pie Chart", "Line Chart"…' });
  }
  await tile.click();
  await page.getByRole('button', { name: /^create new chart$/i }).click();
  await page.waitForURL(/\/explore\//, { timeout: h.WAIT.page }).catch(() => {});
  if (!(await page.getByRole('button', { name: /^(create|update) chart$/i }).waitFor({ timeout: h.WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, `Explore did not open for a "${type}" chart of "${dataset}".`, { hint: 'Check the chart page: its dataset and its type.' });
  }
});

/**
 * Set a control of the chart in Explore, found by its label ("X-axis", "Metrics", "Dimensions", "Series", "Columns"…):
 * its drop area, then, in the popover it opens, a column by its name, or for a metric a saved one by its name
 * ("COUNT(*)") or an aggregate of a column ("SUM(price_cents)": the popover's Simple tab), then Save. A control that
 * takes several (Metrics, Dimensions) gets one more.
 *
 * Example #1: When I set the chart's "X-axis" to "category"
 * Example #2: When I set the chart's "Metrics" to "COUNT(*)"
 * Example #3: And I set the chart's "Dimensions" to "product"
 * Example #4: And we set the chart's "Metrics" to "SUM(price_cents)"
 * Example #5: Given I set the chart's "X-axis" to "region"
 *
 */
When(/^(?:I|we) set the chart's "([^"]+)" to "([^"]+)"$/, async function (label, value) {
  const page = this.page;
  const control = page.locator('.Control').filter({ has: page.getByText(label, { exact: true }) }).first();
  if (!(await control.count())) {
    const labels = await controlLabels(page);
    throw failure(page, `Explore has no control "${label}".`, { found: labels.map((l) => `"${l}"`).join(', ') || 'no control', hint: 'Name the control by its label, as a whole: the chart type decides which it has.' });
  }
  const drop = control.getByText(/^Drop .* click$/i).first();
  if (!(await drop.isVisible().catch(() => false))) {
    const shown = (await control.innerText().catch(() => '')).split('\n').map((s) => s.trim()).filter(Boolean).slice(1).join(', ');
    throw failure(page, `The control "${label}" takes one value and has one already: ${shown || 'set'}.`, { hint: 'Start the chart again to set it: When I start a "…" chart of the dataset "…"' });
  }
  await drop.click();
  const popover = popoverOf(page);
  if (!(await popover.waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, `The control "${label}" opened no popover.`, { hint: 'A dialog over Explore can hide it: close it first.' });
  }
  // The popover draws its tabs (Saved, Simple, Custom SQL) and the chosen tab's comboboxes a moment after it opens: a
  // column's control opens on Simple ("Column"), a metric's on Saved (its saved metrics).
  const shownPanel = () => popover.locator('[role=tabpanel]:visible').last();
  if (!(await shownPanel().getByRole('combobox').first().waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, `The popover of "${label}" shows nothing to choose.`, { hint: 'A control of another kind (a number, a checkbox) is not set by this step.' });
  }
  // Its tabs, once drawn (they come a moment after the comboboxes).
  await popover.getByRole('tab').first().waitFor({ timeout: h.WAIT.dialog }).catch(() => {});
  const tabs = (await popover.getByRole('tab').allInnerTexts().catch(() => [])).map((t) => t.trim());
  const aggregate = String(value).match(/^\s*(SUM|AVG|MIN|MAX|COUNT|COUNT_DISTINCT)\(\s*([^()*]+?)\s*\)\s*$/i);
  if (aggregate) {
    // An aggregate of a column: the metric's Simple tab, its column then its aggregate.
    const simple = popover.getByRole('tab', { name: 'Simple', exact: true });
    if (!(await simple.waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
      throw failure(page, `The control "${label}" takes no aggregate.`, { hint: 'An aggregate ("SUM(price_cents)") is for a metric\'s control.' });
    }
    await simple.click();
    await h.pause(200);
    const boxes = await shownPanel().getByRole('combobox').all();
    if (boxes.length < 2) throw failure(page, `The Simple tab of "${label}" has no column and aggregate to choose.`, { hint: 'An aggregate ("SUM(price_cents)") is for a metric\'s control.' });
    await h.choose(page, boxes[0], aggregate[2], `the columns of "${label}"`);
    await h.choose(page, boxes[1], aggregate[1].toUpperCase(), `the aggregates of "${label}"`);
  } else {
    // A column (the Simple tab's "Column") or a saved metric (the Saved tab's list): first in the tab the popover
    // opened on (a column's control opens on Simple, a metric's on Saved, or on the tab used last), then in the other.
    const shown = (await popover.getByRole('tab', { selected: true }).first().innerText().catch(() => '')).trim();
    const order = [...new Set([shown, 'Saved', 'Simple'])].filter((t) => t && tabs.includes(t));
    const offered = [];
    let chosen = false;
    for (const tab of order.length ? order : ['']) {
      if (tab && tab !== shown) {
        await popover.getByRole('tab', { name: tab, exact: true }).click();
        await shownPanel().getByRole('combobox').first().waitFor({ timeout: h.WAIT.dialog }).catch(() => {});
      }
      try {
        await h.choose(page, shownPanel().getByRole('combobox').first(), value, `the ${tab || 'list'} of "${label}"`, 'whole', 5000);
        chosen = true;
        break;
      } catch (e) {
        offered.push(`${tab || 'its list'}: ${String(e.message).split('\n').find((l) => /Found:/.test(l)) || 'no option'}`.replace(/\s*Found:\s*/, ' '));
      }
    }
    if (!chosen) {
      throw failure(page, `Expected to choose "${value}" in the control "${label}", but none of its tabs has it.`, {
        found: offered.join('; '), hint: 'Name a column as the dataset has it, a saved metric as the dataset saves it ("COUNT(*)"), or an aggregate of a column ("SUM(price_cents)").',
      });
    }
  }
  const save = popover.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  await popover.waitFor({ state: 'hidden', timeout: h.WAIT.dialog }).catch(() => {});
  const now = h.normal(await control.innerText().catch(() => ''));
  if (!now.includes(h.normal(value))) {
    throw failure(page, `The control "${label}" did not take "${value}".`, { found: excerpt(now, 160), hint: 'Name the column or the metric as the popover lists it.' });
  }
});

/**
 * Ask for the chart's data: "Create chart" (a new chart) or "Update chart". Waits for the platform's answer and for
 * the chart to draw; a refusal says the platform's message.
 *
 * Example #1: When I update the chart
 * Example #2: When we update the chart
 * Example #3: And I update the chart
 * Example #4: Then I update the chart
 * Example #5: And we update the chart
 *
 */
When(/^(?:I|we) update the chart$/, async function () {
  const page = this.page;
  const button = page.getByRole('button', { name: /^(create|update) chart$/i }).first();
  if (!(await button.isEnabled().catch(() => false))) {
    const errors = await page.locator('.Control .text-danger, .Control [role=alert], .ant-form-item-explain-error').allInnerTexts().catch(() => []);
    throw failure(page, 'The chart cannot be asked for its data yet: its button is disabled.', { found: errors.map((e) => `"${excerpt(e, 80)}"`).join(', ') || undefined, hint: 'A control it needs is empty: set it first (When I set the chart\'s "Metrics" to "COUNT(*)").' });
  }
  const asked = h.answerTo(page, /^\/api\/v1\/chart\/data$/, 'POST', h.WAIT.data);
  await button.click();
  const answer = await asked;
  if (!answer || answer.status !== 200) {
    throw failure(page, `The platform did not answer the chart's data: ${answer ? `${answer.status} ${excerpt(h.refusal(answer.data), 200)}` : `no answer within ${h.WAIT.data / 1000} s`}.`, { hint: 'Check its controls, and that the platform reaches the dataset\'s database.' });
  }
  await page.locator('.chart-container .loading, [data-test="loading-indicator"]').first().waitFor({ state: 'hidden', timeout: h.WAIT.data }).catch(() => {});
});

/**
 * The chart's results in Explore (its Results tab: the rows of its last data, what a canvas chart draws) show the
 * rows of the table, and no other: the table's first row names the columns. Letter case and white space do not count.
 *
 * Example #1: Then the chart's results should show:
 * Example #2: And the chart's results should show:
 * Example #3: Then the chart's results should show:
 * Example #4: But the chart's results should show:
 * Example #5: * the chart's results should show:
 *
 */
Then(/^the chart's results should show:$/, async function (table) {
  const page = this.page;
  await page.getByRole('tab', { name: 'Results', exact: true }).click();
  const panel = page.locator('[role="tabpanel"]:visible').filter({ hasText: /\d[\d,]* rows?/ }).last();
  if (!(await panel.waitFor({ timeout: h.WAIT.data }).then(() => true).catch(() => false))) {
    throw failure(page, 'The chart\'s Results tab shows no rows.', { hint: 'Ask for the chart\'s data first: When I update the chart' });
  }
  let grid = await h.gridOf(panel);
  const deadline = Date.now() + h.WAIT.page;
  while (!grid.rows.length && Date.now() < deadline) { await h.pause(150); grid = await h.gridOf(panel); }
  const problem = h.compareRows(grid, table);
  if (problem) throw failure(page, `Expected the chart's results to show the table's rows, but ${problem.what}.`, { found: h.rowsLine(grid.header, grid.rows), hint: problem.hint });
});

/**
 * Save the chart under a name: Explore's "Save", the dialog's "Save as...", the name, Save. Waits for the platform to
 * have saved it.
 *
 * Example #1: When I save the chart as "Products by category"
 * Example #2: When we save the chart as "Orders by region"
 * Example #3: And I save the chart as "All products"
 * Example #4: Then I save the chart as "Products by category"
 * Example #5: And we save the chart as "Revenue by product"
 *
 */
When(/^(?:I|we) save the chart as "([^"]+)"$/, async function (name) {
  const page = this.page;
  // Explore's "Save", by its text: on 6.1 its name carries its icon's label.
  await page.locator('button:visible').filter({ hasText: /^\s*Save\s*$/ }).first().click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Save chart' }).last();
  if (!(await dialog.waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, 'Explore\'s "Save" opened no "Save chart" dialog.', { hint: 'Make the chart first: When I start a "…" chart of the dataset "…"' });
  }
  const saveAs = dialog.getByRole('radio', { name: /save as/i });
  if (await saveAs.count()) await saveAs.check().catch(() => {});
  await dialog.locator('input[name="new_slice_name"]').fill(name);
  const saved = h.answerTo(page, /^\/api\/v1\/chart\/(\d+)?$/, null, h.WAIT.data);
  await dialog.locator('button').filter({ hasText: /^\s*Save\s*$/ }).first().click();
  const answer = await saved;
  if (!answer || answer.status >= 300) {
    throw failure(page, `The platform did not save the chart "${name}": ${answer ? `it answered ${answer.status} ${excerpt(h.refusal(answer.data), 200)}` : `no answer within ${h.WAIT.data / 1000} s`}.`, { hint: 'The account may not be allowed to save charts.' });
  }
  await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.dialog }).catch(() => {});
});
