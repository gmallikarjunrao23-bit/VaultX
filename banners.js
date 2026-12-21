// Lobby cards are photos. Telegram may crop GIFs and draw a play control over them.
import {execFileSync} from "node:child_process";
import {mkdirSync, writeFileSync} from "node:fs";

const sections = {
  home:["VaultX",0], market:["Files",3], library:["Library",8],
  wallet:["Credits",2], movies:["Movies",1], myMovies:["My Movies",1],
  daily:["Bonus",4], refer:["Invites",5], support:["Support",6],
  stars:["Top Up",10], sell:["Sell a File",9], seller:["My Sales",11],
  admin:["Admin",7], queue:["Reviews",11], more:["More",0],
};
const cache = new Map();
function illustration(index) {
  if (cache.has(index)) return cache.get(index);
  const sheet = Math.floor(index/4)+1;
  const filter = "crop=iw/2:ih/2:iw*"+(index%2)+"/2:ih*"+Math.floor(index%4/2)+"/2,scale=460:460";
  const data = execFileSync("ffmpeg",["-v","error","-i","artwork"+(sheet>1?sheet:"")+".png",
    "-vf",filter,"-frames:v","1","-threads","1","-f","image2pipe","-vcodec","png","pipe:1"],
    {maxBuffer:3*1024*1024}).toString("base64");
  cache.set(index,data);
  return data;
}

const svg = body => '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="436">'+body+'</svg>';
const raster = markup => execFileSync("rsvg-convert",[],{input:markup,maxBuffer:4*1024*1024});

// Measure actual rendered glyphs during the build. Check center crops at
// the reported 510 x 198 ratio and on narrower mobile message layouts.
function measure(markup) {
  const alpha = execFileSync("ffmpeg",["-v","error","-i","pipe:0","-pix_fmt","rgba",
    "-threads","1","-f","rawvideo","pipe:1"],{input:raster(svg(markup)),maxBuffer:4*1024*1024});
  if (alpha.length!==1080*436*4) throw Error("Unexpected card size");
  let left=1080,right=0,top=436,bottom=0;
  for (let i=3;i<alpha.length;i+=4) if (alpha[i]>24) {
    const x=(i>>2)%1080, y=Math.floor(i/4320);
    left=Math.min(x,left); right=Math.max(x,right);
    top=Math.min(y,top); bottom=Math.max(y,bottom);
  }
  return {left,right,top,bottom,width:right-left+1};
}
function lettering(title) {
  return '<text x="128" y="273" font-family="DM Serif Display" font-size="144" letter-spacing="-2">'+title+'</text>';
}
function card(title,index) {
  const label=lettering(title);
  const ink=measure(label);
  const scale=Math.min(1.08,456/ink.width);
  const y=220-scale*(ink.top+ink.bottom)/2;
  const text='<g transform="translate('+(128-scale*ink.left)+' '+y+') scale('+scale+')" fill="url(#ivory)">'+label+'</g>';
  const header=title==="VaultX" ?
    '<path fill="url(#gold)" d="M128 80h10l12 22 12-22h10l-22 39z M151 81h6l-7 13-7-13z"/><path d="M187 97H398" stroke="url(#gold)" stroke-width="2"/>' :
    '<text x="129" y="110" font-family="Space Grotesk" font-weight="700" font-size="40" letter-spacing="9" fill="#eac584">VAULTX</text>';
  const typography=header+text;
  const box=measure(typography.replace('url(#ivory)','white').replaceAll('url(#gold)','white'));
  for (const [w,h] of [[510,198],[360,160],[320,150]]) {
    const zoom=Math.max(w/1080,h/436);
    const pad=(w-1080*zoom)/2+box.left*zoom;
    if (pad<13 || box.right>595 || box.top<60 || box.bottom>326 || box.width<190)
      throw Error("Unsafe typography for "+title+" "+JSON.stringify(box));
  }
  const waves=Array.from({length:22},(_,i)=>
    '<path d="M-20 '+(385+3*i)+' Q260 '+(338+i*6)+' 560 '+(400-3*i)+' T1110 '+(288-i*6)+'"/>').join("");
  return svg(`<defs>
    <linearGradient id="base" x2="0.92" y2="0.35"><stop stop-color="#202126"/><stop offset=".56" stop-color="#101013"/><stop offset="1" stop-color="#060608"/></linearGradient>
    <linearGradient id="gold"><stop stop-color="#b47930"/><stop offset=".45" stop-color="#ffedb2"/><stop offset="1" stop-color="#af7a38"/></linearGradient>
    <linearGradient id="ivory" x2="0.1" y2="1"><stop stop-color="#fffefa"/><stop offset=".63" stop-color="#fff4da"/><stop offset="1" stop-color="#e6c68e"/></linearGradient>
    <radialGradient id="feather"><stop offset=".88" stop-color="white"/><stop offset="1" stop-color="black"/></radialGradient>
    <mask id="stage"><circle cx="787" cy="218" r="214" fill="url(#feather)"/></mask>
  </defs>
  <rect width="1080" height="436" fill="url(#base)"/>
  <g stroke="#cea355" stroke-width="1" opacity=".13" fill="none">${waves}</g>
  <g fill="none" stroke="url(#gold)" opacity=".4">
    <circle cx="787" cy="218" r="218"/><circle cx="787" cy="218" r="224"/>
  </g>
  <image x="573" y="4" width="428" height="428" mask="url(#stage)" xlink:href="data:image/png;base64,${illustration(index)}"/>
  ${typography}
  <path d="M130 346H292M326 346H488" fill="none" stroke="url(#gold)" stroke-width="2"/>
  <path d="M309 335L319 346 309 357 299 346Z" fill="url(#gold)"/>`);
}
mkdirSync("public/cards",{recursive:true});
for (const [key,[title,index]] of Object.entries(sections)) {
  const image=raster(card(title,index));
  if (image.length>1500000 || image.length<20000) throw Error("Invalid photo "+key);
  writeFileSync("public/cards/"+key+".png",image);
}
