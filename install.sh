#!/usr/bin/env bash
# install.sh — link this repo's configuration into the current machine.
#
#   ./install.sh              link everything (asks before touching /usr/local/bin)
#   ./install.sh --dry-run    print what would happen, change nothing
#   ./install.sh --no-system  skip the /usr/local/bin scripts (no sudo needed)
#
# Anything already present is moved into ~/.dotfiles-backup/<timestamp>/ before
# being replaced, so a bad run is always recoverable. Re-running is a no-op once
# the links are in place.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP="$HOME/.dotfiles-backup/$(date +%Y%m%d-%H%M%S)"
DRY_RUN=false
DO_SYSTEM=true

for arg in "$@"; do
	case "$arg" in
	--dry-run) DRY_RUN=true ;;
	--no-system) DO_SYSTEM=false ;;
	-h | --help)
		sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
		exit 0
		;;
	*)
		printf 'install.sh: unknown option %s\n' "$arg" >&2
		exit 2
		;;
	esac
done

say() { printf '  %s\n' "$*"; }
run() { if $DRY_RUN; then say "would: $*"; else "$@"; fi; }

# Move an existing path out of the way, unless it is already our symlink.
backup() {
	local dest="$1"
	[ -e "$dest" ] || [ -L "$dest" ] || return 0
	if [ -L "$dest" ] && [ "$(readlink -f "$dest")" = "$(readlink -f "$2")" ]; then
		say "ok (already linked): $dest"
		return 1
	fi
	run mkdir -p "$BACKUP$(dirname "${dest#"$HOME"}")"
	run mv "$dest" "$BACKUP${dest#"$HOME"}"
	say "backed up: $dest"
	return 0
}

link() {
	local src="$REPO/$1" dest="$2"
	[ -e "$src" ] || {
		say "SKIP (missing in repo): $1"
		return 0
	}
	backup "$dest" "$src" || return 0
	run mkdir -p "$(dirname "$dest")"
	run ln -s "$src" "$dest"
	say "linked: $dest -> $1"
}

echo "dotfiles → $HOME  (repo: $REPO)"
$DRY_RUN && echo "  [dry run — nothing will change]"

echo
echo "Shell and tooling config"
link home/.bashrc "$HOME/.bashrc"
link home/.profile "$HOME/.profile"
link home/.npmrc "$HOME/.npmrc"

echo
echo "SSH"
link home/.ssh/config "$HOME/.ssh/config"
# A symlinked config is fine, but ssh refuses a group/world-writable target.
$DRY_RUN || chmod 600 "$REPO/home/.ssh/config"

echo
echo "User scripts"
link bin/winshot "$HOME/.local/bin/winshot"
link bin/squad-herdr "$HOME/.local/bin/squad-herdr"
link tools/centro-operativo-icon "$HOME/.local/share/centro-operativo-icon"

echo
echo "OpenCode (global instructions, slash commands, team skills)"
link home/.config/opencode/AGENTS.md "$HOME/.config/opencode/AGENTS.md"
for f in "$REPO"/home/.config/opencode/command/*.md; do
	[ -e "$f" ] || continue
	name="$(basename "$f")"
	link "home/.config/opencode/command/$name" \
		"$HOME/.config/opencode/command/$name"
done
for d in "$REPO"/home/.config/opencode/skills/*/; do
	[ -d "$d" ] || continue
	name="$(basename "$d")"
	link "home/.config/opencode/skills/$name" \
		"$HOME/.config/opencode/skills/$name"
done

echo
echo "Engram project resolution"
link engram/projects.config.json "$HOME/projects/.engram/config.json"

echo
echo "System scripts (/usr/local/bin)"
if ! $DO_SYSTEM; then
	say "skipped (--no-system)"
elif [ "$(id -u)" -ne 0 ] && ! sudo -n true 2>/dev/null; then
	say "needs sudo and none available non-interactively — run:"
	say "  sudo ln -sf $REPO/bin/claude-session{,-mac,-windows} /usr/local/bin/"
else
	for s in claude-session claude-session-mac claude-session-windows; do
		run sudo ln -sf "$REPO/bin/$s" "/usr/local/bin/$s"
		say "linked: /usr/local/bin/$s"
	done
fi

echo
if [ -d "$BACKUP" ]; then echo "Replaced files are in $BACKUP"; fi
cat <<'EOF'

Not handled here — see docs/machine-setup.md:
  * node/npm under ~/.local (installed with `n`); ~/.npmrc pins that prefix
  * Claude Code native install (`claude install latest`)
  * Tailscale, and the host aliases ~/.ssh/config depends on
  * Python + Pillow, only needed to regenerate the desktop icon
Paths inside winshot and claude-session* are machine-specific. Check them.
EOF
