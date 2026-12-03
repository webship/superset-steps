# A database connected through the platform's form, a dataset made of one of its tables, and both removed again, so
# the site is as it was. The password comes from the environment (SHOP_READER_PASSWORD), as the site's build gives it.
Feature: Databases and datasets
  The shop's database, connected again under another name, gives a dataset of its products table; deleting the
  dataset, then the database, leaves the site as it was.

  Background:
    Given I am signed in to the data exploration platform as "admin"

  Scenario: Connect a database, make a dataset of a table, and remove both
    When I connect the PostgreSQL database "Shop reader" with:
      | host          | shop                 |
      | port          | 5432                 |
      | database      | shop                 |
      | username      | superset_reader      |
      | password from | SHOP_READER_PASSWORD |
    Then the databases list should show "Shop reader"
    When I add the dataset of the table "products" in the schema "public" of the database "Shop reader"
    Then the datasets list should show "products"
    When I delete the dataset "products" from the datasets list
    And I delete the database "Shop reader" from the databases list
    Then the datasets list should not show "products"
    And the databases list should not show "Shop reader"
