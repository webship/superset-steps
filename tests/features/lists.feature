# The lists of databases, datasets, charts and dashboards, holding the test site's own content (site/first-run.js).
Feature: The lists of the data exploration platform
  Each list shows the test site's content by name, and nothing a scenario has made and removed.

  Background:
    Given I am signed in to the data exploration platform as "admin"

  Scenario: The shop's database, dataset, charts and dashboard are listed
    Then the databases list should show "Webship shop"
    And the datasets list should show "orders"
    And the charts list should show "All orders"
    And the charts list should show "Orders by region"
    And the charts list should show "Orders by product"
    And the dashboards list should show "Webship shop"

  Scenario: What the other scenarios make and remove is not listed
    Then the databases list should not show "Shop reader"
    And the datasets list should not show "products"
    And the charts list should not show "Products by category"
