'use strict';

// The platform's lists of databases, datasets, charts and dashboards: what they show, and deleting from them. A list
// is narrowed to the name with its own search box first, as it is paged.

const { When, Then } = require('@cucumber/cucumber');
const { friendly, failure } = require('webship-js/tests/step-definitions/webship');
const h = require('./superset-support');

/**
 * A list shows (or does not show) a row for a name, as a whole (the name of a database, of a dataset's table, the
 * title of a chart or of a dashboard). The list is opened and narrowed to the name with its search box.
 *
 * Example #1: Then the databases list should show "Webship shop"
 * Example #2: Then the datasets list should show "orders"
 * Example #3: And the charts list should not show "Products by category"
 * Example #4: And the dashboards list should show "Webship shop"
 * Example #5: But the datasets list should not show "products"
 *
 */
Then(/^the (databases|datasets|charts|dashboards) list should (not )?show "([^"]+)"$/, async function (word, not, name) {
  const page = this.page;
  const kind = h.kindOf(word);
  const shows = await h.listShows(this, kind, name);
  if (shows === !not) return;
  if (not) {
    throw failure(page, `Expected the ${kind.many} list not to show "${name}", but it does.`, {
      hint: `Delete it first: When I delete the ${kind.one} "${name}" from the ${kind.many} list`,
    });
  }
  const names = await h.listedNames(page);
  throw failure(page, `Expected the ${kind.many} list to show "${name}", but it has no row for it.`, {
    found: names.length ? names.map((n) => `"${n}"`).join(', ') : 'no row',
    hint: 'The name must be the one the list shows, as a whole (a dataset by its table\'s name).',
  });
});

/**
 * Delete an object from its list: its row's delete button, the dialog's 'Type "DELETE" to confirm', its Delete. Waits
 * until the platform has answered and the row is gone. A chart goes before its dataset, a dataset before its
 * database.
 *
 * Example #1: When I delete the chart "Products by category" from the charts list
 * Example #2: When I delete the dataset "products" from the datasets list
 * Example #3: And I delete the database "Shop reader" from the databases list
 * Example #4: And we delete the dashboard "Old shop" from the dashboards list
 * Example #5: Then we delete the chart "Products by category" from the charts list
 *
 */
When(/^(?:I|we) delete the (database|dataset|chart|dashboard) "([^"]+)" from the (databases|datasets|charts|dashboards) list$/, async function (word, name, list) {
  if (`${word}s` !== list) throw friendly({ message: `A ${word} is deleted from the ${word}s list, not the ${list} list.`, hint: `When I delete the ${word} "${name}" from the ${word}s list` });
  await h.deleteFromList(this, h.kindOf(word), name);
});
