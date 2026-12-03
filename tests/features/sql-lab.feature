# SQL Lab on the test site's shop (site/initdb/shop.sql.in): queries that read, their rows and how many.
Feature: SQL Lab
  A query run on the shop's database returns its rows, as SQL Lab shows them.

  Background:
    Given I am signed in to the data exploration platform as "admin"

  Scenario: The orders by region
    When I run the query "SELECT region, count(*) AS orders FROM orders GROUP BY region ORDER BY region" on the database "Webship shop"
    Then the query should return 3 rows
    And the query's results should show:
      | region | orders |
      | east   | 5      |
      | north  | 12     |
      | south  | 8      |

  Scenario: The products of one region
    When I run the query "SELECT product, count(*) AS orders FROM orders WHERE region = 'north' GROUP BY product ORDER BY product" on the database "Webship shop"
    Then the query should return 3 rows
    And the query's results should show:
      | product  | orders |
      | Backpack | 3      |
      | Notebook | 5      |
      | Pencil   | 4      |
