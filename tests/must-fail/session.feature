# Each scenario fails at its last step by design. They change nothing on the test site: they sign in, and read.
@must-fail
Feature: Signing in, asserted wrong
  Each scenario asserts something about signing in that is not true, at its last step.

  Scenario: An account the run does not have
    Fails with: The account "nobody" is not in worldParameters.users.
    Given I am signed in to the data exploration platform as "nobody"

  Scenario: The sign-in form, while signed in
    Fails with: Expected the data exploration platform's sign-in form, but the page has no "Username:" field, no "Password:" field, no "Sign in" button.
    Given I am signed in to the data exploration platform as "admin"
    Then I should see the data exploration platform's sign-in form

  @line-6
  Scenario: Another version of 6
    Fails with: Expected the data exploration platform's version to be 6.0, but it says 6.1.0.
    Given I am signed in to the data exploration platform as "admin"
    Then the data exploration platform's version should be "6.0"

  @line-5
  Scenario: Another version of 5
    Fails with: Expected the data exploration platform's version to be 5.1, but it says 5.0.0.
    Given I am signed in to the data exploration platform as "admin"
    Then the data exploration platform's version should be "5.1"
