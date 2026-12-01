/* Optional acquisition advisory; manually selected source rectangle, never geometry or defect authority. */
'use strict';
(function(g){
const format='pokegrading.capture-region-advisory.research.v1';
const roleSet=['front-still','back-still','front-condition','back-condition','mixed-condition','perimeter','structural','macro'];
const validRect=r=>Array.isArray(r)&&r.length===4&&r.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&r[2]-r[0]>=.02&&r[3]-r[1]>=.02;
function assess(data,w,h,rect,meta){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||data.length!==w*h*4||!validRect(rect)||!roleSet.includes(meta.role)||!['image','video'].includes(meta.kind)||!Number.isInteger(meta.width)||!Number.isInteger(meta.height)||meta.width<2||meta.height<2|| (meta.kind==='video'&&(!Number.isFinite(meta.time)||meta.time<0)))throw Error('Invalid region or source metadata');
 const [l,t,r,b]=rect,x0=Math.floor(l*w),y0=Math.floor(t*h),x1=Math.min(w,Math.ceil(r*w)),y1=Math.min(h,Math.ceil(b*h));const rw=x1-x0,rh=y1-y0;if(rw<2||rh<2)throw Error('Region too small for this sample');
 const crop=new Uint8ClampedArray(rw*rh*4);for(let y=0;y<rh;y++)crop.set(data.subarray(((y+y0)*w+x0)*4,((y+y0)*w+x1)*4),y*rw*4);
 const metrics=PGQuality.measure(crop,rw,rh),reference=meta.role.endsWith('still'), flags=[];
 if(reference&&Math.min(l,t,1-r,1-b)<.03)flags.push('frame-margin');
 if(reference&&((r-l)<.3||(b-t)<.3))flags.push('small-selection');
 if(metrics.brightFraction>=.12)flags.push('bright-area');if(metrics.darkFraction>=.12)flags.push('dark-area');
 return {format,role:meta.role,kind:meta.kind,width:meta.width,height:meta.height,time:meta.kind==='video'?meta.time:null,rect:[...rect],sampleWidth:w,sampleHeight:h,metrics,flags,scope:'manual rectangular selection; one decoded sample; advisory only; optical adequacy unknown'};
}
const advice={'frame-margin':'If this is the entire card, leave more space around every edge and retake the straight-on reference.','small-selection':'If this is the entire card, move closer while keeping every edge visible.','bright-area':'Inspect bright areas for obscuring reflections; if needed change light direction and repeat the view. Bright artwork may be normal.','dark-area':'Inspect dark areas for lost detail; if needed add diffuse light or change its direction. Dark artwork may be normal.'};
function messages(q){return [...q.flags.map(x=>advice[x]),'Check sharpness at full size and any obstruction manually. No automatic focus, defect or coverage decision.',...(q.kind==='video'?['Only the sampled frame is described. If a region is obscured, use a slow reflection sweep from another direction.']:[])];}
function validate(q,role,kind){if(!q||q.format!==format||q.role!==role||q.kind!==kind||!validRect(q.rect)||!Number.isInteger(q.width)||q.width<2||!Number.isInteger(q.height)||q.height<2||!Number.isInteger(q.sampleWidth)||q.sampleWidth<2||q.sampleWidth>640||!Number.isInteger(q.sampleHeight)||q.sampleHeight<2||q.sampleHeight>640||!(kind==='image'?q.time===null:Number.isFinite(q.time)&&q.time>=0)||q.scope!=='manual rectangular selection; one decoded sample; advisory only; optical adequacy unknown'||!q.metrics||!['meanLuma','meanGradient'].every(k=>Number.isFinite(q.metrics[k])&&q.metrics[k]>=0&&q.metrics[k]<=255)||!['darkFraction','brightFraction'].every(k=>Number.isFinite(q.metrics[k])&&q.metrics[k]>=0&&q.metrics[k]<=1)||!Array.isArray(q.flags)||q.flags.some(x=>!Object.hasOwn(advice,x)))throw Error('Invalid acquisition advisory');return structuredClone(q);}
g.PGRegionQuality={assess,messages,validate,validRect};})(globalThis);
