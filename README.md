# Medical store compliance website

Public website for a licensed medical store or hospital pharmacy, with a staff admin panel. It follows the reported checklist for UP FSDA Circular FSDA/OC/2026-27/3208. The original circular was not available when this was built, so confirm the format with your district Drug Inspector.

## Start

1. Double-click `start.bat`, or run `npm install` and then `npm start`.
2. Open http://localhost:3000 for the website.
3. Open http://localhost:3000/admin. The first time, enter the setup code shown in the server window and choose a password.

## Before going live

1. Work through the Checklist page in admin. Replace all sample data, then untick the sample notice.
2. Buy the domain in the pharmacy's or owner's name.
3. Put it online with GitHub Pages, or on your own server. Both are explained below.
4. In admin, open "Website and design". Enter the https:// address, choose a design, and turn off the design switcher.
5. Print the counter poster and test the QR code on more than one phone.

## Host it on GitHub Pages

GitHub Pages serves fixed files, so the admin panel stays on your own PC and only the public pages go online.

1. Run `start.bat` and make your changes in admin. This includes the weekly stock list.
2. Press "Update public website" in admin, or double-click `publish-website.bat`. Both write the public pages to `docs` and push them to GitHub.
3. The website changes a minute or two later: https://bharatydv.github.io/Medical-store-/

Do this after every change in admin, not only stock. The `data` folder is never sent to GitHub, so back it up. Anything published, including photos, stays in the public repository's history even after you remove it from the site.

If you move to your own domain, set it in the repository's Pages settings, enter it in admin under "Website and design", and print a new poster.

## Put it on a server (only if you need admin online)

These steps are for an Ubuntu or Debian VPS. The files are in `deploy`.

1. Point the domain's DNS A record at the server. Open ports 80 and 443 only.
2. Install Node.js 20 or newer (check with `node --version`) and [Caddy](https://caddyserver.com/docs/install).
3. Copy this project, without `node_modules` or `data`, to `/opt/medical-store`. Run `npm ci --omit=dev` there.
4. Create the user: `sudo useradd --system --shell /usr/sbin/nologin medstore`
5. To bring over details you already entered, stop the local server and copy the contents of `data` to `/var/lib/medical-store/data`. Then run `sudo chown -R medstore: /var/lib/medical-store`.
6. Copy `deploy/medical-store.service` to `/etc/systemd/system/`, then run `sudo systemctl enable --now medical-store`.
7. Put your domain in `deploy/Caddyfile`, copy it to `/etc/caddy/Caddyfile`, then run `sudo systemctl reload caddy`. Caddy gets the HTTPS certificate itself.
8. If this is a fresh setup, read the setup code with `sudo journalctl -u medical-store` and open `/admin` on your domain.

If you use nginx instead, pass `Host`, `X-Forwarded-Proto` and `X-Forwarded-For`. Without `X-Forwarded-For`, all visitors share one limit on wrong passwords. Allow uploads of 12 MB.

## Every week

Admin, Weekly stock: upload the Excel or CSV file (or paste from Excel), check the draft, then publish. Each publish saves a dated copy in `data/archive/`. Then press "Update public website".

GitHub emails the repository owner each morning once a published list is 6 days old, until it is updated. This starts after the sample notice is off, and needs Actions emails turned on in your GitHub notification settings.

## Labels, services and help

In the stock draft, choose schedule H, H1 or X to show "Prescription needed", and mark low-cost generics. Uploaded files can have "Schedule" and "Low-cost generic" columns. Services, shop photos and complaint contacts are under "Services and help". Empty parts stay hidden.

## Billing software

Have the software export stock as .xlsx or CSV into `import/main` (or `import/<page address>` for another store). Admin then offers to load it. If you turn on automatic publishing, new files are checked and published within about a minute while the server is running. Files with errors, or with less than half the current number of items, wait for you.

## Staff logins

The owner signs in with only a password. Add staff under "Website and design". Staff can update stock, see alerts and send updates to the public website, but cannot change licence details, pharmacists or settings.

## Backups

Everything is in the `data` folder. While running, the server copies it once a day to `backups`, next to `data`, and keeps the latest 30. Copy `backups` to another computer or drive every week, or set `BACKUP_DIR` to a folder on another drive, because a backup on the same disk is lost if that disk fails. Keep backups private.

To restore, stop the server, replace the contents of `data` with the contents of one dated backup folder, and start again.

`PORT`, `HOST`, `DATA_DIR` and `BACKUP_DIR` can be set as environment variables. If the password is lost, stop the server, set `"auth"` to `null` in `data/db.json` and start again to get a new setup code.
