# The test site's dashboard (site/first-run.js): three charts of the shop's orders (25: north 12, south 8, east 5;
# Notebook 10, Pencil 9, Backpack 6) and a filter on the region.
Feature: A dashboard and its filter
  Its charts read as drawn: a Big Number's number, a Table chart's rows, and a bar chart's rows through its own menu's
  "View as table"; its filter narrows them all, and cleared they are whole again.

  Background:
    Given I am signed in to the data exploration platform as "admin"
    And I open the dashboard "Webship shop" from the dashboards list

  Scenario: Its charts, as drawn
    Then the dashboard should show the chart "All orders"
    And the dashboard should show the chart "Orders by region"
    And the chart "All orders" should show "25"
    And the chart "Orders by product" should show "Notebook"
    And the chart "Orders by product" should show the rows:
      | product  | COUNT(*) |
      | Notebook | 10       |
      | Pencil   | 9        |
      | Backpack | 6        |
    And the chart "Orders by region" should show the rows:
      | region | count |
      | east   | 5     |
      | north  | 12    |
      | south  | 8     |

  Scenario: Filtered by a region, then cleared
    When I filter the dashboard's "Region" by "north"
    Then the chart "All orders" should show "12"
    And the chart "Orders by product" should show the rows:
      | product  | COUNT(*) |
      | Notebook | 5        |
      | Pencil   | 4        |
      | Backpack | 3        |
    And the chart "Orders by region" should show the rows:
      | region | count |
      | north  | 12    |
    When I clear the dashboard's filters
    Then the chart "All orders" should show "25"
