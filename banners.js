// Build-time SVG artwork. No network requests or per-user rendering.
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const collection = {
  home: ["VaultX", "Discover  •  Earn  •  Grow  •  Trade", "#51ffe1", "#6554ff", "vault"],
  market: ["Buy Files", "Browse the store", "#6decff", "#3955f1", "folder"],
  library: ["My Files", "Your personal library", "#85f7d0", "#0675bc", "folder"],
  movies: ["Movies", "Explore the collection", "#ff97cf", "#7243fc", "play"],
  myMovies: ["My Movies", "Watch again", "#bcb0ff", "#5058fd", "play"],
  wallet: ["My Credits", "Balance & history", "#ffe094", "#e47c29", "coin"],
  stars: ["Buy Credits", "Telegram Stars", "#ffe094", "#e47c29", "star"],
  sell: ["Sell a File", "Upload for review", "#69ffce", "#148e88", "upload"],
  seller: ["My Sales", "Your files & rewards", "#7effdf", "#087fd1", "chart"],
  daily: ["Daily Bonus", "One claim per day", "#ffc382", "#da4567", "gift"],
  refer: ["Invite Friends", "Your referral link", "#bdb4ff", "#436ffa", "people"],
  support: ["Support", "Help with your account", "#8ee6ff", "#5968eb", "help"],
  admin: ["Admin Panel", "Store overview", "#ffd991", "#a65bfc", "shield"],
  queue: ["File Reviews", "Seller submissions", "#8deedc", "#6470fc", "shield"],
};

const glyphs = {
  vault: '<path fill="url(#ice)" stroke="none" d="M-97 -59h38l46 80 46-80h40L-13 87z M55 -13l44 74H59L35 21z"/>',
  play: '<path d="M-38 -67L72 0 -38 67Z" fill="url(#ice)"/>',
  folder: '<path d="M-80 51V-54Q-80-63-69-63H-20L1-42H70Q79-42 79-30V-16 M-79 58L-57-15H90L68 58Z"/>',
  upload:'<path d="M0 26V-76 M-45-31L0-76 45-31 M-70 22V63H70V22"/>',
  shield:'<path d="M0-81L67-57V-6Q66 50 0 82Q-66 50-67-6V-57Z M-30-2L-7 21 34-22"/>',
  coin:'<circle r="81"/><path d="M-36-29L0 38 36-29"/>',
  star:'<path fill="url(#ice)" d="M0-83L24-28 84-24 38 16 52 76 0 44-52 76-38 16-84-24-24-28Z"/>',
  chart:'<path d="M-73 65V28M-9 65V-5M55 65V-34 M-80-15L-26-59 4-37 73-92M26-92H73V-45"/>',
  gift:'<path d="M-67-4V66H67V-4 M-79-39H79V-4H-79Z M0 64V-39 C-12-105-83-83-43-48L0-39 C12-105 83-83 43-48Z"/>',
  people:'<circle cx="-20" cy="-37" r="34"/><path d="M-78 63Q-78 9-20 9T38 63 M39-69Q88-37 39-7 M63 14Q87 26 87 60"/>',
  help:'<path d="M-71 22V-4A71 71 0 0 1 71-4V47Q71 76 18 76H0 M-71-8H-44V44H-71Z M71-8H44V44H71Z"/>',
};

function render([title, sub, accent, violet, icon]) {
  const ticks = Array.from({length:72}, (_,i)=>
    '<path transform="rotate('+i*5+')" d="M0-191V-'+(i%6 ? 184 : 174)+'" />'
  ).join("");
  const edge = Array.from({length:22}, (_,i)=>
    '<rect x="-130" y="'+(-108-i)+'" width="260" height="260" rx="62" fill="url(#edge)"/>'
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="400" viewBox="0 0 1200 400">
  <defs>
   <linearGradient id="night" x2="1" y2="0.6"><stop stop-color="#101831"/><stop offset=".5" stop-color="#070b19"/><stop offset="1" stop-color="#101226"/></linearGradient>
   <radialGradient id="bloom"><stop stop-color="${accent}" stop-opacity=".82"/><stop offset=".43" stop-color="${violet}" stop-opacity=".49"/><stop offset="1" stop-color="${violet}" stop-opacity="0"/></radialGradient>
   <linearGradient id="edge"><stop stop-color="${accent}"/><stop offset=".07" stop-color="#253054"/><stop offset=".34" stop-color="${violet}"/><stop offset=".72" stop-color="#101330"/><stop offset=".96" stop-color="${accent}"/><stop offset="1" stop-color="white"/></linearGradient>
   <linearGradient id="glass" x2=".8" y2="1"><stop stop-color="${accent}"/><stop offset=".31" stop-color="${violet}"/><stop offset=".74" stop-color="#111631"/><stop offset="1" stop-color="#242948"/></linearGradient>
   <linearGradient id="ice" x2=".25" y2="1"><stop stop-color="white"/><stop offset=".55" stop-color="#f5ffff"/><stop offset="1" stop-color="${accent}"/></linearGradient>
   <pattern id="dots" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.25" fill="#c1dcff" opacity=".26"/></pattern>
   <path id="flare" d="M0-20Q2-2 20 0Q2 2 0 20Q-2 2-20 0Q-2-2 0-20" fill="#fff"/>
  </defs>
  <rect width="1200" height="400" fill="url(#night)"/>
  <ellipse cx="940" cy="195" rx="490" ry="395" fill="url(#bloom)"/>
  <path d="M680 0H1200V400H570Z" fill="url(#dots)"/>
  <g transform="translate(939 195)" fill="none" stroke="${accent}">
   <circle r="207" opacity=".35"/><circle r="236" opacity=".17"/><circle r="284" opacity=".15"/>
   <g opacity=".61" stroke-width="2">${ticks}</g>
   <ellipse rx="364" ry="113" transform="rotate(-26)" opacity=".5" stroke-width="2"/>
   <g transform="rotate(-12) skewX(-5)" stroke="none">
    ${edge}
    <rect x="-130" y="-130" width="260" height="260" rx="62" fill="url(#glass)" stroke="url(#ice)" stroke-width="3"/>
    <rect x="-118" y="-118" width="236" height="236" rx="54" stroke="white" stroke-opacity=".32"/>
    <path d="M-123-59Q-122-123-56-123H72Q18-4-123 18Z" fill="white" opacity=".09"/>
    <g stroke="url(#ice)" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">${glyphs[icon]}</g>
   </g>
   <g stroke="none"><use xlink:href="#flare" x="-180" y="-100"/><use xlink:href="#flare" x="184" y="92"/><use xlink:href="#flare" x="-233" y="112"/></g>
  </g>
  <g font-family="Lato" font-weight="bold">
    <g transform="translate(76 56) scale(.27)" fill="${accent}"><path d="M0 0H40L90 88 140 0H180L90 158Z M146 65L196 149H154L125 100Z"/></g>
    <text x="147" y="90" fill="${accent}" font-family="DejaVu Sans Mono" font-size="33" letter-spacing="6">${icon==="vault"?"FILE STORE":"VAULTX"}</text>
    <text x="68" y="237" font-size="${Math.min(134,Math.round(1020/title.length))}" font-weight="900" fill="url(#ice)" letter-spacing="-3">${title}</text>
    <text x="76" y="320" font-weight="normal" font-size="37" fill="#dbe3fb">${sub.replaceAll("&","&amp;")}</text>
  </g>
  </svg>`;
}

mkdirSync("public/cards",{recursive:true});
for(const [name, spec] of Object.entries(collection)){
  const png=execFileSync("rsvg-convert",[],{input:render(spec),maxBuffer:4*1024*1024});
  if(png.readUInt32BE(16)!==1200||png.readUInt32BE(20)!==400) throw Error("Invalid banner "+name);
  writeFileSync("public/cards/"+name+".png",png);
}
