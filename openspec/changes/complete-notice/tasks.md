# Tasks

Apply after restructure-readme is committed, so the README's Credits that 1.3 checks is its final text. design.md, section Decisions, holds the resulting NOTICE.

## 1. NOTICE

- [ ] 1.1 Add the origin line under NOTICE's copyright line, and `Copyright 2026 Eric Cologni` after the claude-mods URL in the weather icons' paragraph, rewrapping that paragraph as the design shows. Verify NOTICE's opening and weather paragraph match the design's resulting NOTICE word for word
- [ ] 1.2 Add the OpenSpec paragraph at the end of NOTICE, then the license text copied from the installed package's `LICENSE` (`$(npm root -g)/@fission-ai/openspec/LICENSE`), each non-empty line indented two spaces. Verify with a script in the scratchpad that the indented block, with the indent removed, equals that `LICENSE`, and that `openspec --version` reads the version the design names (2.2.0), or record the version in the design if it differs
- [ ] 1.3 Check that the README's Credits still names the 5-hour bar and the subagents robot under claude-mods, then remove their two paragraphs from NOTICE. Verify NOTICE matches the design's resulting NOTICE throughout, the MIT text excepted (checked in 1.2), and that no paragraph about an idea followed without code remains

## 2. Source headers

- [ ] 2.1 Rewrite the header of `src/context/weather.ts` as the design says: its first sentence, then a paragraph naming claude-mods with `Copyright 2026 Eric Cologni` and Token Weather with `Copyright 2026 Anthropic PBC`, both under the Apache License, Version 2.0, "Changed for this mod:" with NOTICE's Changes line, and "See NOTICE." Verify the header holds both copyright lines, its Changes text matches NOTICE's, and `npx -p typescript tsc -p .` passes
- [ ] 2.2 End the header of `src/five-hour/bar.ts` with "No code is copied." in place of "See NOTICE." Verify that `grep -rn "NOTICE" src` lists `src/context/weather.ts` alone

## 3. Final check

- [ ] 3.1 Run `claude plugin validate .`, `claude plugin test .`, `npx -p typescript tsc -p .` and `openspec validate complete-notice --strict`. Verify the first passes with only its two expected warnings and the others pass
- [ ] 3.2 With the person, open the desktop app after the reload the source edits cause, and check that the band draws with the context pill's weather icon. Verify the person saw it
- [ ] 3.3 Show the person the diff of NOTICE and of the two headers. Verify the person approved it, recording anything they asked to change as a fix task before closing this one

## Workflow follow-up

- Commit and push to `main` once the person approved the diff in 3.3.
- Archive the change (`skip_specs` is set, so no flag is needed) and verify `openspec/specs/` is unchanged.
