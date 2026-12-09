# Proposal

## Why

The repository is about to become public under Apache-2.0, and NOTICE is the file every redistribution must carry forward (Apache-2.0 section 4(d)). Today it misses two notices the mod is obliged to pass on, it has no line that ties a copy back to this project, and it holds two credits for ideas that oblige nothing yet that every fork would have to carry.

## What Changes

- NOTICE gains, under its copyright line: "This product includes software developed by Mikalai Alimenkou (https://github.com/xpinjection/cc-session-state-mod)." Section 4(d) makes every derivative carry it, so a fork names this project as its origin.
- The weather icons' paragraph gains `Copyright 2026 Eric Cologni`. The icons are adapted from claude-mods, whose own NOTICE carries that line, so section 4(d) obliges this mod to carry it. Today NOTICE names him without it.
- NOTICE gains the MIT notice for the OpenSpec skills. The 20 tracked skill files under `.claude/skills/` and `.agents/skills/` are generated from the templates of OpenSpec (https://github.com/Fission-AI/OpenSpec, `Copyright (c) 2025 FISSION AI INC`, MIT), which requires its copyright and permission notice in every copy. The files declare `license: MIT` but carry neither. The notice goes in NOTICE, as claude-mods does for the MIT code it adapts, not beside the files, which `openspec update` regenerates.
- The 5-hour bar's and the subagents robot's paragraphs leave NOTICE. No code was copied for either, so the license requires neither notice, and the README's Credits already names both (restructure-readme). NOTICE then lists the code taken from other projects, and Credits the ideas followed.
- The header of `src/context/weather.ts` carries the copyright lines of the code it adapts, `Copyright 2026 Anthropic PBC` (in the header of the claude-mods file, which section 4(c) keeps) and `Copyright 2026 Eric Cologni`, and states that the file was changed for this mod (section 4(b)).
- The header of `src/five-hour/bar.ts` stops sending the reader to NOTICE, which no longer describes the bar.

Out of scope: README.md, whose Credits already names every project it follows and points to NOTICE; crediting OpenSpec in those Credits; any restriction on redistribution, which NOTICE cannot add (section 4(d) makes its contents informational only); a trademark statement, which section 6 already makes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. NOTICE and source comments record where code comes from and change no behaviour the specs set, so the change opts out of specs with `skip_specs: true` in its `.openspec.yaml`.

## Impact

- `NOTICE`: rewritten as above.
- `src/context/weather.ts`, `src/five-hour/bar.ts`: header comments only.
- No behaviour, test, spec, contract, manifest or README change.
- Lands after restructure-readme, which is being applied, and before the repository goes public.
