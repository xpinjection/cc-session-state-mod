# Proposal

## Why

`adapt-limit-pills-to-account` (archived) made a session on an API key show the stored reading until its first reply, then hide the pill for lack of the window. The five-hour-block and seven-day-block specs still give "on an API key" as an example of no reading being known, in "Hidden until there is a reading". That example now holds only while no session on the computer has stored a reading, and "Hidden when the account has no 5-hour window" (or 7-day) already says what an API key does.

## What Changes

- "Hidden until there is a reading" in both limit specs drops "on an API key" from its example and keeps "before any of the mod's sessions on the computer got a response". Its scenarios stay as they are.
- Nothing the pills do changes: the code, its tests and README already behave and read so.

Out of scope: any other wording in the specs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `five-hour-block`: "Hidden until there is a reading" no longer gives an API key as an example.
- `seven-day-block`: the same.

## Impact

- Specs only: one sentence in each of two main specs. No code, test, README or contract change.
