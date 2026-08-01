# Rebuilding this machine

Order matters: `install.sh` only links config, it assumes the software below is
already present.

## 1. node and npm under `~/.local`

node is **not** installed from apt and **not** managed by nvm for day-to-day
use. It lives under `~/.local`, installed with [`n`](https://github.com/tj/n),
and `~/.npmrc` pins npm's global prefix to the same place. Roughly 15 global
CLIs live in `~/.local/lib/node_modules` — npm itself included.

nvm is still installed and loaded by `.bashrc`, but `~/.local/bin` is kept
ahead of it on `PATH`. Do not "fix" this by moving the npm prefix; see
[decisions.md](decisions.md).

## 2. Claude Code — native install only

```sh
claude install latest
```

Use the **native** installer, not `npm install -g @anthropic-ai/claude-code`.
With npm's prefix set to `~/.local`, the npm global bin directory is
`~/.local/bin`, which is also the native installer's target — so both are
detected at the same path and `claude doctor` reports a phantom duplicate.

Verify with `claude doctor`: it should say `Running: native (<version>)` and
report no installation issues.

## 3. Tailscale

The SSH aliases in `home/.ssh/config` resolve over the tailnet. Without it,
`winshot` and `claude-session-mac` / `claude-session-windows` cannot reach
anything. Hosts referenced:

| Alias | Machine |
|---|---|
| `fragforge-pc` | Windows desktop (`rechedev9`), runs OpenSSH + ShareX |
| `work-mac` | MacBook Pro |
| `lenovo-server` | this machine |

The Windows host needs its OpenSSH server running for `winshot` to work; port
22 must be reachable over the tailnet.

## 4. Python + Pillow (optional)

Only needed to regenerate the desktop icon:

```sh
pip install --user pillow
python3 tools/centro-operativo-icon/make-icon.py
```

## 5. engram

The config in `engram/projects.config.json` is linked to
`~/projects/.engram/config.json`. It is what stops every memory write from
failing with `ambiguous_project` when the session's cwd is `~/projects` (which
contains several git repos and is not itself a repo).

Confirm it works — a successful save reports `project_source: config`:

```sh
engram stats          # Observations should be non-zero after any save
```

## 6. gentle-ai

Installed separately (`~/.local/bin/gentle-ai`, with `/usr/local/bin/gentle-ai`
as a symlink to it). Receipt-driven development is enabled globally. Check with:

```sh
cd <any git repo> && gentle-ai review mode status
```

Run it from inside a repo. From a non-repo directory it prints
`off (decided by clone_local)` plus a `git rev-parse` error, which is an
artifact of there being no repository — not the real setting.
