const picture = (src) =>
  src ? '<img class=photo alt="Uploaded preview" src="' + esc(src) + '">' : "";
const $ = (q) => document.querySelector(q),
  root = $("#root"),
  dlg = $("dialog"),
  tg = window.Telegram?.WebApp;
// Preserve the signed payload before in-app routing changes the hash.
const launchData =
  tg?.initData ||
  new URLSearchParams(location.hash.slice(1)).get("tgWebAppData") ||
  "";
tg?.ready();
tg?.expand();
let S,
  U,
  P,
  now,
  today,
  busy = false,
  timeout,
  handlers = [],
  page,
  detail,
  adminPage,
  filters = {},
  limit = 12;
const params = new URLSearchParams(location.search),
  adminRoute = location.pathname === "/admin";
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const icon = (n, size = 18) =>
  '<i data-lucide="' +
  n +
  '" style="width:' +
  size +
  "px;height:" +
  size +
  'px"></i>';
const art = (n, size = 64) =>
  '<span class="pixel p' +
  n +
  '" style="width:' +
  size +
  "px;height:" +
  size +
  "px;background-position:" +
  (n % 3) * 50 +
  "% " +
  Math.floor(n / 3) * 50 +
  '%"></span>';
const coin = () => '<span class="coin">V</span>';
const fmt = (x) => Number(x).toLocaleString("en-US"),
  vc = (n) => coin() + " " + fmt(n) + " VC",
  date = (t) => new Date(t).toISOString().slice(0, 10),
  time = (t) => new Date(t).toLocaleString(),
  day = 86400000;
const until = (t) => {
  let min = Math.ceil((t - now) / 60000);
  return min <= 0 ? "Ready" : Math.floor(min / 60) + "h " + (min % 60) + "m";
};
const pct = (i, n) =>
  '<progress value="' + Math.min(i, n) + '" max="' + n + '"></progress>';
const row = (...args) => '<div class="row">' + args.join("") + "</div>",
  stack = (...args) => '<div class="stack">' + args.join("") + "</div>",
  grid = (items, n = 2) =>
    '<div class="grid g' + n + '">' + items.join("") + "</div>";
const panel = (content, css = "") =>
    '<section class="panel ' + css + '">' + content + "</section>",
  empty = (txt = "No activity yet") =>
    panel('<div class="empty">' + icon("inbox", 25) + esc(txt) + "</div>"),
  small = (x) => "<small>" + x + "</small>",
  title = (x) => "<h2>" + x + "</h2>";
const event = (f) => ' data-run="' + (handlers.push(f) - 1) + '" ';
const btn = (label, f, css = "") =>
  '<button type="button" class="' +
  css +
  '" ' +
  event(f) +
  ">" +
  label +
  "</button>";
const go = (p, id) => {
  dlg.close();
  if (p === "admin" && !adminRoute) return location.assign("/admin");
  if (adminRoute && p !== "admin") return location.assign("/?page=" + p);
  location.hash = p + (id ? "~" + id : "");
  route();
};
const link = (label, p, css = "", id) => btn(label, () => go(p, id), css);
const group = (name, content, more = "") =>
  '<div class="section">' + row(title(name), more) + content + "</div>";
const draw = () => {
  lucide.createIcons({ attrs: { "stroke-width": 1.85 } });
  localize(root, U.lang);
  localize(dlg, U.lang);
};
function toast(x) {
  $("#toast").textContent = translations.get(x)?.[U?.lang] || x;
  $("#toast").className = "show";
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("#toast").className = ""), 3600);
}
document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-run]");
  if (target && !busy) handlers[+target.dataset.run]?.();
});
function modal(name, html) {
  dlg.innerHTML =
    row(
      title(esc(name)),
      btn(icon("x"), () => dlg.close(), "square"),
    ) + html;
  draw();
  if (!dlg.open) dlg.showModal();
}
function shortage(amount) {
  const n = fmt(amount);
  return {
    en: "Insufficient Vault Coins. You need " + n + " more VC.",
    te: "వాల్ట్ కాయిన్లు సరిపోవు. ఇంకా " + n + " VC కావాలి.",
    hi: "वॉल्ट कॉइन कम हैं। आपको " + n + " VC और चाहिए।",
  }[U.lang];
}
function confirmAction(name, html, fn, missing = 0) {
  modal(
    name,
    stack(
      html,
      '<div class="feedback" role="alert" aria-live="assertive">' +
        (missing ? esc(shortage(missing)) : "") +
        "</div>",
      row(
        btn("Cancel", () => dlg.close(), "danger"),
        missing && S.starRate && !S.preview ? link("⭐ Buy VC", "wallet") : "",
        missing
          ? link(
              { en: "Earn VC", te: "VC సంపాదించండి", hi: "VC कमाएँ" }[U.lang],
              "missions",
              "primary",
            )
          : btn("Confirm", fn, "primary"),
      ),
    ),
  );
}
async function api(body = {}, next) {
  if (busy) return;
  busy = true;
  document.body.classList.add("loading");
  try {
    const res = await fetch("/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Telegram": launchData,
        "X-Ref": params.get("ref") || "",
      },
      body: JSON.stringify({ rev: U?.rev, ...body }),
    });
    if (
      body.op === "download" &&
      res.ok &&
      res.headers.has("Content-Disposition")
    ) {
      let a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = res.headers.get("Content-Disposition").split('"')[1];
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast("Download requested");
      return;
    }
    const data = await res.json();
    if (!res.ok)
      throw Error(data.shortfall ? shortage(data.shortfall) : data.error);
    if (body.op === "invoice") {
      if (!tg?.openInvoice || !data.invoice)
        throw Error("Update Telegram and reopen My Wallet.");
      dlg.close();
      tg.openInvoice(data.invoice, (status) => {
        if (status === "paid" || status === "pending") {
          toast(
            "Waiting for Telegram confirmation. Check My Wallet or /paysupport.",
          );
          for (const delay of [800, 3500, 9000])
            setTimeout(() => {
              if (page === "wallet" && !dlg.open) api();
            }, delay);
        } else
          toast(
            status === "cancelled"
              ? "Payment cancelled"
              : "Payment failed. Check your wallet before retrying.",
          );
      });
      return;
    }
    if (body.op === "download") {
      toast(data.message);
      return;
    }
    S = data;
    U = S.u;
    P = S.products;
    now = S.now;
    today = date(now);
    dlg.close();
    if (next) go(next);
    else render();
    if (S.message)
      toast(
        body.op === "submit"
          ? body.draft
            ? "Draft saved"
            : "Sent to admin for approval"
          : body.op === "moderate" && body.status === "Published"
            ? "File approved and seller paid"
            : S.message,
      );
  } catch (e) {
    toast(e.message);
    if (dlg.open) {
      let feedback = dlg.querySelector(".feedback");
      if (!feedback) {
        feedback = document.createElement("div");
        feedback.className = "feedback";
        feedback.setAttribute("role", "alert");
        dlg.append(feedback);
      }
      feedback.textContent =
        translations.get(e.message)?.[U?.lang] || e.message;
      feedback.scrollIntoView({ block: "nearest" });
    }
    if (e.message.includes("Refresh before")) setTimeout(() => api(), 500);
    if (body.op === "box" || body.op === "spin") render();
    if (!S)
      root.innerHTML =
        "<main>" +
        panel(
          stack(
            title("VaultX"),
            esc(e.message),
            e.message.includes("/app") && tg?.close
              ? btn("Back to chat", () => tg.close(), "primary")
              : btn("Retry", () => api()),
          ),
        ) +
        "</main>";
  } finally {
    busy = false;
    document.body.classList.remove("loading");
  }
}
const act = (label, op, extra = {}, css = "", next) =>
  btn(label, () => api({ op, ...extra }, next), css);
const menus = {
  home: ["Home", "layout-dashboard"],
  market: ["Buy Files", "shopping-bag"],
  farm: ["My Farm", "sprout"],
  wallet: ["My Wallet", "wallet"],
  library: ["My Files", "library-big"],
  wish: ["Wishlist", "heart"],
  daily: ["Daily Bonus", "calendar-check"],
  missions: ["Tasks", "target"],
  spin: ["Lucky Spin", "aperture"],
  box: ["Mystery Box", "gift"],
  refer: ["Refer & Earn", "users"],
  leaders: ["Leaderboard", "trophy"],
  teams: ["Teams", "users-round"],
  seller: ["My Selling History", "store"],
  more: ["More", "grid-2x2"],
  settings: ["Settings", "settings"],
  support: ["Support", "headphones"],
  profile: ["My Profile", "user"],
  sell: ["Sell Your File", "upload"],
  premium: ["Premium", "crown"],
  gift: ["Gifts", "gift"],
  redeem: ["Redeem Code", "ticket"],
  requests: ["File Requests", "messages-square"],
  cart: ["Shopping Cart", "shopping-cart"],
  notifications: ["Notifications", "bell"],
  product: ["File details", "package"],
  clone: ["Clone Bot", "bot"],
  admin: ["Admin", "shield"],
  store: ["My Store", "store"],
  member: ["Member profile", "user"],
};
const tr = {
  hi: "डैशबोर्ड|बाज़ार|मेरा खेत|वॉलेट|लाइब्रेरी|पसंद|दैनिक इनाम|मिशन|लकी स्पिन|मिस्ट्री बॉक्स|आमंत्रण|रैंकिंग|टीम|विक्रेता केंद्र|और विकल्प|सेटिंग्स|सहायता|प्रोफ़ाइल|फ़ाइल बेचें|प्रीमियम|उपहार|कोड|अनुरोध|कार्ट|सूचनाएं",
  te: "డాష్‌బోర్డ్|మార్కెట్|నా తోట|వాలెట్|లైబ్రరీ|కోరికలు|రోజువారీ బహుమతులు|మిషన్లు|లక్కీ స్పిన్|మిస్టరీ బాక్స్|ఆహ్వానం|ర్యాంకులు|జట్లు|విక్రేత కేంద్రం|మరిన్ని|సెట్టింగులు|సహాయం|ప్రొఫైల్|ఫైళ్లు అమ్మండి|ప్రీమియం|బహుమతులు|కోడ్|అభ్యర్థనలు|కార్ట్|నోటిఫికేషన్లు",
};
const label = (p) =>
  tr[U.lang]?.split("|")[Object.keys(menus).indexOf(p)] || menus[p][0];
const logo =
  '<div class="logo"><svg viewBox="0 0 42 38"><path fill="#33efd1" d="M0 3h11l10 18L31 3h11L21 38z"/><path fill="#12a99b" d="M15 3h12l-6 11z"/></svg>Vault<b>X</b></div>';
function nav(p) {
  return link(
    icon(menus[p][1], 19) +
      label(p) +
      (p === "wish" && U.wish.length ? "<em>" + U.wish.length + "</em>" : ""),
    p,
    "nav " + (page === p ? "active" : ""),
  );
}
function route() {
  [page, detail] = (
    (location.hash.startsWith("#tgWebApp") ? "" : location.hash.slice(1)) ||
    params.get("page") ||
    "home"
  ).split("~");
  if (adminRoute) page = "admin";
  else if (!Object.hasOwn(menus, page) || page === "admin") page = "home";
  filters = {};
  limit = 12;
  window.scrollTo(0, 0);
  if (S) render();
}
window.onhashchange = route;
function render() {
  handlers = [];
  document.body.classList.toggle("light", !!U.prefs.light);
  if (!U.joined) {
    root.innerHTML =
      "<main>" +
      panel(
        stack(
          logo,
          '<img width="100%" src="/hero.png">',
          title("Discover • Earn • Grow • Trade"),
          terms(),
          form(
            [
              ["lang", "Language", { en: "English", te: "తెలుగు", hi: "हिंदी" }],
              ["accept", "I accept the terms", "check"],
            ],
            "Join VaultX",
            (a) => api({ op: "join", ...a }),
          ),
        ),
      ) +
      "</main>";
    draw();
    return;
  }
  let side =
    (S.branding ? "<div class=logo>" + esc(S.branding.name) + "</div>" : logo) +
    ["home", "market", "library", "wish", "sell", "seller"].map(nav).join("") +
    "<h5>Coins & rewards</h5>" +
    ["wallet", "daily", "farm", "more"].map(nav).join("") +
    "<footer>" +
    nav("settings") +
    nav("support") +
    "</footer>";
  if (adminRoute) side = logo + adminNav() + nav("home");
  const unread = U.inbox.filter((n) => n.t > (U.read || 0)).length;
  let header =
    btn(
      icon("menu", 23),
      () => $("aside").classList.toggle("open"),
      "mobile square",
    ) +
    "<h2>" +
    esc(label(page)) +
    '</h2><div class="grow"></div>' +
    link(vc(U.balance), "wallet", "balance") +
    link(
      icon("shopping-cart", 20) +
        (U.cart.length ? "<b>" + U.cart.length + "</b>" : ""),
      "cart",
      "square",
    ) +
    link(
      icon("bell", 20) + (unread ? '<i class="dot"></i>' : ""),
      "notifications",
      "square",
    ) +
    link(picture(U.avatar) || art(5, 38), "profile", "avatar");
  let body = pages[page]();
  root.innerHTML =
    "<aside>" +
    side +
    '</aside><div class="shade" ' +
    event(() => $("aside").classList.remove("open")) +
    '></div><div class="shell"><header>' +
    header +
    "</header><main>" +
    (page !== "home" && !adminRoute
      ? row(
          btn(
            icon("arrow-left") + " Back",
            () =>
              location.hash && history.length > 1 ? history.back() : go("home"),
            "text",
          ),
          link(icon("house") + " Home", "home", "text"),
        )
      : "") +
    body +
    "</main></div><nav>" +
    ["home", "market", "farm", "wallet", "more"].map(nav).join("") +
    "</nav>";
  draw();
}
const rank = () =>
  [
    "Rookie",
    "Bronze",
    "Silver",
    "Gold",
    "Diamond",
    "Elite",
    "Legend",
    "Immortal",
  ][
    [5, 10, 20, 35, 50, 75, 100, Infinity].findIndex(
      (n) => n > Math.floor(U.xp / 100),
    )
  ];
const level = () => Math.floor(U.xp / 100) + 1;
const owned = (p) => U.library.find((l) => l.id === p.id && !l.refunded);
const product = (id) => P.find((p) => p.id === id);
const publicProducts = () => P.filter((p) => p.status === "Published");
const rating = (p) =>
  p.reviews.length
    ? (p.reviews.reduce((n, r) => n + r.stars, 0) / p.reviews.length).toFixed(1)
    : "";
const streak = () =>
  U.last === today ||
  U.last === date(now - day) ||
  (U.inventory.Shield && U.last === date(now - 2 * day))
    ? U.streak
    : 0;
const cycle = () => streak() % 7 || 0;
function dailyCard() {
  const done = U.last === today,
    bonus = S.config.daily + { Free: 0, Pro: 5, Elite: 10 }[S.tier];
  return panel(
    stack(
      row(
        "<h2>Daily check-in</h2>",
        '<span class="streak">' + art(8, 21) + streak() + " day streak</span>",
      ),
      small("Check in for 7 days to earn " + S.config.streak + " bonus VC."),
      '<div class="week">' +
        Array.from(
          { length: 7 },
          (_, i) =>
            '<div class="' +
            (i < cycle() ? "got" : i === cycle() && !done ? "current" : "") +
            '">' +
            (i < cycle() ? icon("check") : i === 6 ? art(1, 27) : coin()) +
            "<small>D" +
            (i + 1) +
            "</small></div>",
        ).join("") +
        "</div>",
      done
        ? link(
            icon("check") + " Claimed · " + until(now - (now % day) + day),
            "daily",
            "muted",
          )
        : act(
            "Claim " +
              (bonus +
                (cycle() === 6 ? S.config.streak : 0) +
                (streak() % 30 === 29 ? S.config.monthly : 0)) +
              " VC",
            "daily",
            {},
            "primary",
          ),
    ),
    "daily",
  );
}
const quick = ["farm", "missions", "spin", "box"];
function shortcuts() {
  const items = U.shortcuts || quick;
  modal(
    "Customize shortcuts",
    form(
      items.map((p, i) => [
        "s" + i,
        "Shortcut " + (i + 1),
        Object.fromEntries(
          Object.keys(menus)
            .slice(1, 24)
            .map((k) => [k, label(k)]),
        ),
        p,
      ]),
      "Save shortcuts",
      (a) => api({ op: "shortcuts", items: Object.values(a) }),
    ),
  );
}
function dashboard() {
  const greet = { en: "Welcome", te: "స్వాగతం", hi: "स्वागत है" }[U.lang];
  const hero =
    '<div class="hero"><div class="tag">' +
    icon("sparkles", 15) +
    " " +
    S.tier +
    " member</div><h1>" +
    greet +
    ", <b>" +
    esc(U.name) +
    "!</b></h1><p>" +
    esc(S.greeting || "Discover • Earn • Grow • Trade") +
    "</p>" +
    row(
      link("Buy Files", "market", "primary"),
      link("Sell Your File", "sell", "sky"),
    ) +
    "</div>";
  const active = U.farm.length,
    ready = S.missions.filter((m) => !m.claimed && m.progress >= m.goal).length;
  let info = {
    farm: active + " / " + S.slots + " plots active",
    missions: ready
      ? ready + " to claim"
      : S.missions.filter((m) => !m.claimed).length + " active",
    box: U.box === today ? "Opened today" : "Free box ready",
    spin: U.spin === today ? "Spin used" : "Free spin ready",
  };
  const actions = (U.shortcuts || quick).map((p) => {
    if (!Object.hasOwn(menus, p)) p = "more";
    let i = quick.indexOf(p);
    return link(
      i >= 0
        ? art([0, 3, 2, 1][i], 66) +
            stack("<strong>" + label(p) + "</strong>", small(info[p])) +
            icon("chevron-right", 16)
        : icon(menus[p][1], 26) + label(p),
      p,
      "quick q" + i,
    );
  });
  return (
    '<div class="intro">' +
    hero +
    dailyCard() +
    "</div>" +
    group(
      "Quick actions",
      grid(actions, 4),
      btn(icon("sliders-horizontal", 16) + " Customize", shortcuts, "text"),
    ) +
    group(
      "Featured files",
      cards(
        publicProducts()
          .filter((p) => p.featured)
          .slice(0, 4),
      ),
      link("View all " + icon("arrow-right", 16), "market", "text accent"),
    ) +
    group(
      "Your progress",
      grid([
        panel(
          stack(
            row("Level " + level() + " · " + rank(), U.xp + " XP"),
            pct(U.xp % 100, 100),
            small(100 - (U.xp % 100) + " XP to next level"),
          ),
        ),
        panel(
          row(
            "My Files · " +
              U.library.filter((l) => !l.refunded).length +
              " items",
            link("Open My Files", "library", "text accent"),
          ),
        ),
      ]),
    ) +
    events()
  );
}
function recap() {
  const month = today.slice(0, 7),
    entries = U.history.filter((h) => date(h.t).startsWith(month)),
    credits = entries.filter(
      (h) => h.amount > 0 && !["Received", "Refund"].includes(h.kind),
    );
  const categories = {};
  for (const h of credits)
    categories[h.kind] = (categories[h.kind] || 0) + h.amount;
  const top = Object.entries(categories).sort((a, b) => b[1] - a[1])[0];
  const best = publicProducts()
    .filter((p) => p.recentSales)
    .sort((a, b) => b.recentSales - a.recentSales)[0];
  return (
    group(
      "Your month · " + month,
      stats({
        "Season XP": S.season,
        "Days active": new Set(entries.map((h) => date(h.t))).size,
        Harvests: entries.filter((h) => h.plant).length,
        Orders: entries.filter((h) => h.kind === "Order").length,
      }) +
        (top
          ? panel("Top source of credits · " + esc(top[0]) + " · " + vc(top[1]))
          : ""),
    ) +
    (best
      ? group(
          "File of the week",
          row(
            link(esc(best.name), "product", "", best.id),
            link(
              "Creator spotlight · " + esc(best.sellerName),
              "store",
              "text accent",
              best.seller,
            ),
          ),
        )
      : "")
  );
}
function cover(p) {
  if (p.preview) return "<div class=cover>" + picture(p.preview) + "</div>";
  const graphic =
    {
      1: '<div class="bothead"><i></i></div>',
      2: '<div class="planet"></div><strong>Orbit</strong>',
      3: "",
      4: '<strong class="python">Py<span>_</span></strong>',
    }[p.id] ?? icon("file-code", 48);
  return '<div class="cover c' + Number(p.id) + '">' + graphic + "</div>";
}
function cards(list) {
  if (!list.length) return empty("No matching products");
  return grid(
    list.map(
      (p) =>
        "<article>" +
        btn(
          cover(p) +
            stack(
              small(esc(p.category)),
              "<strong>" + esc(p.name) + "</strong>",
              row(
                "<b>" +
                  (owned(p) ? "Owned" : p.current ? vc(p.current) : "Free") +
                  "</b>",
                small(rating(p) ? "★ " + rating(p) : esc(p.sellerName)),
              ),
            ),
          () => api({ op: "view", id: p.id }, "product~" + p.id),
          "card",
        ) +
        act(
          icon("heart", 17),
          "wish",
          { id: p.id },
          "heart " + (U.wish.includes(p.id) ? "red" : ""),
        ) +
        "</article>",
    ),
    4,
  );
}
function form(fields, submit, fn, fold) {
  const html = fields
    .map(([key, name, type = "text", v = "", optional = false]) => {
      let attr = ' name="' + key + '" ' + (optional ? "" : "required") + " ";
      let options = Array.isArray(type)
        ? type.map((x) => [x, x])
        : typeof type === "object"
          ? Object.entries(type)
          : null;
      return (
        (key === fold ? "<details><summary>More options</summary>" : "") +
        "<label>" +
        esc(name) +
        (options
          ? "<select " +
            attr +
            ">" +
            options
              .map(
                ([k, l]) =>
                  '<option value="' +
                  esc(k) +
                  '" ' +
                  (k == v ? "selected" : "") +
                  ">" +
                  esc(l || "Any") +
                  "</option>",
              )
              .join("") +
            "</select>"
          : type === "area"
            ? "<textarea " + attr + ">" + esc(v) + "</textarea>"
            : type === "check"
              ? '<input type="checkbox" name="' +
                key +
                '" ' +
                (v ? "checked" : "") +
                ">"
              : '<input type="' +
                type +
                '" ' +
                attr +
                ' value="' +
                esc(v) +
                '">') +
        "</label>"
      );
    })
    .join("");
  return (
    "<form>" +
    html +
    (fold ? "</details>" : "") +
    '<button class="primary" type="submit">' +
    esc(submit) +
    '</button><span hidden data-form="' +
    (handlers.push(async (form) => {
      const data = {};
      for (const el of form.elements)
        if (el.name) {
          if (el.type === "file" && el.name === "preview" && el.files[0]) {
            try {
              let bitmap = await createImageBitmap(el.files[0]),
                canvas = document.createElement("canvas");
              const scale = Math.min(
                1,
                560 / Math.max(bitmap.width, bitmap.height),
              );
              canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
              canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
              canvas
                .getContext("2d")
                .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
              bitmap.close();
              data.preview = canvas.toDataURL("image/jpeg", 0.65);
            } catch {
              return toast("Choose a valid image.");
            }
          } else if (el.type === "file") {
            let f = el.files[0];
            if (f) {
              if (f.size > 5000000) return toast("File exceeds 5 MB");
              data.file = f.name;
              data.data = await new Promise((resolve) => {
                let r = new FileReader();
                r.onload = () => resolve(r.result.split(",")[1]);
                r.readAsDataURL(f);
              });
            }
          } else data[el.name] = el.type === "checkbox" ? el.checked : el.value;
        }
      fn(data);
    }) -
      1) +
    '"></span></form>'
  );
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!busy)
    handlers[+e.target.querySelector("[data-form]").dataset.form](e.target);
});
function comparison() {
  const selection = publicProducts().filter((p) => compare.has(p.id));
  modal(
    "Compare files",
    stack(
      ...selection.map((p) =>
        panel(
          stack(
            title(esc(p.name)),
            row(vc(p.current), rating(p) ? "★ " + rating(p) : "Unrated"),
            esc(p.compat),
            esc(p.license),
            esc(p.sellerName),
            link("View product", "product", "", p.id),
          ),
        ),
      ),
      btn("Clear", () => {
        compare.clear();
        dlg.close();
        render();
      }),
    ),
  );
}
const compare = new Set();
const compareButton = (p) =>
  btn(compare.has(p.id) ? "Remove comparison" : "Compare", () => {
    if (compare.has(p.id)) compare.delete(p.id);
    else if (compare.size < 4) compare.add(p.id);
    else return toast("Compare up to 4 products");
    render();
  });
function market() {
  let f = filters,
    items = publicProducts().filter(
      (p) =>
        (!f.q ||
          [p.name, p.category, p.description, p.sellerName]
            .join(" ")
            .toLowerCase()
            .includes(f.q.toLowerCase())) &&
        (!f.category || p.category === f.category) &&
        (!f.max || p.current <= +f.max) &&
        (!f.rating || +rating(p) >= +f.rating),
    );
  if (f.sort === "Featured")
    items.sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  if (f.sort === "Free") items = items.filter((p) => !p.current);
  if (f.sort === "Premium") items = items.filter((p) => p.exclusive);
  if (f.sort === "Recently viewed")
    items = U.views.map(product).filter((p) => items.includes(p));
  if (f.sort === "Bestsellers") items.sort((a, b) => b.sales - a.sales);
  if (f.sort === "Rating") items.sort((a, b) => +rating(b) - rating(a));
  if (f.sort === "Latest") items.sort((a, b) => b.updated - a.updated);
  if (f.sort === "Trending")
    items.sort((a, b) => b.recentSales - a.recentSales);
  if (f.sort === "Price") items.sort((a, b) => a.current - b.current);
  if (f.sort === "For you" && !U.prefs.privateDiscovery) {
    const cats = [
      ...(U.interests || []),
      ...U.views.map((k) => product(k)?.category),
    ];
    items.sort(
      (a, b) =>
        cats.filter((c) => c === b.category).length -
        cats.filter((c) => c === a.category).length,
    );
  }
  return (
    panel(
      form(
        [
          ["q", "Search", "search", f.q, true],
          ["category", "Category", ["", ...S.categories], f.category, true],

          [
            "sort",
            "Show",
            [
              "Featured",
              "For you",
              "Recently viewed",
              "Latest",
              "Price",
              "Bestsellers",
              "Trending",
              "Rating",
              "Free",
              "Premium",
            ],
            f.sort,
          ],
          ["max", "Max price (VC)", "number", f.max, true],
          ["rating", "Minimum rating", ["", 1, 2, 3, 4, 5], f.rating, true],
        ],
        "Search",
        (a) => {
          filters = a;
          render();
        },
        f.max || f.rating ? undefined : "max",
      ),
      "filters",
    ) +
    (S.bundles.length && !f.q && !f.category
      ? group(
          "File packs",
          grid(
            S.bundles.map((b) =>
              panel(
                stack(
                  title(esc(b.name)),
                  small(b.discount + "% off · " + until(b.end)),
                  esc(b.ids.map((k) => product(k).name).join(" + ")),
                  b.ids.some((k) => owned(product(k)))
                    ? "Includes owned products"
                    : btn(
                        "Review bundle",
                        () => checkout(b.ids.map(product), null, b),
                        "primary",
                      ),
                ),
              ),
            ),
          ),
        )
      : "") +
    group(
      items.length + " products",
      (compare.size
        ? btn("Compare selected · " + compare.size, comparison)
        : "") + cards(items.slice(0, limit)),
      link("Sell files", "sell"),
    ) +
    (items.length > limit
      ? btn("Load more", () => {
          limit += 12;
          render();
        })
      : "")
  );
}
function checkout(list, coupon, bundle) {
  const total = list.reduce(
    (n, p) =>
      n +
      Math.ceil(
        (p.current * (100 - (bundle?.discount || coupon?.percent || 0))) / 100,
      ),
    0,
  );
  confirmAction(
    "Review order",
    stack(
      ...list.map((p) => row(esc(p.name), vc(p.current))),
      row("Balance", vc(U.balance)),
      row("Total", vc(total)),
      bundle
        ? small(esc(bundle.name) + " · " + bundle.discount + "% off")
        : coupon
          ? btn("Remove " + coupon.percent + "% coupon", () => checkout(list))
          : stack(
              ...(U.coupons || []).map((c) =>
                btn("Apply " + c.percent + "% coupon", () => checkout(list, c)),
              ),
            ),
      total > U.balance
        ? ""
        : small("Confirm to pay and save your purchase in My Files."),
    ),
    () =>
      api(
        {
          op: "checkout",
          coupon: coupon?.id,
          bundle: bundle?.id,
          ids: list.map((p) => p.id),
          total,
        },
        "library",
      ),
    Math.max(0, total - U.balance),
  );
  dlg
    .querySelector(".feedback:not(:empty)")
    ?.scrollIntoView({ block: "center" });
}
function productPage() {
  let p = product(detail);
  if (!p) return empty("Unavailable");
  let cart = U.cart.includes(p.id);
  return (
    grid([
      panel(
        stack(
          cover(p),
          small(esc(p.category) + " · #" + esc(p.id)),
          title(esc(p.name)),
          link(
            esc(p.sellerName) + (p.verified ? " ✓" : ""),
            "store",
            "text accent",
            p.seller,
          ),
          esc(p.description),
          p.demo
            ? '<a href="' +
                esc(p.demo) +
                '" target="_blank" rel="noopener">View demo ↗</a>'
            : "",
          small(
            esc(p.file) +
              " · " +
              fmt(p.bytes) +
              " bytes · v" +
              esc(p.version) +
              " · " +
              esc(p.compat),
          ),
          small(
            "Updated " +
              date(p.updated) +
              " · Future published versions included",
          ),
          esc(p.license),
        ),
      ),
      panel(
        stack(
          row(
            title(
              (p.current !== p.price ? "<s>" + p.price + "</s> " : "") +
                vc(p.current),
            ),
            p.exclusive ? "Premium" : "Standard",
          ),
          compareButton(p),
          compare.size
            ? btn("Compare selected · " + compare.size, comparison)
            : "",
          esc(p.notes),
          owned(p)
            ? link("Open My Files", "library", "primary")
            : p.seller === U.id
              ? link("Manage listing", "seller")
              : stack(
                  btn("Buy now", () => checkout([p]), "primary"),
                  act(cart ? "Remove from cart" : "Add to cart", "cart", {
                    id: p.id,
                  }),
                ),
          act(
            U.wish.includes(p.id) ? "Remove from wishlist" : "Save to wishlist",
            "wish",
            { id: p.id },
          ),
          row("Verified reviews", p.sales + " purchases"),
          ...p.reviews.map((r) => panel("★ " + r.stars + " · " + esc(r.text))),
          owned(p)
            ? form(
                [
                  ["stars", "Rating", [5, 4, 3, 2, 1]],
                  ["text", "Review", "area"],
                ],
                "Save review",
                (a) => api({ op: "review", id: p.id, ...a }),
              )
            : small("Only buyers can review this product."),
          link("Report a problem", "support"),
        ),
      ),
    ]) +
    (p.paired?.length
      ? group(
          "Often bought together",
          cards(p.paired.map(product).filter(Boolean)),
        )
      : "") +
    group(
      "Similar products",
      cards(
        publicProducts().filter((x) => x !== p && x.category === p.category),
      ),
    )
  );
}
const txs = (list) =>
  list.length
    ? stack(
        ...list
          .slice(0, limit)
          .map((h) =>
            panel(
              row(
                stack(esc(h.reason), small(time(h.t) + " · " + h.id)),
                (h.amount > 0 ? "+" : "") + h.amount + " VC",
              ),
            ),
          ),
        list.length > limit
          ? btn("Show more", () => {
              limit += 12;
              render();
            })
          : "",
      )
    : empty();
function farm() {
  const plants = U.farm.map((p) =>
    panel(
      stack(
        row(art(0, 72), title(esc(p.name))),
        pct(now - p.start, p.due - p.start || 1),
        row(until(p.due), vc(p.reward)),
        p.due <= now
          ? act("Harvest", "harvest", { id: p.id }, "primary")
          : row(
              p.water === today
                ? "Watered"
                : act("Water · −30m", "water", { id: p.id }),
              !p.fed
                ? btn(
                    "Fertilizer −15% · " + S.config.fertilizerCost + " VC",
                    () =>
                      confirmAction(
                        "Fertilize",
                        vc(S.config.fertilizerCost),
                        () =>
                          api({
                            op: "fertilize",
                            id: p.id,
                            cost: S.config.fertilizerCost,
                          }),
                      ),
                  )
                : "",
              U.inventory.Boost
                ? act("Boost · −25%", "boost", { id: p.id })
                : "",
            ),
      ),
      "plant",
    ),
  );
  const plant = (i, free = false) => {
    let [name, cost, hours, reward] = S.seeds[i];
    confirmAction(
      name,
      stack(
        "Plant for " + (free ? "1 seed" : vc(cost)),
        hours + " hours · Harvest " + vc(reward),
      ),
      () => api({ op: "plant", index: i, free, price: free ? 0 : cost }),
    );
  };
  return (
    row(
      title(plants.length + " / " + S.slots + " active plots"),
      act("Harvest all", "harvest", { id: "all" }),
    ) +
    grid(
      [
        ...plants,
        ...Array.from({ length: Math.max(0, S.slots - plants.length) }, () =>
          panel(
            stack(
              icon("sprout", 36),
              "Empty plot",
              btn("Choose seed", () =>
                $("#seeds").scrollIntoView({ behavior: "smooth" }),
              ),
            ),
            "empty",
          ),
        ),
      ],
      3,
    ) +
    '<div id="seeds"></div>' +
    group(
      "Seed shop",
      grid(
        S.seeds.map(([name, cost, hours, reward, start, end], i) =>
          panel(
            stack(
              art(0, 55),
              title(esc(name)),
              small(hours + "h growth · " + reward + " VC harvest"),
              start > now || (end && end <= now)
                ? small(
                    start > now ? "Available " + date(start) : "Season ended",
                  )
                : stack(
                    btn("Plant · " + vc(cost), () => plant(i), "primary"),
                    btn("Store seed · " + cost + " VC", () =>
                      confirmAction("Buy seed", vc(cost), () =>
                        api({ op: "seedBuy", index: i, cost }),
                      ),
                    ),
                  ),
              U.inventory[i ? "Seed" + i : "Seed"]
                ? btn(
                    "Use seed · " + U.inventory[i ? "Seed" + i : "Seed"],
                    () => plant(i, true),
                  )
                : "",
            ),
          ),
        ),
        3,
      ),
      U.extra < 5
        ? btn("Extra plot · 200 VC", () =>
            confirmAction("Expand farm", "Spend 200 VC?", () =>
              api({ op: "expand" }),
            ),
          )
        : "",
    ) +
    group("Farming history", txs(U.history.filter((x) => x.kind === "Farm")))
  );
}
function download(id, version) {
  return btn(
    icon("download") + " Download" + (version ? " v" + esc(version) : ""),
    () => api({ op: "download", id, version }),
    "primary",
  );
}
function library() {
  const list = U.library.filter(
    (l) =>
      !l.refunded &&
      (filters.kind !== "Favorites" || l.favorite) &&
      (filters.kind !== "Free" || l.paid === 0) &&
      [product(l.id)?.name, l.folder, l.note]
        .join(" ")
        .toLowerCase()
        .includes((filters.q || "").toLowerCase()),
  );
  if (filters.kind === "Recent")
    list.sort((a, b) => (b.access || 0) - (a.access || 0));
  return (
    panel(
      form(
        [
          ["q", "Search by title, folder or note", "search", filters.q, true],
          [
            "kind",
            "Filter",
            ["All", "Free", "Recent", "Favorites"],
            filters.kind,
          ],
        ],
        "Filter",
        (a) => {
          filters = a;
          render();
        },
      ),
      "filters",
    ) +
    (list.length
      ? grid(
          list.map((l) => {
            const p = product(l.id);
            return panel(
              stack(
                link(esc(p.name), "product", "text accent", p.id),
                small(
                  "Receipt #" +
                    l.receipt +
                    " · " +
                    date(l.t) +
                    " · " +
                    l.paid +
                    " VC",
                ),
                small(esc(p.file) + " · v" + esc(p.version)),
                act(l.favorite ? "★ Favorite" : "☆ Favorite", "favorite", {
                  id: l.id,
                }),
                l.access ? small("Last opened · " + time(l.access)) : "",
                download(p.id),
                ...p.versions.map((v) => download(p.id, v)),
                esc(l.folder),
                esc(l.note),
                row(
                  btn("Edit notes", () =>
                    modal(
                      p.name,
                      form(
                        [
                          ["folder", "Folder", "text", l.folder, true],
                          ["note", "Note", "area", l.note, true],
                        ],
                        "Save",
                        (a) => api({ op: "note", id: l.id, ...a }),
                      ),
                    ),
                  ),
                  btn("Report / refund", () => newTicket(l.receipt)),
                ),
              ),
            );
          }),
        )
      : empty("No matching files") +
        link("Browse marketplace", "market", "primary"))
  );
}
function saveFile(name, data) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const sum = (list) => list.reduce((n, x) => n + x.amount, 0);
function stats(obj) {
  return grid(
    Object.entries(obj).map(([name, n]) =>
      panel(stack(small(esc(name)), title(esc(n)))),
    ),
    4,
  );
}
function buyStars() {
  if (!S.starRate) return small("Star purchases paused");
  if (S.preview)
    return small("Stars payments are available in the live Telegram bot.");
  return panel(
    stack(
      row(
        title("⭐ Buy Vault Coins"),
        btn(icon("refresh-cw") + " Refresh", () => api(), "text"),
      ),
      small(
        "Virtual credits only · No cash value or withdrawals. For payment help use /paysupport.",
      ),
      grid(
        [100, 500, 1000].map((coins) => {
          const stars = (S.starRate * coins) / 100;
          return btn(stack(title(vc(coins)), stars + " ⭐"), () =>
            confirmAction(
              "Buy " + coins + " VC",
              stack(
                row("Pay with Telegram Stars", stars + " ⭐"),
                row("Credit to", U.id),
                small(
                  "One-time purchase. Confirm in Telegram to pay. Credits appear after Telegram verifies your payment.",
                ),
              ),
              () => api({ op: "invoice", rate: S.starRate, coins }),
            ),
          );
        }),
        3,
      ),
    ),
  );
}
function wallet() {
  const h = U.history,
    plus = h.filter((x) => x.amount > 0),
    days = Array.from({ length: 7 }, (_, i) =>
      sum(plus.filter((h) => date(h.t) === date(now - day * (6 - i)))),
    );
  return (
    row(title(vc(U.balance)), link("Transfer", "gift", "primary")) +
    buyStars() +
    stats({
      "Coins received": sum(plus),
      "Spent & sent": -sum(h.filter((x) => x.amount < 0)),
      Today: days.at(-1),
      "This month": sum(
        plus.filter((x) => date(x.t).slice(0, 7) === today.slice(0, 7)),
      ),
    }) +
    panel(
      stack(
        "Coins received this week",
        chart(days),
        U.goal
          ? stack("Savings goal · " + U.goal + " VC", pct(U.balance, U.goal))
          : link("Set a savings goal", "profile"),
      ),
    ) +
    recap() +
    group(
      "Transactions",
      form(
        [
          [
            "kind",
            "Category",
            ["", ...new Set(h.map((x) => x.kind))],
            filters.kind,
            true,
          ],
          ["date", "Date (UTC)", "date", filters.date, true],
        ],
        "Filter",
        (a) => {
          filters = a;
          render();
        },
      ) +
        txs(
          h.filter(
            (x) =>
              (!filters.kind || x.kind === filters.kind) &&
              (!filters.date || date(x.t) === filters.date),
          ),
        ),
      "",
    ) +
    btn("Download statement", () => saveFile("statement.json", h))
  );
}
function chart(data) {
  return (
    '<div class="chart">' +
    data
      .map(
        (n, i) =>
          '<span title="' +
          date(now - day * (data.length - i - 1)) +
          " · " +
          n +
          '" style="height:' +
          Math.max(2, (100 * n) / Math.max(...data, 1)) +
          '%">' +
          n +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
function play(box) {
  let op = box ? "box" : "spin",
    name = box ? "Box" : "Spin",
    left = U.inventory[name] || 0,
    c = S.config;
  let odds = box
    ? ["Common", "Uncommon", "Rare", "Epic", "Legendary"]
        .map((k, i) =>
          row(
            k +
              " · " +
              (c.boxMin +
                Math.floor((c.boxMax - c.boxMin) * [0, 0.2, 0.45, 0.7, 1][i])) +
              " VC",
            [55, 25, 13, 6, 1][i] + "%",
          ),
        )
        .join("")
    : "Uniform prize · 1–" + c.spinMax + " VC";
  return (
    panel(
      stack(
        art(box ? 1 : 2, 155),
        title(label(op)),
        small("Daily free play · " + left + " bonus available"),
        U[op] === today && !left
          ? "Next play in " + until(now - (now % day) + day)
          : btn(
              box ? "Open box" : "Spin now",
              () => {
                $(".play .pixel").classList.add(box ? "shake" : "spin");
                const opRev = U.rev;
                $(".play button").disabled = true;
                setTimeout(() => api({ op, rev: opRev }), 900);
              },
              "primary",
            ),
        odds,
        small("Extra prize · 19% growth boost, 1% Basic seed"),
      ),
      "play",
    ) +
    group(
      "History",
      txs(
        U.history.filter((x) =>
          x.reason.startsWith(box ? "Mystery box" : "Lucky spin"),
        ),
      ),
    )
  );
}
function profile() {
  return panel(
    stack(
      panel(
        stack(
          "VaultX · " + S.tier,
          title(esc(U.name)),
          U.id + " · " + rank(),
          small("Member since " + date(U.joined)),
        ),
        "membership " + esc(U.theme || "Midnight"),
      ),
      U.public ? btn("Share profile", () => share("user_" + U.id)) : "",
      today.slice(5) === date(U.joined).slice(5) &&
        today.slice(0, 4) !== date(U.joined).slice(0, 4) &&
        !U.claims.includes(
          "Anniversary " +
            (+today.slice(0, 4) - Number(date(U.joined).slice(0, 4))),
        )
        ? act("Anniversary box", "anniversary")
        : "",
      picture(U.avatar) || art(5, 86),
      title(esc(U.name)),
      ...Array.from({ length: level() - 1 }, (_, i) => i + 2)
        .filter((i) => !U.claims.includes("Level " + i))
        .map((level) =>
          act("Claim level " + level + " box", "level", { level }),
        ),
      U.id + " · " + S.tier + " · " + rank() + " · Level " + level(),
      pct(U.xp % 100, 100),
      small(U.xp + " XP · Member since " + date(U.joined)),
      U.badges
        .map((b) => '<span class="tag">' + icon("award") + esc(b) + "</span>")
        .join(""),
      form(
        [
          ["name", "Name", "text", U.name],
          ["preview", "Profile photo", "file", "", true],
          ["bio", "Bio", "area", U.bio, true],
          [
            "theme",
            "Membership card",
            [
              "Midnight",
              "Emerald",
              ...(S.tier !== "Free" ? ["Violet"] : []),
              ...(S.tier === "Elite" ? ["Gold"] : []),
            ],
            U.theme,
          ],
          ["public", "Public profile", "check", U.public],
          ["goal", "Savings goal in VC", "number", U.goal || 0],
          [
            "lang",
            "Language",
            { en: "English", te: "తెలుగు", hi: "हिंदी" },
            U.lang,
          ],
        ],
        "Save profile",
        (a) => api({ op: "profile", ...a }),
      ),
    ),
  );
}
function referrals() {
  const url = S.botName
    ? "https://t.me/" + S.botName + "?start=" + U.id
    : location.origin + "/?ref=" + U.id;
  return (
    panel(
      stack(
        "Invite a friend · " + S.config.referral + " VC",
        small(
          "Qualifies after two daily check-ins at least 24 hours after joining. Up to ten qualifications per day.",
        ),
        "<code>" + esc(url) + "</code>",
        btn("Copy invitation", async () => {
          try {
            await navigator.clipboard.writeText("Join me on VaultX! " + url);
            toast("Copied");
          } catch {
            toast("Select the link to copy");
          }
        }),
        link("Milestones", "missions"),
      ),
    ) +
    stats({
      Invited: S.refs.length,
      Qualified: S.refs.filter((x) => x.qualified).length,
      Earnings: sum(U.history.filter((h) => h.kind === "Referral")),
    }) +
    S.refs
      .map((v) => panel(row(v.id, v.qualified ? "Qualified" : "Pending")))
      .join("")
  );
}
function sell(p = {}) {
  return panel(
    '<div class="sellNote"><strong>How it works</strong><p>Send your file for review. If an admin approves it, your file goes on sale and you get your reward once.</p></div>' +
      form(
        [
          [
            "file",
            p.file
              ? "Replace " + p.file + " (optional)"
              : "Choose a file · up to 5 MB (text, code or image)",
            "file",
            "",
            !!p.file,
          ],
          ["name", "File name", "text", p.name],
          ["category", "Category", S.categories, p.category],
          ["description", "What does it do?", "area", p.description],
          ["price", "Buyer pays (VC)", "number", p.price ?? 0],
          ["ask", "Coins you want for this file (VC)", "number", p.ask ?? 0],
          [
            "license",
            "How buyers can use it",
            "area",
            p.license || "Personal use only. No resale.",
          ],
          ["rights", "I have permission to sell this file", "check"],
          ["draft", "Save as a draft instead", "check"],
          ["preview", "Preview image", "file", "", true],
          ["demo", "Demo link (HTTPS)", "url", p.demo, true],
          ["version", "Version", "text", p.version || "1.0"],
          [
            "compat",
            "What buyers need",
            "text",
            p.compat || "See file description",
          ],
        ],
        "Check details",
        (a) =>
          confirmAction(
            a.name,
            stack(
              picture(a.preview || p.preview),
              esc(a.description),
              esc(a.file || p.file),
              esc(a.category) + " · v" + esc(a.version),
              esc(a.compat),
              esc(a.license),
              "Buyer pays " +
                a.price +
                " VC · You get " +
                a.ask +
                " VC once if approved",
              a.draft ? "Draft" : "Send to admin for approval",
            ),
            () => api({ op: "submit", ...a, id: p.id }, "seller"),
          ),
        "preview",
      ),
  );
}
function seller() {
  const ps = P.filter((p) => p.seller === U.id);
  return (
    row(
      link("Sell Your File", "sell", "primary"),
      btn("Edit store", () =>
        modal(
          "My Store",
          form(
            [
              ["name", "Name", "text", U.store.name || U.name],
              ["description", "About", "area", U.store.description],
              ["preview", "Store banner", "file", "", true],
            ],
            "Save",
            (a) => api({ op: "store", ...a }),
          ),
        ),
      ),
    ) +
    stats({
      Files: ps.length,
      Followers: ps[0]?.followers || 0,
      Sales: ps.reduce((n, p) => n + p.sales, 0),
      "Coins earned": sum(U.history.filter((h) => h.kind === "Seller")),
    }) +
    stack(
      ...S.inquiries.map((x) =>
        panel(
          stack(
            "Support · " + esc(product(x.product)?.name),
            esc(x.question),
            form([["text", "Seller response", "area"]], "Respond", (a) =>
              api({ op: "sellerReply", id: x.id, ...a }),
            ),
          ),
        ),
      ),
    ) +
    (ps.length
      ? grid(
          ps.map((p) =>
            panel(
              stack(
                title(esc(p.name)),
                small(
                  p.id +
                    " · " +
                    ({
                      Pending: "Waiting for approval",
                      Published: "Approved and paid",
                      Rejected: "Rejected",
                      "Changes Required": "Please edit your file",
                    }[p.status] || p.status) +
                    " · " +
                    p.ask +
                    " VC",
                ),
                esc(p.reason),
                p.insights
                  ? panel(
                      stack(
                        "This month · " +
                          p.insights.orders +
                          " orders · " +
                          p.insights.volume +
                          " VC volume",
                        small(
                          p.insights.views +
                            " views · " +
                            p.insights.wishlist +
                            " wishlists · " +
                            p.insights.refunds +
                            " total refunds · " +
                            (rating(p) || "Unrated"),
                        ),
                      ),
                    )
                  : "",
                ["Draft", "Changes Required", "Rejected"].includes(p.status)
                  ? btn("Edit & resubmit", () => modal("Edit file", sell(p)))
                  : p.status === "Published"
                    ? link("View file", "product", "", p.id)
                    : p.status !== "Archived"
                      ? act("Withdraw", "withdraw", { id: p.id })
                      : "",
                p.revision
                  ? small("Update under review · " + esc(p.revision.version))
                  : p.status === "Published"
                    ? btn("Submit update", () =>
                        modal(
                          "Submit update",
                          form(
                            [
                              ["version", "New version"],
                              ["notes", "Release notes", "area"],
                              ["file", "Replacement file", "file"],
                            ],
                            "Submit update",
                            (a) => api({ op: "revision", id: p.id, ...a }),
                          ),
                        ),
                      )
                    : "",
                link("Appeal / support", "support", "text"),
              ),
            ),
          ),
        )
      : empty("You haven’t sent any files yet."))
  );
}
function newTicket(receipt) {
  modal(
    "Contact support",
    form(
      [
        [
          "department",
          "Department",
          receipt
            ? ["Refund", "Damaged file", "Misleading description"]
            : [
                "Account",
                "Account deletion",
                "Buy Files",
                "Unauthorized content",
                "Seller appeal",
                "Bug",
                "Feature suggestion",
                "Wallet",
              ],
        ],
        ["text", "Describe the issue", "area"],
        ["preview", "Evidence image", "file", "", true],
      ],
      "Create ticket",
      (a) => api({ op: "ticket", receipt, ...a }, "support"),
    ),
  );
}
function tickets(admin = false) {
  const list = S.tickets
    .filter((x) => admin || x.user === U.id)
    .sort(
      (a, b) =>
        ["Elite", "Pro", "Free"].indexOf(a.priority) -
        ["Elite", "Pro", "Free"].indexOf(b.priority),
    );
  return list.length
    ? stack(
        ...list.map((x) =>
          panel(
            stack(
              row(esc(x.department) + " · " + x.id, esc(x.status)),
              small(x.priority + " · " + x.user + " · " + (x.receipt || "")),
              picture(x.evidence),
              admin
                ? stack(
                    x.assigned ? "Assigned · " + x.assigned : "Unassigned",
                    !x.assigned ||
                      x.assigned === U.id ||
                      S.admin.perms.includes("owner")
                      ? btn(
                          x.assigned === U.id ? "Release" : "Assign to me",
                          () => adminConfirm({ op: "assignTicket", id: x.id }),
                        )
                      : "",
                    x.product &&
                      product(x.product)?.seller !== "studio" &&
                      !x.consult &&
                      !["Closed", "Resolved"].includes(x.status)
                      ? form(
                          [
                            [
                              "question",
                              "Question to seller (no buyer data)",
                              "area",
                            ],
                          ],
                          "Ask seller",
                          (a) =>
                            adminConfirm({ op: "consult", id: x.id, ...a }),
                        )
                      : "",
                  )
                : "",
              ...x.messages.map((m) =>
                stack(small(m.by + " · " + time(m.t)), esc(m.text)),
              ),
              admin
                ? form(
                    [
                      ["text", "Response", "area"],
                      [
                        "status",
                        "Status",
                        [
                          "Awaiting Response",
                          "In Progress",
                          "Resolved",
                          "Closed",
                          "Open",
                        ],
                      ],
                    ],
                    "Respond",
                    (a) => adminConfirm({ op: "ticketAdmin", id: x.id, ...a }),
                  )
                : form(
                    [["text", "Message", "area"]],
                    x.status === "Closed" ? "Reopen" : "Reply",
                    (a) => api({ op: "reply", id: x.id, ...a }),
                  ),
              admin
                ? x.receipt && !x.refunded && S.admin.perms.includes("owner")
                  ? btn("Refund " + x.amount + " VC", () =>
                      adminConfirm({
                        op: "refund",
                        id: x.id,
                        text: "Refund approved. Access revoked.",
                      }),
                    )
                  : ""
                : x.status === "Closed"
                  ? form(
                      [["rating", "Satisfaction", [5, 4, 3, 2, 1], x.rating]],
                      "Rate",
                      (a) => api({ op: "reply", id: x.id, ...a }),
                    )
                  : act("Close ticket", "reply", { id: x.id, close: true }),
            ),
          ),
        ),
      )
    : empty("No tickets");
}
function teams() {
  const team = S.teams.find((x) => x.id === U.team);
  const summary = (t) =>
    stack(
      picture(t.logo),
      title(esc(t.name)),
      esc(t.description),
      small(
        (t.private ? "Approval required" : "Public") +
          " · " +
          t.size +
          " members · Season level " +
          t.level +
          " · " +
          t.xp +
          " XP",
      ),
    );
  const board = group(
    "Team leaderboard",
    stack(
      ...S.teams.map((t, i) =>
        panel(row("#" + (i + 1) + " " + esc(t.name), t.xp + " XP")),
      ),
    ),
  );
  if (!team)
    return (
      panel(
        form(
          [
            ["name", "Team name"],
            ["description", "Description", "area"],
            ["preview", "Logo", "file", "", true],
            ["private", "Approve new members", "check"],
          ],
          "Create team",
          (a) => api({ op: "team", ...a }),
        ),
      ) +
      grid(
        S.teams.map((t) =>
          panel(
            stack(
              summary(t),
              t.requested && !t.invited
                ? "Request pending"
                : act(
                    t.invited
                      ? "Accept invitation"
                      : t.private
                        ? "Request to join"
                        : "Join",
                    "team",
                    { id: t.id },
                  ),
            ),
          ),
        ),
      ) +
      board
    );
  const change = (label, manage, target) =>
    btn(label, () =>
      confirmAction(label, esc(target), () =>
        api({ op: "team", manage, target }),
      ),
    );
  return (
    panel(
      stack(
        summary(team),
        esc(team.message),
        link("Team challenge", "missions"),
        ...team.members.map((v) =>
          row(
            esc(v.name) +
              " · " +
              v.id +
              " · " +
              (v.id === team.owner ? "Owner " : v.mod ? "Moderator " : "") +
              v.xp +
              " XP",
            team.owner === U.id && v.id !== U.id
              ? row(
                  change(v.mod ? "Demote" : "Promote", "mod", v.id),
                  change("Remove", "remove", v.id),
                )
              : "",
          ),
        ),
        team.manager
          ? stack(
              ...team.requests.map((k) =>
                row(
                  k,
                  change("Accept", "accept", k),
                  change("Decline", "decline", k),
                ),
              ),
              form([["target", "VaultX ID"]], "Invite member", (a) =>
                api({ op: "team", manage: "invite", ...a }),
              ),
              form([["text", "Announcement", "area"]], "Post", (a) =>
                api({ op: "announce", ...a }),
              ),
            )
          : "",
        btn("Leave", () =>
          confirmAction(
            "Leave team",
            "Ownership passes to the next member.",
            () => api({ op: "team", leave: true }),
          ),
        ),
      ),
    ) + board
  );
}
function leaders() {
  const i = +filters.period || 0,
    k = filters.metric || "Earnings",
    list = [...S.board].sort((a, b) => b.stats[i][k] - a.stats[i][k]);
  return (
    panel(
      form(
        [
          [
            "period",
            "Period",
            { 0: "All time", 1: "Today", 2: "Last 7 days", 3: "Last 30 days" },
            i,
          ],
          [
            "metric",
            "Ranking",
            [
              "Earnings",
              "Harvests",
              "Sales",
              "Purchases",
              "Referrals",
              "XP",
              "Streak",
              "Badges",
              "Season",
            ],
            k,
          ],
        ],
        "Show rankings",
        (a) => {
          if (["XP", "Streak", "Badges", "Season"].includes(a.metric))
            a.period = 0;
          filters = a;
          render();
        },
      ),
      "filters",
    ) +
    stack(
      ...S.priorSeasons.map((x) =>
        small(esc(x.month) + " · #" + x.rank + " · " + x.xp + " XP"),
      ),
      ...list.map((v, j) =>
        panel(
          row(
            "#" + (j + 1) + " " + esc(v.name) + (v.id === U.id ? " · You" : ""),
            fmt(v.stats[i][k]),
          ),
        ),
      ),
      !list.length ? empty("No visible members") : "",
    )
  );
}
function terms() {
  return small(
    "Vault Coins are virtual rewards only. No cash value, investments or withdrawals. Upload only authorized content and follow each product license. We store Telegram ID, profile, uploads and activity for delivery and abuse prevention. Contact @DEVILHASHJ for privacy requests.",
  );
}
function events() {
  return S.events.length
    ? group(
        "Events",
        grid(
          S.events.map((e) =>
            panel(
              stack(
                esc(e.name),
                date(e.start) + " – " + date(e.end),
                e.end < now
                  ? "Ended"
                  : e.start > now
                    ? "Starts in " + until(e.start)
                    : link("View mission", "missions"),
              ),
            ),
          ),
        ),
      )
    : "";
}
const pages = {
  clone: () => clones(false),
  home: dashboard,
  market,
  farm,
  wallet,
  library,
  product: productPage,
  member: () => {
    const v = S.profiles.find((v) => v.id === detail);
    return v
      ? panel(
          stack(
            picture(v.avatar),
            title(esc(v.name)),
            esc(v.bio),
            v.id + " · " + v.tier + " · " + v.xp + " XP",
            esc(v.badges.join(" · ")),
          ),
        )
      : empty("Private or unavailable profile");
  },
  profile,
  refer: referrals,
  sell,
  seller,
  teams,
  leaders,
  admin: adminView,
  wish: () => cards(publicProducts().filter((p) => U.wish.includes(p.id))),
  cart: () => {
    const list = U.cart.map(product).filter(Boolean);
    return stack(
      ...U.cart.map((k) =>
        panel(
          row(
            esc(product(k)?.name || "Unavailable"),
            vc(product(k)?.current || 0),
            act("Remove", "cart", { id: k }),
          ),
        ),
      ),
      list.length
        ? btn(
            "Checkout · " + vc(list.reduce((n, p) => n + p.current, 0)),
            () => checkout(list),
            "primary",
          )
        : empty("Cart is empty"),
      link("Continue shopping", "market"),
    );
  },
  store: () => {
    let list = publicProducts().filter((p) => p.seller === detail);
    return list.length
      ? panel(
          stack(
            title(esc(list[0].sellerName)),
            picture(list[0].store?.banner),
            esc(list[0].store?.description),
            detail !== U.id && detail !== "studio"
              ? act(
                  U.following.includes(detail) ? "Unfollow" : "Follow",
                  "follow",
                  { id: detail },
                )
              : "",
          ),
        ) + cards(list)
      : empty();
  },
  box: () => play(true),
  spin: () => play(false),
  daily: () =>
    dailyCard() +
    panel(
      stack(
        "Streak protection · Covers one missed day automatically",
        U.inventory.Shield
          ? "Active"
          : btn("Buy shield · " + S.config.shieldCost + " VC", () =>
              confirmAction("Protect streak", vc(S.config.shieldCost), () =>
                api({ op: "shield", cost: S.config.shieldCost }),
              ),
            ),
      ),
    ) +
    group(
      "30-day streak",
      grid(
        Array.from({ length: 30 }, (_, i) =>
          panel(
            stack(
              "Day " + (i + 1),
              i < streak() % 30
                ? "✓"
                : vc(
                    S.config.daily +
                      { Free: 0, Pro: 5, Elite: 10 }[S.tier] +
                      ((i + 1) % 7 ? 0 : S.config.streak) +
                      (i === 29 ? S.config.monthly : 0),
                  ),
            ),
          ),
        ),
        4,
      ),
    ) +
    txs(U.history.filter((x) => x.reason.startsWith("Check-in"))),
  missions: () =>
    panel(
      stack(
        title("Season · " + today.slice(0, 7)),
        S.season + " XP",
        pct(S.season, 300),
        link("Rankings", "leaders"),
      ),
    ) +
    grid(
      S.missions.map((m) =>
        panel(
          stack(
            title(esc(m.name)),
            esc(m.desc),
            pct(m.progress, m.goal),
            small(
              Math.min(m.progress, m.goal) +
                " / " +
                m.goal +
                " · " +
                m.reward +
                " VC" +
                (m.end ? " · +1 spin · " + until(m.end) : ""),
            ),
            m.claimed
              ? "✓ Claimed"
              : m.progress >= m.goal
                ? act("Claim", "mission", { id: m.key }, "primary")
                : "In progress",
          ),
        ),
      ),
    ) +
    events(),
  gift: () =>
    scheduledGifts() +
    panel(
      stack(
        "Daily transfer limit · " + S.config.transfer + " VC",
        form(
          [
            ["to", "Recipient VaultX ID"],
            ["amount", "Amount in VC", "number"],
            ["message", "Personal message", "text", "", true],
          ],
          "Review gift",
          (a) =>
            confirmAction(
              "Send gift",
              esc(a.amount) + " VC to " + esc(a.to),
              () => api({ op: "transfer", ...a }),
            ),
        ),
        link("Gift membership", "premium"),
      ),
    ) +
    txs(U.history.filter((x) => ["Sent", "Received"].includes(x.kind))),
  premium: () =>
    panel(
      "Current membership · " +
        S.tier +
        (S.tier === "Free"
          ? " · 2 plots · 20 wishlist items"
          : " until " + date(U.until)),
    ) +
    grid(
      ["Pro", "Elite"].map((plan, i) => {
        let price = S.config[plan.toLowerCase()];
        return panel(
          stack(
            title(plan),
            vc(price) + " / 30 days",
            i
              ? "10 plots • Unlimited wishlist • +10 daily VC"
              : "5 plots • 100 wishlist items • +5 daily VC",
            "Exclusive products and priority support",
            form(
              [
                [
                  "to",
                  "Gift to VaultX ID or leave blank for self",
                  "text",
                  "",
                  true,
                ],
              ],
              "Activate / renew",
              (a) =>
                confirmAction(
                  plan,
                  "Spend " + price + " VC for " + esc(a.to || U.id) + "?",
                  () => api({ op: "premium", price, plan, ...a }),
                ),
            ),
          ),
        );
      }),
    ),
  redeem: () =>
    panel(
      form([["code", "Promotional code"]], "Redeem", (a) =>
        api({ op: "redeem", ...a }),
      ),
    ) +
    U.claims
      .filter((x) => x.startsWith("Code "))
      .map((x) => panel(esc(x)))
      .join(""),
  notifications: () =>
    act("Mark all read", "read") +
    (U.inbox.length
      ? U.inbox
          .map((x) =>
            panel(
              stack(
                small(
                  (x.t > (U.read || 0) ? "● " : "") +
                    x.kind +
                    " · " +
                    time(x.t),
                ),
                esc(x.text),
              ),
            ),
          )
          .join("")
      : empty()),
  requests: () =>
    panel(
      form(
        [
          ["name", "Product request"],
          ["category", "Category", S.categories],
          ["preview", "Reference image", "file", "", true],
          ["description", "Description", "area"],
          ["price", "Suggested VC", "number"],
        ],
        "Post request",
        (a) => api({ op: "request", ...a }),
      ),
    ) +
    grid(
      S.requests.map((r) =>
        panel(
          stack(
            title(esc(r.name)),
            picture(r.preview),
            esc(r.category),
            esc(r.description),
            r.price + " VC · " + r.total + " votes",
            esc(r.status),
            esc(r.reason),
            r.product
              ? link("View solution", "product", "", r.product)
              : r.status !== "Open"
                ? ""
                : r.voted
                  ? "Voted"
                  : act("Upvote", "vote", { id: r.id }),
            ...r.responses.map((x) => esc(x.by) + " · " + esc(x.text)),
            r.status === "Open"
              ? form([["text", "Creator response"]], "Post", (a) =>
                  api({ op: "respond", id: r.id, ...a }),
                )
              : "",
          ),
        ),
      ),
    ),
  support: () =>
    panel(
      stack(
        title("Support · " + (S.branding?.support || "@DEVILHASHJ")),
        S.branding
          ? '<a href="https://t.me/' +
              S.branding.support.slice(1) +
              '">Contact store ↗</a>'
          : "",
        '<a href="https://t.me/DEVILHASHJ" target="_blank">Message owner ↗</a>',
        esc(S.faq),
        "Where are my files? Open My Files to download again or request a refund.",
        "When do daily rewards reset? Midnight UTC.",
        btn("Create ticket", () => newTicket(), "primary"),
      ),
    ) + tickets(),
  settings: () =>
    panel(
      stack(
        link("Language & profile", "profile"),
        btn("Interests", () =>
          modal(
            "Interests",
            form(
              S.categories.map((c, i) => [
                "c" + i,
                c,
                "check",
                U.interests?.includes(c),
              ]),
              "Save",
              (a) =>
                api({
                  op: "interests",
                  categories: S.categories.filter((_, i) => a["c" + i]),
                }),
            ),
          ),
        ),
        btn("Customize shortcuts", shortcuts),
        ...Object.entries({
          light: "Light theme",
          hidden: "Hide leaderboard profile",
          privateDiscovery: "Disable personalization",
          muteWallet: "Mute wallet",
          muteStore: "Mute store",
          muteActivity: "Mute activity",
          muteMembership: "Mute membership",
          muteFarm: "Mute farm",
          muteDaily: "Mute check-in reminders",
        }).map(([field, l]) =>
          act(l + " · " + (U.prefs[field] ? "On" : "Off"), "pref", { field }),
        ),
        form(
          [
            ["enabled", "Quiet hours for reminders (UTC)", "check", !!U.quiet],
            ["start", "Start hour", "number", U.quiet?.[0] ?? 22],
            ["end", "End hour", "number", U.quiet?.[1] ?? 8],
          ],
          "Save quiet hours",
          (a) => api({ op: "quiet", ...a }),
        ),
        btn("Request account deletion", () =>
          modal(
            "Account deletion",
            form(
              [
                [
                  "text",
                  "Describe your request",
                  "area",
                  "Please remove my personal data.",
                ],
              ],
              "Send to support",
              (a) =>
                api(
                  { op: "ticket", department: "Account deletion", ...a },
                  "support",
                ),
            ),
          ),
        ),
        btn("Export account data", () =>
          saveFile("vaultx.json", {
            account: U,
            tickets: S.tickets.filter((x) => x.user === U.id),
          }),
        ),
        terms(),
        link("Contact owner", "support"),
      ),
    ),
  more: () =>
    grid(
      Object.keys(menus)
        .slice(0, 25)
        .filter((k) => k !== "more")
        .map((k) => link(icon(menus[k][1]) + label(k), k, "panel")),
      3,
    ) +
    (!S.branding ? link("Clone Bot", "clone") : "") +
    (S.admin ? link("Admin", "admin") : "") +
    events(),
};
route();
api();
function refresh() {
  if (
    !dlg.open &&
    !document.hidden &&
    S &&
    U.joined &&
    !busy &&
    !document.querySelector("form") &&
    page !== "admin"
  )
    api();
}
document.addEventListener("visibilitychange", refresh);
setInterval(refresh, 45000);
const adminSections = {
  reports: ["Overview"],
  users: ["Members"],
  review: ["Submissions", "Catalog", "Requests"],
  events: ["Events"],
  support: ["Tickets"],
  owner: [
    "Clones",
    "Economy",
    "Stars",
    "Plants",
    "Codes",
    "Bundles",
    "Broadcast",
    "Permissions",
    "Controls",
    "Audit",
  ],
};
function adminNav() {
  if (!S.admin) return "";
  return S.admin.perms
    .flatMap((p) => adminSections[p])
    .filter((v, i, a) => a.indexOf(v) === i)
    .map((k) =>
      btn(
        k,
        () => {
          adminPage = k;
          filters = {};
          render();
        },
        "nav " + (k === adminPage ? "active" : ""),
      ),
    )
    .join("");
}
function adminConfirm(a) {
  const { data, preview, ...fields } = a;
  confirmAction(
    "Confirm administrative action",
    stack(...Object.entries(fields).map(([k, v]) => row(esc(k), esc(v)))),
    () => api({ ...a, confirm: true }),
  );
}
function adminView() {
  if (!S.admin) return empty("Administrator access required");
  const A = S.admin,
    owner = A.perms.includes("owner");
  if (!S.admin.perms.flatMap((p) => adminSections[p]).includes(adminPage))
    adminPage = "";
  let section =
    adminPage ||
    (A.perms.includes("reports") ? "Overview" : adminSections[A.perms[0]][0]);
  const af = (fields, op, extra = {}) =>
    form(fields, "Review changes", (a) =>
      adminConfirm({
        op,
        ...extra,
        ...a,
        ...(op === "broadcast" && a.start
          ? { start: new Date(a.start).toISOString() }
          : {}),
      }),
    );
  const search = () =>
    panel(
      form([["q", "Search", "search", filters.q, true]], "Find", (a) => {
        filters = a;
        render();
      }),
      "filters",
    );
  const match = (x) =>
    [x.id, x.name]
      .join(" ")
      .toLowerCase()
      .includes((filters.q || "").toLowerCase());
  const manage = (v) =>
    modal(
      v.name,
      stack(
        v.id + " · " + v.plan + " · " + v.balance + " VC",
        small(esc(v.flags.join(" · "))),
        ...["banned", "frozen", "suspended", "verified"].map((field) =>
          btn((v[field] ? "Remove " : "Set ") + field, () =>
            adminConfirm({ op: "member", id: v.id, field }),
          ),
        ),
        owner
          ? stack(
              af(
                [
                  ["amount", "Credit (+) or debit (−)", "number"],
                  ["reason", "Adjustment reason"],
                ],
                "adjust",
                { id: v.id },
              ),
              af(
                [
                  ["plan", "Membership", ["Pro", "Elite"]],
                  ["days", "Days", "number"],
                ],
                "grant",
                { id: v.id },
              ),
              af(
                [
                  [
                    "role",
                    "Admin role · Any removes role",
                    ["", ...Object.keys(A.roles)],
                    v.role,
                    true,
                  ],
                ],
                "assign",
                { id: v.id },
              ),
              af(
                [["badge", "Add or remove badge · " + v.badges.join(", ")]],
                "badge",
                { id: v.id },
              ),
              btn("Download payments", () =>
                saveFile(v.id + ".json", v.history),
              ),
            )
          : "",
        !v.role
          ? af(
              [
                ["reason", "Warning reason"],
                ["hours", "Restriction hours (0 clears)", "number", 0],
              ],
              "warning",
              { id: v.id },
            )
          : "",
      ),
    );
  const tierField = ["tier", "Tier", ["", "Free", "Pro", "Elite"], "", true],
    days = ["days", "Duration (days)", "number", 1];
  const items = (list) => (list.length ? grid(list) : empty());
  const views = {
    Clones: () => clones(true),
    Overview: () =>
      stats(A.metrics) +
      panel(
        stack(
          title("Registrations · 30 days"),
          chart(A.growth),
          btn("Export report", () =>
            saveFile("report.json", {
              totals: A.metrics,
              registrations: A.growth,
            }),
          ),
        ),
      ),
    Members: () =>
      search() +
      items(
        A.users.filter(match).map((v) =>
          panel(
            row(
              esc(v.name) +
                " · " +
                v.id +
                (v.flags.length ? " ⚠ " + esc(v.flags.join(", ")) : ""),
              btn("Manage", () => manage(v)),
            ),
          ),
        ),
      ),
    Submissions: () =>
      items(
        P.filter((p) => ["Under Review", "Pending"].includes(p.status)).map(
          (p) =>
            panel(
              stack(
                title(esc(p.name)),
                picture(p.preview),
                esc(p.description),
                esc(p.category) + " · " + esc(p.license),
                esc(p.sellerName) + " · " + p.ask + " VC · " + esc(p.version),
                download(p.id),
                "Buyer pays " +
                  p.price +
                  " VC · Seller gets " +
                  p.ask +
                  " VC once",
                btn(
                  "Approve and pay " + p.ask + " VC",
                  () =>
                    confirmAction(
                      "Approve this file?",
                      stack(
                        esc(p.name),
                        "List it for " +
                          p.price +
                          " VC and pay " +
                          esc(p.sellerName) +
                          " " +
                          p.ask +
                          " VC once.",
                      ),
                      () =>
                        api({
                          op: "moderate",
                          id: p.id,
                          updated: p.updated,
                          ask: p.ask,
                          status: "Published",
                          reason: "Approved",
                          confirm: true,
                        }),
                    ),
                  "primary",
                ),
                btn(
                  "Reject or ask for changes",
                  () =>
                    modal(
                      "Message the seller",
                      form(
                        [
                          [
                            "status",
                            "Decision",
                            {
                              "Changes Required": "Ask for changes",
                              Rejected: "Reject",
                              "Under Review": "Still checking",
                            },
                          ],
                          ["reason", "Reason", "area"],
                        ],
                        "Review decision",
                        (a) =>
                          confirmAction(esc(a.status), esc(a.reason), () =>
                            api({
                              op: "moderate",
                              id: p.id,
                              updated: p.updated,
                              ...a,
                              confirm: true,
                            }),
                          ),
                      ),
                    ),
                  "danger",
                ),
              ),
            ),
        ),
      ),
    Catalog: () =>
      search() +
      items(
        P.filter(
          (p) => ["Published", "Archived"].includes(p.status) && match(p),
        ).map((p) =>
          panel(
            stack(
              esc(p.name) + " · " + p.id,
              p.revision
                ? panel(
                    stack(
                      "Version " + esc(p.revision.version),
                      esc(p.revision.notes),
                      download(p.id, p.revision.id),
                      af(
                        [
                          ["decision", "Decision", ["Reject", "Approve"]],
                          ["reason", "Review notes"],
                        ],
                        "release",
                        { id: p.id, revision: p.revision.id },
                      ),
                    ),
                  )
                : "",
              af(
                [
                  ["price", "Price", "number", p.price],
                  ["sale", "Sale price", "number", p.sale ?? p.price],
                  [
                    "days",
                    "Sale days (0 ends)",
                    "number",
                    Math.max(0, Math.ceil(((p.saleUntil || 0) - now) / day)),
                  ],
                  ["featured", "Featured", "check", p.featured],
                  ["exclusive", "Premium only", "check", p.exclusive],
                  ["archive", "Archive", "check", p.status === "Archived"],
                  ["version", "Version", "text", p.version],
                  ["preview", "Preview image", "file", "", true],
                  ["file", "Replacement file", "file", "", true],
                ],
                "product",
                { id: p.id },
              ),
            ),
          ),
        ),
      ),
    Tickets: () => tickets(true),
    Requests: () =>
      items(
        S.requests
          .filter((r) => !r.product && r.status !== "Rejected")
          .map((r) =>
            panel(
              stack(
                esc(r.name),
                esc(r.description),
                picture(r.preview),
                r.status === "Pending"
                  ? af(
                      [
                        ["status", "Decision", ["Open", "Rejected"]],
                        ["reason", "Reason"],
                      ],
                      "requestReview",
                      { id: r.id },
                    )
                  : af([["product", "Published product ID"]], "fulfill", {
                      id: r.id,
                    }),
              ),
            ),
          ),
      ),
    Events: () =>
      panel(
        af(
          [
            ["name", "Event title"],
            ["start", "Start", "date", today],
            days,
            ["goal", "Check-ins", "number", 1],
            ["reward", "Reward VC", "number", 20],
          ],
          "event",
        ),
      ) + events(),
    Stars: () =>
      stack(
        panel(
          af(
            [
              [
                "rate",
                "Stars per 100 VC · 0 pauses sales",
                "number",
                S.starRate,
              ],
            ],
            "stars",
          ),
        ),
        title("Payment exceptions"),
        A.exceptions.length
          ? stack(
              ...A.exceptions.map((x) =>
                panel(
                  esc(x.user) + " · " + esc(x.charge) + " · " + esc(x.reason),
                ),
              ),
            )
          : empty("No exceptions"),
        title("Star purchases"),
        A.payments.length
          ? stack(
              ...A.payments
                .slice()
                .reverse()
                .map((x) =>
                  panel(
                    stack(
                      row(x.user, time(x.paid)),
                      x.stars +
                        " ⭐ · " +
                        x.coins +
                        " VC · " +
                        (x.refunded ? "Refunded" : "Paid"),
                      small(esc(x.charge)),
                    ),
                  ),
                ),
            )
          : empty("No Star payments yet"),
      ),
    Economy: () =>
      panel(
        af(
          Object.entries(S.config).map(([k, v]) => [k, k, "number", v]),
          "config",
        ),
      ),
    Plants: () =>
      items(
        [...S.seeds, ["", 50, 12, 55]].map(
          ([name, cost, hours, reward, start, end], index) =>
            panel(
              stack(
                name ? "Edit plant" : "New plant",
                af(
                  [
                    ["name", "Name", "text", name],
                    ["cost", "Cost", "number", cost],
                    ["hours", "Hours", "number", hours],
                    ["reward", "Yield", "number", reward],
                    [
                      "start",
                      "Season start (UTC)",
                      "date",
                      start ? date(start) : "",
                      true,
                    ],
                    [
                      "end",
                      "Season end (UTC)",
                      "date",
                      end ? date(end) : "",
                      true,
                    ],
                  ],
                  "seed",
                  { index },
                ),
              ),
            ),
        ),
      ),
    Bundles: () =>
      panel(
        af(
          [
            ["name", "Bundle name"],
            ["ids", "Product IDs separated by commas"],
            ["discount", "Discount %", "number", 10],
            days,
          ],
          "bundle",
        ),
      ) +
      stack(
        ...S.bundles.map((b) =>
          row(
            esc(b.name),
            btn("Archive", () => adminConfirm({ op: "bundle", id: b.id })),
          ),
        ),
      ),
    Codes: () =>
      panel(
        af(
          [
            ["code", "Code or prefix"],
            ["quantity", "Number of codes (1–100)", "number", 1],
            [
              "event",
              "Optional event",
              ["", ...S.events.filter((e) => e.end > now).map((e) => e.name)],
              "",
              true,
            ],
            [
              "type",
              "Reward",
              [
                "VC",
                "Product",
                "Pro",
                "Elite",
                "Badge",
                "Boost",
                "Spin",
                "Box",
                "Seed",
                "Coupon",
              ],
            ],
            ["value", "Amount, days, product ID or badge name"],
            days,
            ["limit", "Maximum claims", "number", 1],
            tierField,
            ["to", "Recipient ID", "text", "", true],
          ],
          "code",
        ),
      ) +
      btn("Export codes", () => saveFile("codes.json", A.codes)) +
      A.codes
        .map((c) =>
          panel(
            esc(c.code) +
              " · " +
              c.used.length +
              "/" +
              c.limit +
              " · " +
              date(c.end),
          ),
        )
        .join(""),
    Broadcast: () =>
      panel(
        af(
          [
            ["text", "Inbox announcement", "area"],
            ["push", "Also send through Telegram", "check"],
            [
              "media",
              "Attachment · send /media as a caption to the bot",
              ["", ...A.media],
              "",
              true,
            ],
            ["url", "Telegram button URL (HTTPS)", "url", "", true],
            tierField,
            ["lang", "Language", ["", "en", "hi", "te"], "", true],
            ["start", "Schedule (local time)", "datetime-local", "", true],
          ],
          "broadcast",
        ),
      ) +
      stack(
        ...A.broadcasts.map((b) =>
          panel(
            stack(
              esc(b.text),
              b.status + " · " + time(b.start),
              b.sent
                ? small(
                    b.delivered +
                      " inboxes · " +
                      (b.ok || 0) +
                      " Telegram deliveries · " +
                      (b.failed || 0) +
                      " failed or uncertain",
                  )
                : "",
              b.sent && !b.remaining
                ? "Complete"
                : b.status === "Cancelled"
                  ? ""
                  : row(
                      ...[
                        b.status === "Paused" ? "Scheduled" : "Paused",
                        "Cancelled",
                      ].map((status) =>
                        btn(
                          status === "Scheduled"
                            ? "Resume"
                            : status === "Paused"
                              ? "Pause"
                              : "Cancel",
                          () =>
                            adminConfirm({ op: "broadcast", id: b.id, status }),
                        ),
                      ),
                    ),
            ),
          ),
        ),
      ),
    Permissions: () =>
      items(
        Object.entries(A.roles).map(([role, list]) =>
          panel(
            stack(
              role,
              form(
                ["reports", "users", "events", "review", "support"].map((k) => [
                  k,
                  k,
                  "check",
                  list.includes(k),
                ]),
                "Set permissions",
                (a) =>
                  adminConfirm({
                    op: "role",
                    role,
                    list: Object.keys(a).filter((k) => a[k]),
                  }),
              ),
            ),
          ),
        ),
      ),
    Controls: () =>
      panel(
        af(
          [
            [
              "channels",
              "Required public @channels, comma separated · add the bot as admin first",
              "text",
              A.channels.join(","),
              true,
            ],
            ["greeting", "Dashboard welcome", "text", S.greeting, true],
            ["faq", "Support FAQ", "area", S.faq, true],
            [
              "windowStart",
              "Maintenance starts (UTC ISO)",
              "text",
              A.windowStart ? new Date(A.windowStart).toISOString() : "",
              true,
            ],
            [
              "windowEnd",
              "Maintenance ends (UTC ISO)",
              "text",
              A.windowEnd ? new Date(A.windowEnd).toISOString() : "",
              true,
            ],
            [
              "maintenance",
              "Maintenance message · leave empty to resume",
              "area",
              A.maintenance,
              true,
            ],
            [
              "paused",
              "Pause actions (comma separated) · daily, spin, box, transfer, plant, checkout, submit, redeem, team, request, premium, mission",
              "area",
              A.paused.join(","),
              true,
            ],
          ],
          "control",
        ),
      ),
    Audit: () =>
      stack(
        ...A.audit.map((a) =>
          panel(
            stack(time(a.t) + " · " + a.actor, esc(JSON.stringify(a.details))),
          ),
        ),
      ),
  };
  return title(section) + views[section]();
}

async function share(payload) {
  const url = S.botName
    ? "https://t.me/" + S.botName + "?start=" + payload
    : location.origin +
      "/#" +
      (payload.startsWith("gift_") ? "gift" : "member~" + U.id);
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied");
  } catch {
    modal("Share link", "<code>" + esc(url) + "</code>");
  }
}
function scheduledGifts() {
  return panel(
    stack(
      title("Gift delivery"),
      small("Reserved until claimed. Unclaimed items return after seven days."),
      form(
        [
          ["to", "Recipient VaultX ID"],
          ["type", "Gift", ["VC", "Product", "Seed", "Boost"]],
          ["value", "Quantity or product ID"],
          ["message", "Note", "text", "", true],
          [
            "start",
            "Deliver at (local time) or leave blank for now",
            "datetime-local",
            "",
            true,
          ],
        ],
        "Review gift",
        (a) => {
          const p = a.type === "Product" ? product(a.value) : null;
          if (a.type === "Product" && !p) return toast("Unknown product");
          confirmAction(
            "Reserve gift",
            stack(
              esc(a.to),
              p
                ? esc(p.name) + " · " + vc(p.current)
                : esc(a.value) + " " + a.type,
              esc(a.message),
              esc(a.start || "Now"),
            ),
            () =>
              api({
                op: "gift",
                ...a,
                price: p?.current,
                start: a.start ? new Date(a.start).toISOString() : "",
              }),
          );
        },
      ),
      ...S.gifts.map((g) =>
        panel(
          stack(
            g.from + " → " + g.to,
            g.from === U.id && !g.claimed && !g.returned
              ? btn("Copy recipient link", () => share("gift_" + g.id))
              : "",
            esc(g.message),
            esc(g.type) + " · " + esc(g.value),
            small(time(g.start) + " – " + time(g.end)),
            g.claimed
              ? "Claimed"
              : g.returned
                ? "Returned"
                : g.to === U.id
                  ? act("Claim", "claimGift", { id: g.id })
                  : "Pending",
          ),
        ),
      ),
    ),
  );
}

function clones(admin) {
  if (S.branding) return empty("Available in the main bot only");
  const list = admin ? S.admin.clones : S.clones;
  return stack(
    admin
      ? small(
          "Verify control with the registered account and BotFather before approval. Provision the token only through the server secret manager.",
        )
      : panel(
          stack(
            title("Get your own bot"),
            small(
              "Elite members can request their own bot with starter files. An admin will check ownership and set it up. Never share your bot token here.",
            ),
            S.tier === "Elite"
              ? form(
                  [
                    ["bot", "Bot username without @"],
                    ["name", "Brand name"],
                    ["welcome", "Welcome message", "area"],
                    ["support", "Support @username"],
                  ],
                  "Request approval",
                  (a) => api({ op: "clone", ...a }),
                )
              : link("Compare membership", "premium"),
          ),
        ),
    ...list.map((c) =>
      panel(
        stack(
          title(esc(c.name)),
          esc(c.welcome),
          esc(c.support),
          esc("@" + c.bot + " · " + c.user + " · " + c.id),
          c.status,
          c.stats
            ? small(
                c.stats.members +
                  " registered · " +
                  c.stats.active +
                  " active · " +
                  time(c.stats.updated),
              )
            : "",
          admin && c.status !== "Deleted"
            ? form(
                [
                  ["status", "Decision", ["Approved", "Rejected", "Suspended"]],
                  [
                    "verified",
                    "I have verified the request and reviewed ownership",
                    "check",
                  ],
                ],
                "Review",
                (a) => adminConfirm({ op: "cloneReview", id: c.id, ...a }),
              )
            : !admin
              ? row(
                  ...[
                    ...(c.status === "Approved"
                      ? ["Paused"]
                      : c.status === "Paused"
                        ? ["Approved"]
                        : []),
                    "Deleted",
                  ].map((status) =>
                    btn(
                      {
                        Paused: "Pause",
                        Approved: "Resume",
                        Deleted: "Delete",
                      }[status],
                      () =>
                        confirmAction("Change clone status", status, () =>
                          api({ op: "clone", id: c.id, status }),
                        ),
                    ),
                  ),
                )
              : "",
        ),
      ),
    ),
  );
}
