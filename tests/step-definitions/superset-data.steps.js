'use strict';

// A database connected through the platform's own form, and a dataset made of one of its tables.

const { When } = require('@cucumber/cucumber');
const { friendly, failure, gotoUrl, excerpt } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

const FIELDS = { host: 'host', port: 'port', database: 'database', username: 'username' };

/**
 * Connect a PostgreSQL database through the platform's form ("+ Database", "PostgreSQL"), under a display name: the
 * table gives its host, port, database and username, and the name of the environment variable that holds its
 * password ("password from"), never the password itself. The form checks itself as it is filled, and a Connect
 * pressed before that check has settled does nothing: the step waits for it, then for the connection to be made, and
 * finishes the dialog. A refusal says the form's own message.
 *
 * Example #1: When I connect the PostgreSQL database "Shop reader" with:
 * Example #2: When we connect the PostgreSQL database "Webship shop" with:
 * Example #3: And I connect the PostgreSQL database "Analytics" with:
 * Example #4: Given I connect the PostgreSQL database "Reporting" with:
 * Example #5: And we connect the PostgreSQL database "Shop reader" with:
 *
 */
When(/^(?:I|we) connect the PostgreSQL database "([^"]+)" with:$/, async function (name, table) {
  const page = this.page;
  const given = {};
  for (const row of table.raw()) given[h.normal(row[0])] = row[1];
  const unknown = Object.keys(given).filter((key) => !FIELDS[key] && key !== 'password from');
  const missing = [...Object.keys(FIELDS), 'password from'].filter((key) => !given[key]);
  if (unknown.length || missing.length) {
    throw friendly({
      message: `The table of the database "${name}" ${unknown.length ? `has rows the step does not know: ${unknown.join(', ')}` : `has no ${missing.join(', ')}`}.`,
      hint: 'Its rows: | host | … |, | port | 5432 |, | database | … |, | username | … |, | password from | THE_VARIABLE | (the environment variable holding the password).',
    });
  }
  const password = h.secret(given['password from']);
  await h.openList(this, h.kindOf('database'));
  await page.getByRole('button', { name: /^(\+|plus)?\s*database$/i }).first().click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Connect a database' }).last();
  if (!(await dialog.waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, 'The databases list has a "+ Database" button, but no "Connect a database" dialog opened.', { hint: 'The account may not be allowed to add databases.' });
  }
  await dialog.getByText('PostgreSQL', { exact: true }).first().click();
  const host = dialog.locator('input[name="host"]');
  if (!(await host.waitFor({ timeout: h.WAIT.dialog }).then(() => true).catch(() => false))) {
    throw failure(page, 'The "Connect a database" dialog has no form for PostgreSQL.', { hint: 'The platform offers PostgreSQL when its driver (psycopg2) is installed.' });
  }
  // The form's own check: a request at each change and as a field loses the focus (Connect's click too); settled once
  // its last answer is in and quiet for a moment. A Connect pressed while a check is out does nothing, so a Connect
  // that sends nothing is pressed again once the check has settled. The password field is emptied before the step
  // fails, so that no failure's capture of the page holds it.
  // Its checks may answer out of order, so the one that counts is the answer to the check sent last.
  const checks = [];
  const isCheck = (r) => /\/api\/v1\/database\/validate_parameters\/?$/.test(new URL(r.url()).pathname);
  const sent = (r) => { if (isCheck(r)) checks.push({ request: r, at: Date.now(), status: null }); };
  const listen = (r) => { if (!isCheck(r)) return; const c = checks.find((x) => x.request === r.request()); if (c) { c.status = r.status(); c.at = Date.now(); } };
  const settle = async () => {
    let nudged = false;
    const deadline = Date.now() + h.WAIT.page;
    while (Date.now() < deadline) {
      const last = checks[checks.length - 1];
      const pending = checks.some((c) => c.status === null);
      const quiet = last && !pending && Date.now() - Math.max(...checks.map((c) => c.at)) > h.WAIT.quiet;
      if (quiet && last.status === 200) return true;
      if (quiet && last.status >= 400 && Date.now() - last.at > 3 * h.WAIT.quiet) {
        if (nudged) return false;
        // One more check, of the form as it is now: the focus leaves its last field.
        nudged = true;
        await page.keyboard.press('Tab').catch(() => {});
      }
      await h.pause(100);
    }
    return false;
  };
  const passwordField = dialog.locator('input[name="password"]');
  page.on('request', sent);
  page.on('response', listen);
  let answer = null;
  try {
    for (const [key, field] of Object.entries(FIELDS)) await dialog.locator(`input[name="${field}"]`).fill(String(given[key]));
    await passwordField.fill(password);
    await dialog.locator('input[name="database_name"]').fill(name);
    const connect = dialog.getByRole('button', { name: 'Connect', exact: true });
    for (let attempt = 1; attempt <= 3 && !answer; attempt += 1) {
      if (!(await settle())) {
        const said = await dialog.locator('.ant-form-item-explain-error, [role=alert], .ant-alert').allInnerTexts().catch(() => []);
        throw failure(page, `The form did not take the database "${name}": its own check ${checks.length ? `answered ${checks[checks.length - 1].status}` : 'never answered'}.`, {
          found: said.length ? said.map((t) => `"${excerpt(t, 120)}"`).join(', ') : 'no message',
          hint: 'Check its host, port, database, username and password: the platform itself connects to it (from its container: the host as it reaches it).',
        });
      }
      const made = h.answerTo(page, /^\/api\/v1\/database\/?$/, 'POST', 4000);
      await connect.click();
      answer = await made;
    }
    if (!answer || answer.status !== 201) {
      throw failure(page, `The platform did not connect the database "${name}": ${answer ? `it answered ${answer.status} ${excerpt(h.refusal(answer.data), 200)}` : 'Connect, pressed three times once the form\'s check had settled, sent nothing'}.`, {
        hint: 'A display name is unique: delete the database of that name first, or give another.',
      });
    }
  } catch (e) {
    await passwordField.fill('', { timeout: 2000 }).catch(() => {});
    throw e;
  } finally {
    page.off('request', sent);
    page.off('response', listen);
  }
  await dialog.getByText(/database connected/i).first().waitFor({ timeout: h.WAIT.dialog }).catch(() => {});
  await dialog.getByRole('button', { name: /^\s*finish\s*$/i }).click();
  await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.dialog }).catch(() => {});
});

/**
 * Make a dataset of a table through the platform's own page (/dataset/add/): its database, its schema, its table, then
 * the page's create button ("Create and explore dataset" on 6.x, "Create dataset and create chart" on 5.0). Waits for
 * the dataset to be made; the platform then opens its chart page.
 *
 * Example #1: When I add the dataset of the table "products" in the schema "public" of the database "Shop reader"
 * Example #2: When we add the dataset of the table "orders" in the schema "public" of the database "Webship shop"
 * Example #3: And I add the dataset of the table "customers" in the schema "sales" of the database "Analytics"
 * Example #4: Given I add the dataset of the table "products" in the schema "public" of the database "Webship shop"
 * Example #5: And we add the dataset of the table "products" in the schema "public" of the database "Shop reader"
 *
 */
When(/^(?:I|we) add the dataset of the table "([^"]+)" in the schema "([^"]+)" of the database "([^"]+)"$/, async function (table, schema, database) {
  const page = this.page;
  await gotoUrl(page, h.absolute(this, '/dataset/add/'));
  const databases = page.getByRole('combobox', { name: /^Select database/ });
  if (!(await databases.waitFor({ timeout: h.WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, 'The page to add a dataset has no database to choose.', { hint: 'The account may not be allowed to add datasets.' });
  }
  await h.choose(page, databases, database, 'the databases', 'end');
  const schemas = page.getByRole('combobox', { name: /^Select schema/ });
  await schemas.waitFor({ timeout: h.WAIT.page });
  await page.waitForFunction((el) => !el.disabled, await schemas.elementHandle(), { timeout: h.WAIT.page }).catch(() => {});
  await h.choose(page, schemas, schema, `the schemas of "${database}"`);
  const tables = page.getByRole('combobox', { name: /^Select table/ });
  await page.waitForFunction((el) => !el.disabled, await tables.elementHandle(), { timeout: h.WAIT.page }).catch(() => {});
  await h.choose(page, tables, table, `the tables of "${database}" ${schema}`);
  const create = page.getByRole('button', { name: /^(create and explore dataset|create dataset and create chart)$/i });
  if (!(await create.waitFor({ timeout: h.WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, 'The page to add a dataset has no button to create it.', { hint: 'A dataset of this table may exist already: the page then says so.' });
  }
  const made = h.answerTo(page, /^\/api\/v1\/dataset\/?$/, 'POST', h.WAIT.data);
  await create.click();
  const answer = await made;
  if (!answer || answer.status !== 201) {
    throw failure(page, `The platform did not make the dataset of "${table}": ${answer ? `it answered ${answer.status} ${excerpt(h.refusal(answer.data), 200)}` : `no answer within ${h.WAIT.data / 1000} s`}.`, {
      hint: 'A table has one dataset in a database: delete the dataset of that table first.',
    });
  }
  await page.waitForURL(/\/chart\/add/, { timeout: h.WAIT.page }).catch(() => {});
});
