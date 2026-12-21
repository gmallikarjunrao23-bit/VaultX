# VaultX

Telegram file store operated by @DEVILHASHJ. Send /start for the shop, /sell to submit a file, /history for review status, /library to download purchases, /wallet for credits and /buy for Stars. Use /paysupport for payment issues.

## Credits

New accounts get 5 credits once. Daily Bonus gives 1 credit per UTC day. An inviter gets 3 credits once after the friend has claimed twice and at least 24 hours have passed since joining. At most ten referrals qualify per inviter per UTC day. Credits cannot be cashed out.

The initial Stars price is 20 Stars per 100 credits. The bot creates Telegram invoices and applies verified payment updates once. A seller receives the agreed credits once on approval. The owner can also add files directly without collecting a reward.

## Administration

The owner is identified by OWNER_ID. Open /admin in a private chat. Reviewers can approve or reject other people's files. The owner controls listings, pricing, members, balance corrections, purchase refunds, credit rates, announcements, channel requirements and maintenance. Changes require confirmation. A file refund restores the purchase price in credits and removes download access. Telegram Stars refunds are handled separately through Telegram.

## Running the bot

Use Node 24 and one Railway replica. Set BOT_TOKEN and OWNER_ID as private environment variables. Mount a persistent volume at /data. The Dockerfile runs ClamAV and downloads definitions. Uploads stay blocked until signatures are available. Set CHANNEL and CHANNEL_LINK only if a fixed membership requirement is needed. The bot must be an administrator in required channels.

Run npm test and npm run test:telegram for offline checks. The Telegram test uses a temporary database, simulated updates and a local HTTP port. No actual Stars are spent.

Only /healthz is served. Old web links and the HTTP API return 410. The bot restores the Telegram commands menu at startup. If a separate Main Mini App was configured in BotFather, that external setting is independent.

Keep the existing vault.db volume. The first start preserves existing balances, payment receipts, library records and uploaded files. The one-time switch resets reward rates, clears unfinished chat prompts and pauses outstanding broadcasts. Retired game and membership records are inactive. No retroactive credits are issued. Daily SQLite backups are kept for seven days in the volume. Keep an independent off-volume backup.

## Movies

Send /admin and choose Upload movie. Send the title, a poster as a Telegram photo, a description and the movie file in that order. Send the movie as a Telegram video or MP4/MKV document. Check the preview and confirm distribution rights to publish. Back revisits the previous step. Cancel discards the draft. Only the numeric owner can publish movies. The bot reuses Telegram media IDs, so movie availability depends on Telegram retaining the media. Keep the original files separately.

Movies cost 50 credits each by default. Manage movies changes the single price for future purchases or hides a title from new buyers. Send /movies to browse. My Movies allows repeat delivery without another charge. Telegram content protection restricts forwarding and saving. A credit refund revokes repeat delivery.
