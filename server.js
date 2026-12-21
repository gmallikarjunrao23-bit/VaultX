import { createServer } from "node:http";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { storage } from "./core.js";
import { startBot, lastPoll } from "./telegram.js";
import { rotate } from "./operations.js";
process.umask(0o077);
const { OWNER_ID, BOT_TOKEN, DATA_DIR = ".", PORT = 3000 } = process.env;
if (!BOT_TOKEN || !/^\d{4,16}$/.test(OWNER_ID) || process.env.CLONE_ID)
  throw Error("Set BOT_TOKEN and numeric OWNER_ID for the main bot");
mkdirSync(DATA_DIR, { recursive: true });
const store = storage(join(DATA_DIR, "vault.db"));
const backup = () =>
  rotate(store.db, DATA_DIR, "vault.db").catch((e) =>
    console.error("Backup failed", e.name),
  );
await backup();
setInterval(backup, 3600000).unref();
const bot = await startBot(store, OWNER_ID);
export const server = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.url === "/healthz") {
    res.setHeader("Content-Type", "application/json");
    return res.end(
      JSON.stringify({
        service: "VaultX",
        bot,
        polling: !!lastPoll && Date.now() - lastPoll < 75000,
        mode: "bot-only",
      }),
    );
  }
  res.writeHead(410, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("VaultX is now in Telegram. Send /start to @" + bot + ".");
}).listen(Number(PORT), "0.0.0.0");
