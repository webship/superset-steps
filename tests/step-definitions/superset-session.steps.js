'use strict';

// Signing in and out through the platform's own pages, its sign-in form, and the version it says it is.

const { Given, When, Then } = require('@cucumber/cucumber');
const { failure } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

/**
 * Sign an account of the users registry (`worldParameters.users`) in through the platform's sign-in form ("Username:",
 * "Password:", "Sign in"), after signing out whoever was signed in. Waits until the platform has left the form; a
 * refusal says the form's message, never the password.
 *
 * Example #1: Given I am signed in to the data exploration platform as "admin"
 * Example #2: Given we are signed in to the data exploration platform as "analyst"
 * Example #3: And I am signed in to the data exploration platform as "admin"
 * Example #4: Given I am signed in to the data exploration platform as "viewer"
 * Example #5: And we are signed in to the data exploration platform as "admin"
 *
 */
Given(/^(?:I am|we are) signed in to the data exploration platform as "([^"]+)"$/, async function (handle) {
  await h.signIn(this, handle);
});

/**
 * Sign out through the platform's own menu: "Settings", then "Logout"; waits for its sign-in form.
 *
 * Example #1: When I sign out of the data exploration platform
 * Example #2: When we sign out of the data exploration platform
 * Example #3: And I sign out of the data exploration platform
 * Example #4: Then I sign out of the data exploration platform
 * Example #5: And we sign out of the data exploration platform
 *
 */
When(/^(?:I|we) sign out of the data exploration platform$/, async function () {
  const page = this.page;
  const menu = await h.settingsMenu(page);
  const logout = menu.getByRole('menuitem', { name: 'Logout', exact: true }).or(menu.getByRole('link', { name: 'Logout', exact: true })).first();
  await logout.click();
  const form = h.signInForm(page);
  if (!(await form.button.waitFor({ timeout: h.WAIT.page }).then(() => true).catch(() => false))) {
    throw failure(page, `"Logout" did not lead to the sign-in form within ${h.WAIT.page / 1000} s.`, {
      hint: 'A platform that signs accounts in elsewhere (OAuth, LDAP behind a proxy) leads to its own page.',
    });
  }
});

/**
 * The page is the platform's sign-in form: its user name and password fields and its "Sign in" button.
 *
 * Example #1: Then I should see the data exploration platform's sign-in form
 * Example #2: Then we should see the data exploration platform's sign-in form
 * Example #3: And I should see the data exploration platform's sign-in form
 * Example #4: And we should see the data exploration platform's sign-in form
 * Example #5: But I should see the data exploration platform's sign-in form
 *
 */
Then(/^(?:I|we) should see the data exploration platform's sign-in form$/, async function () {
  const page = this.page;
  const form = h.signInForm(page);
  const missing = [];
  for (const [what, locator] of [['"Username:" field', form.username], ['"Password:" field', form.password], ['"Sign in" button', form.button]]) {
    if (!(await locator.first().waitFor({ timeout: missing.length ? 1000 : h.WAIT.page }).then(() => true).catch(() => false))) missing.push(what);
  }
  if (missing.length) {
    throw failure(page, `Expected the data exploration platform's sign-in form, but the page has no ${missing.join(', no ')}.`, {
      hint: 'An account still signed in sees the platform\'s pages: When I sign out of the data exploration platform',
    });
  }
});

/**
 * The platform's version, as its "Settings" menu says it ("Version: 6.1.0"): the same, or one that starts with it
 * ("6" for 6.1.0, "6.1" for 6.1.x). Needs an account signed in.
 *
 * Example #1: Then the data exploration platform's version should be "6.1.0"
 * Example #2: Then the data exploration platform's version should be "5.0.0"
 * Example #3: And the data exploration platform's version should be "6"
 * Example #4: And the data exploration platform's version should be "6.1"
 * Example #5: But the data exploration platform's version should be "5.0"
 *
 */
Then(/^the data exploration platform's version should be "([^"]+)"$/, async function (wanted) {
  const page = this.page;
  const menu = await h.settingsMenu(page);
  const text = await menu.innerText().catch(() => '');
  await page.mouse.move(0, 0).catch(() => {});
  const found = (String(text).match(/Version:\s*(\S+)/) || [])[1];
  if (!found) {
    throw failure(page, 'The "Settings" menu says no version.', { hint: 'Its "About" part shows "Version: …" to an account allowed to see it.' });
  }
  const parts = wanted.split('.');
  if (found !== wanted && found.split('.').slice(0, parts.length).join('.') !== wanted) {
    throw failure(page, `Expected the data exploration platform's version to be ${wanted}, but it says ${found}.`, {
      hint: 'Name the whole version (6.1.0) or its start (6, 6.1).',
    });
  }
});
