@journey @legal-research
Feature: Legal research evidence

  Scenario: A saved answer opens the cited provision in the right edition
    Given a saved answer citing the current edition of a fixture law
    When the researcher opens that saved answer and reloads the page
    Then the processing details show each legal lookup step
    And its citation opens the matching provision in the reader

  Scenario: A revoked source link cannot be used to download a private file
    Given a revoked file link in the legal research fixture
    Then an anonymous reader receives a not found response from its download link
