import {
  action,
  check,
  download,
  permissions,
  categories,
  maintenance,
} from "./core.js";
import { scanUpload } from "./operations.js";
import { randomUUID } from "node:crypto";

const escape = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const button = (text, callback_data, style = "primary") => ({
  text,
  callback_data,
  style,
});
const green = (name, data) => button(name, data, "success");
const red = (name, data) => button(name, data, "danger");
const cancel = [red("Cancel", "home")];
const home = [button("Main Menu", "home")];
const app = (name, page) => ({
  text: name,
  style: "primary",
  web_app: {
    url:
      process.env.APP_URL.replace(/\/$/, "") +
      (page === "admin" ? "/admin" : "/?page=" + page),
  },
});
const menu = [
  [["market", "Buy Files", "success"]],
  [
    ["daily", "Daily Bonus"],
    ["box", "Mystery Box", "success"],
  ],
  [
    ["refer", "Refer & Earn"],
    ["redeem", "Redeem Code"],
  ],
  [
    ["profile", "My Stats"],
    ["leaders", "Leaderboard"],
  ],
  [
    ["wallet", "My Wallet"],
    ["support", "Support"],
  ],
  [
    ["sell", "Sell Your File", "success"],
    ["seller", "My Selling History"],
  ],
  [
    ["library", "My Files"],
    ["more", "More"],
  ],
];
const keys = {
  start: "home",
  app: "app",
  menu: "home",
  files: "market",
  sell: "sell",
  history: "seller",
  wallet: "wallet",
  library: "library",
  daily: "daily",
  help: "support",
  admin: "admin",
  cancel: "home",
  buy: "stars",
  redeem: "redeem",
};
export const commands = Object.entries({
  start: "Main menu",
  app: "Open Mini App",
  files: "Buy files",
  sell: "Sell a file",
  history: "My selling history",
  library: "Download my files",
  wallet: "Check my coins",
  buy: "Buy coins with Stars",
  daily: "Claim daily bonus",
  redeem: "Use a code",
  cancel: "Cancel and go back",
  help: "Get help",
  paysupport: "Get help with a payment",
  admin: "Admin tools",
}).map(([command, description]) => ({ command, description }));
const status = (p) =>
  ({
    Pending: "Waiting for approval",
    "Under Review": "Admin is checking your file",
    Published: "Approved · Reward paid",
    Rejected: "Not approved",
    "Changes Required": "Please edit your file",
    Archived: "No longer listed",
  })[p.status] || p.status;
const details = (p) =>
  "<b>" +
  escape(p.name) +
  "</b>\n" +
  escape(p.description.slice(0, 1800)) +
  "\n<blockquote>File: " +
  escape(p.file) +
  "\nPrice: " +
  p.price +
  " VC\nRequested reward: " +
  p.ask +
  " VC\nFile ID: " +
  p.id +
  "\nStatus: " +
  status(p) +
  "</blockquote>";
const publicFile = (p) => p.status === "Published";
const allowed = (p) => ["Pending", "Under Review"].includes(p.status);
function pageRows(items, n, build, route) {
  const page = Math.max(
    0,
    Math.min(Math.ceil(items.length / 6) - 1, Number(n) || 0),
  );
  const rows = items.slice(page * 6, page * 6 + 6).map((x) => [build(x)]);
  const nav = [];
  if (page) nav.push(button("‹ Previous", route + ":" + (page - 1)));
  if (items.length > (page + 1) * 6)
    nav.push(button("Next ›", route + ":" + (page + 1)));
  if (nav.length) rows.push(nav);
  return rows;
}
export async function notifyFile(store, api, owner, user, op, id) {
  const msg = store.run((s) => {
    const p = id
      ? s.products.find((x) => x.id === id)
      : s.products.findLast((x) => x.seller === user);
    if (!p) return;
    if (op === "submit" && p.status === "Pending")
      return {
        chat_id: owner,
        text: "📤 New file to review\n" + details(p),
        reply_markup: {
          inline_keyboard: [[button("Review file", "review:" + p.id)]],
        },
      };
    if (op === "moderate") {
      const chat_id = Object.keys(s.users).find(
        (k) => s.users[k].id === p.seller,
      );
      return {
        chat_id,
        text:
          "<b>" +
          escape(p.name) +
          "</b>\n" +
          (publicFile(p)
            ? "✅ Approved. " +
              p.ask +
              " VC added to your wallet. Buyers can now find this file in Buy Files."
            : status(p)) +
          "\n" +
          escape(p.reason),
        reply_markup: {
          inline_keyboard: [[button("My Selling History", "seller")]],
        },
      };
    }
  });
  if (msg) await api("sendMessage", { ...msg, parse_mode: "HTML" });
}
export async function native({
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
  translate,
}) {
  const u = state.u;
  const downtime = store.run((s) => maintenance(s));
  check(!downtime || state.admin, downtime);
  const [_, id, price, revision] = q?.data.split(":") || [];
  const entry = menu
    .flat()
    .find(([p, name]) => [name, translate(p, name)].includes(m.text));
  const route = q
    ? op
    : m.text === "Open Mini App"
      ? "app"
      : m.text === "Review Files" && state.admin?.perms.includes("review")
        ? "queue"
        : entry?.[0] ||
          (cmd?.startsWith("/") && Object.hasOwn(keys, cmd.slice(1))
            ? keys[cmd.slice(1)]
            : null);
  const run = (a) =>
    store.run((s, db) => action(s, db, key, owner, { rev: u.rev, ...a }));
  const file = (k) => {
    const p = state.products.find((x) => x.id === k);
    check(p, "File not available.");
    return p;
  };
  const owned = (k) => u.library.some((l) => l.id === k && !l.refunded);
  const flow = store.run((s) => s.chat?.[key]);
  const save = (value) =>
    store.run((s) => {
      s.chat ??= {};
      if (value) s.chat[key] = value;
      else delete s.chat[key];
    });
  const show = (text, ...rows) => send(text, [...rows, home]);
  const menuTitle =
    "<b>" +
    brand +
    "</b> · " +
    escape(u.name) +
    "\n<blockquote>Balance: " +
    u.balance +
    " VC\nMy files: " +
    u.library.filter((l) => !l.refunded).length +
    "</blockquote>";
  if (flow && route && !["category", "submitFile"].includes(route)) save(null);
  if (route === "app")
    return send("Tap below to open " + brand + ".", [
      [app("Launch Mini App", "home")],
    ]);
  if (route === "home" || route === "accept" || (!route && !flow)) {
    const keyboard = menu.map((row) =>
      row.map(([p, name, style]) => ({
        text: translate(p, name),
        style: style || "primary",
      })),
    );
    // Telegram omits signed initData for reply-keyboard web_app launches.
    keyboard.push([{ text: "Open Mini App", style: "primary" }]);
    const canReview = state.admin?.perms.includes("review");
    if (canReview) keyboard.push([{ text: "Review Files", style: "success" }]);
    if (q)
      await api("deleteMessage", {
        chat_id: key,
        message_id: m.message_id,
      }).catch(() => {});
    return api("sendMessage", {
      chat_id: key,
      text:
        menuTitle +
        "\n" +
        (note ? escape(note) + "\n" : "") +
        "Choose an option below.",
      parse_mode: "HTML",
      reply_markup: { keyboard, resize_keyboard: true, is_persistent: true },
    });
  }
  if (route === "support")
    return show(
      "<b>Support</b>\n<blockquote>Contact " +
        escape(branding?.support || "@DEVILHASHJ") +
        "</blockquote>Include your file ID if you need help with an order.",
      [
        {
          text: "Message Support",
          style: "success",
          url: "https://t.me/" + (branding?.support || "@DEVILHASHJ").slice(1),
        },
      ],
      [app("My support tickets", "support")],
    );
  if (route === "wallet" || route === "stars")
    return show(
      "<b>My Wallet</b>\n<blockquote>" +
        u.balance +
        " Vault Coins (VC)</blockquote>" +
        (state.starRate
          ? "⭐ " + state.starRate + " Stars = 100 VC"
          : "Coin sales are paused.") +
        "\n\n" +
        u.history
          .slice(0, 4)
          .map(
            (x) =>
              escape(x.reason.slice(0, 130)) +
              " · " +
              (x.amount > 0 ? "+" : "") +
              x.amount +
              " VC",
          )
          .join("\n"),
      ...[
        ...(state.starRate ? [[app("⭐ Buy coins", "wallet")]] : []),
        [app("Coin history", "wallet")],
      ],
    );
  if (route === "refer")
    return show(
      "<b>Invite friends</b>\nEarn " +
        state.config.referral +
        " VC when a friend checks in twice, at least 24 hours after joining.\n\nhttps://t.me/" +
        me.username +
        "?start=" +
        u.id,
    );
  if (route === "profile")
    return show(
      menuTitle +
        "\nID: " +
        u.id +
        "\nLevel: " +
        (Math.floor(u.xp / 100) + 1) +
        "\nDaily streak: " +
        u.streak,
      [app("Edit profile", "profile")],
    );
  if (route === "leaders")
    return show(
      "<b>Top players</b>\n" +
        ([...state.board]
          .sort((a, b) => b.stats[0].XP - a.stats[0].XP)
          .slice(0, 10)
          .map(
            (x, i) =>
              i + 1 + ". " + escape(x.name) + " · " + x.stats[0].XP + " XP",
          )
          .join("\n") || "No players yet."),
      [app("All rankings", "leaders")],
    );
  if (route === "more")
    return show(
      "<b>More</b>",
      [app("My Farm", "farm"), app("Tasks", "missions")],
      [
        button("Free spin", "spin:" + u.rev),
        button("Harvest all", "harvest:" + u.rev),
      ],
      [app("Teams", "teams"), app("Premium", "premium")],
      [app("Gifts", "gift"), app("Wishlist", "wish")],
      ...(!branding ? [[app("Clone Bot", "clone")]] : []),
      [app("Settings", "settings"), app("All features", "more")],
    );
  if (["daily", "box", "spin", "harvest"].includes(route))
    return show("🎁 <b>" + escape(note || run({ op: route })) + "</b>", [
      button("My Wallet", "wallet"),
    ]);
  if (route === "redeem") {
    save({ type: "code" });
    return send("Send your code here.", [cancel]);
  }
  if (!route && flow?.type === "code") {
    const result = run({ op: "redeem", code: m.text });
    save(null);
    return show(escape(result));
  }
  if (
    route === "market" ||
    route === "library" ||
    route === "seller" ||
    route === "queue"
  ) {
    const list = state.products
      .filter((p) =>
        route === "market"
          ? publicFile(p)
          : route === "library"
            ? owned(p.id)
            : route === "seller"
              ? p.seller === u.id
              : allowed(p),
      )
      .reverse();
    if (route === "queue")
      check(state.admin?.perms.includes("review"), "Admin access required.");
    const title = {
      market: "Buy Files",
      library: "My Files",
      seller: "My Selling History",
      queue: "Files to review",
    }[route];
    return show(
      "<b>" +
        title +
        "</b>\n" +
        (list.length ? "Choose a file." : "No files here yet."),
      ...pageRows(
        list,
        arg,
        (p) =>
          button(
            p.name.slice(0, 34) +
              " · " +
              (route === "seller"
                ? status(p)
                : route === "market"
                  ? owned(p.id)
                    ? "Owned"
                    : p.current + " VC"
                  : route === "queue"
                    ? p.ask + " VC"
                    : "Download"),
            { market: "item", library: "get", seller: "mine", queue: "review" }[
              route
            ] +
              ":" +
              p.id,
          ),
        route,
      ),
      [
        app(
          route === "market" ? "Search files" : "Open in Mini App",
          route === "queue" ? "admin" : route,
        ),
      ],
    );
  }
  if (route === "item") {
    const p = file(id);
    check(publicFile(p));
    const rows = owned(id)
      ? [[green("Download", "get:" + id)]]
      : p.seller === u.id
        ? [[button("My listing", "mine:" + id)]]
        : u.balance < p.current
          ? [
              [
                app("⭐ Buy coins", "wallet"),
                button("Daily bonus", "daily:" + u.rev),
              ],
            ]
          : [
              [
                green(
                  p.current
                    ? "Confirm purchase · " + p.current + " VC"
                    : "Get free file",
                  "pay:" + id + ":" + p.current + ":" + u.rev,
                ),
              ],
            ];
    return show(
      "<b>" +
        escape(p.name) +
        "</b>\n" +
        escape(p.description) +
        "\n<blockquote>Price: " +
        p.current +
        " VC\nYour balance: " +
        u.balance +
        " VC\nLicense: " +
        escape(p.license) +
        "</blockquote>" +
        (u.balance < p.current && !owned(id)
          ? "You need " + (p.current - u.balance) + " more VC."
          : ""),
      ...rows,
      [button("Back to files", "market")],
    );
  }
  if (route === "pay" || route === "get") {
    const p = file(id);
    if (route === "pay")
      run({ op: "checkout", ids: [id], total: +price, rev: +revision });
    const data = store.run((s, db) =>
      download(
        s,
        db,
        s.users[key],
        s.products.find((x) => x.id === id),
        permissions(s, key, owner),
      ),
    );
    try {
      await deliver(key, ...data);
    } catch {
      return show(
        "Could not send the file. Try again below. You will not be charged again.",
        [button("Retry download", "get:" + id)],
      );
    }
    return show(
      route === "pay"
        ? "✅ Paid " + price + " VC. Saved in My Files."
        : "File sent.",
      [button("Buy Files", "market")],
    );
  }
  if (route === "admin") {
    check(state.admin, "Admin access required.");
    return show(
      "<b>Admin</b>",
      ...(state.admin.perms.includes("review")
        ? [[green("Review files", "queue")]]
        : []),
      [app("Open admin panel", "admin")],
    );
  }
  if (route === "mine" || route === "review") {
    const p = file(id),
      review = route === "review";
    check(review ? state.admin?.perms.includes("review") : p.seller === u.id);
    const rows = [[button("Download file", "get:" + id)]];
    if (!review) rows.push([app("Manage my files", "seller")]);
    if (review && allowed(p) && p.seller !== u.id) {
      const tag = id + ":" + p.ask + ":" + p.updated;
      rows.push([
        green("Approve · Pay " + p.ask + " VC", "approve:" + tag),
        red("Reject", "reject:" + tag),
      ]);
    }
    rows.push([button("Back to list", review ? "queue" : "seller")]);
    return show(details(p) + "\n" + escape(p.reason), ...rows);
  }
  if (["approve", "reject", "publish"].includes(route)) {
    const p = file(id);
    check(
      state.admin?.perms.includes("review") &&
        allowed(p) &&
        p.ask === +price &&
        p.updated === +revision,
      "This file changed. Open the review list again.",
    );
    if (route === "approve")
      return send(
        "Publish <b>" +
          escape(p.name) +
          "</b> for " +
          p.price +
          " VC and pay the seller " +
          p.ask +
          " VC once?",
        [
          [
            green(
              "Approve and pay",
              "publish:" + id + ":" + price + ":" + revision,
            ),
          ],
          cancel,
        ],
      );
    if (route === "reject") {
      save({ type: "reject", id, updated: p.updated });
      return send(
        "Why are you rejecting this file? Send a reason for the seller.",
        [cancel],
      );
    }
    run({
      op: "moderate",
      id,
      status: "Published",
      reason: "Approved",
      ask: p.ask,
      updated: p.updated,
      confirm: true,
    });
    notifyFile(store, api, owner, u.id, "moderate", id).catch(() => {});
    return show("✅ File listed. Paid " + p.ask + " VC.", [
      button("Review next file", "queue"),
    ]);
  }
  if (!route && flow?.type === "reject") {
    check(file(flow.id).updated === flow.updated);
    run({
      op: "moderate",
      id: flow.id,
      status: "Rejected",
      reason: m.text,
      confirm: true,
    });
    save(null);
    notifyFile(store, api, owner, u.id, "moderate", flow.id).catch(() => {});
    return show("File rejected. No coins paid.", [
      button("Review next file", "queue"),
    ]);
  }
  if (route === "sell") {
    save({ type: "sell", step: "file", nonce: randomUUID().slice(0, 8) });
    return send(
      "<b>Sell Your File</b>\nSend a file as a document (up to 5 MB).\nSupported: txt, md, csv, json, png, jpg, webp, css, py, html, js.\n\nAn admin checks your file first. You get paid only if it is approved.",
      [[app("Upload in Mini App", "sell")], cancel],
    );
  }
  if (flow?.type === "sell") {
    const prompt = (text) => {
      save(flow);
      return send(text, [cancel]);
    };
    if (route === "category") {
      check(flow.step === "category" && price === flow.nonce && categories[id]);
      flow.category = categories[id];
      flow.step = "price";
      return prompt(
        "How many coins should a buyer pay? Send a number. Use 0 for free.",
      );
    }
    if (route === "submitFile") {
      check(flow.step === "confirm" && flow.nonce === id);
      check(
        !u.suspended,
        "Selling is paused for this account. Contact support.",
      );
      const info = await api("getFile", { file_id: flow.fileId });
      const res = await fetch(
        "https://api.telegram.org/file/bot" +
          process.env.BOT_TOKEN +
          "/" +
          info.file_path,
        { signal: AbortSignal.timeout(20000) },
      );
      check(res.ok, "Upload failed. Please try again.");
      const data = Buffer.from(await res.arrayBuffer()).toString("base64");
      await scanUpload(data, process.env.DATA_DIR || ".");
      const result = run({
        op: "submit",
        file: flow.file,
        data,
        category: flow.category,
        name: flow.name,
        description: flow.description,
        price: flow.price,
        ask: flow.ask,
        version: "1.0",
        compat: "See file description",
        license: "Personal use only. No resale.",
        rights: true,
      });
      save(null);
      notifyFile(
        store,
        api,
        owner,
        u.id,
        "submit",
        result.split(" · ")[1],
      ).catch(() => {});
      return show(
        "✅ Sent for review. You will get " +
          flow.ask +
          " VC if approved.\nFile ID: " +
          escape(result.split(" · ")[1]),
        [button("My Selling History", "seller")],
      );
    }
    if (!route) {
      if (flow.step === "file") {
        check(
          m.document?.file_size <= 5000000 &&
            m.document.file_name?.length <= 90 &&
            /^[\w ()-]+\.(txt|md|csv|json|png|jpg|webp|css|py|html|js)$/i.test(
              m.document.file_name,
            ),
          "Send a supported document up to 5 MB. Use a simple file name.",
        );
        flow.file = m.document.file_name;
        flow.fileId = m.document.file_id;
        flow.step = "name";
        return prompt("What should we call this file?");
      }
      const value = m.text?.trim();
      check(value, "Please send text.");
      if (flow.step === "name") {
        check(value.length <= 80, "Use a name with up to 80 characters.");
        flow.name = value;
        flow.step = "description";
        return prompt("What does it do? Include what buyers need to use it.");
      }
      if (flow.step === "description") {
        check(
          value.length <= 1500,
          "Keep the description under 1,501 characters.",
        );
        flow.description = value;
        flow.step = "category";
        save(flow);
        return send("Choose a category.", [
          ...categories.map((c, i) => [
            button(c, "category:" + i + ":" + flow.nonce),
          ]),
          cancel,
        ]);
      }
      if (flow.step === "price" || flow.step === "ask") {
        check(
          /^\d{1,7}$/.test(value) && +value <= 1000000,
          "Send a whole number from 0 to 1000000.",
        );
        if (flow.step === "price") {
          flow.price = +value;
          flow.step = "ask";
          return prompt(
            "How many coins do you want for this file? This is a one-time payment after approval.",
          );
        }
        flow.ask = +value;
        flow.step = "confirm";
        save(flow);
        return send(
          "<b>" +
            escape(flow.name) +
            "</b>\n" +
            escape(flow.description) +
            "\n<blockquote>" +
            escape(flow.file) +
            " · " +
            escape(flow.category) +
            "\nBuyer pays: " +
            flow.price +
            " VC\nYour reward: " +
            flow.ask +
            " VC</blockquote>By sending this file you confirm you can sell it for personal use without resale rights.",
          [
            [green("I have permission · Submit", "submitFile:" + flow.nonce)],
            cancel,
          ],
        );
      }
    }
  }
  return show("Choose an option from the menu.");
}
