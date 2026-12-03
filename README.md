<div align="center">

# VolyxHost Panel Installer

**One command to get the VolyxHost game panel: Pterodactyl, Blueprint, every extension and the VolyxHost theme.**

![Pterodactyl](https://img.shields.io/badge/Pterodactyl-1.15.1-5868b7?style=for-the-badge)
![Blueprint](https://img.shields.io/badge/Blueprint-beta--2026--08-8b97ff?style=for-the-badge)
![OS](https://img.shields.io/badge/Ubuntu%2022.04%20%7C%2024.04%20%C2%B7%20Debian%2011%20%7C%2012-3ecf8e?style=for-the-badge)

</div>

---

## Quick start

On the server, as **root**:

```bash
git clone https://github.com/kirankiran1234/volyxhost-installer.git /opt/volyxhost-installer
bash /opt/volyxhost-installer/install.sh
```

Or in one line (public repository):

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/kirankiran1234/volyxhost-installer/main/install.sh)
```

You get a menu:

```
╭─ What would you like to do? ─────────────────────────────────────╮
│ [1] Full install    new server: Pterodactyl + everything         │
│                     panel, Blueprint, extensions, theme          │
│                                                                  │
│ [2] Theme only      existing panel: theme + extensions           │
│                     backs the panel up first                     │
├──────────────────────────────────────────────────────────────────┤
│ [3] Theme on / off  [4] Restore a backup  [0] Exit               │
╰──────────────────────────────────────────────────────────────────╯
```

## The two options

### 1 · Full install (fresh server)

Builds the whole VolyxHost panel from nothing:

| Step | What happens |
| --- | --- |
| Panel | PHP 8.3, MariaDB, Redis, Nginx, Composer, **Pterodactyl 1.15.1**, database, admin account, queue worker, cron |
| SSL | Free Let's Encrypt certificate when you use a domain (falls back to http:// if DNS isn't ready) |
| Wings *(optional)* | Docker + Wings, a "Local node" created and connected automatically, game ports 25565–25575 |
| Blueprint | **Blueprint beta-2026-08** (the version the theme was built on) |
| Extensions | All 14 extensions in one go: Nebula, Console Logs, Player Manager, Plugin Manager, Night Admin, Player Listing, Resource Manager, Server Importer, Server Splitter, Simple Footers, Subdomains, Version Changer, Votifier Tester, VolyxHost AI |
| Theme | Everything VolyxHost: the Bisect-style skin, dashboard cards, console, File Manager, Plugins & Jar pages, Server Properties, MOTD Maker, Server Icon, Performance, support tickets, Bin, server timer, backups, announcements, logos |

It asks only for your domain, an email, the admin username/password (or makes one) and whether you want SSL and Wings. At the end it prints the panel link and login, and saves them to `/root/volyxhost-panel.txt` (readable by root only).

### 2 · Theme only (existing Pterodactyl panel)

Adds Blueprint (if missing), the extensions and the VolyxHost theme to a panel you already run.

* Takes a **full backup first** (panel files + database) in `/root/volyxhost-backups/<date>/`.
* Built for Pterodactyl **1.15.1**. On another version it warns you and asks before continuing.
* Undo at any time with option 4 (`--restore`).

### Extras

| Command | Does |
| --- | --- |
| `bash install.sh --toggle` | Switch the theme off (old look back instantly, files kept) or on again |
| `bash install.sh --restore` | Put the panel back from a backup made by option 2 (database restore is optional) |
| `bash install.sh --dry-run` | Show every step without changing anything |
| `--extensions <file>` | Use an extension bundle from another path |
| `--ext-repo <owner/repo>` | Download the extension bundle from a private GitHub repo (prompts for a token, hidden) |
| `--free-panel` | Use the VolyxHost Free Panel logo & watermark (can also be run alone on an existing panel) |
| `--panel-dir <path>` | Panel not in `/var/www/pterodactyl` |
| `--yes` | Answer "yes" to the confirmations |

Everything is logged to `/var/log/volyxhost-installer.log`.

## Before you start: your extension bundle

Most of the extensions are **paid / third-party** (Nebula, Version Changer, …), so they are **not stored in this repository**. You already own them on your current VolyxHost panel. Export them once:

```bash
# on your existing VolyxHost panel
bash /opt/volyxhost-installer/tools/export-extensions.sh
# → /root/volyxhost-extensions.tar.gz
```

Copy that file to the new server's `/root/` (or into this folder's `extensions/`), or push it to a private GitHub repo and pass `--ext-repo <owner/repo>`, then run the installer. The bundle contains:

* the `.blueprint` archives of the extensions you own,
* VolyxHost's changes to those extensions (sidebar, login page, plugin and player managers, …),
* the look settings (Nebula colours/links, panel name).

It never contains secrets: API keys, Cloudflare/Google tokens, WHMCS or database passwords stay on the old server. Keep the bundle private, and use it only on servers your extension licences cover.

Without a bundle, option 1 still installs Pterodactyl and Blueprint, and tells you to run option 2 once the bundle is there.

## What's in this repository

```
install.sh                    the installer (menu + flags)
lib/
  ui.sh                       colours, banner, boxes, spinners, prompts
  core.sh                     versions, paths, helpers
  panel.sh                    option 1: Pterodactyl + Nginx + SSL
  wings.sh                    optional Wings + automatic node
  volyx.sh                    Blueprint, extensions, theme, backups
payload/
  overlay/                    VolyxHost's own panel files (151 files), copied over the panel
  overlay-files.txt           the list of those files
  own-extensions/             VolyxHost AI (volyxai.blueprint) + its changes
tools/
  export-extensions.sh        builds your private extension bundle
  refresh-payload.sh          updates payload/ from a live panel (maintainers)
extensions/                   put your bundle here (git-ignored)
```

## Updating the theme

Change the theme on your live panel, then on that server:

```bash
cd /opt/volyxhost-installer && bash tools/refresh-payload.sh && git diff --stat
git commit -am "Update theme" && git push
```

Every new install then gets the update.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| A step shows **✖** | The last 15 log lines are printed. The full log is `/var/log/volyxhost-installer.log`. Fix the cause and run the installer again: finished parts are skipped. |
| SSL failed | Point the domain's A record to the server, then `certbot --nginx -d your.domain` and set `APP_URL=https://…` in `/var/www/pterodactyl/.env`. |
| Build runs out of memory | The installer adds a 4 GB swap file automatically when RAM + swap is under 4 GB. Check `free -h`. |
| Theme looks off after an update | `bash install.sh --toggle` twice, or `php artisan view:clear` in the panel folder. |
| Want the old look back | `bash install.sh --toggle` (instant) or `bash install.sh --restore` (files from the backup). |

## Credits

* [Pterodactyl](https://pterodactyl.io) (MIT) · [Blueprint](https://blueprint.zip) by prpl.wtf
* Third-party extensions belong to their authors and are not included here.
* VolyxHost theme, tools and installer © VolyxHost.
