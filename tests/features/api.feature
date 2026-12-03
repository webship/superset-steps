# The platform's REST API: signed in with a JWT, which webship-js's own API steps then carry.
Feature: The REST API of the data exploration platform
  Signed in to the API, an account reads the test site's content by name, and webship-js's API steps read it too.

  Background:
    Given I am signed in to the data exploration platform's API as "admin"

  Scenario: The shop's content, listed by name
    Then the data exploration platform's API should list the dashboard "Webship shop"
    And the data exploration platform's API should list the chart "All orders"
    And the data exploration platform's API should list the dataset "orders"
    And the data exploration platform's API should list the database "Webship shop"
    And the data exploration platform's API should not list the chart "Products by category"

  Scenario: webship-js's API steps carry the token
    Given the API base URL is "/"
    When I send a GET request to "/api/v1/dashboard/?q=(filters:!((col:slug,opr:eq,value:webship-shop)))"
    Then the API response code should be 200
    And the API response should contain "Webship shop"
