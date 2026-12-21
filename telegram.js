import {
  account,
  precheckout,
  settleStars,
  action,
  snapshot,
  permissions,
  check,
  Invalid,
  day,
} from "./core.js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
const { APP_URL, CHANNEL, CHANNEL_LINK, BOT_TOKEN } = process.env;
async function api(method, body) {
  const form = body instanceof FormData;
  const res = await fetch(
    "https://api.telegram.org/bot" + BOT_TOKEN + "/" + method,
    {
      method: "POST",
      headers: form ? {} : { "Content-Type": "application/json" },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(40000),
    },
  );
  const r = await res.json();
  if (!r.ok) throw new Error(method);
  return r.result;
}
export async function invoiceLink(quote) {
  try {
    return await api("createInvoiceLink", quote);
  } catch {
    throw new Invalid("Could not open Telegram Stars. Retry in My Wallet.");
  }
}
export async function member(user_id, channel = CHANNEL) {
  if (!channel) return true;
  const m = await api("getChatMember", { chat_id: channel, user_id });
  return (
    ["creator", "member", "administrator"].includes(m.status) || m.is_member
  );
}
const sections =
  "market sell farm wallet daily box missions spin refer redeem library wish seller profile leaders teams premium gift clone more support settings".split(
    " ",
  );
const labels = {
  en: "Marketplace|Sell Files|My Farm|My Wallet|Daily Rewards|Mystery Box|Mission Centre|Lucky Spin|Refer & Earn|Redeem Code|My Library|Wishlist|Seller Hub|My Profile|Leaderboard|Team Centre|Premium|Gift Centre|Clone Bot|More Features|Support|Settings",
  te: "మార్కెట్|ఫైళ్లు అమ్మండి|నా తోట|నా వాలెట్|రోజువారీ బహుమతులు|మిస్టరీ బాక్స్|మిషన్లు|లక్కీ స్పిన్|ఆహ్వానించండి|కోడ్|నా లైబ్రరీ|కోరికలు|విక్రేత కేంద్రం|నా ప్రొఫైల్|ర్యాంకులు|జట్లు|ప్రీమియం|బహుమతులు|క్లోన్ బాట్|మరిన్ని|సహాయం|సెట్టింగులు",
  hi: "बाज़ार|फ़ाइल बेचें|मेरा खेत|वॉलेट|दैनिक इनाम|मिस्ट्री बॉक्स|मिशन|लकी स्पिन|आमंत्रण|कोड|लाइब्रेरी|पसंद|विक्रेता केंद्र|प्रोफ़ाइल|रैंकिंग|टीम|प्रीमियम|उपहार|क्लोन बॉट|और विकल्प|सहायता|सेटिंग्स",
};
const emoji =
  "🛍 📤 🌱 💰 🎁 🎲 🎯 🎡 👥 🎟 📦 ❤️ 🏪 📊 🏆 🤝 👑 🎁 🤖 🚀 🛟 ⚙️".split(" ");
const cb = (text, callback_data) => ({ text, callback_data });
const web = (text, path) => ({
  text,
  web_app: { url: APP_URL.replace(/\/$/, "") + path },
});
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export let lastPoll = 0;
export async function startBot(store, owner, branding, settings) {
  const me = await api("getMe", {}),
    recent = new Map();
  if (branding && me.username.toLowerCase() !== branding.bot)
    throw Error("Clone identity does not match the approved bot");
  const brand = esc(branding?.name || "VaultX");
  async function handle(update) {
    if (update.pre_checkout_query) {
      const q = update.pre_checkout_query;
      const ok =
        (!branding || settings()?.status === "Approved") &&
        store.run((s) => precheckout(s, q));
      return api("answerPreCheckoutQuery", {
        pre_checkout_query_id: q.id,
        ok,
        ...(!ok
          ? {
              error_message:
                "Invoice unavailable. Open a new invoice in My Wallet.",
            }
          : {}),
      });
    }
    const payment = update.message;
    if (
      payment?.chat.type === "private" &&
      (payment.successful_payment || payment.refunded_payment)
    ) {
      const receipt = store.run((s) => settleStars(s, payment));
      if (receipt)
        await api("sendMessage", {
          chat_id: payment.chat.id,
          text: receipt,
        }).catch(() => console.error("Receipt delivery failed"));
      return;
    }
    if (branding && settings()?.status !== "Approved") return;
    const q = update.callback_query,
      m = q?.message || update.message;
    if (!m || m.chat.type !== "private") return;
    const key = String(m.chat.id);
    if (q)
      await api("answerCallbackQuery", { callback_query_id: q.id }).catch(
        () => {},
      );
    if (Date.now() - (recent.get(key) || 0) < 500) return;
    recent.set(key, Date.now());
    const send = (text, rows = []) =>
      api(q ? "editMessageText" : "sendMessage", {
        chat_id: key,
        message_id: q?.message.message_id,
        text,
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: rows },
      });
    const [cmd, ref] = m.text?.split(" ") || [];
    const [op, arg] = q?.data.split(":") || [];
    const u = store.run((s) => {
      let v = account(s, key, m.from.first_name, cmd === "/start" ? ref : null);
      v.owner = key === owner;
      return v;
    });
    if (!q && key === owner && m.caption === "/media") {
      const type = ["photo", "video", "document"].find((k) => m[k]);
      if (!type)
        return send("Use /media as a photo, video or document caption.");
      const ref = type + "-" + randomUUID().slice(0, 8);
      store.run((s) => {
        (s.media ??= {})[ref] = {
          type,
          file: (type === "photo" ? m.photo.at(-1) : m[type]).file_id,
        };
        s.audit.unshift({
          actor: u.id,
          t: Date.now(),
          details: { op: "media", ref },
        });
      });
      return send("Saved · " + ref + " · Choose in /admin → Broadcast.");
    }
    if (cmd === "/paysupport")
      return send(
        "⭐ VaultX payment support\nContact @DEVILHASHJ with your receipt ID, Stars amount and date. Never share passwords or verification codes.",
        [[web("Open support", "/?page=support")]],
      );
    if (cmd === "/id") return send("Telegram ID · <code>" + key + "</code>");
    if (u.banned) return send("Contact @DEVILHASHJ");
    if (!u.joined && !["lang", "accept"].includes(op)) {
      if (!q) {
        const form = new FormData();
        form.set("chat_id", key);
        form.set(
          "photo",
          new Blob([readFileSync("public/hero.png")], { type: "image/png" }),
          "vault.png",
        );
        await api("sendPhoto", form).catch(() => {});
      }
      return send(
        "<b>" +
          brand +
          "</b> · " +
          esc(branding?.welcome || "") +
          " Discover • Earn • Grow • Trade\n\nWelcome, " +
          esc(u.name) +
          "!\nChoose a language · భాష · भाषा",
        [
          [
            cb("English", "lang:en"),
            cb("తెలుగు", "lang:te"),
            cb("हिन्दी", "lang:hi"),
          ],
        ],
      );
    }
    if (key !== owner)
      for (const channel of [
        ...(CHANNEL ? [CHANNEL] : []),
        ...store.run((s) => s.channels || []),
      ]) {
        if (!(await member(key, channel)))
          return send("Join our community to continue.", [
            [
              {
                text: "Join channel",
                url:
                  (channel === CHANNEL && CHANNEL_LINK) ||
                  "https://t.me/" + channel.slice(1),
              },
            ],
            [cb("Verify", q?.data || "home")],
          ]);
      }
    if (op === "lang") {
      const text = {
        en: "Share only authorized products. VC have no cash value or withdrawals. We store Telegram ID, profile, files and activity for service and fraud prevention.",
        te: "అనుమతి ఉన్న ఫైళ్లను మాత్రమే పంచుకోండి. VCకి నగదు విలువ లేదు. సేవలు, మోసాల నివారణ కోసం మీ టెలిగ్రామ్ ఐడీ, ప్రొఫైల్, ఫైళ్లు, కార్యకలాపాలు భద్రపరుస్తాము.",
        hi: "सिर्फ़ अधिकृत फ़ाइलें साझा करें। VC को नकद में नहीं बदला जा सकता। सेवा और धोखाधड़ी की रोकथाम के लिए हम आपकी टेलीग्राम आईडी, प्रोफ़ाइल, फ़ाइलें और गतिविधि सहेजते हैं।",
      };
      return send("<b>VaultX · Terms</b>\n" + text[arg] + "\n@DEVILHASHJ", [
        [
          cb(
            { en: "Accept & continue", te: "అంగీకరిస్తున్నాను", hi: "स्वीकार करें" }[
              arg
            ],
            "accept:" + arg,
          ),
          cb("Back", "home"),
        ],
      ]);
    }
    let note = "";
    try {
      const state = store.run((s, db) => {
        if (op === "accept" && !u.joined)
          note =
            action(s, db, key, owner, {
              op: "join",
              rev: u.rev,
              accept: true,
              lang: arg,
            }) +
            "\nStart by checking in, then plant a seed or visit the market.";
        if (["daily", "spin", "box", "harvest"].includes(op))
          note = action(s, db, key, owner, { op, rev: +arg, id: "all" });
        return snapshot(s, key, owner);
      });
      if (cmd === "/start" && ref?.startsWith("gift_")) {
        const gift = state.gifts.find(
          (g) =>
            g.id === ref.slice(5) && g.to === u.id && !g.claimed && !g.returned,
        );
        return send(
          gift
            ? "Gift from " + gift.from + " · " + esc(gift.message)
            : "Gift unavailable or not yet delivered.",
          [[web("Gift Centre", "/?page=gift")]],
        );
      }
      if (cmd === "/start" && ref?.startsWith("user_")) {
        const v = state.profiles.find((v) => v.id === ref.slice(5));
        return send(
          v
            ? esc(v.name) + " · " + v.tier + " · " + v.xp + " XP"
            : "Private profile",
          [
            [
              v
                ? web("View profile", "/?page=member~" + v.id)
                : web("VaultX", "/"),
            ],
          ],
        );
      }
      if (cmd === "/buy")
        return send(
          "⭐ Buy Vault Coins · " +
            (state.starRate
              ? state.starRate + " Stars per 100 VC"
              : "Sales paused"),
          [[web("My Wallet", "/?page=wallet")]],
        );
      if (cmd === "/admin")
        return send(
          state.admin ? "VaultX • Administration" : "Access denied",
          state.admin ? [[web("Control centre", "/admin")]] : [],
        );
      const v = state.u,
        names = labels[v.lang].split("|"),
        rows = [[web("⚡ VaultX", "/")]];
      for (let i = 0; i < sections.length; i += 2)
        rows.push(
          sections
            .slice(i, i + 2)
            .map((x, j) =>
              web(emoji[i + j] + " " + names[i + j], "/?page=" + x),
            ),
        );
      if (branding)
        for (const row of rows) {
          const i = row.findIndex((x) => x.web_app?.url.endsWith("page=clone"));
          if (i >= 0) row.splice(i, 1);
        }
      rows.push(
        [
          cb("Check in", "daily:" + v.rev),
          cb("Harvest all", "harvest:" + v.rev),
        ],
        [cb("Free spin", "spin:" + v.rev), cb("Open box", "box:" + v.rev)],
      );
      return send(
        "<b>" +
          brand +
          "</b> · " +
          { en: "Welcome", te: "స్వాగతం", hi: "स्वागत है" }[v.lang] +
          ", " +
          esc(v.name) +
          "\n<blockquote>" +
          v.id +
          " · " +
          state.tier +
          " · " +
          v.balance +
          " VC\nLevel " +
          (1 + Math.floor(v.xp / 100)) +
          " · " +
          v.xp +
          " XP · 🔥 " +
          v.streak +
          "\n🌱 " +
          v.farm.length +
          "/" +
          state.slots +
          " · 📦 " +
          v.library.filter((x) => !x.refunded).length +
          "</blockquote>" +
          esc(note) +
          "\n" +
          (branding?.support || "@DEVILHASHJ"),
        rows,
      );
    } catch (e) {
      if (e instanceof Invalid)
        return send(esc(e.message), [[cb("Home", "home")]]);
      throw e;
    }
  }
  async function poll() {
    for (;;)
      try {
        const offset = store.run((s) => s.offset);
        const updates = await api("getUpdates", {
          offset,
          timeout: 25,
          allowed_updates: ["message", "callback_query", "pre_checkout_query"],
        });
        lastPoll = Date.now();
        for (const update of updates) {
          try {
            await handle(update);
          } catch {
            console.error("Telegram delivery failed", update.update_id);
            if (
              update.message?.successful_payment ||
              update.message?.refunded_payment
            )
              throw Error("Retry settlement");
          }
          store.run((s) => (s.offset = update.update_id + 1));
        }
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
      }
  }
  poll();
  let sending = false;
  setInterval(async () => {
    if (sending) return;
    sending = true;
    try {
      if (branding && settings()?.status !== "Approved") return;
      await deliverCampaign(store, api);
    } catch {
      console.error("Announcement worker failed");
    } finally {
      sending = false;
    }
  }, 3000).unref();
  return me.username;
}

export async function deliver(key, name, data) {
  const form = new FormData();
  form.set("chat_id", key);
  form.set("document", new Blob([data]), name);
  form.set("caption", "VaultX • " + name + " · Review files before use.");
  await api("sendDocument", form);
}

// Reserve each delivery before calling Telegram. Never retry uncertain sends automatically.
export async function deliverCampaign(store, send) {
  for (let i = 0; i < 15; i++) {
    const job = store.run((s) => {
      const b = s.broadcasts.find(
        (x) => x.status === "Sending" && x.queue?.length,
      );
      if (!b) return;
      const recipient = b.queue.shift();
      const key = Object.keys(s.users).find(
        (k) => s.users[k].id === recipient && !s.users[k].banned,
      );
      const media = s.media?.[b.media];
      const method = media
        ? { photo: "sendPhoto", document: "sendDocument", video: "sendVideo" }[
            media.type
          ]
        : "sendMessage";
      const body = {
        chat_id: key,
        ...(media
          ? { caption: b.text, [media.type]: media.file }
          : { text: b.text }),
      };
      if (b.url)
        body.reply_markup = {
          inline_keyboard: [[{ text: "Open ↗", url: b.url }]],
        };
      b.failed++;
      if (!b.queue.length) b.status = "Delivered";
      return { key, id: b.id, body, method };
    });
    if (!job) return;
    if (!job.key) continue;
    try {
      await send(job.method, job.body);
      store.run((s) => {
        const b = s.broadcasts.find((x) => x.id === job.id);
        b.ok++;
        b.failed--;
      });
    } catch {
      console.error("Broadcast delivery failed", job.id);
    }
  }
}
