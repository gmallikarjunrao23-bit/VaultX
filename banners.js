// Build-time SVG artwork. No network requests or per-user rendering.
import { mkdirSync, writeFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";

import { join } from "node:path";
import { tmpdir } from "node:os";

// The title and symbol carry the section. No marketing copy below the title.
const collection = {
  home: ["VaultX", 185, "#54ffde", "#006f99", "vault"],
  market: ["Buy files", 158, "#8cdcff", "#2850de", "folder"],
  library: ["My files", 164, "#73ffda", "#127a8a", "folder"],
  movies: ["Movies", 178, "#ff99d6", "#7621ae", "play"],
  myMovies: ["My movies", 124, "#d4bbff", "#5030d0", "play"],
  wallet: ["Credits", 174, "#ffdb84", "#a74618", "coin"],
  stars: ["Buy credits", 122, "#ffe197", "#b05312", "star"],
  sell: ["Sell a file", 148, "#7affbd", "#0e7851", "upload"],
  seller: ["My sales", 149, "#74ecff", "#0067a7", "chart"],
  daily: ["Daily bonus", 114, "#ffb880", "#c6265e", "gift"],
  refer: ["Invites", 176, "#cbbdff", "#5131c9", "people"],
  support: ["Help", 190, "#97e5ff", "#3754c3", "help"],
  admin: ["Admin", 168, "#ffe8ae", "#7148b7", "shield"],
  queue: ["Reviews", 154, "#83fce7", "#29439b", "shield"],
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

// Orthographic 3D: local XY profiles are stacked along a rotated Z axis.
// Faces, bezels and shadows move at different depths. Time wraps at 2π.
const {sin, cos, PI} = Math;
const tau = PI * 2;
const series = (n, fn) => Array.from({length:n}, (_,i)=>fn(i)).join("");
const f = n => +n.toFixed(3);
const group = (transform, artwork) => '<g transform="'+transform+'">'+artwork+'</g>';
const move = (x,y,g) => group("translate("+f(x)+" "+f(y)+")",g);
const rotate = (degrees,g) => group("rotate("+f(degrees)+")",g);
const circle = (r,fill,stroke="none",w=1) =>
  '<circle r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const path = (d,fill,stroke="none",w=1) =>
  '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round"/>';
const rect = (x,y,w,h,r,fill,stroke="none",sw=1) =>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const alloy="url(#metal)", crystal="url(#ice)", glass="url(#glass)", dark="#090f22";
function model(icon,t,a,b) {
  const yaw = .32*sin(t)-.27;
  const pitch = .28+.13*cos(t);
  const roll = -9+4*sin(t);
  // R_x(pitch) R_y(yaw), followed by screen-space roll.
  const plane=(z,shape)=>group("matrix("+[
    cos(yaw),sin(yaw)*sin(pitch),0,cos(pitch),z*sin(yaw),-z*sin(pitch)*cos(yaw)
  ].map(f).join(" ")+")",shape);
  function solid(z,thickness,profile,front=glass,side=alloy) {
    const steps=Math.ceil(thickness/1.8);
    return series(steps,i=>plane(z-thickness+i*thickness/steps,
      profile(i===0?dark:side)))+plane(z,profile(front));
  }
  const glyph=(key,k=1)=>group("scale("+k+")",
    '<g fill="none" stroke="url(#ice)" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">'+glyphs[key]+'</g>');
  const teeth=(radius,n,height,phase)=>rotate(phase,series(n,i=>
    rotate(i*360/n,rect(-1.8,-radius,3.6,i%3?height*.6:height,1,i%3?a:"#fff"))));
  const rim=(r)=>circle(r,"none",crystal,2)+circle(r-6,"none",dark,2);
  const disk=(z,r,thickness)=>solid(z,thickness,c=>circle(r,c),alloy)+plane(z,rim(r));
  const shield="M0-148L126-102V-4Q126 95 0 162Q-126 95-126-4V-102Z";
  const star="M0-155L47-50 156-43 73 32 98 143 0 86-98 143-73 32-156-43-47-50Z";
  const sparkle=(x,y,k)=>move(x,y,group("scale("+f(k)+")",'<use xlink:href="#flare"/>'));
  const etched=path("M-94 0H94 M0-94V94","none",b,1);
  let g="";
  switch(icon) {
    case "vault":
      g=disk(-6,156,44)+plane(-5,circle(146,dark)+teeth(141,72,18,25*sin(t)))
        +disk(11,117,14)+plane(12,circle(107,dark)+circle(102,glass)+etched)
        +plane(14,rotate(-25*sin(t),series(6,i=>rotate(60*i,move(0,-91,circle(6,alloy)+circle(2,dark))))))
        +disk(29,84,16)+plane(30,circle(77,dark)+circle(71,"#121d38"))
        +plane(41,glyph("vault",.68));
      break;
    case "coin":
      g=move(-73,-27,rotate(-18,disk(-42,105,21)+plane(-41,circle(95,b)+teeth(89,42,8,t*180/PI))))
        +move(51,21,rotate(15,disk(-16,112,19)+plane(-15,circle(106,b)+teeth(102,52,9,0))))
        +disk(14,138,30)+plane(15,circle(129,"url(#gold)")+teeth(122,60,11,12*sin(t))+circle(102,"none","#75420f",4))
        +plane(23,group("scale(.82)",path("M-86-52H-42L0 33 42-52H86L14 79H-14Z","#7b400f")))
        +plane(30,group("scale(.82)",path("M-86-52H-42L0 33 42-52H86L14 79H-14Z",crystal)));
      break;
    case "play": {
      const stripes=series(5,i=>move(-134+i*56,0,path("M0 0H26L51 35H25Z",crystal)));
      const open=22*Math.pow((1-cos(t))/2,2);
      const lid=rect(-150,-55,300,39,7,dark,alloy,3)+move(-7,-53,stripes);
      g=move(0,36,solid(0,29,c=>rect(-150,-53,300,166,19,c))+
        plane(1,rect(-150,-53,300,166,19,"none",crystal,3)+rect(-140,-41,280,143,12,dark)+
          rect(-150,-59,300,39,6,dark,alloy,2)+move(-7,-57,stripes))+
        plane(10,move(0,41,glyph("play",.64+.04*sin(t))))+
        plane(15,group("translate(-138 -63) rotate("+f(-open)+") translate(138 23)",lid))+
        plane(21,move(-132,-56,circle(14,alloy)+circle(5,dark))));
      break;
    }
    case "folder":
    case "upload": {
      const tab="M-150 93V-100Q-150-116-132-116H-37L-9-84H134Q150-84 150-68V93Z";
      const page=rect(-105,-104,210,161,10,crystal)+series(3,i=>rect(-75,-78+18*i,140-i*22,6,3,b));
      g=solid(-25,17,c=>path(tab,c))+plane(-24,path(tab,"none",a,3))+
        plane(-10,rotate(-10-5*cos(t),page))+plane(5,move(12,-16+14*cos(t),rotate(6,page)))+
        solid(31,15,c=>rect(-151,-28,302,173,21,c))+
        plane(32,rect(-151,-28,302,173,21,"none",crystal,3)+rect(-139,-16,278,149,15,dark))+
        plane(44,move(0,icon==="upload"?58+12*sin(t):58,glyph(icon==="upload"?"upload":"vault",.61)));
      break;
    }
    case "shield":
      g=solid(9,44,c=>path(shield,c),alloy)+plane(10,path(shield,"none",crystal,3)+group("scale(.91)",path(shield,dark)))+
        plane(17,group("scale(.8)",path(shield,glass,crystal,3)+path("M0-148V162Q-126 95-126-4V-102Z","#11182e")))+
        plane(31,path("M-56 2L-14 45 62-40","none",crystal,22));
      break;
    case "star":
      g=solid(10,35,c=>path(star,c),"url(#gold)")+
        plane(11,path(star,"none",crystal,4)+series(5,i=>rotate(72*i,path("M0 0V-152L46-50Z",i%2?"#ffe49b":"#fff6c4"))))+
        plane(28,sparkle(0,0,1.3+.35*sin(t)));
      break;
    case "gift": {
      const rise=24*(1-cos(t));
      g=solid(0,33,c=>rect(-121,-14,242,152,10,c))+plane(1,rect(-121,-14,242,152,10,"none",a,3)+rect(-21,-14,42,152,1,alloy))+
        series(5,i=>plane(8, sparkle((i-2)*41,-17-rise*(.18+.1*i),rise/110)))+
        move(0,-rise,rotate(6*sin(t),solid(15,21,c=>rect(-140,-61,280,56,9,c),alloy)+
          plane(16,rect(-23,-61,46,56,1,a)+path("M0-60C-164-66-44-166 0-60C44-166 164-66 0-60","none",crystal,14))));
      break;
    }
    default: {
      const tile=c=>rect(-126,-126,252,252,57,c);
      g=solid(5,32,tile)+plane(6,rect(-126,-126,252,252,57,"none",crystal,3)+rect(-116,-116,232,232,49,dark));
      if(icon==="chart")g+=plane(12,series(4,i=>{
        const h=51+i*31+14*sin(t-i*.7);
        return rect(-87+i*46,85-h,32,h,6,i===3?crystal:glass);
      }));
      else g+=plane(18,glyph(icon,1.04));
      if(icon==="help")g+=plane(22,series(5,i=>{
        const h=20+26*(1+sin(t*2+i));
        return rect(i*13-30,-h/2,7,h,3,a);
      }));
      if(icon==="people")g+=plane(19,sparkle(73,-74,1+.4*sin(t)));
    }
  }
  return move(0,8*sin(t),rotate(roll,g));
}
// Six-sided crystals on inclined orbital paths. Project each face separately
// and paint far-to-near so the highlights move with the rotating edges.
function jewels(t,a,b,front){
  return series(7,i=>{
    const angle=t+tau*i/7, z=sin(angle), tilt=.41*cos(angle);
    if ((z>=0)!==front) return "";
    const ring=Array.from({length:6},(_,k)=>{
      const u=angle*3+k*tau/6;
      return [11*cos(u),11*sin(u)*sin(tilt),11*sin(u)*cos(tilt)];
    });
    const faces=ring.flatMap((p,j)=>[-1,1].map(side=>{
      const q=ring[(j+1)%6], h=side*17;
      const d="M"+f(p[0])+" "+f(p[1])+"L"+f(q[0])+" "+f(q[1])+"L0 "+f(h*cos(tilt))+"Z";
      return {depth:p[2]+q[2]-h*sin(tilt),
        face:path(d,side===1?(j%2?b:glass):(j%3?a:crystal),a,.45)};
    })).sort((l,r)=>l.depth-r.depth);
    return move(234*cos(angle),157*z-74*cos(angle),
      group("rotate("+f(42*sin(angle*2))+") scale("+f(.83+.33*z)+")",
        faces.map(x=>x.face).join("")));
  });
}

function render([title,size,accent,violet,icon],t,texture){
  const shine=f(.36+.19*cos(t));
  const halo=series(7,i=>{
    const d=i*1.8+4*sin(t+i*.14);
    return path("M0 "+f(346+d)+"C410 432 640 "+f(315-d*2)+" 765 "+f(181+d)+"S1070 -6 1200 "+f(39+d),"none",accent,1);
  });
  const glints=series(12,i=>{
    const angle=i*2.4+t*(i%2?1:-1);
    const r=187+8*(i%11), x=cos(angle)*r, y=sin(angle)*r*.74;
    return move(x,y,circle(f(1.4+1.1*cos(angle*2)),i%2?accent:"white"));
  });
  const band=series(1,i=>rotate(-19+i*41,
    '<ellipse rx="315" ry="94" opacity=".4" fill="none" stroke="url(#metal)" stroke-width="1.4"/>'+
    move(315*cos(t+i*PI),94*sin(t+i*PI),circle(6,crystal)+circle(13,"none",accent))));
  
  const brand = icon === "vault";
  const logo = group("translate(98 92) scale(.34)",glyphs.vault);
  const sweep=f(.5+.48*sin(t));
  const letters = '<text x="58" y="276" font-family="Outfit" font-weight="800" letter-spacing="-4" font-size="'+size+'">'+title+'</text>';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="400" viewBox="0 0 1200 400">
  <defs>
    <linearGradient id="type" x1="0" y1=".1" x2="1" y2=".38">
      <stop stop-color="#f7fbff"/><stop offset="${sweep}" stop-color="#ffffff"/>
      <stop offset="1" stop-color="${accent}"/>
    </linearGradient>
    <pattern id="grain" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1.3" fill="${accent}"/>
    </pattern>
    <linearGradient id="night" x2="1" y2=".7"><stop stop-color="#090d18"/><stop offset=".61" stop-color="#030611"/><stop offset="1" stop-color="#17142e"/></linearGradient>
    <radialGradient id="bloom"><stop stop-color="${accent}" stop-opacity=".98"/><stop offset=".47" stop-color="${violet}" stop-opacity=".54"/><stop offset="1" stop-color="${violet}" stop-opacity="0"/></radialGradient>
    <linearGradient id="metal" x2=".94" y2=".24" gradientTransform="rotate(${f(24*sin(t))} .5 .5)">
      <stop stop-color="#151629"/><stop offset=".06" stop-color="${accent}"/><stop offset=".14" stop-color="#fff"/>
      <stop offset=".24" stop-color="#2e3554"/><stop offset=".44" stop-color="${violet}"/><stop offset=".61" stop-color="#10152b"/>
      <stop offset=".76" stop-color="${accent}"/><stop offset=".83" stop-color="#fff"/><stop offset=".96" stop-color="#38345c"/><stop offset="1" stop-color="${accent}"/>
    </linearGradient>
    <linearGradient id="glass" x2=".74" y2=".96"><stop stop-color="${accent}"/><stop offset="${shine}" stop-color="${violet}"/><stop offset=".72" stop-color="#121b31"/><stop offset="1" stop-color="${violet}"/></linearGradient>
    <linearGradient id="gold" x2=".6" y2="1"><stop stop-color="#ffed94"/><stop offset="${shine}" stop-color="#ffab2c"/><stop offset=".68" stop-color="#ac4b08"/><stop offset="1" stop-color="#ffcf6e"/></linearGradient>
    <linearGradient id="ice" x2=".12" y2="1"><stop stop-color="white"/><stop offset=".53" stop-color="#f6ffff"/><stop offset="1" stop-color="${accent}"/></linearGradient>
    <radialGradient id="fade"><stop offset=".75" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
    <mask id="soft"><circle r="220" fill="url(#fade)"/></mask>
    <path id="flare" d="M0-23Q2-2 23 0Q2 2 0 23Q-2 2-23 0Q-2-2 0-23" fill="#fff"/>
  </defs>
  <rect width="1200" height="400" fill="url(#night)"/>
  <ellipse cx="941" cy="200" rx="488" ry="374" fill="url(#bloom)"/>
  <path d="M520 0H1200V400H380Z" fill="url(#grain)" opacity=".14"/>
  <g opacity=".085">${halo}</g>
  <g transform="translate(946 197)">
    <g opacity=".23">${circle(206,"none",accent)}${circle(215,"none",accent)}</g>
    ${band}${jewels(t,accent,violet,false)}
    ${texture ? '<image x="-220" y="-220" width="440" height="440" mask="url(#soft)" xlink:href="data:image/png;base64,'+texture+'"/>' : model(icon,t,accent,violet)}
    ${glints}${jewels(t,accent,violet,true)}
    ${move(-174,-110,group("scale("+f(.67+.29*sin(t))+")",'<use xlink:href="#flare"/>'))}
    ${move(170,113,group("scale("+f(.59+.31*cos(t))+")",'<use xlink:href="#flare"/>'))}
  </g>
  <g>
    ${logo}
    ${brand ? '<path d="M155 93H577" stroke="'+accent+'" opacity=".32" stroke-width="2"/>' :
      '<text x="150" y="108" font-size="45" letter-spacing="4" font-weight="700" font-family="Space Grotesk" fill="'+accent+'">VAULTX</text>'}
    <g transform="translate(0 5)" opacity=".26" fill="${violet}">${letters}</g>
    <g fill="url(#type)">${letters}</g>
    ${brand ? '<text x="65" y="348" font-family="Space Grotesk" font-size="36" font-weight="600" fill="'+accent+'">Discover • Earn • Grow • Trade</text>' : ''}
  </g>
  </svg>`;
}

// Render once during the image build. Only the encoded assets ship to Railway.
const tiles = {home:[0,0], movies:[1,0], wallet:[0,1], market:[1,1]};
function textureFor(name) {
  if (!tiles[name]) return;
  const [x,y]=tiles[name];
  return execFileSync("ffmpeg",["-v","error","-i","artwork.png",
    "-vf","crop=iw/2:ih/2:iw*"+x+"/2:ih*"+y+"/2,scale=480:480",
    "-frames:v","1","-threads","1","-f","image2pipe","-vcodec","png","pipe:1"],
    {maxBuffer:4*1024*1024}).toString("base64");
}
const output="public/cards";
mkdirSync(output,{recursive:true});
const fps=20, frames=fps*4;
const frameDir=mkdtempSync(join(tmpdir(),"vx-art-"));
try {
  for (const [name,spec] of Object.entries(collection)){
    const texture=textureFor(name);
    const dest=output+"/"+name;
    for(let frame=0;frame<frames;frame++){
      const svg=render(spec,tau*frame/frames,texture);
      if (/NaN|undefined|Infinity/.test(svg.replace(texture || "",""))) throw Error("Invalid frame "+name);
      const png=execFileSync("rsvg-convert",["-w","1080","-h","360"],{input:svg,maxBuffer:4*1024*1024});
      if(png.readUInt32BE(16)!==1080||png.readUInt32BE(20)!==360) throw Error("Invalid banner "+name);
      if(!frame) writeFileSync(dest+".png",png);
      writeFileSync(join(frameDir,frame+".png"),png);
    }
    execFileSync("ffmpeg",["-nostdin","-v","error","-y","-framerate",String(fps),"-i",join(frameDir,"%d.png"),
      "-an","-c:v","libx264","-threads","2","-preset","veryfast","-crf","19","-pix_fmt","yuv420p",
      "-movflags","+faststart",dest+".mp4"]);
    const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",dest+".mp4"],{encoding:"utf8"}));
    const [v]=probe.streams;
    if(probe.streams.length!==1||v.codec_name!=="h264"||v.pix_fmt!=="yuv420p"||+v.nb_frames!==frames||
       v.width!==1080||v.height!==360||statSync(dest+".mp4").size>1500000) throw Error("Invalid video "+name);
    console.log(name,"·",frames,"frames ·",statSync(dest+".mp4").size,"bytes");
  }
} finally {
  rmSync(frameDir,{recursive:true,force:true});
}
