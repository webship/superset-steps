'use strict';

// The platform's REST API: an account signed in (a JWT), so that webship-js's API steps carry it too, and an object
// listed by its name.

const { Given, Then } = require('@cucumber/cucumber');
const { friendly, failure, excerpt } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

/**
 * Sign an account of the users registry in through the REST API (POST /api/v1/security/login, with the provider of
 * worldParameters.superset), and sign every request webship-js's API steps send after it with its access token. The
 * token is also the placeholder `{{access_token}}`.
 *
 * Example #1: Given I am signed in to the data exploration platform's API as "admin"
 * Example #2: Given we are signed in to the data exploration platform's API as "analyst"
 * Example #3: And I am signed in to the data exploration platform's API as "admin"
 * Example #4: Given I am signed in to the data exploration platform's API as "viewer"
 * Example #5: And we are signed in to the data exploration platform's API as "admin"
 *
 */
Given(/^(?:I am|we are) signed in to the data exploration platform's API as "([^"]+)"$/, async function (handle) {
  if (typeof h.api.setHeader !== 'function') {
    throw friendly({ message: 'This webship-js cannot sign the requests of its API steps: it has no api.setHeader.', hint: 'Update webship-js to 2.0.20 or later (npm install webship-js@^2.0.20).' });
  }
  const token = await h.apiSignIn(this, handle);
  this.supersetToken = token;
  h.api.setHeader('Authorization', `Bearer ${token}`);
  if (typeof h.api.setPlaceholder === 'function') h.api.setPlaceholder('{{access_token}}', token);
});

/**
 * The REST API lists (or does not list) an object by its name, as a whole: a database by its name, a dataset by its
 * table's name, a chart or a dashboard by its title. Needs the API signed in.
 *
 * Example #1: Then the data exploration platform's API should list the dashboard "Webship shop"
 * Example #2: And the data exploration platform's API should list the chart "All orders"
 * Example #3: Then the data exploration platform's API should list the database "Webship shop"
 * Example #4: And the data exploration platform's API should not list the dataset "products"
 * Example #5: But the data exploration platform's API should not list the chart "Products by category"
 *
 */
Then(/^the data exploration platform's API should (not )?list the (database|dataset|chart|dashboard) "([^"]+)"$/, async function (not, word, name) {
  const page = this.page;
  if (!this.supersetToken) {
    throw failure(page, 'The data exploration platform\'s API is not signed in.', { hint: 'Sign in first: Given I am signed in to the data exploration platform\'s API as "admin"' });
  }
  const kind = h.kindOf(word);
  const q = encodeURIComponent(`(filters:!((col:${kind.column},opr:eq,value:${h.risonString(name)})))`);
  const answer = await h.request(this, 'GET', `/api/v1/${kind.api}/?q=${q}`, { token: this.supersetToken });
  if (answer.status !== 200 || !answer.data || typeof answer.data !== 'object') {
    throw failure(page, `The data exploration platform's API did not list the ${kind.many}: it answered ${answer.status} ${excerpt(h.refusal(answer.data), 160)}.`, {
      hint: answer.status === 401 ? 'Its token may have run out (15 minutes at first): sign in again.' : `The account may not be allowed to read the ${kind.many}.`,
    });
  }
  const count = Number(answer.data.count || 0);
  if ((count > 0) === !not) return;
  throw failure(page, `Expected the data exploration platform's API ${not ? 'not ' : ''}to list the ${kind.one} "${name}", but ${count ? `it lists ${count}` : 'it lists none'}.`, {
    hint: not ? `Delete it first: When I delete the ${kind.one} "${name}" from the ${kind.many} list` : `A ${kind.one} is listed by its ${kind.column.replace(/_/g, ' ')}, as a whole.`,
  });
});
