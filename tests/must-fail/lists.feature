# Each scenario fails at its last step by design. They change nothing on the test site: they read its lists.
@must-fail
Feature: The lists, asserted wrong
  Each scenario asserts something about a list that is not true, at its last step.

  Background:
    Given I am signed in to the data exploration platform as "admin"

  Scenario: A chart the site does not have
    Fails with: Expected the charts list to show "No such chart", but it has no row for it.
    Then the charts list should show "No such chart"

  Scenario: A dashboard the site has, taken for gone
    Fails with: Expected the dashboards list not to show "Webship shop", but it does.
    Then the dashboards list should not show "Webship shop"

  Scenario: Deleting a dataset the site does not have
    Fails with: Expected to delete the dataset "customers", but the datasets list has no row for it.
    When I delete the dataset "customers" from the datasets list
