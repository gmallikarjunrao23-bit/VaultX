import { native, commands } from "./native.js";
import {
  account,
  precheckout,
  settleStars,
  action,
  snapshot,
  Invalid,
} from "./core.js";

import { readFileSync } from "node:fs";
const { CHANNEL, CHANNEL_LINK, BOT_TOKEN } = process.env;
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
  if (!r.ok) {
    if (
      method === "editMessageText" &&
      r.description?.includes("message is not modified")
    )
      return true;
    throw Object.assign(new Error(method), {
      missingMessage:
        method === "editMessageText" &&
        /message to edit not found|message can.t be edited/i.test(
          r.description || "",
        ),
    });
  }
  return r.result;
}
export async function member(user_id, channel = CHANNEL) {
  if (!channel) return true;
  const m = await api("getChatMember", { chat_id: channel, user_id });
  return (
    ["creator", "member", "administrator"].includes(m.status) || m.is_member
  );
}
const sections = "market sell wallet daily refer library seller support".split(
  " ",
);
const labels = {
  te: "ఫైళ్లు కొనండి|ఫైళ్లు అమ్మండి|నా క్రెడిట్లు|రోజువారీ బోనస్|ఆహ్వానించండి|నా ఫైళ్లు|నా అమ్మకాలు|సహాయం",
  hi: "फ़ाइल खरीदें|फ़ाइल बेचें|मेरे क्रेडिट|दैनिक बोनस|आमंत्रण|मेरी फ़ाइलें|मेरी बिक्री|सहायता",
};
const cb = (text, callback_data) => ({
  text,
  callback_data,
  style: callback_data.startsWith("accept:")
    ? "success"
    : text === "Back"
      ? "danger"
      : "primary",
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
  await api("setChatMenuButton", { menu_button: { type: "commands" } }).catch(
    () => console.error("Menu reset failed"),
  );
  api("setMyCommands", { commands }).catch(() =>
    console.error("Could not set bot commands"),
  );
  api("setMyCommands", {
    scope: { type: "chat", chat_id: owner },
    commands: [{ command: "admin", description: "Admin Panel" }, ...commands],
  }).catch(() => console.error("Could not set owner commands"));
  const brand = "VaultX";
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
                "Invoice unavailable. Open a new invoice in My Credits.",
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
    if (q && String(q.from.id) !== key) return;
    const now = Date.now(),
      hits = (recent.get(key) || []).filter((t) => now - t < 3000);
    if (hits.length >= 12) return;
    recent.set(key, [...hits, now]);
    let targetMessage = q?.message.message_id;
    const send = async (text, rows = [], target = targetMessage) => {
      const body = {
        chat_id: key,
        text,
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: rows },
      };
      if (target) {
        try {
          return await api("editMessageText", { ...body, message_id: target });
        } catch (e) {
          if (!e.missingMessage) throw e;
        }
      }
      return api("sendMessage", body);
    };
    const [cmd, ref] = (q ? undefined : m.text)?.split(" ") || [];
    const [op, arg] = q?.data.split(":") || [];
    const u = store.run((s) => {
      let v = account(
        s,
        key,
        (q?.from || m.from).first_name,
        cmd === "/start" ? ref : null,
      );
      v.owner = key === owner;
      return v;
    });
    if (cmd === "/paysupport")
      return send(
        "⭐ VaultX payment support\nContact @DEVILHASHJ with your receipt ID, Stars amount and date. Never share passwords or verification codes.",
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
          " Digital File Store\n\nWelcome, " +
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
        en: "Share only authorized products. Credits cannot be exchanged for money. We store Telegram ID, profile, files and activity for service and fraud prevention.",
        te: "అనుమతి ఉన్న ఫైళ్లను మాత్రమే పంచుకోండి. Creditsకి నగదు విలువ లేదు. సేవలు, మోసాల నివారణ కోసం మీ టెలిగ్రామ్ ఐడీ, ప్రొఫైల్, ఫైళ్లు, కార్యకలాపాలు భద్రపరుస్తాము.",
        hi: "सिर्फ़ अधिकृत फ़ाइलें साझा करें। Credits को नकद में नहीं बदला जा सकता। सेवा और धोखाधड़ी की रोकथाम के लिए हम आपकी टेलीग्राम आईडी, प्रोफ़ाइल, फ़ाइलें और गतिविधि सहेजते हैं।",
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
            }) + "\nChoose Buy Files to browse the store.";
        if (op === "daily")
          note = action(s, db, key, owner, { op, rev: +arg, id: "all" });
        return snapshot(s, key, owner);
      });
      // Retire an existing admin's old persistent reply keyboard once.
      if (
        !q &&
        state.admin?.perms.includes("review") &&
        !u.inlineMenu &&
        (cmd === "/start" || cmd === "/admin" || m.text === "Admin Panel")
      ) {
        const marker = await api("sendMessage", {
          chat_id: key,
          text: "VaultX",
          disable_notification: true,
          reply_markup: { remove_keyboard: true },
        });
        store.run((s) => {
          s.users[key].inlineMenu = true;
        });
        targetMessage = marker.message_id;
      }
      return await native({
        store,
        key,
        owner,
        api,
        deliver,
        send,
        cmd,
        op,
        arg,
        q,
        m,
        state,
        note,
        me,
        brand,
        branding,
        translate: (p, name) => {
          const i = sections.indexOf(p);
          return state.u.lang === "en" || i < 0
            ? name
            : labels[state.u.lang].split("|")[i] || name;
        },
      });
    } catch (e) {
      if (op === "submitFile" && /^[a-f0-9]{8}$/.test(arg))
        return send(
          e instanceof Invalid ? esc(e.message) : "Upload failed. Try again.",
          [
            [
              cb("Try again", q.data),
              { text: "Cancel", callback_data: "home", style: "danger" },
            ],
          ],
        );
      if (e instanceof Invalid)
        return send(esc(e.message), [[cb("Home", "home")]]);
      console.error("Bot action failed", update.update_id);
      return send(
        "Could not finish this step. Check My Files or My Sales before trying again.",
        [[cb("Main Menu", "home")]],
      );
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
