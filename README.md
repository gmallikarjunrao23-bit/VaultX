# VaultX

Discover • Earn • Grow • Trade

Owner and support [@DEVILHASHJ](https://t.me/DEVILHASHJ)

This is a working pilot. See [STATUS.md](STATUS.md) for coverage and release gaps. Vault Coins are virtual platform rewards. There is no cash value, withdrawal system or investment return.

## Local preview

Use Node.js 24 or later and npm. Runtime fonts and icons are distributed with their licenses in vendor/. npm ci installs the tools used for tests and formatting. From the extracted project root run

```sh
npm ci
npm run preview
```

Open http://localhost:3000. The preview creates one Explorer account per browser cookie with the 50 VC welcome credit. It skips Telegram onboarding and uses preview.db. No preview account has administrator access. Treat this mode as a private development service. Anyone with network access can create accounts. Do not put real customer data in it or expose preview mode as a production deployment.

Try a daily check-in, buy a 25 VC Telegram Reminder Bot, then download it again in My Library. Try the free Vault Island wallpaper. You can test the Basic Plant immediately with the initial balance if you plant before spending it. The starter dashboard credits are per account, and the seeded catalog has no artificial activity. All four starter products are included in the source distribution. The reminder script needs its own Telegram bot token if you choose to run it.

## Railway

Use the supplied Dockerfile and railway.json. Keep one replica and mount a persistent volume at /data. Set DATA_DIR=/data, NODE_ENV=production, PORT=3000 and APP_URL to the exact HTTPS service origin. Route the Railway public domain to port 3000. Add OWNER_ID and BOT_TOKEN through Railway Variables and seal the token. Keep the project and repository private.

The health check at /healthz distinguishes setup, preview and Telegram modes. Setup mode locks the API while Telegram configuration is incomplete. A successful setup check alone does not verify polling or delivery. In production preview mode cannot start. Check the real bot in Telegram before inviting users.

The container runs the app as the node user. It updates ClamAV signatures at startup and every six hours in the mounted directory. Uploads fail closed until a current signature database is available. Virus definitions and scanning can require substantial extra memory and disk. Confirm sufficient headroom on Railway and monitor the update logs. Outside Docker provision clamscan on PATH and populate DATA_DIR/signatures. Preview skips the antivirus. Do not use it for untrusted files.

The worker attempts an integrity-checked SQLite backup at startup and hourly when the last copy is over 24 hours old. The seven latest automatic copies are retained on the same volume. Add independent off-volume backups before launch. Store only the allowlisted code from the archive in Git. Never push operational data.

## Telegram deployment

1. Create a bot through BotFather. Use a secret manager for BOT_TOKEN and never paste the token into a support ticket, source file, clone form or chat. Set OWNER_ID to the independently verified permanent numeric Telegram user ID of @DEVILHASHJ. A username confers no authority. The bot's /id command reports the caller's numeric ID. Verify the account before live deployment.
2. Provision persistent storage, a private writable working directory and a public HTTPS origin with a reverse proxy to PORT (default 3000). Use a dedicated origin without a path prefix. Allow the Telegram WebView to frame it and preserve the X-Telegram request header. Do not log headers or request bodies. Set the request size limit just above 7.1 MB. Never serve the project directory statically.
3. Set APP_URL to that origin. Optionally set CHANNEL to an @channel name or numeric channel identifier with CHANNEL_LINK for its invite. Give the bot channel administrator rights. The platform owner can add up to five more public channel requirements in Controls.
4. Run npm start with BOT_TOKEN, OWNER_ID, APP_URL and optional variables exported in the process environment. This project does not automatically load a .env file. Use a single polling worker per bot with no active webhook. Set the bot menu button to the HTTPS origin in BotFather if desired. Test /start and /admin in a private conversation. The owner must complete registration too.
5. Open /admin via its private Telegram button. The /admin web route uses the same authenticated Telegram session. Direct unauthenticated browser visits cannot log in. Signed Mini App data expires after one hour. Reopen through Telegram to renew. Confirm the tests below and review the readiness items in STATUS.md before accepting real uploads.
6. Telegram delivery uses sendDocument. Start the bot first and keep its chat available. A checkout commits entitlements before delivery. The first five items are sent automatically. Download additional items or retry failed sends from My Library at no additional cost.

## Clone provisioning

Elite members register a bot username, brand, greeting and support handle. No credential goes through the UI. An operator must independently verify the applicant's BotFather ownership and record the decision in Clones. Approval alone does not create a hosted service.

For an approved clone, run a separate operator-managed process from the same working directory with its own secure BOT_TOKEN, PORT, HTTPS APP_URL, and CLONE_ID set to the registration ID. Keep OWNER_ID set to the platform owner's numeric ID. Never give a clone customer filesystem, environment or process access. The worker checks getMe against the approved username and checks the main database for approval. Its data lives in clone-ID.db. The shared starter catalog is initialized independently. Third-party submissions and balances stay instance-local. Aggregate counts sync every minute. Pause, suspension or deletion blocks access. Stop the worker and retire its credentials separately on decommission. Historical data is retained for operator review.

## Accounting and operations

- All check-in and event days use UTC. The weekly mission starts on Monday. A referral needs two check-ins and an account age of at least 24 hours. At most ten qualifications per inviter per UTC day are paid. Above the cap, a future check-in can qualify.
- Default Pro and Elite prices are 350 and 900 VC per 30 days. The corresponding check-in extras are 5 and 10. Additional plots cost 200 VC each, with a maximum of five extra plots. Watering removes 30 minutes per day. Boosts remove 25% of remaining time. Approved sellers receive one agreed publication payout, with no automatic per-sale royalty.
- Integer VC only. Discounts round each item up to a whole VC. Balances and transaction records commit together. Revisions reject duplicate and stale submissions. Refunds revoke the receipt's access and remove the review. A delivered copy cannot be remotely recalled. A scheduled gift reserves funds or inventory until claim or seven-day expiry. Frozen accounts must be unfrozen before returned VC can post.
- Telegram transport is in telegram.js. server.js authenticates and serves the API and local assets. core.js holds transaction rules and projections. public/app.js renders both interfaces. Notifications and campaigns use the inbox by default. Owners can opt a campaign into Telegram delivery and add a button or an attachment. To save a Telegram photo, video or document for a broadcast, privately send it to the bot from the owner account with /media as the caption. Refresh the admin dashboard and select the saved reference. Only approve a campaign when its target and contents are verified. Delivery counts distinguish successful and failed or uncertain sends. Uncertain deliveries are not retried automatically. A 30-second worker processes scheduling while the service is running.
- Run npm run backup for vault.db or node backup.js preview.db for the preview. Use the clone database filename for each clone. Copies are timestamped and checked with SQLite integrity_check. Protect and encrypt backup storage. Test recovery in a separate directory. For recovery stop all workers, preserve the current database with its WAL and SHM files together, then copy the verified backup to a clean directory under its original database name. Restart only after verifying the data and configuration.

## Verification

```sh
npm ci
npm test
npm run test:telegram
```

For integration checks, start a disposable preview in a separate directory. The HTTP test creates a real local preview order. The UI test uses an in-memory API fixture and Chromium. Set CHROME if Chromium is outside /usr/bin/chromium. Set TEST_URL for any port other than 3000.

```sh
node tests/http.js
npm run test:ui
```

No production credentials, operational databases, backups or browser sessions are included in the archive.
