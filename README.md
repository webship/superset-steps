# superset-steps

Cucumber step definitions for Apache Superset, the open-source platform for exploring and visualizing data, for
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js.

Superset connects to databases, makes datasets of their tables, charts them in its Explore view, gathers the charts on
dashboards with filters of their own, and runs queries in SQL Lab. The steps sign in, connect a database, make a
dataset and a chart, read a dashboard's charts and set its filters, run a query and read its rows, the way a person
reads them, and read its REST API. No step phrase names the platform.

The steps, their features, the test sites on two lines of Superset and CI come with the first release, `2.0.0`.
