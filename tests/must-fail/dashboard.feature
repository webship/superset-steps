# Each scenario fails at its last step by design. They change nothing on the test site: they read its dashboard, and
# a filter set is the session's own.
@must-fail
Feature: A dashboard, asserted wrong
  Each scenario asserts something about the test site's dashboard that is not true, at its last step.

  Background:
    Given I am signed in to the data exploration platform as "admin"
    And I open the dashboard "Webship shop" from the dashboards list

  Scenario: Another number
    Fails with: Expected the chart "All orders" to show "26", but it does not.
    Then the chart "All orders" should show "26"

  Scenario: A canvas chart read as text
    Fails with: Expected the chart "Orders by region" to show "12", but it does not.
    Then the chart "Orders by region" should show "12"

  Scenario: A row that is not there
    Fails with: Expected the chart "Orders by product" to show the table's rows (its own rows), but it does not show Notebook, 11.
    Then the chart "Orders by product" should show the rows:
      | product  | COUNT(*) |
      | Notebook | 11       |
      | Pencil   | 9        |
      | Backpack | 6        |

  Scenario: A canvas chart's rows, one left out
    Fails with: Expected the chart "Orders by region" to show the table's rows (its data, as a table), but it shows 1 more row(s) than the table: south, 8.
    Then the chart "Orders by region" should show the rows:
      | region | count |
      | east   | 5     |
      | north  | 12    |

  Scenario: The whole, once filtered
    Fails with: Expected the chart "All orders" to show "25", but it does not.
    When I filter the dashboard's "Region" by "north"
    Then the chart "All orders" should show "25"

  Scenario: A chart the dashboard does not have
    Fails with: Expected the dashboard to show the chart "Revenue", but it has no chart of that name.
    Then the dashboard should show the chart "Revenue"

  Scenario: A filter the dashboard does not have
    Fails with: The dashboard's filter bar has no filter "Country".
    When I filter the dashboard's "Country" by "Jordan"
