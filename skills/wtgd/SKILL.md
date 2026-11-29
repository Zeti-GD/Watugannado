---
name: wtgd
description: >-
  Short alias for the watugonnado skill. Type /wtgd (Claude Code) or $wtgd (Codex) to start the
  Watugonnado workflow without spelling out the full name.
disable-model-invocation: true
---

# wtgd — short alias for Watugonnado

`wtgd` is only a shorter name. It has no rules of its own.

1. Load the full `watugonnado` skill now and follow it exactly as if it had been invoked by its full name.
   - Claude Code: call the Skill tool with `Watugonnado:watugonnado`.
   - Other hosts: read `../watugonnado/SKILL.md` next to this file.
2. Treat any text given with `wtgd` as the task for that workflow.
3. Load `watugonnado-verify` at the verification gate, as the main skill says.
