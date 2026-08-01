# Why things are the way they are

Each of these looks like it could be simplified. Each one bit back when it was.

## `PATH` is assembled by two files, and the order is load-bearing

`~/.profile` sources `~/.bashrc` **first**, and only afterwards prepends
`~/.local/bin`. So:

- De-duplicating `~/.local/bin` inside `.bashrc` alone does nothing — `.profile`
  runs later and adds it right back. Both files need the guard.
- `.bashrc` loads nvm, which prepends its own bin directory. The re-prepend of
  `~/.local/bin` after that is what keeps `~/.local/bin/node` winning over
  nvm's node. A naive "only add if not already present" guard in `.bashrc`
  silently flips which `node` and `npm` you get.

`.bashrc` therefore *removes* any existing occurrence and prepends once;
`.profile` adds it only if absent. End state: exactly one entry, first.

Verify:

```sh
bash -ilc 'echo "$PATH" | tr : "\n" | grep -c "^$HOME/.local/bin$"'   # 1
bash -ilc 'which node'                                               # ~/.local/bin/node
```

## npm's global prefix is `~/.local`, and it stays that way

Because node itself was installed there by `n`. About 15 global CLIs live under
`~/.local/lib/node_modules`, npm included. Moving the prefix to silence the
`claude doctor` duplicate-install warning would orphan all of them. The correct
fix for that warning was to stop using the npm install of Claude Code entirely
and switch to the native one.

## `winshot` transfers over base64, not scp

Remote commands reach the Windows box through `cmd.exe`. Passing Windows paths
to `scp` means fighting `cmd.exe` quoting rules for anything containing spaces
or backslashes. Reading the file with PowerShell and base64-encoding it
sidesteps quoting entirely, at the cost of ~33% transfer overhead — irrelevant
for screenshots.

Related trap: the remote command is collapsed to a single line in transit, so
**PowerShell snippets must not contain literal newlines**. A pipeline broken
across lines fails with `EmptyPipeElement`.

## The desktop icon drops detail in tiers

Explorer renders the same `.ico` at 16px and at 256px. The full composition
turns to mud when shrunk, so `make-icon.py` renders different artwork per size:
status dots disappear below 48px, the caret below 24px.

Pillow cannot write per-size frames into an `.ico`, so the container is
hand-rolled: BMP entries below 256px, PNG at 256.

**Verify changes with `System.Windows.Media.Imaging.BitmapDecoder`, not
`System.Drawing.Icon`.** GDI+ cannot read PNG frames and silently returns the
128px frame when asked for 256, which looks exactly like a corrupt file.

## engram needs `.engram/config.json` to save anything

Sessions start with cwd `~/projects`, which is not a git repository but
contains several. engram's project resolution finds multiple candidate repos,
fails with `ambiguous_project`, and **every memory write fails** — while
sessions and prompts keep being recorded, so it looks like it is working.

The fix is `{"project_name": "projects"}`. The name matches the sessions
already stored under that project; a different name would split observations
away from their sessions.

Note: the engram **CLI** `save` command ignores this file completely — it does
not even error on malformed JSON. Only the MCP server's resolution path reads
it, so the CLI is useless for testing this.
