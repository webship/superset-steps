# Each scenario fails at its last step by design. They change nothing on the test site: a chart started in Explore
# from the site's own dataset is never saved.
@must-fail
Feature: A chart in Explore, asserted wrong
  Each scenario asserts something about a chart in Explore that is not true, at its last step.

  Background:
    Given I am signed in to the data exploration platform as "admin"
    And I start a "Bar Chart" chart of the dataset "orders"

  Scenario: A control the chart does not have
    Fails with: Explore has no control "Size".
    When I set the chart's "Size" to "region"

  Scenario: Results that are not the chart's
    Fails with: Expected the chart's results to show the table's rows, but it does not show east, 6.
    When I set the chart's "X-axis" to "region"
    And I set the chart's "Metrics" to "COUNT(*)"
    And I update the chart
    Then the chart's results should show:
      | region | count |
      | east   | 6     |
      | north  | 12    |
      | south  | 8     |
