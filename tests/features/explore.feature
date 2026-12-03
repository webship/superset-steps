# A chart made in Explore from a dataset of its own, its results read (a bar chart is a canvas: its values are in the
# Results tab), saved, and removed again with its dataset, so the site is as it was.
Feature: A chart in Explore
  A bar chart of the products by category, with a saved metric and an aggregate of a column, reads as its results
  say, and saved it is listed.

  Background:
    Given I am signed in to the data exploration platform as "admin"

  Scenario: Chart the products by category, read its results, save it, and remove it
    Given I add the dataset of the table "products" in the schema "public" of the database "Webship shop"
    When I start a "Bar Chart" chart of the dataset "products"
    And I set the chart's "X-axis" to "category"
    And I set the chart's "Metrics" to "SUM(price_cents)"
    And I set the chart's "Metrics" to "COUNT(*)"
    And I update the chart
    Then the chart's results should show:
      | category | SUM(price_cents) | count |
      | Bags     | 3900             | 1     |
      | Paper    | 450              | 1     |
      | Writing  | 120              | 1     |
    When I save the chart as "Products by category"
    Then the charts list should show "Products by category"
    When I delete the chart "Products by category" from the charts list
    And I delete the dataset "products" from the datasets list
    Then the charts list should not show "Products by category"
    And the datasets list should not show "products"
