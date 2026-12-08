# Design

## Context

See proposal.md for why. What stands today:

- Both limit specs' "Hidden until there is a reading" name an API key as a case of no reading being known.
- Both also hold "Hidden when the account has no 5-hour window" (or 7-day), which covers an API key: the stored reading until the first reply, hidden after it.
- README's 5-hour and 7-day sections already dropped the example (adapt-limit-pills-to-account), and no code or test depends on the wording.

## Goals / Non-Goals

**Goals:**
- Each limit spec names an API key in one requirement only, the one that says what it does.

**Non-Goals:**
- No change to what the pills do, to any scenario, or to any other wording.

## Decisions

- Drop the example rather than qualify it ("on an API key while no session stored a reading"). The qualified form repeats what the newer requirement already says, and the remaining example, before any session got a response, stays true on every account.

## Risks / Trade-offs

- None beyond the wording: the scenarios, the code and the tests are unchanged.
