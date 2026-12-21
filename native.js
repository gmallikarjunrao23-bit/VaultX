import {
  action,
  starQuote,
  movieDelivery,
  manage,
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
const home = [button("Home", "home")];
const legacyMenu = [
  [["market", "Buy Files", "success"]],
  [
    ["movies", "🎬 Movies", "success"],
    ["myMovies", "My Movies"],
  ],
  [
    ["library", "My Files"],
    ["wallet", "My Credits"],
  ],
  [
    ["daily", "Daily Bonus"],
    ["refer", "Invite Friends"],
  ],
  [
    ["sell", "Sell Your File", "success"],
    ["seller", "My Sales"],
  ],
  [["support", "Support"]],
];
const symbols = {
  market: "🛍", myMovies: "🍿", library: "📁", wallet: "💳",
  daily: "🎁", refer: "🤝", sell: "📤", seller: "📊", support: "💬",
};
const labelFor = (p, label) => symbols[p] ? symbols[p] + " " + label : label;
// Accept keyboards left open by older clients. Send only the new labels.
const previousMenu = [
  [["market","Buy files","success"], ["movies","Movies","success"]],
  [["library","My files"], ["myMovies","My movies"]],
  [["wallet","Credits"], ["daily","Daily bonus"]],
  [["sell","Sell a file"], ["seller","My sales"]],
  [["refer","Invite"], ["support","Help"]],
];
const menu = [
  [["market","Files","success"],["movies","Movies","success"]],
  [["library","Library"],["wallet","Credits"]],
  [["sell","Sell"],["more","More"]],
];
const icons = {market:"🗂",movies:"🎬",library:"📚",wallet:"💳",sell:"📤",more:"☰"};
const menuLabel = (key,label) => icons[key]+" "+label.replace(/^🎬\s*/,"");
const compact = (s, limit = 26) => {
  const glyphs = Array.from(String(s).replace(/\s+/g," ").trim());
  return glyphs.length > limit ? glyphs.slice(0,limit-1).join("")+"…" : glyphs.join("");
};
const cardRoutes = new Set([
  "market", "movies", "myMovies", "library", "wallet", "stars", "daily",
  "refer", "sell", "seller", "support", "queue", "admin", "more"
]);
const categoryNames = {
  "Telegram Bots":"Bots", "Website Templates":"Websites", "Source Codes":"Code",
  "Python Projects":"Python", "College Projects":"College", "Educational Resources":"Education",
  "Automation Tools":"Automation", "UI/UX Designs":"UI design", "Graphics and Assets":"Graphics",
  "Digital Templates":"Templates", "Developer Resources":"Developer", "Other Digital Products":"Other",
};
function pairs(items) {
  const rows = [];
  for (let i=0;i<items.length;i+=2) rows.push(items.slice(i,i+2));
  return rows;
}
const keys = {
  start: "home",

  menu: "home",
  files: "market",
  movies: "movies",
  sell: "sell",
  history: "seller",
  wallet: "wallet",
  library: "library",
  daily: "daily",
  help: "support",
  admin: "admin",
  cancel: "home",
  buy: "stars",
};
export const commands = Object.entries({
  start: "Main menu",

  files: "Buy files",
  movies: "Browse movies",
  sell: "Sell a file",
  history: "My sales",
  library: "My files",
  wallet: "My credits",
  buy: "Buy credits",
  daily: "Daily bonus",

  cancel: "Cancel",
  help: "Get help",
  paysupport: "Payment help",
}).map(([command, description]) => ({ command, description }));
const status = (p) =>
  ({
    Draft: "Not listed",
    Pending: "Pending",
    "Under Review": "In review",
    Published: "Approved",
    Rejected: "Rejected",
    "Changes Required": "Edit needed",
    Archived: "Hidden",
  })[p.status] || p.status;
const description = value => value.length > 240
  ? "<blockquote expandable>"+escape(value)+"</blockquote>" : escape(value);
function activity({op, id, field, name, value, amount, reason, receipt}) {
  const action = ({
    movieAdd:"Movie added", movieVisibility:"Movie visibility", movieRate:"Movie price",
    rate:"Credit rate", stars:"Stars rate", adjust:"Balance change", member:"Member access",
    toggle:"Store setting", archive:"Listing visibility", price:"Price", replace:"File replaced",
    role:"Role", refund:"Refund", broadcast:"Broadcast", stop:"Broadcast stopped", pause:"Store status",
    channel:"Channel",
  })[op] || op;
  return compact([action,id,name,field,value,amount,receipt,reason]
    .filter(x=>x!==undefined && x!==null && x!=="").join(" · "),98);
}
const details = (p) =>
  "<b>📄  " + escape(p.name) + "</b>\n" + escape(p.category) + "\n\n" +
  description(p.description.slice(0, 1800)) +
  "\n\n<blockquote><b>File</b>   ·   " +
  escape(p.file) +
  "\nStore price   ·   " +
  p.price +
  " credits\nSeller reward   ·   " +
  p.ask +
  " credits\nFile ID   ·   <code>" +
  p.id +
  "</code>\nStatus   ·   " +
  status(p) +
  "</blockquote>";
const movieCard = (x) =>
  "<b>" +
  escape(x.name) +
  "</b>" +
  (x.description ? "\n\n" + description(x.description) : "");
const movieSteps = ["Title", "Poster", "Description", "Movie file"];
const movieInstructions = [
  "Send a title (max 80 characters).",
  "Send the poster as a photo.",
  "Describe the movie in up to 650 characters.",
  "Send a video or MP4/MKV file.",
];
const publicFile = (p) => p.status === "Published";
const allowed = (p) => ["Pending", "Under Review"].includes(p.status);
function browse(list,index,detail,listing,label) {
  const row = [button(label,listing+":"+Math.floor(index/6))];
  if(index > 0) row.unshift(button("‹ Prev",detail+":"+list[index-1].id));
  if(index+1 < list.length) row.push(button("Next ›",detail+":"+list[index+1].id));
  return row;
}
function pageRows(items, n, build, route) {
  const page = Math.max(
    0,
    Math.min(Math.ceil(items.length / 6) - 1, Number(n) || 0),
  );
  const rows = items.slice(page * 6, page * 6 + 6).map((x) => [build(x)]);
  const nav = [];
  if (page) nav.push(button("‹ Prev", route + ":" + (page - 1)));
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
              " credits added."
            : status(p)) +
          (publicFile(p) || !p.reason ? "" : "\n"+escape(p.reason)),
        reply_markup: {
          inline_keyboard: [[button("My sales", "seller")]],
        },
      };
    }
  });
  if (msg) await api("sendMessage", { ...msg, parse_mode: "HTML" });
}
async function checkedFile(api, fileId) {
  const info = await api("getFile", { file_id: fileId });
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
  return data;
}
export async function native({
  store,
  key,
  owner,
  api,
  deliver,
  send,
  sendKeyboard,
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
  const reviewer = state.admin?.perms.includes("review");
  // Reply keyboard taps arrive as text. Resolve only the current admin's
  // visible choices, then apply the usual permission and revision checks.
  const current = reviewer ? store.run((s) => s.adminKeys?.[key]) : null;
  const choice = !q && current?.find((b) => b.text === m.text)?.data;
  const [selection, id, price, revision] = (choice || q?.data || "").split(":");
  if (choice) arg = id;
  const entry = [...menu, ...previousMenu, ...legacyMenu].flat().find(([key,label]) => {
    const local = translate(key,label);
    return [label,local,local.replace(/^🎬\s*/,""),labelFor(key,local),
      icons[key] && menuLabel(key,local)].filter(Boolean).includes(m.text);
  });
  const route = q
    ? op
    : choice
      ? selection
      : ["Admin Panel","⚙️ Admin Panel","Admin","⚙ Admin"].includes(m.text) && reviewer
        ? "admin"
        : cmd?.startsWith("/") && Object.hasOwn(keys, cmd.slice(1))
          ? keys[cmd.slice(1)]
          : current
            ? null
            : entry?.[0];
  const usingPanel =
    reviewer &&
    (route === "admin" ||
      route === "review" ||
      route === "queue" ||
      route?.startsWith("a_") ||
      !!current);
  const card = cardRoutes.has(route) ? route :
    ({movieList:"movies", catalog:"market", item:"market", ledger:"wallet", mine:"seller",
      a_movies:"movies", review:"queue"})[route];
  if (card && !usingPanel) {
    const post = send;
    send = (text, rows, photo) => post(text, rows, photo, card);
  }
  if (usingPanel && sendKeyboard) {
    const regularSend = send;
    send = async (text, rows = [], photo) => {
      if (rows.some((row) => row.some((b) => !b.callback_data)))
        return regularSend(text, rows, photo);
      const actions = [];
      const keyboard = rows.map((row) =>
        row.map((b) => {
          const data =
            b.callback_data === "home" && b.text === "Cancel"
              ? "admin"
              : b.callback_data;
          let label = route === "admin" && data === "home" ? "‹ Back" : b.text;
          if (data === "admin" && label === "Admin Panel")
            label = "‹ Admin";
          const base = label;
          for (let i = 2; actions.some((a) => a.text === label); i++)
            label = base + " (" + i + ")";
          actions.push({ text: label, data });
          return { text: label, style: b.style };
        }),
      );
      const result = await sendKeyboard(text, keyboard, photo, card);
      store.run((s) => {
        s.adminKeys ??= {};
        s.adminKeys[key] = actions;
      });
      return result;
    };
  }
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
  const show = (text, ...rows) => {
    // Keep navigation on one row where there is room for a second short action.
    const last = rows.at(-1);
    const dest = last?.length===1 && last[0].callback_data;
    if (dest && /^(admin|market|movies|myMovies|wallet|support|seller|queue|find|sell)$/.test(dest))
      return send(text,[...rows.slice(0,-1),[...last,...home]]);
    return send(text,[...rows,home]);
  };
  const purchases = u.library.filter(l => !l.refunded);
  const films = purchases.filter(l => l.kind === "movie").length;
  const units = (number, word) => number+" "+word+(number===1 ? "" : "s");
  const menuTitle = "<b>"+escape(compact(u.name,28))+"</b>   ·   "+units(u.balance,"credit")+
    "\n"+units(purchases.length-films,"file")+"   /   "+units(films,"movie");
  if (
    flow &&
    route &&
    !["category", "submitFile", "commit", "a_movieBack"].includes(route)
  )
    save(null);
  if (route === "home" || route === "accept" || (!route && !flow)) {
    store.run((s) => {
      if (s.adminKeys) delete s.adminKeys[key];
    });
    const keyboard = menu.map((row) =>
      row.map(([p, name, style]) => ({
        text: menuLabel(p, translate(p,name)),
        style: style || "primary",
      })),
    );
    if (state.admin?.perms.includes("review"))
      keyboard.at(-1).push({ text: "⚙ Admin", style: "primary" });
    if (q)
      await api("deleteMessage", {
        chat_id: key,
        message_id: m.message_id,
      }).catch(() => {});
    const greeting = menuTitle + (note ? "\n" + escape(note) : "");
    if (sendKeyboard) return sendKeyboard(greeting, keyboard, undefined, "home");
    return api("sendMessage", {
      chat_id: key, text: greeting, parse_mode: "HTML",
      reply_markup: {keyboard, resize_keyboard:true, is_persistent:true}
    });
  }
  if (route === "more") {
    const extra = (key,label) => button(translate(key,label),key==="daily" ? "daily:"+u.rev : key);
    return send("<b>"+units(u.balance,"credit")+"</b>  ·  <code>"+u.id+"</code>",[
      [extra("daily","Daily Bonus"),extra("refer","Invite")],
      [extra("seller","My Sales"),extra("support","Help")],
      home,
    ]);
  }
  if (["movies","myMovies","movieList","movie"].includes(route)) {
    const mine = route === "myMovies";
    const list = state.movies.filter(x => mine ? owned(x.id) : !x.hidden).reverse();
    const index = route === "movie" ? list.findIndex(x => x.id === id) : 0;
    check(index >= 0, "Movie unavailable. Open Movies to refresh.");
    if (mine || route === "movieList" || !list.length || (route === "movies" && arg !== undefined)) {
      return show(
        list.length ? (mine ? "<b>"+list.length+" saved</b>" : "<b>"+state.moviePrice+" credits each</b>")
          : mine ? "No purchases yet." : "No movies yet.",
        ...pageRows(list,arg,x=>button(compact(x.name,30)+(owned(x.id) ? " · Watch" : ""),
          (mine ? "movieGet:" : "movie:")+x.id),mine ? "myMovies" : "movieList"),
        [button(mine ? "Movies" : "My Movies",mine ? "movies" : "myMovies"),button("Library","library")],
      );
    }
    const movie = list[index], code = movie.id;
    const amount = state.moviePrice, short = amount - u.balance;
    const unlocked = owned(code);
    return send(
      movieCard(movie) + "\n\n" +
      (unlocked ? "<b>✓ Purchased</b>" :
        "<b>" + amount + " credits</b>  ·  Balance " + u.balance +
        (short > 0 ? "\nYou need " + short + " more credits." : "")),
      [
        unlocked ? [green("Watch","movieGet:"+code)] :
          short > 0 ? [state.starRate ? green("Buy credits","stars") : button("Credits","wallet"),
            button("Daily bonus","daily:"+u.rev)] :
          [green("Pay " + amount + " credits","movieBuy:"+code+":"+amount+":"+u.rev)],
        browse(list,index,"movie","movieList","All titles"),
        [button("My movies","myMovies"),...home],
      ], movie.poster,
    );
  }
  if (
    route === "movieBuy" ||
    route === "movieGet" ||
    route === "a_previewMovie"
  ) {
    if (route === "movieBuy")
      run({ op: "movieBuy", id, total: +price, rev: +revision });
    const { type, fileId, caption } = store.run((s) =>
      movieDelivery(s, key, owner, id),
    );
    try {
      await api(type === "video" ? "sendVideo" : "sendDocument", {
        chat_id: key,
        [type]: fileId,
        caption,
        protect_content: true,
      });
    } catch {
      return show(
        "Delivery failed. Retry at no extra cost.",
        [button("Retry", "movieGet:" + id), button("Help", "support")],
      );
    }
    return show(
      route === "movieBuy"
        ? "Paid " + price + " credits. Saved in My movies."
        : "Movie sent.",
      usingPanel
        ? [button("Movies", "a_movies")]
        : [button("My movies", "myMovies")],
    );
  }
  if (route === "support")
    return show(
      "<b>" +
        escape(branding?.support || "@DEVILHASHJ") +
        "</b>  ·  <code>" + u.id + "</code>\nFor orders, include the receipt ID.",
      [
        {
          text: "Message support",
          style: "success",
          url: "https://t.me/" + (branding?.support || "@DEVILHASHJ").slice(1),
        },
      ],
    );
  if (route === "wallet" || route === "ledger") {
    const page = Math.max(
      0,
      Math.min(Math.floor((u.history.length - 1) / 6), Number(arg) || 0),
    );
    const pages = Math.max(1, Math.ceil(u.history.length/6));
    const pager = [];
    if (page) pager.push(button("‹ Newer","ledger:"+(page-1)));
    if (page+1 < pages) pager.push(button("Older ›","ledger:"+(page+1)));
    if (route === "wallet") return show(
      "<b>" + units(u.balance,"credit") + "</b>  ·  <code>" + u.id + "</code>",
      [...(state.starRate ? [green("Buy credits","stars")] : []), button("History","ledger:0")],
    );
    return send(
      "<b>History</b>" + (pages>1 ? "  ·  "+(page+1)+"/"+pages : "") + "\n\n" +
      (u.history.slice(page*6,page*6+6).map(x =>
        "<b>"+(x.amount>0 ? "+" : "")+x.amount+"</b>  "+escape(compact(x.reason,38))+
        "\n"+new Date(x.t).toISOString().slice(0,10)+"  ·  <code>"+x.id+"</code>"
      ).join("\n\n") || "No transactions yet."),
      [...(pager.length ? [pager] : []), [button("‹ Credits","wallet"),...home]],
    );
  }
  if (route === "stars")
    return show(
      state.starRate
        ? "Pay with Telegram Stars. Credits work only in VaultX."
        : "Credit purchases are paused.",
      ...(state.starRate
        ? [100, 500, 1000].map((n) => [
            green(
              n + " credits · " + (n * state.starRate) / 100 + " ⭐",
              "invoice:" + n + ":" + state.starRate,
            ),
          ])
        : []),
    );
  if (route === "invoice") {
    const quote = store.run((s) =>
      starQuote(s, key, { coins: +id, rate: +price }),
    );
    return api("sendInvoice", {
      chat_id: key,
      ...quote,
      start_parameter: "credits",
    });
  }
  if (route === "refer") {
    const url = "https://t.me/"+me.username+"?start="+u.id;
    const count = u.history.filter(h=>h.kind==="Referral").length;
    return show(
      "<b>"+state.config.referral+" credits per friend</b>  ·  "+count+" referrals\n"+
      "Friends must check in twice, with 24h since joining. Up to 10 per day.",
      [{text:"Share",style:"success",url:"https://t.me/share/url?url="+encodeURIComponent(url)},
       {text:"Copy link",style:"primary",copy_text:{text:url}}],
    );
  }
  if (route === "daily")
    return show("<b>" + escape(note || run({ op: "daily" })) + "</b>\nNext bonus at 00:00 UTC.", [
      button("Credits", "wallet"),
    ]);
  if (route === "find") {
    save({ type: "search" });
    return send("Send a file name or keyword.", [cancel]);
  }
  if (!route && flow?.type === "search") {
    check(m.text?.trim(), "Send a keyword.");
    const list = state.products.filter(
      (p) =>
        publicFile(p) &&
        (p.name + " " + p.category + " " + p.description)
          .toLowerCase()
          .includes(m.text.trim().toLowerCase()),
    );
    save(null);
    return show(
      list.length
        ? "Matches · " +
            list.length +
            (list.length > 15 ? " (first 15 shown)" : "")
        : "No files found.",
      ...list
        .slice(0, 15)
        .map((p) => [
          button(compact(p.name,32), "item:" + p.id),
        ]),
      [button("Search again", "find")],
    );
  }
  if (route === "market" || route === "library") {
    const mine = route === "library";
    const files = state.products.filter(p=>mine ? owned(p.id) : publicFile(p) && !owned(p.id)).reverse();
    const library = button("Library","library");
    const myMovies = button("My Movies","myMovies");
    const search = button("Search","find");
    if (!files.length) {
      if (mine) return send(films ? "<b>"+units(films,"movie")+"</b>" : "No saved files yet.",
        [[button("Files","market"),myMovies],home]);
      return send(state.products.some(p=>publicFile(p) && owned(p.id))
        ? "All available files are in your library." : "No files available yet.",
        [[library,search],home]);
    }
    const i=Math.max(0,Math.min(files.length-1,Math.floor(Number(arg)||0)));
    const p=files[i];
    const heading="<b>"+escape(p.name)+"</b>";
    const meta=[p.category,p.file?.split(".").at(-1)?.toUpperCase()].filter(Boolean).map(escape).join("  ·  ");
    const cost=mine ? "" : "\n"+(p.current ? "<b>"+units(p.current,"credit")+"</b>" : "<b>Free</b>")+"  ·  Balance "+u.balance;
    const nav=[];
    if (i) nav.push(button("‹ Prev",route+":"+(i-1)));
    if (!mine && files.length>1) nav.push(button("All files","catalog:"+Math.floor(i/6)));
    if (i+1<files.length) nav.push(button("Next ›",route+":"+(i+1)));
    return send(heading+"\n"+meta+cost+(files.length>1 ? "   ·   "+(i+1)+"/"+files.length : ""),[
      mine ? [green("Download","get:"+p.id),myMovies] : [green("Details","item:"+p.id), search],
      ...(nav.length ? [nav] : []),
      [mine ? button("Files","market") : library,...home],
    ]);
  }
  if (
    route === "catalog" ||
    route === "seller" ||
    route === "queue"
  ) {
    const list = state.products
      .filter((p) =>
        route === "catalog"
          ? publicFile(p) && !owned(p.id)
          : route === "seller"
              ? p.seller === u.id
              : allowed(p),
      )
      .reverse();
    if (route === "queue")
      check(state.admin?.perms.includes("review"), "Admin access required.");
    const pages = Math.ceil(list.length/6);
    const page = Math.min(pages,1+Math.max(0,Math.floor(Number(arg)||0)));
    const summary = list.length ? {
      catalog: units(list.length,"file"),
      queue: list.length+" pending",
      seller: list.length+" submitted",
    }[route] : {
      catalog: "No new files.",
      queue: "No pending files.",
      seller: "No submissions yet.",
    }[route];
    return show(
      "<b>"+summary+"</b>" + (pages>1 ? "  ·  "+page+"/"+pages : ""),
      ...pageRows(
        list,
        arg,
        (p) =>
          button(
            route === "catalog" ? compact(p.name,32) :
              compact(p.name,21)+"  ·  "+(route==="seller" ? status(p) : units(p.ask,"credit")),
            { catalog:"item",seller:"mine",queue:"review" }[route] +
              ":" +
              p.id,
          ),
        route,
      ),
      ...(route === "catalog"
        ? [[button("Search", "find")]]
        : route === "queue"
          ? [[button("Admin Panel", "admin")]]
          : !list.length ? [[button(route==="seller" ? "Sell a file" : "Buy files", route==="seller" ? "sell" : "market")]] : []),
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
                ...(state.starRate ? [button("Buy credits", "stars")] : []),
                button("Daily bonus", "daily:" + u.rev),
              ],
            ]
          : [
              [
                green(
                  p.current
                    ? "Pay " + p.current + " credits"
                    : "Get file",
                  "pay:" + id + ":" + p.current + ":" + u.rev,
                ),
              ],
            ];
    const files = state.products.filter(x=>publicFile(x) && !owned(x.id)).reverse();
    const index = files.findIndex(x=>x.id===id);
    const meta = [p.category, p.version && "v"+p.version,
      p.file?.includes(".") && p.file.split(".").at(-1).toUpperCase(),
      p.bytes && (p.bytes >= 1048576 ? (p.bytes/1048576).toFixed(1)+" MB" :
        Math.ceil(p.bytes/1024)+" KB")].filter(Boolean);
    const cost = owned(id) ? "✓ Purchased" : p.current ? p.current+" credits" : "Free";
    return show(
      "<b>" + escape(p.name) + "</b>\n" + escape(meta.join("  ·  ")) +
      "\n\n" + description(p.description) +
      "\n\n<blockquote><b>" + cost + "</b>   ·   Balance " + u.balance +
      (u.balance < p.current && !owned(id) ? "\nYou need "+(p.current-u.balance)+" more credits." : "") +
      "</blockquote>\n<b>License</b>  ·  " + escape(p.license),
      ...rows,
      index<0 ? [button("Library","library")] : browse(files,index,"item","catalog","All files"),
    );
  }
  if (route === "pay" || route === "get") {
    const p = file(id);
    const receipt =
      route === "pay"
        ? run({ op: "checkout", ids: [id], total: +price, rev: +revision })
        : u.library.find((l) => l.id === id && !l.refunded)?.receipt;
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
        "Delivery failed. Retry at no extra cost.",
        [button("Retry download", "get:" + id)],
      );
    }
    return show(
      route === "pay"
        ? "✅ <b>Saved in My files</b>\n\n" + escape(p.name) + "\n<blockquote>Paid   ·   " + price + " credits\nReceipt   ·   <code>" + receipt + "</code></blockquote>"
        : "📁 <b>File sent</b>" + (receipt ? "\nReceipt   ·   <code>" + receipt + "</code>" : ""),
      usingPanel
        ? [button("Admin Panel", "admin")]
        : [button("Buy files", "market")],
    );
  }
  if (route === "admin" && key !== owner) {
    check(state.admin?.perms.includes("review"), "Admin access required.");
    return show("<b>File reviews</b>", [green("Review files", "queue")]);
  }
  if (
    key === owner &&
    (route === "admin" ||
      route?.startsWith("a_") ||
      route === "commit" ||
      (!route && flow?.type === "input"))
  ) {
    const back = [button("Admin Panel", "admin")];
    const panel = (text, ...rows) => send(text, [...rows, [...back, ...home]]);
    const ask = (label, a) => {
      save({ type: "input", a });
      return send(label, [cancel]);
    };
    const confirm = (label, a) => {
      const nonce = randomUUID();
      save({ type: "confirm", a, nonce, expires: Date.now() + 300000 });
      return send("<b>" + escape(label) + "</b>\n<i>Expires in 5 minutes</i>", [
        [green("Confirm", "commit:" + nonce), ...cancel],
      ]);
    };
    if (route === "commit") {
      check(
        flow?.type === "confirm" &&
          flow.nonce === id &&
          flow.expires > Date.now(),
        "This confirmation expired. Use /admin.",
      );
      const data =
        flow.a.op === "replace"
          ? await checkedFile(api, flow.a.fileId)
          : undefined;
      const result = store.run((s) => {
        const pending = s.chat[key];
        check(
          pending?.type === "confirm" &&
            pending.nonce === id &&
            pending.expires > Date.now(),
          "This confirmation has expired. Open /admin again.",
        );
        const response = manage(
          s,
          key,
          owner,
          pending.a,
          Date.now(),
          store.db,
          data,
        );
        delete s.chat[key];
        return response;
      });
      return panel("✅ " + result);
    }
    const s = store.run((s) => s),
      users = Object.values(s.users).filter((v) => v.joined);
    const member = (k) => {
      const v = users.find((x) => x.id === k);
      check(v, "Member not found.");
      return v;
    };
    const active = state.products.filter((p) =>
      ["Published", "Archived"].includes(p.status),
    );
    if (route === "admin") {
      const orders = users
        .flatMap((v) => v.library)
        .filter((l) => l.paid && !l.refunded);
      return show(
        "<b>" + (s.maintenance ? "🔴 Paused" : "🟢 Open") + "</b>  ·  " + units(users.length,"member") + "\n" +
        units(active.filter(publicFile).length,"file") + "  ·  " + units(s.movies.filter(x=>!x.hidden).length,"movie") + "\n" +
        "<blockquote>" + units(orders.length,"order") + "  ·  " + orders.reduce((n,l)=>n+l.paid,0) + " credits spent\n" +
        users.reduce((n,v)=>n+v.balance,0) + " credits in wallets</blockquote>",
        [
          green(
            "Reviews · " + state.products.filter(allowed).length,
            "queue",
          ),
        ],
        [button("Files", "a_files"), green("Add file", "sell")],
        [
          button("Movies", "a_movies"),
          green("Upload movie", "a_uploadMovie"),
        ],
        [button("Members","a_users"),button("Credit rates","a_rates"),button("Tools","a_tools")],
      );
    }
    if (route === "a_tools") return panel("<b>Store tools</b>",
      [button("Payments","a_payments"),button("Settings","a_settings")],
      [button("Broadcasts","a_news"),button("Activity","a_log")]);
    if (route === "a_movies")
      return panel(
        "<b>Movies</b> · " +
          s.moviePrice +
          " credits each\n" +
          s.movies.length +
          " titles",
        [
          green("Upload movie", "a_uploadMovie"),
          button("Set price", "a_movieRate"),
        ],
        ...pageRows(
          s.movies,
          arg,
          (x) =>
            button(compact(x.name,26) + (x.hidden ? " · Hidden" : ""), "a_movie:" + x.id),
          "a_movies",
        ),
      );
    if (route === "a_movieRate")
      return ask(
        "Price per movie in credits (1–1,000,000)?\nPast purchases stay unlocked.",
        { op: "movieRate", field: "Movie price" },
      );
    const movieStep = (step, draft = {}) => {
      const a = {
        op: "movieAdd",
        step,
        ...(step >= 1 ? { name: draft.name } : {}),
        ...(step >= 2 ? { poster: draft.poster } : {}),
        ...(step >= 3 ? { description: draft.description } : {}),
      };
      save({ type: "input", a });
      return send(
        "<b>" +
          (step + 1) +
          "/4 · " +
          movieSteps[step] +
          "</b>\n" +
          (a.name ? escape(a.name) + "\n" : "") +
          movieInstructions[step],
        [[...(step ? [button("‹ Back", "a_movieBack")] : []), ...cancel]],
      );
    };
    if (route === "a_uploadMovie") return movieStep(0);
    if (route === "a_movieBack") {
      check(
        flow?.a?.op === "movieAdd" && flow.a.step > 0,
        "Restart from Upload movie.",
      );
      return movieStep(flow.a.step - 1, flow.a);
    }
    if (route === "a_movie" || route === "a_hideMovie") {
      const x = s.movies.find((x) => x.id === id);
      check(x, "Movie not found.");
      const label = x.hidden ? "List movie" : "Hide movie";
      if (route === "a_hideMovie")
        return confirm(label + " · " + x.name + "?", {
          op: "movieVisibility",
          id,
          hidden: !x.hidden,
        });
      return send(
        movieCard(x) +
          "\n\n" +
          (x.hidden ? "Hidden" : "Listed") +
          " · " +
          s.moviePrice +
          " credits\nBuyers: " +
          users.filter((v) => v.library.some((l) => l.id === id && !l.refunded))
            .length,
        [
          [
            button("Preview movie", "a_previewMovie:" + id),
            button(label, "a_hideMovie:" + id, x.hidden ? "success" : "danger"),
          ],
          [button("Movies", "a_movies")],
          back,
          home,
        ],
        x.poster,
      );
    }
    if (route === "a_rates")
      return panel(
        "<b>Credit rates</b>",
        ...Object.entries({
          welcome: "Welcome",
          daily: "Daily bonus",
          referral: "Referral",
        }).map(([k, label]) => [
          button(label + " · " + s.config[k], "a_rate:" + k),
        ]),
        [button("100 credits · " + s.starRate + " ⭐", "a_rate:stars")],
      );
    if (route === "a_rate")
      return ask(
        id === "stars"
          ? "Stars per 100 credits (1–1000)? Send 0 to pause."
          : "How many credits for " + id + "? (0–10000)",
        { op: id === "stars" ? "stars" : "rate", field: id },
      );
    if (route === "a_settings")
      return panel(
        "<b>Store settings</b>\nRequired channels: " +
          escape(
            [process.env.CHANNEL, ...(s.channels || [])]
              .filter(Boolean)
              .join(", ") || "None",
          ),
        ...Object.entries({
          submit: "Selling",
          checkout: "Buying",
          daily: "Daily bonus",
        }).map(([k, label]) => [
          button(
            label + " · " + (s.paused.includes(k) ? "Off" : "On"),
            "a_toggle:" + k,
          ),
        ]),
        [button("Change channel", "a_channel")],
        [
          s.maintenance
            ? green("Reopen store", "a_pause")
            : red("Pause store", "a_pause"),
        ],
      );
    if (route === "a_toggle")
      return confirm(
        (s.paused.includes(id) ? "Enable " : "Disable ") +
          { submit: "selling", checkout: "buying", daily: "daily bonus" }[id] +
          "?",
        { op: "toggle", field: id },
      );
    if (route === "a_pause")
      return confirm(
        s.maintenance ? "Reopen store?" : "Pause the store for customers?",
        { op: "pause" },
      );
    if (route === "a_channel")
      return ask(
        "Send a public @channel where the bot is admin. Send off to remove the extra channel.",
        { op: "channel" },
      );
    if (route === "a_news")
      return panel(
        "<b>Announcements</b>\n" +
          s.broadcasts
            .slice(0, 5)
            .map(
              (b) =>
                escape(b.text.slice(0, 40)) +
                " · " +
                b.status +
                " · " +
                b.ok +
                " sent, " +
                b.failed +
                " failed",
            )
            .join("\n"),
        [button("Write message", "a_write")],
        ...s.broadcasts
          .filter((b) => b.status === "Sending")
          .slice(0, 5)
          .map((b) => [red("Stop " + b.text.slice(0, 32), "a_stop:" + b.id)]),
      );
    if (route === "a_stop")
      return confirm("Stop remaining deliveries?", { op: "stop", id });
    if (route === "a_write")
      return ask(
        "Write a message (max 1,000 characters). You’ll see a preview.",
        { op: "broadcast" },
      );
    if (route === "a_files")
      return panel(
        "<b>Manage files</b>",
        ...pageRows(
          active.reverse(),
          arg,
          (p) =>
            button(
              compact(p.name,22) +
                " · " +
                (publicFile(p) ? p.current + " credits" : "Hidden"),
              "a_file:" + p.id,
            ),
          route,
        ),
      );
    if (route === "a_file") {
      const p = file(id);
      return panel(
        "<b>" +
          escape(p.name) +
          "</b>\n" +
          p.current +
          " credits · " +
          p.status +
          "\nFile ID: " +
          id +
          "\nSeller: " +
          p.seller,
        [
          button("Download", "get:" + id),
          button("Edit price", "a_price:" + id),
        ],
        [button("Replace file", "a_replace:" + id)],
        [
          publicFile(p)
            ? red("Hide file", "a_archive:" + id)
            : green("List again", "a_archive:" + id),
        ],
      );
    }
    if (route === "a_replace") {
      const p = file(id);
      return ask(
        "Send the new version of " +
          p.name +
          " as a document (max 5 MB). Buyers get the new version.",
        { op: "replace", id, updated: p.updated },
      );
    }
    if (route === "a_price")
      return ask("New price in credits? Use 0 for free.", {
        op: "price",
        id,
        updated: file(id).updated,
      });
    if (route === "a_archive")
      return confirm(
        (publicFile(file(id)) ? "Hide " : "List ") + file(id).name + "?",
        { op: "archive", id, updated: file(id).updated },
      );
    if (route === "a_users")
      return panel(
        "<b>Members</b>",
        [button("Find member", "a_find")],
        ...pageRows(
          users.reverse(),
          arg,
          (v) => button(compact(v.name,18) + " · " + v.id, "a_user:" + v.id),
          route,
        ),
      );
    if (route === "a_find")
      return ask("Send a VaultX ID, Telegram ID or name.", { op: "find" });
    if (route === "a_user") {
      const v = member(id);
      return panel(
        "<b>" +
          escape(v.name) +
          "</b> · " +
          id +
          "\n" +
          v.balance +
          " credits · " +
          v.library.filter((l) => !l.refunded && l.kind !== "movie").length +
          " files\nInvited by " +
          (v.ref || "—") +
          " · " +
          (v.role || "Customer"),
        [
          button("Orders", "a_orders:" + id),
          button("Credit history", "a_history:" + id),
        ],
        [button("Edit balance", "a_adjust:" + id)],
        ...(v === s.users[key]
          ? []
          : [
              [
                button(
                  v.frozen ? "Unfreeze credits" : "Freeze credits",
                  "a_member:" + id + ":frozen",
                ),
                button(
                  v.suspended ? "Allow selling" : "Block selling",
                  "a_member:" + id + ":suspended",
                ),
              ],
              [
                button(
                  v.role ? "Remove role" : "Make reviewer",
                  "a_role:" + id,
                ),
                v.banned
                  ? green("Unban", "a_member:" + id + ":banned")
                  : red("Ban", "a_member:" + id + ":banned"),
              ],
            ]),
      );
    }
    if (route === "a_role")
      return confirm(
        (member(id).role
          ? "Remove admin access from "
          : "Allow file approvals by ") +
          id +
          "?",
        { op: "role", id, value: member(id).role ? "" : "Product Reviewer" },
      );
    if (route === "a_member")
      return confirm(
        ({frozen: member(id).frozen ? "Unfreeze credits for " : "Freeze credits for ",
          suspended: member(id).suspended ? "Allow sales by " : "Block sales by ",
          banned: member(id).banned ? "Unban " : "Ban "})[price] + id + "?",
        { op: "member", id, field: price },
      );
    if (route === "a_adjust")
      return ask(
        "Send the change and reason, e.g. -5 Duplicate payment.",
        { op: "adjust", id },
      );
    if (route === "a_orders") {
      const list = member(id).library.filter((l) => !l.refunded && l.paid);
      return panel(
        id +
          " · " +
          (list.length
            ? "Select an order to review a refund."
            : "No paid orders."),
        ...pageRows(
          list,
          price,
          (l) =>
            button(
              l.receipt + " · " + l.paid + " credits",
              "a_refund:" + id + ":" + l.receipt,
            ),
          route + ":" + id,
        ),
      );
    }
    if (route === "a_refund") {
      const l = member(id).library.find((x) => x.receipt === price);
      check(l);
      return confirm(
        "Refund " +
          l.paid +
          " credits to " +
          id +
          " and remove access to " +
          (l.kind === "movie"
            ? s.movies.find((x) => x.id === l.id)?.name
            : file(l.id).name) +
          "?",
        { op: "refund", id, receipt: price },
      );
    }
    if (["a_history", "a_log", "a_payments"].includes(route)) {
      const history = route === "a_history",
        prefix = history ? route + ":" + id : route;
      const data = history
        ? member(id).history
        : route === "a_log"
          ? s.audit
          : [
              ...s.paymentExceptions,
              ...Object.values(s.payments)
                .filter((p) => p.paid)
                .reverse(),
            ];
      const n = Math.max(0, Math.floor(Number(history ? price : id) || 0));
      return panel(
        "<b>" +
          (history
            ? id + " · Credits"
            : route === "a_log"
              ? "Admin history"
              : "Stars payments") +
          "</b>\n" +
          (data
            .slice(n * 6, n * 6 + 6)
            .map((x) =>
              escape(
                new Date(x.t || x.paid).toISOString().slice(0, 10) +
                  " · " +
                  (history
                    ? x.id + " · " + x.reason.slice(0, 70) + " · " + x.amount
                    : route === "a_log"
                      ? x.actor + " · " + activity(x.details)
                      : x.user +
                        " · " +
                        (x.reason ||
                          x.stars +
                            " ⭐ · " +
                            x.receipt +
                            (x.refunded ? " · refunded" : ""))),
              ),
            )
            .join("\n\n") || "No records."),
        ...(n ? [[button("‹ Prev", prefix + ":" + (n - 1))]] : []),
        ...(data.length > (n + 1) * 6
          ? [[button("Next ›", prefix + ":" + (n + 1))]]
          : []),
      );
    }
    if (!route && flow?.type === "input") {
      const a = flow.a,
        value = m.text?.trim();
      if (a.op === "movieAdd") {
        if (a.step === 0) {
          check(
            value && value.length <= 80,
            "Send a title with 1–80 characters.",
          );
          check(
            !s.movies.some((x) => x.name.toLowerCase() === value.toLowerCase()),
            "That title already exists. Send a different title.",
          );
          return movieStep(1, { name: value });
        }
        if (a.step === 1) {
          const poster = m.photo?.at(-1)?.file_id;
          check(
            poster && !m.has_protected_content,
            "Send the poster as a shareable Telegram photo.",
          );
          return movieStep(2, { ...a, poster });
        }
        if (a.step === 2) {
          check(
            value && value.length <= 650,
            "Send a description with 1–650 characters.",
          );
          return movieStep(3, { ...a, description: value });
        }
        check(a.step === 3, "Restart from Upload movie.");
        const media = m.video || m.document;
        check(
          !m.has_protected_content &&
            media?.file_id &&
            media.file_unique_id &&
            (m.video ||
              (/\.(mp4|mkv)$/i.test(media.file_name || "") &&
                ["video/mp4", "video/x-matroska", "video/matroska"].includes(
                  media.mime_type,
                ))),
          "Send a shareable Telegram video or MP4/MKV video document.",
        );
        check(
          !s.movies.some((x) => x.unique === media.file_unique_id),
          "This movie is already uploaded. Send a different file.",
        );
        const nonce = randomUUID();
        const draft = {
          ...a,
          step: 4,
          fileId: media.file_id,
          unique: media.file_unique_id,
          type: m.video ? "video" : "document",
          price: s.moviePrice,
          rights: true,
        };
        const preview =
          movieCard(draft) +
          "\n\nFile: " +
          escape((media.file_name || "Telegram video").slice(0, 60)) +
          "\nPrice: " +
          s.moviePrice +
          " credits\n\nConfirm you have distribution rights.";
        const result = await send(
          preview,
          [
            [green("Confirm", "commit:" + nonce)],
            [button("‹ Back", "a_movieBack"), ...cancel],
          ],
          draft.poster,
        );
        save({
          type: "confirm",
          a: draft,
          nonce,
          expires: Date.now() + 300000,
        });
        return result;
      }
      if (a.op === "replace") {
        check(
          m.document?.file_name?.length <= 90 &&
            m.document.file_size <= 5000000,
          "Send a document up to 5 MB.",
        );
        return confirm(
          "Replace " + file(a.id).name + " with " + m.document.file_name + "?",
          { ...a, file: m.document.file_name, fileId: m.document.file_id },
        );
      }
      check(value, "Please send text.");
      if (a.op === "find") {
        const results = users.filter(
          (v) =>
            s.users[value]?.id === v.id ||
            v.id === value.toUpperCase() ||
            v.name.toLowerCase().includes(value.toLowerCase()),
        );
        save(null);
        return panel(
          results.length ? "Matching members" : "No matches.",
          ...results
            .slice(0, 12)
            .map((v) => [button(compact(v.name,18) + " · " + v.id, "a_user:" + v.id)]),
          [button("Search again", "a_find")],
        );
      }
      if (a.op === "channel") {
        if (value !== "off") {
          check(
            /^@[A-Za-z0-9_]{5,32}$/.test(value),
            "Send a public @channel or off.",
          );
          const bot = await api("getChatMember", {
            chat_id: value,
            user_id: me.id,
          }).catch(() => null);
          check(
            bot?.status === "administrator",
            "Make the bot an admin of that channel first.",
          );
        }
        return confirm("Required channel: " + value, {
          ...a,
          value: value === "off" ? "" : value,
        });
      }
      if (a.op === "broadcast") {
        check(value.length <= 1000);
        return confirm(
          "Send to " +
            users.filter((v) => !v.banned).length +
            " members?\n\n" +
            value,
          { ...a, value },
        );
      }
      if (a.op === "adjust") {
        const match = value.match(/^([+-]?\d{1,7})\s+(.{1,150})$/);
        check(match, "Include the amount and a reason.");
        return confirm(a.id + " · " + value, {
          ...a,
          amount: +match[1],
          reason: match[2],
        });
      }
      check(/^\d{1,7}$/.test(value), "Send a whole number.");
      return confirm(
        (a.op === "price"
          ? file(a.id).name
          : a.op === "stars"
            ? "Stars per 100 credits"
            : a.field) +
          " → " +
          value,
        { ...a, value: +value },
      );
    }
  }

  if (route === "withdraw") {
    run({ op: "withdraw", id });
    return show("File withdrawn.");
  }
  if (route === "mine" || route === "review") {
    const p = file(id),
      review = route === "review";
    check(review ? state.admin?.perms.includes("review") : p.seller === u.id);
    const rows = [[button("Download", "get:" + id)]];
    if (!review && allowed(p))
      rows.push([red("Withdraw", "withdraw:" + id)]);

    if (review && allowed(p) && p.seller !== u.id) {
      const tag = id + ":" + p.ask + ":" + p.updated;
      rows.push([
        green("Approve", "approve:" + tag),
        red("Reject", "reject:" + tag),
      ]);
    }
    rows.push([button("‹ Back", review ? "queue" : "seller")]);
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
          " credits and pay the seller " +
          p.ask +
          " credits once?",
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
        "Send the seller a reason for rejection.",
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
    return show("✅ File listed. Paid " + p.ask + " credits.", [
      button("Reviews", "queue"),
    ]);
  }
  if (!route && flow?.type === "reject") {
    check(file(flow.id).updated === flow.updated);
    run({
      op: "moderate",
      id: flow.id,
      updated: flow.updated,
      status: "Rejected",
      reason: m.text,
      confirm: true,
    });
    save(null);
    notifyFile(store, api, owner, u.id, "moderate", flow.id).catch(() => {});
    return show("File rejected. No credits paid.", [
      button("Reviews", "queue"),
    ]);
  }
  if (route === "sell") {
    check(
      !u.suspended && store.run((s) => !s.paused.includes("submit")),
      "Selling is paused.",
    );
    save({ type: "sell", step: "file", nonce: randomUUID().slice(0, 8) });
    return send(
      "<b>1/"+(key===owner?5:6)+" · File</b>\nSend a document up to 5 MB.\n" +
      "<i>TXT, MD, CSV, JSON, PNG, JPG, WEBP, CSS, PY, HTML, JS</i>" +
      (key===owner ? "" : "\nPayment requires admin approval."),
      [cancel],
    );
  }
  if (flow?.type === "sell") {
    const prompt = (text) => {
      save(flow);
      const step = {name:2,description:3,price:5,ask:6}[flow.step];
      const label = {name:"Title",description:"Description",price:"Price",ask:"Reward"}[flow.step];
      return send("<b>"+step+"/"+(key===owner?5:6)+" · "+label+"</b>\n"+text,[cancel]);
    };
    if (route === "category") {
      check(flow.step === "category" && price === flow.nonce && categories[id]);
      flow.category = categories[id];
      flow.step = "price";
      return prompt(
        "Price in credits? Use 0 for free.",
      );
    }
    if (route === "submitFile") {
      check(flow.step === "confirm" && flow.nonce === id);
      check(
        !u.suspended,
        "Selling is paused for this account. Contact support.",
      );
      const data = await checkedFile(api, flow.fileId);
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
      if (key === owner)
        return show("File published.", [button("Admin Panel", "admin")]);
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
          " credits if approved.\nFile ID: " +
          escape(result.split(" · ")[1]),
        [button("My sales", "seller")],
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
        return prompt("Send a title (max 80 characters).");
      }
      const value = m.text?.trim();
      check(value, "Please send text.");
      if (flow.step === "name") {
        check(value.length <= 80, "Use a name with up to 80 characters.");
        flow.name = value;
        flow.step = "description";
        return prompt("Describe the file and what it needs to run.");
      }
      if (flow.step === "description") {
        check(
          value.length <= 1500,
          "Use up to 1,500 characters.",
        );
        flow.description = value;
        flow.step = "category";
        save(flow);
        return send("<b>4/"+(key===owner?5:6)+" · Category</b>", [
          ...pairs(categories.map((c,i)=>button(categoryNames[c] || c,"category:"+i+":"+flow.nonce))),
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
          if (key !== owner) {
            flow.step = "ask";
            return prompt(
              "How many credits do you want? Paid once on approval.",
            );
          }
        }
        flow.ask = key === owner ? 0 : +value;
        flow.step = "confirm";
        save(flow);
        return send(
          "<b>" +
            escape(flow.name) +
            "</b>\n" +
            description(flow.description) +
            "\n<blockquote>" +
            escape(flow.file) +
            " · " +
            escape(flow.category) +
            "\nBuyer pays: " +
            flow.price +
            (key === owner ? "" : " credits\nYour reward: " + flow.ask) +
            " credits</blockquote>Confirm you have permission to sell this for personal use only. No resale.",
          [
            [
              green(
                key === owner
                  ? "Publish"
                  : "Submit for review",
                "submitFile:" + flow.nonce,
              ),
            ],
            cancel,
          ],
        );
      }
    }
  }
  return show("Choose an option from the menu.");
}
