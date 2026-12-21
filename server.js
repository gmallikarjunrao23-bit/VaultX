import { scanUpload, rotate } from "./operations.js";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import {
  tick,
  maintenance,
  storage,
  starQuote,
  action,
  snapshot,
  account,
  check,
  Invalid,
  permissions,
  download,
  day,
  date,
} from "./core.js";
import {
  invoiceLink,
  startBot,
  fileNotice,
  member,
  deliver,
  lastPoll,
} from "./telegram.js";
process.umask(0o077);
const preview = process.argv.includes("--preview"),
  {
    BOT_TOKEN,
    OWNER_ID,
    APP_URL,
    CHANNEL,
    CLONE_ID,
    PORT = 3000,
  } = process.env;
if (preview && process.env.NODE_ENV === "production")
  throw Error("Preview unavailable in production");
const dir = preview ? "." : process.env.DATA_DIR || ".";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const configured =
  preview ||
  Boolean(
    BOT_TOKEN &&
    /^[1-9]\d{3,15}$/.test(OWNER_ID) &&
    APP_URL?.startsWith("https://"),
  );
const cloneId = !preview && CLONE_ID;
if (cloneId && !/^[a-f0-9-]{12}$/.test(cloneId))
  throw Error("Invalid CLONE_ID");
const main = cloneId ? storage(join(dir, "vault.db")) : null;
function settings() {
  return main?.run((s) => s.clones.find((c) => c.id === cloneId));
}
const branding = settings();
if (cloneId && branding?.status !== "Approved")
  throw Error("Clone approval required");
const name = preview
  ? "preview.db"
  : cloneId
    ? "clone-" + cloneId + ".db"
    : "vault.db";
const store = storage(join(dir, name)),
  owner = preview ? "" : OWNER_ID;
if (cloneId) {
  store.run((s) => {
    s.isClone = true;
  });
  setInterval(() => {
    const data = store.run((s) => {
      const members = Object.values(s.users).filter((v) => v.joined);
      return {
        members: members.length,
        active: members.filter((v) => v.active > Date.now() - day).length,
        updated: Date.now(),
      };
    });
    main.run((s) => {
      const c = s.clones.find((c) => c.id === cloneId);
      if (c?.status === "Approved") c.stats = data;
    });
  }, 60000).unref();
}
setInterval(() => {
  try {
    store.run((s) => tick(s));
  } catch (e) {
    console.error("Reminder check failed", e.name);
  }
}, 30000).unref();
const limits = new Map();
setInterval(() => limits.clear(), 60000).unref();
let botName = "";
if (!preview) {
  if (configured) botName = await startBot(store, owner, branding, settings);
  else console.warn("Telegram setup pending. All account operations disabled.");
  const save = () =>
    rotate(store.db, dir, name).catch((e) =>
      console.error("Backup failure", e.name),
    );
  save();
  setInterval(save, 3600000).unref();
}
function authenticate(req, res) {
  if (preview) {
    let key = req.headers.cookie?.match(
      /(?:^|; )vault=([a-f0-9-]{36})(?:;|$)/,
    )?.[1];
    if (!key) {
      key = randomUUID();
      res.setHeader(
        "Set-Cookie",
        "vault=" + key + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000",
      );
    }
    return { key, name: "Explorer", ref: req.headers["x-ref"] };
  }
  const params = new URLSearchParams(req.headers["x-telegram"]);
  check(
    params.has("hash"),
    "Close this window and send /app in the bot. Tap Launch Mini App.",
  );
  const hash = Buffer.from(params.get("hash") || "", "hex");
  params.delete("hash");
  params.sort();
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const expected = createHmac("sha256", secret)
    .update([...params].map(([k, v]) => k + "=" + v).join("\n"))
    .digest();
  check(
    hash.length === 32 &&
      timingSafeEqual(hash, expected) &&
      Math.abs(Date.now() / 1000 - Number(params.get("auth_date"))) < 3600,
    "Your login expired or could not be verified. Close this window and send /app for a fresh login.",
  );
  const profile = JSON.parse(params.get("user"));
  return {
    key: String(profile.id),
    name: profile.first_name,
    ref: params.get("start_param"),
  };
}
const files = {
  "/": "public/index.html",
  "/admin": "public/index.html",
  "/icons.js": "vendor/icons.js",
};
for (const name of ["manrope", "space-grotesk"])
  files["/" + name + ".woff2"] = "vendor/" + name + ".woff2";
export const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/healthz") {
      res.setHeader("Content-Type", "application/json");
      return res.end(
        JSON.stringify({
          service: "VaultX",
          bot: botName || undefined,
          polling: Boolean(lastPoll) && Date.now() - lastPoll < 75000,
          mode: preview ? "preview" : configured ? "telegram" : "setup",
        }),
      );
    }
    if (!configured && path === "/api")
      throw new Invalid(
        "VaultX is awaiting Telegram configuration. Please come back after activation.",
      );
    if (path !== "/api") {
      const file = Object.hasOwn(files, path)
        ? files[path]
        : /^\/[a-z0-9-]+\.(png|css|js)$/.test(path)
          ? "public" + path
          : "";
      if (!file || !existsSync(file)) {
        res.writeHead(404);
        return res.end();
      }
      res.setHeader(
        "Content-Type",
        {
          html: "text/html; charset=utf-8",
          js: "text/javascript",
          css: "text/css",
          png: "image/png",
          woff2: "font/woff2",
        }[file.split(".").pop()],
      );
      let data = readFileSync(file);
      if (preview && file.endsWith("html"))
        data = data.toString().replace(/<script src="https:.*?<\/script>/, "");
      return res.end(data);
    }
    check(
      req.method === "POST" &&
        req.headers["content-type"] === "application/json",
    );
    if (cloneId)
      check(settings()?.status === "Approved", "This bot is paused.");
    const { key, name, ref } = authenticate(req, res);
    limits.set(key, (limits.get(key) || 0) + 1);
    check(limits.get(key) <= 100, "Please wait a minute.");
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      check(raw.length <= 7100000, "File too large.");
    }
    const a = JSON.parse(raw);
    if (!preview && key !== owner) {
      const required = store.run((s) => s.channels || []);
      for (const channel of [...(CHANNEL ? [CHANNEL] : []), ...required])
        check(
          await member(key, channel),
          "Join " + channel + " and try again.",
        );
    }
    if (a.op === "invoice") {
      check(!preview, "Open the live Telegram bot to use Stars.");
      const quote = store.run((s) => starQuote(s, key, a));
      const invoice = await invoiceLink(quote);
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ invoice }));
    }
    if (!preview && a.data) {
      store.run((s) => {
        const v = s.users[key];
        check(
          v?.joined &&
            !v.banned &&
            !v.suspended &&
            ["submit", "product", "revision", "broadcast"].includes(a.op),
        );
        if (a.op === "broadcast") check(key === owner);
        if (a.op === "product")
          check(permissions(s, key, owner).includes("review"));
      });
      await scanUpload(a.data, dir);
    }
    const out = store.run((s, db) => {
      const u = account(s, key, name, ref);
      u.owner = owner === key;
      u.active = Date.now();
      check(
        !u.banned && (!maintenance(s) || permissions(s, key, owner).length),
        maintenance(s) || "Account unavailable.",
      );
      if (preview && !u.joined)
        action(s, db, key, owner, {
          rev: 0,
          op: "join",
          lang: "en",
          accept: true,
        });
      if (a.op === "download") {
        const p = s.products.find((p) => p.id === a.id);
        check(p);
        return download(s, db, u, p, permissions(s, key, owner), a.version);
      }
      let message = a.op ? action(s, db, key, owner, a) : "";
      return {
        ...snapshot(s, key, owner),
        botName,
        preview,
        branding: branding
          ? {
              name: branding.name,
              support: branding.support,
              welcome: branding.welcome,
            }
          : null,
        message,
      };
    });
    if (!preview && (a.op === "moderate" || (a.op === "submit" && !a.draft)))
      fileNotice(
        store,
        owner,
        out.u.id,
        a.op,
        a.id || out.message.split(" · ")[1],
      );
    if (!preview && a.op === "checkout") {
      let failed = false;
      for (const productId of a.ids.slice(0, 5)) {
        try {
          const file = store.run((s, db) =>
            download(
              s,
              db,
              s.users[key],
              s.products.find((p) => p.id === productId),
              [],
            ),
          );
          await deliver(key, ...file);
        } catch {
          failed = true;
        }
      }
      out.message =
        failed || a.ids.length > 5
          ? "Order saved · Download remaining files from My Library"
          : "Delivered to your VaultX chat";
    }
    if (Array.isArray(out) && !preview) {
      try {
        await deliver(key, ...out);
      } catch {
        throw new Invalid(
          "Delivery failed. Open the bot chat and retry Download in My Library.",
        );
      }
      res.setHeader("Content-Type", "application/json");
      return res.end(
        JSON.stringify({ message: "Delivered to your private VaultX chat" }),
      );
    }
    if (Array.isArray(out)) {
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="' + out[0] + '"',
      );
      return res.end(out[1]);
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(out));
  } catch (e) {
    if (!(e instanceof Invalid)) console.error(e.name);
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        shortfall: e instanceof Invalid ? e.shortfall : undefined,
        error:
          e instanceof Invalid
            ? e.message
            : "Request failed. Refresh and try again.",
      }),
    );
  }
}).listen(Number(PORT), "0.0.0.0", () =>
  console.log(
    "VaultX " + (preview ? "local preview" : "Telegram") + " • " + PORT,
  ),
);
