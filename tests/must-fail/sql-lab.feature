# Each scenario fails at its last step by design. They change nothing on the test site: their queries read.
@must-fail
Feature: SQL Lab, asserted wrong
  Each scenario asserts something about a query that is not true, at its last step.

  Background:
    Given I am signed in to the data exploration platform as "admin"

  Scenario: Another count of rows
    Fails with: Expected the query to return 4 row(s), but it returned 3.
    When I run the query "SELECT region, count(*) AS orders FROM orders GROUP BY region ORDER BY region" on the database "Webship shop"
    Then the query should return 4 rows

  Scenario: A row that is not there
    Fails with: Expected the query's results to show the table's rows, but it does not show north, 13.
    When I run the query "SELECT region, count(*) AS orders FROM orders GROUP BY region ORDER BY region" on the database "Webship shop"
    Then the query's results should show:
      | region | orders |
      | east   | 5      |
      | north  | 13     |
      | south  | 8      |

  Scenario: A table the database does not have
    Fails with: The platform did not run the query
    When I run the query "SELECT * FROM customers" on the database "Webship shop"
