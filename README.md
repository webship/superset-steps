# superset-steps

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/superset-steps) · [GitHub](https://github.com/webship/superset-steps) · [Issues](https://github.com/webship/superset-steps/issues) · [Releases](https://github.com/webship/superset-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/superset-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

<p align="center"><img src="https://raw.githubusercontent.com/webship/superset-steps/2.0.x/assets/logo.svg" alt="Apache Superset logo" width="96"></p>

Cucumber step definitions for Apache Superset, for [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD
browser automation harness built on Playwright and Cucumber-js.

Superset connects to databases, makes datasets of their tables, charts them in its Explore view, gathers the charts on
dashboards with filters of their own, and runs queries in SQL Lab. It draws all of it in the browser, after the page
has loaded: a list fills in, every chart of a dashboard loads on its own ("Waiting on …"), a chart drawn by ECharts is
a canvas with its values out of the page, and a filter applied loads every chart again. The steps do what a person
does and read what a person reads, waiting on the platform's own answers, never for a fixed time:

- **signing in and out** through its own pages, its sign-in form, and the version it says it is;
- **its lists** of databases, datasets, charts and dashboards, and deleting from them;
- **a database** connected through its form (the password from the environment), and **a dataset** of a table;
- **a chart in Explore:** its type, its controls (a column, a saved metric, an aggregate of a column), its data, its
  results, saved under a name;
- **a dashboard:** opened by its title, a chart's value, a chart's rows (a canvas chart's through its own "View as
  table"), its filters set and cleared;
- **SQL Lab:** a query run on a database, its rows, how many;
- **its REST API:** signed in with a JWT, which webship-js's own API steps then carry, and an object listed by name.

No step phrase names the platform: a scenario reads `Given I am signed in to the data exploration platform as
"admin"` and `Then the chart "All orders" should show "25"`.

## Requirements

- Node.js 24 or newer.
- webship-js 2.0.20 or newer (its API steps take the token this pack signs them with).
- Apache Superset with its own accounts (`AUTH_DB`, as by default): 6.1 and 5.0 are the two lines this pack is
  proven on. The same steps run on both: they go by roles, names and the texts a person sees, as 5.0's build takes
  out the `data-test` hooks 6.1 keeps.
- For the database step, PostgreSQL and its driver in the platform (the official images carry no database driver:
  see [Findings](#findings)).

## Install

```bash
npm install --save-dev webship-js @webship-js/superset-steps
```

List its step definitions in `cucumber.js`, after webship-js's own, and name the accounts in its world parameters,
their passwords from the environment:

```js
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/superset-steps/tests/step-definitions/**/*.js',
  'tests/step-definitions/**/*.js',
],
worldParameters: {
  launchUrl: 'http://127.0.0.1:8088',
  users: {
    admin: { username: 'admin', password: process.env.SUPERSET_ADMIN_PASSWORD },
  },
  superset: {
    provider: 'db',
  },
},
```

Copy the console errors a stock Superset's pages log themselves (`IGNORED` in this repository's `cucumber.js`, see
[The console](#the-console)) into your own `javascript.ignore`, or a scenario in webship-js's `fail` mode fails on
them.

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-superset`](https://webship.co/docs/webship-workspace/1.0.x/plugins/superset) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-superset#install).

## Quick start

```gherkin
Feature: The shop's dashboard
  Background:
    Given I am signed in to the data exploration platform as "admin"
    And I open the dashboard "Webship shop" from the dashboards list

  Scenario: Filtered by a region
    When I filter the dashboard's "Region" by "north"
    Then the chart "All orders" should show "12"
    And the chart "Orders by region" should show the rows:
      | region | count |
      | north  | 12    |

  Scenario: The same in SQL Lab
    When I run the query "SELECT count(*) AS orders FROM orders WHERE region = 'north'" on the database "Webship shop"
    Then the query's results should show:
      | orders |
      | 12     |
```

## From nothing to a green run

The test site is built at each run, for one line of Superset, from its official image by digest, with the PostgreSQL
driver added (`site/Dockerfile`). One PostgreSQL 17 beside it holds Superset's metadata (a database of its own) and a
small shop's data, made at its first start (`site/initdb`): its orders (25: north 12, south 8, east 5; Notebook 10,
Pencil 9, Backpack 6) and its products. Superset gets its schema, its admin (`site/create_admin.py`, the password from
the environment) and `superset init`, no examples, and its server is the gunicorn command of the image's own start
script, run itself (see [Findings](#findings)). Its content is then made through its REST API (`site/first-run.js`):
the shop's connection "Webship shop", the dataset `orders`, three charts and the dashboard "Webship shop" with a filter
on the region. Its settings are in `site/superset_config.py`.

```bash
git clone https://github.com/webship/superset-steps.git && cd superset-steps
npm ci
npx playwright install chromium

# The site's secret key and its accounts' passwords (any you like; the suite reads the same variables).
export SUPERSET_SECRET_KEY="$(openssl rand -hex 24)" SUPERSET_ADMIN_PASSWORD='choose-one' \
  SUPERSET_META_PASSWORD="$(openssl rand -hex 16)" SHOP_OWNER_PASSWORD="$(openssl rand -hex 16)" \
  SHOP_READER_PASSWORD="$(openssl rand -hex 16)"
bash .github/scripts/build-site.sh 6.1.0     # Superset 6.1.0: http://127.0.0.1:8600

npx cucumber-js                              # the suite
npm run test:must-fail                       # the assertions that must fail, and fail with their message

bash .github/scripts/remove-site.sh 6.1.0    # its containers (--images: its image too)
bash .github/scripts/build-site.sh 5.0.0     # Superset 5.0.0: http://127.0.0.1:8601; then LINE=5.0.0 for each run
```

The suite leaves the site as it found it. Run it twice and the second run passes the same way, as it does in CI.

### On a site of your own

Point the suite at it with `LAUNCH_URL`, name its accounts in `worldParameters.users` (passwords from the
environment), and copy the console errors its pages log into `javascript.ignore`. The suite's features read the test
site's content (the shop): a project's own features read its own.

### What the suite tests

- signing in and out, and the version of each line;
- the lists: the shop's content listed, and nothing a scenario made and removed;
- a database connected through the form, a dataset of its products, both deleted again;
- a bar chart of the products in Explore, with a column, an aggregate and a saved metric, its results, saved and
  deleted again with its dataset;
- the shop's dashboard: a Big Number, a Table chart's rows, a bar chart's rows through "View as table", its filter on
  the region applied and cleared;
- SQL Lab: two queries, their rows and how many;
- the REST API: the shop's content by name, and webship-js's API steps signed with the token.

## Settings

`worldParameters.superset` in `cucumber.js`:

| Setting | Default | What it is |
| --- | --- | --- |
| `provider` | `db` | How the REST API signs an account in (`POST /api/v1/security/login`): `db`, the platform's own accounts, or `ldap`. |

The pages and the API are at the launch URL; a platform under a path of its own (`https://example.org/superset`) has it
in the launch URL.

## How the steps find things and wait

- **By roles, names and the texts a person sees,** with a class both lines share only where there is nothing else
  (`.dashboard-component-chart-holder`, `.Control`, `.ant-form-item`, `.ace_editor`). Texts that differ between the
  lines are matched by what they share or without letter case: "Create and explore dataset" (6.1) and "Create dataset
  and create chart" (5.0), "Select schema" and "Select schema or type to search schemas", a list row's delete button
  named after its icon ("delete" on 6.1, "trash" on 5.0). Explore's "Save" and SQL Lab's "Run" are found by their
  text: on 6.1 their names carry their icons' labels ("caret-right Run").
- **A list** is narrowed to the name with its own search box ("Type a value"), as lists are paged, and read once its
  rows have settled: the same twice in a row, each holding the name searched, or the list saying it has none ("No
  results match your filter criteria" on 5.0). A row is the one whose cell reads the name as a whole.
- **An option of a list to choose from** (a database, a schema, a column, a filter's value) is typed in to narrow the
  list, and taken once the list reads the same twice in a row; a list that narrows by another text than it shows (5.0's
  saved metrics, by their name "count" for "COUNT(*)") is read whole instead.
- **A dashboard's charts** are each waited for until none says "Waiting on …" or "Loading" or shows its loading image,
  for a moment in a row, after the dashboard opens and after a filter is applied or cleared.
- **A chart's value** is read from what its body draws (a Big Number's number, a Table chart's cell, as a whole word);
  its header (the title, the filter badge) does not count. A chart drawn on a canvas has its values out of the page:
  its rows are read through its own menu's "View as table" (a dashboard) or the Results tab (Explore).
- **The rows of a grid** are read the same way from AG Grid (6.1's results), a table (a Table chart, 5.0's results,
  "View as table") or a list of rows: compared cell by cell with the Gherkin table, letter case and white space aside,
  by the columns the table names, in any order; the grid shows each row and no other.
- **The database form checks itself** as it is filled (`/api/v1/database/validate_parameters/`, 422 and 400 while
  fields are missing, and again as a field loses the focus), and a Connect pressed while a check is out does nothing.
  The step waits until the check has answered 200 and stayed quiet for a second, presses Connect, and presses it again
  when it sent nothing; a check that keeps refusing fails the step with the form's own messages. Before the step fails,
  it empties the password field: a failure's capture of the page (webship-js keeps its HTML beside the picture) would
  hold it.
- **SQL Lab's editor** (Ace) takes its text in a hidden textarea: the step clicks it, selects all, types the query and
  closes its autocompletion list, and checks the editor holds the query before Run. Run sends the editor's text
  itself: it does not wait for the tab's state to be saved.
- **Every wait is a ceiling,** not a pause: 20 s for a page, 30 s for the platform's data (a chart, a query), 10 s
  for a dialog or a menu, within webship-js's step timeout (45 s). A wait that runs out fails with what the page shows
  instead.

## The console

The platform's pages log errors of their own on a stock site. The suite lets these through, by their exact text and,
for a resource, its address (`IGNORED` in `cucumber.js`); any other error fails the scenario, and
`npm run test:ignores` checks each pattern against the lines it must let through and those it must not (another
version's pixel, another host, another status, another address, the other line's lines):

- both lines: the telemetry pixel the site's content security policy refuses (see [Telemetry](#telemetry)), one line
  on every page; the database form's own check (422 and 400 at `/api/v1/database/validate_parameters/`);
- 6.1: the service worker it registers on every page, which the image does not ship (`A bad HTTP response code (404)
  was received when fetching the script.`, `Service Worker registration failed: …`);
- 5.0: SQL Lab's font, a `data:` address its own content security policy refuses: it has no `font-src`.

## Telemetry

Superset's pages load a telemetry pixel (Scarf: `apachesuperset.gateway.scarf.sh`, then `static.scarf.sh`), two
requests on every page. `SCARF_ANALYTICS=false` does not turn it off in the official images: the pixel is decided when
the frontend is built, and the images' frontends are built with it on; the backend has no such setting. The test site
blocks it with its content security policy: `site/superset_config.py` copies Superset's own default
`TALISMAN_CONFIG` (and the development one) of the line it runs, and leaves out only the sources naming `scarf.sh`.
Nothing else of the policy changes. The browser then refuses the pixel before sending it: on every page, on both
lines, no request reaches Scarf, and the console logs one line, which the suite lets through.

## Steps

24 step definitions; each has five examples in its JSDoc block.

### `superset-session.steps.js` (4)

- `Given I am signed in to the data exploration platform as "<account>"`: the sign-in form, after signing out whoever
  was signed in.
- `When I sign out of the data exploration platform`: "Settings", then "Logout".
- `Then I should see the data exploration platform's sign-in form`
- `Then the data exploration platform's version should be "<version>"`: the menu's "Version: …", whole (`6.1.0`) or
  its start (`6.1`).

### `superset-lists.steps.js` (2)

- `Then the <databases|datasets|charts|dashboards> list should show "<name>"` (or `should not show`): a database by
  its name, a dataset by its table's, a chart or a dashboard by its title.
- `When I delete the <database|dataset|chart|dashboard> "<name>"`: its row's delete button, `Type "DELETE" to
  confirm`, Delete. A chart goes before its dataset, a dataset before its database.

### `superset-data.steps.js` (2)

- `When I connect the PostgreSQL database "<display name>" with:` a table of `host`, `port`, `database`, `username`
  and `password from` (the environment variable that holds the password).
- `When I add the dataset of the table "<table>" in the schema "<schema>" of the database "<database>"`

### `superset-explore.steps.js` (5)

- `When I start a "<chart type>" chart of the dataset "<dataset>"`: `/chart/add`, the dataset (each option says its
  database and schema), the type's tile ("Bar Chart", "Table", "Big Number" …), "Create new chart".
- `When I set the chart's "<control>" to "<value>"`: a column, a saved metric (`COUNT(*)`) or an aggregate of a
  column (`SUM(price_cents)`); a control that takes several gets one more.
- `When I update the chart`: "Create chart" or "Update chart", and its data.
- `Then the chart's results should show:` the Results tab's rows.
- `When I save the chart as "<name>"`

### `superset-dashboards.steps.js` (6)

- `When I open the dashboard "<title>" from the dashboards list`: from the dashboards list; every chart drawn.
- `Then the dashboard should show the chart "<title>"`
- `Then the chart "<title>" should show "<text>"`
- `Then the chart "<title>" should show the rows:` a Table chart's own rows; any other chart's through "View as
  table".
- `When I filter the dashboard's "<filter>" by "<value>"`
- `When I clear the dashboard's filters`

### `superset-sqllab.steps.js` (3)

- `When I run the query "<SQL>" on the database "<database>"`
- `Then the query's results should show:`
- `Then the query should return <n> rows` (or `1 row`)

### `superset-api.steps.js` (2)

- `Given I am signed in to the data exploration platform's API as "<account>"`: its JWT on every later request of
  webship-js's API steps, and as the placeholder `{{access_token}}`.
- `Then the data exploration platform's API should list the <database|dataset|chart|dashboard> "<name>"` (or `should
  not list`).

## Users and roles

The accounts this suite signs in as, each with a real role of Superset (the build makes them with its own tools).

| User | Role in Superset | What they can do |
| --- | --- | --- |
| `admin` | Admin | Everything, incl. security |

More roles: planned (`analyst`, `viewer`).

Roles as Superset documents them: https://superset.apache.org/docs/security/

## The accounts

The test site has one, `admin`. Its password comes from `SUPERSET_ADMIN_PASSWORD` (its user name from
`SUPERSET_ADMIN_USERNAME`, `admin` by default); the database step reads the shop's reader's from the variable its
table names (`SHOP_READER_PASSWORD`). The site and the suite read the same variables, CI makes them for each run and
masks them, and they are never in the code or on a command line. A failure says the account and the platform's
answer, never a password.

## What a run leaves behind

Nothing a list shows. What a scenario makes ("Shop reader", the dataset `products`, "Products by category"), it
deletes in the same scenario, so the site keeps its own content. The must-fail scenarios only read, or start a chart
they never save. SQL Lab keeps the last query of its tab, and the platform its own log of what was done.

## Phrases shared with other packs

None. Every phrase says "the data exploration platform", "the chart", "the query" or names its list. Two phrases first
read "I open the dashboard …" and "I delete the dashboard …", which the Jira pack also says; they name their list
since ("… from the dashboards list"). Checked before the release against the 71 published packs: no example or
feature step of this pack matches another pack's definition, and no step of theirs matches one of this pack's.

## Findings

From the reading, the measurements and the runs on both lines:

1. **No database driver in the official images** (their default, lean variant): not even PostgreSQL's. Superset's docs
   ask for an image of one's own; the test site's adds `psycopg2-binary` with the image's own `uv`.
2. **`SCARF_ANALYTICS=false` has no effect on the official images** (see [Telemetry](#telemetry)).
3. **The image's start script never passes a stop to gunicorn:** it runs gunicorn from bash without `exec`. As the
   container's first process, bash ignores the stop, and `docker stop` waits its whole timeout and kills it (6.1.0
   10.16 s, 5.0.0 10.17 s, exit 137). Under an init (`docker run --init`, with or without tini's process group) bash
   dies at once and gunicorn is killed with the container (0.16–0.2 s, exit 143, no "Handling signal" line). The test
   site runs the script's own gunicorn command itself, `exec`'d, under an init: 1.46–1.47 s, exit 0, "Handling signal:
   term" … "Shutting down: Master".
4. **SQLite as the metadata's database answered `database is locked`** (a 500 on SQL Lab's page) under gunicorn's 20
   threads; Superset's docs keep SQLite for development. The test site keeps the metadata in PostgreSQL.
5. **5.0's build takes out the `data-test` hooks** of Superset's own tests (a few dynamic ones stay on the chart
   holders, `data-test-chart-name` among them); 6.1 keeps them.
6. **A chart drawn by ECharts is a canvas:** its values are only in its results (Explore's Results tab, a dashboard
   chart's "View as table"). Its results are AG Grid on 6.1, a table on 5.0.
7. **The database form checks itself as it is filled,** and a Connect pressed before the check has settled does
   nothing (no request).
8. **The chart page picks a dataset by its table's name** (`/chart/add/?dataset=orders`, where "Create dataset and
   create chart" leads): with two datasets of one table name (on two databases), it opens the first one. The suite's
   own dataset is made of the shop's other table.
9. **SQL Lab opens with no tab on 6.1** ("Add a new tab to create SQL Query") and with one on 5.0. Its Run button's
   name on 6.1 is its icon's label and its text ("caret-right Run"); on 5.0 its text.
10. **6.1 registers a service worker its image does not ship** (a 404 on every page), and its AG Grid logs errors in
    the results (#200, #16: an `unsafe-eval` the content security policy refuses).
11. **5.0's default content security policy has no `font-src`,** so SQL Lab's `data:` font is refused.
12. **The server of 6.1's lean image warns** `Could not load default spinner SVG`: the image lacks the frontend's
    source folder it reads it from.
13. **The start script's log level reads `${GUNICORN_LOGLEVEL:info}`,** a substring, not a default (`:-`): unset, the
    level is empty, and gunicorn logs at info.
14. **5.0's saved metrics narrow by their name,** not by what they show: typing "COUNT(*)" in the list of saved metrics
    leaves none ("count" is its name); 6.1 narrows by what it shows.
15. **SQL Lab answers a query its database refuses with a 500,** the database's own message in it (`relation
    "customers" does not exist`).
16. **Measured** (the official images, PostgreSQL metadata, here): 6.1.0's image 0.87 GB on disk, 5.0.0's 2.66 GB;
    the driver added in about 30 s; the schema, the admin and `superset init` in 17.8–18.6 s (6.1.0) and 15.6 s
    (5.0.0); the server answering 3.6–3.7 s (6.1.0) and 3.2 s (5.0.0) after its start; the suite 63–83 s a run.

## Superset's own tests and this pack

The steps, the test site and its content are this pack's own code. Superset's own end-to-end suites (Cypress,
Playwright; Apache-2.0) and its docs were read for their flows only: signing in, the database form, a dataset, Explore's
controls, a dashboard's filter bar, SQL Lab.

## Testing this package

```bash
npm run test:examples   # every example of every step matches its own definition only; every feature step one
npm run test:paths      # a feature or a scenario named on the command line runs alone
npm run test:ignores    # each console error the suite lets through, and no other
npx cucumber-js --dry-run
```

CI, for each line (6.1.0 and 5.0.0), builds the test site and runs the suite twice and then the must-fail assertions.
`LINE` picks the line locally, and `tests/check-must-fail.js` runs the must-fail scenarios of the line, tagged
`@line-6` or `@line-5` where they are one line's own.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT

## Logo

The logo is Simple Icons' Apache Superset icon (`icons/apachesuperset.svg` of simple-icons 16.37.0, Apache-2.0 as the
set lists it, from apache.org/logos), in the colour the set lists for the brand (`#20A6C9`); its path is unmodified. It
names the platform the pack tests. Apache Superset, Superset and their logo are trademarks of the Apache Software
Foundation. It is not covered by this package's licence.
