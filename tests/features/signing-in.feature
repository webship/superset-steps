# Signing in and out through the platform's own pages, and the version it says it is (one scenario per line).
Feature: Signing in to the data exploration platform
  An account signs in through the platform's sign-in form and out through its own menu, which also says the
  platform's version.

  Scenario: Signed in, then out
    Given I am signed in to the data exploration platform as "admin"
    Then I should see "Dashboards"
    When I sign out of the data exploration platform
    Then I should see the data exploration platform's sign-in form

  @line-6
  Scenario: The version of 6.1
    Given I am signed in to the data exploration platform as "admin"
    Then the data exploration platform's version should be "6.1.0"
    And the data exploration platform's version should be "6.1"

  @line-5
  Scenario: The version of 5.0
    Given I am signed in to the data exploration platform as "admin"
    Then the data exploration platform's version should be "5.0.0"
    And the data exploration platform's version should be "5"
