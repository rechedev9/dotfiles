# SwarmForge squad defaults for this machine (Herdr + OpenCode/xAI Grok).
# Usage:  source ~/.config/swarmforge/env.sh
# Or:     squad-herdr <command>

# Session surfaces: Herdr only (not tmux).
export SWARMFORGE_SESSION_BACKEND="${SWARMFORGE_SESSION_BACKEND:-herdr}"

# Fleet harness model (OpenCode + xAI OAuth). Not the standalone grok CLI.
export SWARMFORGE_OPENCODE_MODEL="${SWARMFORGE_OPENCODE_MODEL:-xai/grok-4.5}"

# Herdr workspace label for the fleet home.
export SWARMFORGE_HERDR_WORKSPACE_LABEL="${SWARMFORGE_HERDR_WORKSPACE_LABEL:-swarmforge}"

# Optional named Herdr session (default session if unset).
# export SWARMFORGE_HERDR_SESSION=default

# Leader OpenCode agent override (default in launcher: orchestrator for squad-leader).
# export SWARMFORGE_OPENCODE_AGENT=orchestrator

# Do not block sleep inhibitors during short local tests if desired:
# export SWARMFORGE_PREVENT_SLEEP=0
