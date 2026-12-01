/* Acquisition-only suggestions. No physical registration, scoring or calibrated confidence. */
'use strict';
(function(g){
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)]};
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function propose(data,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w>640||h>640||data.length!==4*w*h)throw Error('Invalid decoded sample');
 const unknown=reason=>({status:'unknown',reason,rect:null});
 const scale=Math.min(1,160/Math.max(w,h)),W=Math.round(w*scale),H=Math.round(h*scale);if(Math.min(W,H)<24)return unknown('narrow sample');
 const rgb=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){let sum=[0,0,0],n=0;for(let j=Math.floor(y*h/H);j<Math.floor((y+1)*h/H);j++)for(let i=Math.floor(x*w/W);i<Math.floor((x+1)*w/W);i++){const k=4*(j*w+i);for(let c=0;c<3;c++)sum[c]+=data[k+c];n++;}rgb.push(sum.map(v=>v/n));}
 const mask=new Uint8Array(W*H),border=[];
 for(let y=0;y<H;y++){const edge=Math.max(2,Math.floor(W*.07)),left=[],right=[];for(let x=0;x<edge;x++){left.push(rgb[y*W+x]);right.push(rgb[y*W+W-1-x]);}const l=[0,1,2].map(c=>median(left.map(a=>a[c]))),r=[0,1,2].map(c=>median(right.map(a=>a[c])));border.push(dist(l,r));for(let x=0;x<W;x++){const bg=l.map((v,c)=>v+(r[c]-v)*x/(W-1));mask[y*W+x]=dist(rgb[y*W+x],bg)>36?1:0;}}
 if(median(border)>55)return unknown('opposite background strips differ');
 // One-pixel closing bridges small gaps in the contrasted silhouette.
 const dil=new Uint8Array(W*H),cl=new Uint8Array(W*H);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){let v=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)v|=mask[(y+dy)*W+x+dx];dil[y*W+x]=v;}
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){let v=1;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)v&=dil[(y+dy)*W+x+dx];cl[y*W+x]=v;}
 const comps=[];for(let k=0;k<cl.length;k++){if(!cl[k])continue;let stack=[k],count=0,l=W,t=H,r=0,b=0;cl[k]=0;while(stack.length){const a=stack.pop(),x=a%W,y=Math.floor(a/W);count++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);for(const q of [a-1,a+1,a-W,a+W])if(q>=0&&q<cl.length&&cl[q]){cl[q]=0;stack.push(q);}}comps.push({count,l,t,r:r+1,b:b+1});}
 comps.sort((a,b)=>b.count-a.count);const c=comps[0];if(!c)return unknown('no contrasted component');const cw=c.r-c.l,ch=c.b-c.t,area=cw*ch,frac=area/(W*H),ratio=Math.min(cw,ch)/Math.max(cw,ch);
 if(frac<.07||frac>.78||ratio<.60||ratio>.83||c.count/area<.48||Math.min(c.l,c.t,W-c.r,H-c.b)<3)return unknown('component not sufficiently card-like or inset');
 if(comps[1]?.count>c.count*.45)return unknown('multiple competing regions');
 return {status:'suggested',reason:'contrasted rectangular component; check manually',rect:[c.l/W,c.t/H,c.r/W,c.b/H]};
}
function schedule(duration){if(!Number.isFinite(duration)||duration<=0)throw Error('Finite positive duration required');return [.1,.3,.5,.7,.9].map(x=>duration*x);}
function observe(pixels,w,h,meta){const p=propose(pixels,w,h);return {...p,time:meta.time,metrics:p.rect?PGRegionQuality.assess(pixels,w,h,p.rect,meta).metrics:null};}
function summarize(samples){if(!Array.isArray(samples)||samples.length>5)throw Error('At most five sample attempts');return {attempted:samples.length,proposed:samples.filter(s=>s.status==='suggested').length,unknown:samples.filter(s=>s.status!=='suggested').length,scope:'independent display-frame suggestions; no face or region correspondence, optical adequacy unknown'};}
g.PGAutoQuality={propose,schedule,observe,summarize};})(globalThis);
