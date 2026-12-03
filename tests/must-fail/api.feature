# Each scenario fails at its last step by design. They change nothing on the test site: they read its REST API.
@must-fail
Feature: The REST API, asserted wrong
  Each scenario asserts something about the REST API that is not true, at its last step.

  Scenario: Not signed in to the API
    Fails with: The data exploration platform's API is not signed in.
    Then the data exploration platform's API should list the dashboard "Webship shop"

  Scenario: A dashboard the site has, taken for gone
    Fails with: Expected the data exploration platform's API not to list the dashboard "Webship shop", but it lists 1.
    Given I am signed in to the data exploration platform's API as "admin"
    Then the data exploration platform's API should not list the dashboard "Webship shop"

  Scenario: A chart the site does not have
    Fails with: Expected the data exploration platform's API to list the chart "No such chart", but it lists none.
    Given I am signed in to the data exploration platform's API as "admin"
    Then the data exploration platform's API should list the chart "No such chart"
