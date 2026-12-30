---
name: init-deep
description: Generate hierarchical AGENTS.md knowledge base (root + complexity-scored subdirs)
---

# /init-deep

Generate hierarchical AGENTS.md files. Root + complexity-scored subdirectories.

User arguments: the arguments supplied by the user with this skill

## Usage

```
/init-deep                      # Update mode: modify existing + create new where warranted
/init-deep --create-new         # Read existing → remove all → regenerate from scratch
/init-deep --max-depth=2        # Limit directory depth (default: 3)
```

Parse `the arguments supplied by the user with this skill` for `--create-new` and `--max-depth=N` (default 3). Ignore unknown flags.

---

## Workflow (High-Level)

1. **Discovery + Analysis** (concurrent)
   - Group independent discovery tracks using the T3 swarm skill
   - Main session: measure structure + read existing AGENTS.md / CLAUDE.md
2. **Score & Decide** - Determine AGENTS.md locations from merged findings
3. **Generate** - Root first, then subdirs
4. **Review** - Deduplicate, trim, validate

Track discovery, scoring, generation and review with the available plan tool.

---

## Phase 1: Discovery + Analysis (Concurrent)

**Mark "discovery" as in_progress.**

### Discovery tracks

Use the swarm skill for read-only exploration within T3 capacity. Combine related tracks as needed. If delegation is unavailable, inspect locally.

- Project structure: map real layout via Glob/directory listing. REPORT deviations from standard patterns. Skip node_modules, .git, dist, build, venv, vendor, target.
- Entry points: FIND main files, cmd/, package.json bins, go.mod main packages. REPORT non-standard organization.
- Conventions: FIND config files (.eslintrc, pyproject.toml, .editorconfig, go.mod, AGENTS.md, CLAUDE.md, pre-commit hooks). REPORT project-specific rules.
- Anti-patterns: FIND 'DO NOT', 'NEVER', 'ALWAYS', 'DEPRECATED' comments and documented forbidden patterns. LIST them.
- Build/CI: FIND .github/workflows, Makefile, scripts/, package.json scripts, pre-commit hooks. REPORT non-standard patterns.
- Test patterns: FIND test configs/structure and how core modules are covered. REPORT unique conventions.

### Dynamic Agent Spawning

After measuring scale (below), spawn ADDITIONAL explore agents:

| Factor | Threshold | Additional Agents |
|--------|-----------|-------------------|
| **Total files** | >100 | +1 per 100 files |
| **Total lines** | >10k | +1 per 10k lines |
| **Directory depth** | ≥4 | +2 for deep exploration |
| **Large files (>500 lines)** | >10 files | +1 for complexity hotspots |
| **Monorepo** | detected | +1 per package/workspace |
| **Multiple languages** | >1 | +1 per language |

Cap additional agents at 13. Prefer one focused prompt per agent.

Example extra prompts: large-file hotspots, depth-4+ modules, shared utilities, per-package conventions, per-language patterns.

### Main Session: Concurrent Analysis

**While explore agents run**, the main session measures and reads.

#### 1. Structural Analysis (shell-agnostic)

Use file search, text search, and the environment's shell. Do **not** assume bash/`find`/`awk`. Measure:

- Directory depth histogram (exclude `.git`, `node_modules`, `venv`, `dist`, `build`, `vendor`, `target`, `.next`)
- Files per directory (top 30)
- Code concentration by extension (`.py`, `.ts`, `.tsx`, `.js`, `.go`, `.rs`, and whatever else dominates)
- Existing `AGENTS.md` / `CLAUDE.md` paths
- Scale: total files, total lines of primary languages, files >500 lines, max depth, monorepo/workspaces, language count

Respect `--max-depth=N` when later deciding locations.

#### 2. Read Existing AGENTS.md / CLAUDE.md

```
For each existing file found:
  Read the file
  Extract: key insights, conventions, anti-patterns
  Store in EXISTING_AGENTS map
```

If `--create-new`: Read all existing first (preserve context) → then delete all **except managed/symlink roots** (see guard) → regenerate.

#### 3. Optional code map

If LSP tools exist in this harness, use them for symbol inventory and reference centrality. If they do not exist, skip. Do **not** invent centrality numbers. Mark the CODE MAP centrality column as unmeasured when skipped.

### Collect Explore Results

Collect all worker results. Merge: structure + existing + explore findings.

**Mark "discovery" as completed.**

---

## Phase 2: Scoring & Location Decision

**Mark "scoring" as in_progress.**

### Scoring Matrix

| Factor | Weight | High Threshold | Source |
|--------|--------|----------------|--------|
| File count | 3x | >20 | structure |
| Subdir count | 2x | >5 | structure |
| Code ratio | 2x | >70% | structure |
| Unique patterns | 1x | Has own config | explore |
| Module boundary | 2x | Has index.ts / __init__.py / go package | structure |
| Symbol density | 2x | >30 symbols | LSP if present |
| Export count | 2x | >10 exports | LSP if present |
| Reference centrality | 3x | >20 refs | LSP if present; else unmeasured (do not score this row) |

Skip directories deeper than `--max-depth`. Skip generated/vendor trees.

### Decision Rules

| Score | Action |
|-------|--------|
| **Root (.)** | ALWAYS create (subject to managed-file guard) |
| **>15** | Create AGENTS.md |
| **8-15** | Create if distinct domain |
| **<8** | Skip (parent covers) |

### Output

```
AGENTS_LOCATIONS = [
  { path: ".", type: "root" },
  { path: "src/hooks", score: 18, reason: "high complexity" },
  { path: "src/api", score: 12, reason: "distinct domain" }
]
```

**Mark "scoring" as completed.**

---

## Phase 3: Generate AGENTS.md

**Mark "generate" as in_progress.**

Track discovery, scoring, generation and review with the available plan tool.

Track discovery, scoring, generation and review with the available plan tool.

Get timestamp, short SHA, and branch from the environment when available.

### Root AGENTS.md (Full Treatment)

```markdown
# PROJECT KNOWLEDGE BASE

**Generated:** {TIMESTAMP}
**Commit:** {SHORT_SHA}
**Branch:** {BRANCH}

## OVERVIEW
{1-2 sentences: what + core stack}

## STRUCTURE
{root}/
├── {dir}/    # {non-obvious purpose only}
└── {entry}

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|

## CODE MAP
{From LSP if present — skip if no LSP or project <10 files}

| Symbol | Type | Location | Refs | Role |
|--------|------|----------|------|------|

## CONVENTIONS
{ONLY deviations from standard}

## ANTI-PATTERNS (THIS PROJECT)
{Explicitly forbidden here}

## UNIQUE STYLES
{Project-specific}

## COMMANDS
{dev/test/build}

## NOTES
{Gotchas}
```

**Quality gates**: 50-150 lines, no generic advice, no obvious info.

If the root is a managed `CLAUDE.md`/`AGENTS.md` pair, preserve the project's existing top-level structure and inject or update only the knowledge-base sections that do not fight that structure. Do not wipe project-owned agent instructions.

### Subdirectory AGENTS.md

Write each scored location (except root) sequentially or in small parallel batches. Keep each file 30-80 lines. NEVER repeat parent content.

Sections: OVERVIEW (1 line), STRUCTURE (if >5 subdirs), WHERE TO LOOK, CONVENTIONS (if different), ANTI-PATTERNS.

**Mark "generate" as completed.**

---

## Phase 4: Review & Deduplicate

**Mark "review" as in_progress.**

For each generated file:

- Remove generic advice
- Remove parent duplicates
- Trim to size limits
- Verify telegraphic style

**Mark "review" as completed.**

---

## Final Report

```
=== init-deep Complete ===

Mode: {update | create-new}

Files:
  [OK] ./AGENTS.md (root, {N} lines)
  [OK] ./src/hooks/AGENTS.md ({N} lines)

Dirs Analyzed: {N}
AGENTS.md Created: {N}
AGENTS.md Updated: {N}

Hierarchy:
  ./AGENTS.md
  └── src/hooks/AGENTS.md
```

If the root was skipped or redirected because of the managed-file guard, say so explicitly.

---

## Anti-Patterns

- **Static agent count**: MUST vary agents based on project size/depth
- **Sequential execution**: parallelize independent tracks when available
- **Ignoring existing**: ALWAYS read existing first, even with --create-new
- **Over-documenting**: Not every dir needs AGENTS.md
- **Redundancy**: Child never repeats parent
- **Generic content**: Remove anything that applies to ALL projects
- **Verbose style**: Telegraphic or die
- **Breaking managed AGENTS.md**: NEVER replace a symlink or hook-protected root
- **Invented centrality**: If LSP is absent, leave that row unmeasured
