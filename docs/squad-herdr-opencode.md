# SwarmForge squad + Herdr + OpenCode (Grok)

Desktop Omarchy setup for multi-agent fleets. Written 2026-08-11.

## Goal

- **OpenCode `orchestrator` agent** = captain remote control (no product edits).
- **SwarmForge branch `squad`** = workflow, assignments, approvals, daemon.
- **Herdr** = visible session surfaces (one tab per agent, watchable live).
- **OpenCode + xAI OAuth** = harness for leader and workers (Grok models).
  Not the standalone `grok` CLI, not Codex.

```
Captain  ←→  OpenCode [orchestrator]
                    │  squad_* / ./swarm
                    ▼
              SwarmForge squad
         ┌──────────┼────────────────┐
         ▼          ▼                ▼
    Herdr tabs  git worktrees   opencode -m xai/grok-…
    sf-<id>     .worktrees/     (same xAI sub)
```

| OpenCode agent | Job |
|----------------|-----|
| `plan` | Design only in this pane |
| `build` | Implement in this pane |
| `orchestrator` | Fleet only — spawn/supervise/approve/retire |

## Prerequisites

- Herdr ≥ 0.8 (protocol ≥ 14), `herdr status` healthy
- OpenCode with xAI credentials (`opencode providers` shows xAI oauth)
- `bb` (babashka), `jq`, `git`
- SwarmForge **squad** tree with local Herdr/OpenCode patches  
  (on this machine: `~/Projects/swarm-forge`, branch `squad`)
- Herdr ↔ OpenCode plugin: `herdr integration install opencode`

## Dotfiles pieces

| Repo path | Installs to |
|-----------|-------------|
| `home/.config/opencode/agents/orchestrator.md` | `~/.config/opencode/agents/orchestrator.md` |
| `home/.config/swarmforge/env.sh` | `~/.config/swarmforge/env.sh` |
| `bin/squad-herdr` | `~/.local/bin/squad-herdr` |

`install.sh` links them. Restart OpenCode after linking the agent.

## Environment

Source before boot (or use `squad-herdr`):

```sh
source ~/.config/swarmforge/env.sh
```

Defaults:

| Variable | Default | Meaning |
|----------|---------|---------|
| `SWARMFORGE_SESSION_BACKEND` | `herdr` | Session provider (never tmux for this setup) |
| `SWARMFORGE_OPENCODE_MODEL` | `xai/grok-4.5` | Model for fleet OpenCode panes |
| `SWARMFORGE_HERDR_WORKSPACE_LABEL` | `swarmforge` | Herdr workspace label for the fleet |
| `SWARMFORGE_OPENCODE_AGENT` | unset | Leader uses `orchestrator` unless overridden |

## Project config (squad branch)

In each project that runs a fleet (or the swarm-forge checkout itself):

`swarmforge/swarmforge.conf`:

```
window squad-leader opencode master task
```

`swarmforge/squad.conf` (relevant lines):

```
session_backend herdr
transient_agent squad-leader
```

Workers inherit the leader harness (`opencode`). Model comes from
`SWARMFORGE_OPENCODE_MODEL`.

## Daily flow

```sh
# 1. Herdr session running; OpenCode available
source ~/.config/swarmforge/env.sh

# 2. In a project with swarmforge/ squad config
cd /path/to/project
squad-herdr boot          # ./swarm with env applied
# or: ./swarm

# 3. Captain talks to OpenCode agent "orchestrator" (Tab)
#    It runs squad_next / spawn / approve / retire — does not code.

# 4. Watch workers in Herdr workspace "swarmforge", tabs sf-<agent-id>
herdr workspace list
herdr tab list --workspace <id>
```

Useful commands (from project root, scripts on PATH via swarm):

| Goal | Command |
|------|---------|
| Next action | `squad_next.sh --apply-mechanical` |
| Status | `squad_status.sh` [`agent-id`] |
| Spawn | `squad_spawn_request.sh <template> <task-id> <assignment>` |
| Retire | `squad_retire.sh <agent-id>` |
| Recover | `squad_recover.sh <agent-id>` |
| Dashboard | squadd web UI on localhost (port printed/logged at boot) |

## Local SwarmForge patches (not in this repo)

Tracked under `~/Projects/swarm-forge` (fork of `unclebob/swarm-forge` branch `squad`):

- `swarmforge/scripts/herdr_backend.clj` — Herdr CLI helpers
- `swarmforge/scripts/session_backend.clj` — tmux|herdr selection
- Spawn/retire/status/squadd/swarmforge.clj wired to session backend
- Launch backend `opencode` (plus existing claude/codex/copilot/grok)
- `session_backend herdr` in `squad.conf`
- Bash launch scripts (no system `zsh` required on this box; optional
  `~/.local/bin/zsh` bash shim if upstream wrappers still call zsh)

Upstream reference: https://github.com/unclebob/swarm-forge/tree/squad  
Firstmate Herdr adapter (design reference): https://github.com/kunchenguid/firstmate

## Verified e2e (2026-08-11)

- Boot with `session_backend herdr` → workspace + tab `sf-squad-leader`
- Leader/worker metadata `backend: opencode`, model `xai/grok-4.5`
- `squad_spawn` / `squad_status` (`PANE_LIVE`) / `squad_retire` (tab+worktree)
- No Codex path when fleet is configured for OpenCode
- squadd dashboard at `127.0.0.1:<port>` is expected

## Do not

- Use `plan`/`build` as the fleet controller
- Expect the standalone `grok` binary (not installed; not needed)
- Fall back to tmux for this workflow
- Run `pacman -Syu` / `yay -Syu` on Omarchy — use `omarchy update`
