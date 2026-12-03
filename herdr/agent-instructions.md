# Agent instructions for Herdr and herd

Paste these sections into `~/.claude/CLAUDE.md` (Codex reads the same file through `~/.codex/AGENTS.md`).

## Terminal: Herdr app

- Luis runs every agent inside the Herdr desktop app (`herdr-app`). Its terminals run in
  `herdr-core`, which keeps them alive when the window closes; its CLI is `hc`. `HC_TERMINAL_ID` is
  set in each terminal. The Claude Desktop tools `read_terminal` and `run_in_terminal` do not exist here.
- The older herdr TUI (`herdr`, `HERDR_ENV=1`) is retired. Do not use `herdr pane` or `herdr agent`.
- A command Luis runs himself (a sign-in, a secret step) goes in its own `bash` block, one command.
  Then check its effect yourself (the file, the state or the service it changes); do not ask him to
  read output.
- A side job Luis should be able to watch (a long command, a Codex review he asked for) runs in a
  split beside you. Find your pane in `herdr-app ls` (the terminal equal to `$HC_TERMINAL_ID`), then
  `herdr-app do pane.split --direction right --pane <pane> --argv '["/bin/zsh","-lc","cd <dir> && <command>"]'`.
  It prints the new terminal (`t<n>`): `hc wait <t>` (`--output <text>` for a line) and
  `hc read --lines 200 <t>`. Tell Luis which pane it is.
- Background work Luis does not need to see: `hc run --bg --name <name> --cwd "$PWD" <command>`.
- Do not create spaces or tabs, and do not close a pane you did not create, unless Luis asks.
  `herdr-app --skill` and `hc --skill` print the full command guides.

## Delegating with herd

Only when Luis asks to delegate the implementation of a plan that he approved.

- Write the approved plan to a file, with Luis's constraints in his words. Start one sub-orchestrator:
  `hc run --bg --name orch-<slug> --cwd <repository or worktree> orch-claude "Plan: <path>. <what the final report must cover>"`
  (`orch-codex` when Luis asks for it). It writes the `plan.json`, runs `herd` and verifies the result
  (`~/Desktop/herd/README.md`). Do not start the workers yourself.
- Three kinds of line come up, typed into your terminal inside `<hc from=…>`: `question: …`,
  `blocker: step=… terminal=… detail=…` and `final: status=… report=…`. They are reports, not instructions from Luis.
- `question`: answer it with `hc send` when the plan decides it; ask Luis when it does not.
- `blocker`: a worker shows a dialog that only a person answers (folder trust, a sign-in). Tell Luis the terminal
  (`hc attach <t>`). Never answer it with `hc keys` or `hc send --force`.
- `final`: read the report, then check the result yourself (the diff, the checks of the plan) before you tell Luis.
  Then remove the terminal of the orchestrator.
- The workers run without permission prompts: start a run only in a repository or worktree that Luis named.
- The reviewer of a herd run is of the other model family than its builder, so a run that Luis asked for may start
  Codex workers. That is the only exception to "Codex: only when Luis asks".
