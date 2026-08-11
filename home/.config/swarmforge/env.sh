# SwarmForge squad defaults for this machine (Herdr + OpenCode/xAI Grok).
# Usage:  source ~/.config/swarmforge/env.sh
# Or:     squad-herdr <command>

# Session surfaces: Herdr only (not tmux).
export SWARMFORGE_SESSION_BACKEND="${SWARMFORGE_SESSION_BACKEND:-herdr}"

# Fleet harness model (OpenCode + xAI OAuth). Not the standalone grok CLI.
export SWARMFORGE_OPENCODE_MODEL="${SWARMFORGE_OPENCODE_MODEL:-xai/grok-4.5}"

# Herdr workspace label for the fleet home (used when not inside a launcher pane).
export SWARMFORGE_HERDR_WORKSPACE_LABEL="${SWARMFORGE_HERDR_WORKSPACE_LABEL:-swarmforge}"

# Stable squadd dashboard URL: always http://127.0.0.1:7474/
export SWARMFORGE_SQUADD_WEB_PORT="${SWARMFORGE_SQUADD_WEB_PORT:-7474}"
# Do not auto-open a new browser tab on every restart (set to 1 to opt in).
export SWARMFORGE_SQUADD_WEB_OPEN="${SWARMFORGE_SQUADD_WEB_OPEN:-0}"

# Optional named Herdr session (default session if unset).
# export SWARMFORGE_HERDR_SESSION=default

# Leader OpenCode agent override (default in launcher: orchestrator for squad-leader).
# export SWARMFORGE_OPENCODE_AGENT=orchestrator
