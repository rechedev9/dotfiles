---
name: rmslop
description: Remove AI code slop from the current diff
---

Check the diff against the repository's base branch (for example `origin/main` or `origin/dev`, or working tree changes if on the base branch), and remove all AI-generated slop introduced in this change.

This includes:

- Extra comments that a human would not add or that are inconsistent with the rest of the file
- Extra defensive checks or try/catch blocks that are abnormal for that area of the codebase (especially in trusted or already-validated codepaths)
- Casts to `any` or unsafe assertions added to work around type issues
- Any other style that is inconsistent with the file
- Unnecessary emoji usage

Report at the end with only a 1-3 sentence summary of what you changed.

the arguments supplied by the user with this skill
