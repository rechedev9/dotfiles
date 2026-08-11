# Omarchy handoff — desktop PC (fragforge-pc)

Written 2026-08-06 from the Windows side, right before installing Omarchy as a
dual boot on the desktop. Read this on first boot into Omarchy — it has the
context, the hardware gotchas, and the setup checklist.

## What happened and why

- Goal: dual boot on the desktop. **Windows stays for gaming** (Samsung 990 PRO
  1TB), **Omarchy is the Linux dev environment** (Kingston SNV3S2000G 2TB),
  focused on Claude Code / AI-assisted work.
- Chose **official Omarchy (omarchy-3.8.4.iso)** over CachyOS+Omarchy: the
  CachyOS combo is a community script with known friction (`omarchy-update`
  mis-detects custom kernels, separate NVIDIA fixes needed), and CachyOS's
  selling point is gaming performance, which lives on Windows here.
- The 2TB disk previously held only an NTFS "Datos" volume with a ~50 GB
  SteamLibrary (no Linux was actually installed there, despite memories of a
  CachyOS install — that was just an ISO sitting on the Ventoy USB).
- USB was re-flashed with Rufus (GPT / UEFI non-CSM, DD mode) because the
  Omarchy ISO has known boot problems under Ventoy
  (basecamp/omarchy#1814, discussion #5390).

## Hardware map and Linux notes

| Component | Detail | Linux note |
|---|---|---|
| CPU | AMD Ryzen 7 9800X3D | Fully supported. Has an active Radeon iGPU — if Hyprland ever black-screens, make sure the monitor is on the RTX 5080; last resort: disable iGPU in BIOS. |
| GPU | NVIDIA RTX 5080 (Blackwell) | Installer auto-installs the nvidia-open 580xx driver series (correct for Blackwell). Verify with `nvidia-smi`. |
| RAM | 2×16 GB Corsair Vengeance DDR5-6000 CL36, **EXPO active** | Windows has a history of hard freezes (nvlddmkm, 3× in July 2026) with EXPO/GPU hardware as the prime suspect. **If Omarchy also freezes, that confirms hardware** — try disabling EXPO in BIOS as the next diagnostic step. |
| Board | MSI MAG X870 Tomahawk WiFi (MS-7E51), BIOS 1.A90 (2026-05) | Secure Boot must stay **off** for Omarchy. Side effect: Riot Vanguard games (Valorant/LoL) won't run on the Windows side while it's off. Overwatch/Steam unaffected. |
| Ethernet | Realtek PCIe 2.5GbE | Works out of the box (r8125/r8169). |
| WiFi | Qualcomm FastConnect 7800 (Wi-Fi 7) | ath12k driver, supported on recent kernels + linux-firmware. Ethernet is the primary connection anyway. |
| Disk 0 | Samsung 990 PRO 1TB — **Windows. Do not touch.** | |
| Disk 1 | Kingston SNV3S2000G 2TB — Omarchy target | Old SteamLibrary lived here (moved to C: or re-download). |

## Dual boot behavior

- Omarchy installs the **Limine** bootloader on the Kingston disk. Intended
  experience: power on → Limine menu → pick Omarchy or Windows.
- For that, the BIOS boot order must have the **Kingston (Limine) entry first**.
- Known issue (basecamp/omarchy#1401): the Windows entry may be missing from
  the menu after install. Fix from Omarchy: run `limine-scan`, reboot.
  Meanwhile, **F11** at power-on is the firmware boot menu — Windows is always
  reachable there.
- Windows Update occasionally puts "Windows Boot Manager" back on top of the
  boot order. Fix in BIOS (Settings → Boot), not a reinstall-level problem.

## First-boot checklist

1. Network: Ethernet should just work; `ping github.com`.
2. Clock fix so Windows and Linux stop fighting over the RTC:
   `sudo timedatectl set-local-rtc 1 --adjust-system-clock`
   (chosen approach: Linux uses local RTC; Windows stays untouched).
3. `omarchy-update` to get current.
4. `nvidia-smi` to confirm the driver landed.
5. Claude Code: check Omarchy's install menu first (it ships dev/AI tooling);
   otherwise `curl -fsSL https://claude.ai/install.sh | bash`, then `claude`
   to log in.
6. `gh auth login` (account **rechedev9**, HTTPS protocol — same as the
   Windows and lenovo setups).
7. Tailscale: install, `sudo tailscale up` — joins the tailnet where
   `lenovo-server` (pop-os, the agent centro operativo) lives. Copy the host
   aliases from `home/.ssh/config` in this repo, adjusted for this machine.
8. Clone this repo. **Do not run `install.sh` blindly** — everything under
   `home/` and `bin/` is written for pop-os (lenovo-server) with hardcoded
   paths (`/home/luisreche/...`). Cherry-pick, don't symlink wholesale.
9. Git identity: `git config --global user.name` / `user.email` (personal:
   you@example.com).

## Things Windows-side Claude already handled

- Fast Startup: already disabled (good for dual boot).
- BitLocker: not enabled — no recovery-key risk from disabling Secure Boot.
- Rufus USB: omarchy-3.8.4.iso written in DD mode, GPT/UEFI.

## SwarmForge squad + Herdr + OpenCode (added 2026-08-11)

On this Omarchy desktop, multi-agent fleets use:

- OpenCode agent **orchestrator** (not build/plan)
- SwarmForge branch **squad** with Herdr session backend
- OpenCode harness + xAI Grok (`SWARMFORGE_OPENCODE_MODEL=xai/grok-4.5`)

See **[docs/squad-herdr-opencode.md](squad-herdr-opencode.md)** for architecture,
env, `squad-herdr` helper, and install paths. Link with `./install.sh` (or
cherry-pick the `home/.config/opencode`, `home/.config/swarmforge`, and
`bin/squad-herdr` entries).

## Open items

- [ ] SteamLibrary on the 2TB disk: move via Steam (Settings → Storage) or
      accept re-downloading (~50 GB) — must happen **before** the installer
      wipes the disk.
- [ ] Disable Secure Boot in BIOS (Settings → Advanced → Windows OS
      Configuration → Secure Boot).
- [ ] After install: `limine-scan` if Windows is missing from the boot menu.
- [ ] Decide whether this repo grows a proper `omarchy/` config tree once the
      machine is set up (it is pop-os-specific today).
