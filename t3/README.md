# T3 Code on Windows

Use T3 Code as the development environment. The OpenCode CLI remains installed as a provider. The original OpenCode configuration in main documents the source setup.

## Restore

1. Back up existing rules and skills. Copy AGENTS.md to ~/.t3/AGENTS.md. On the same NTFS volume, create hard links from ~/.codex/AGENTS.md, ~/.config/opencode/AGENTS.md and ~/.gemini/AGENTS.md to that file. T3 copies Antigravity rules into its managed profile. Edit in place to preserve hard links.
2. Copy skills/* to ~/.agents/skills/. Link each skill directory into ~/.gemini/config/skills/ and ~/.config/opencode/skills/ with directory junctions. Reconcile existing directories first. The five former commands are skills here. Hex is installed separately via its upstream package.
3. Merge only the fields in settings.example.json into the corresponding T3 settings with T3 closed. Preserve local credentials, paths, unrelated provider options and MCP entries. Sign in separately to Codex, Antigravity and OpenCode Go. Configure browse through T3 MCP management with the local browse.exe, argument mcp and OPENCODE_BROWSER_RUNTIME=auto-update.
4. In a fresh thread check that T3 offers the three providers and the OpenCode Go Flash model. Verify swarm discovery before using it. The model identifier excludes the effort suffix. The parent thread verifies all worker reports.

This directory contains a portable snapshot. Keep credentials, usage data, project history and machine-specific settings outside Git.
