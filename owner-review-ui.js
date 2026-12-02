/* M1.5j.2: private R4 review form; explicit local JSON export, never owner adjudication. */
'use strict';
(function(g){
 function mount(root,view,run,message){
  const project=view.project();if(project.exchange?.ownerReport?.revision!==4)return ()=>{};
  const add=(parent,tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;parent.append(e);return e;};
  const button=(parent,text,fn)=>{const b=add(parent,'button',text);b.type='button';b.onclick=fn;return b;};
  const field=(parent,name,tag)=>add(add(parent,'label',name),tag);
  const select=(parent,name,options)=>{const s=field(parent,name,'select');for(const [value,label] of options){const o=add(s,'option',label);o.value=value;}return s;};
  const check=(parent,name)=>{const l=add(parent,'label');l.className='checkline';const c=add(l,'input');c.type='checkbox';l.append(document.createTextNode(name));return c;};
  let session=null,dead=false,serial=0,release=()=>{};
  function clear(){serial++;release();release=()=>{};session?.close();session=null;form.replaceChildren();}
  add(root,'h3','Interactive R4 collector review');add(root,'p','Review an active observation from this isolated R4 report. Your decision is a private proposal, not a confirmed defect, owner report or grade. Nothing is uploaded. Export and verify the JSON before leaving.');
  const choices=select(root,'Choose R4 observation', [['','Select an observation'],...project.exchange.findings.map(f=>[f.id,`${f.id} · ${f.face} · ${f.region}`])]);
  const form=add(root,'div');form.className='reviewDraft';
  button(root,'Open R4 review',()=>run(async()=>{clear();if(dead||!choices.value)throw Error('Choose an active observation');const n=serial,s=await view.review(choices.value);if(dead||n!==serial){s.close();return;}session=s;render(s,project.exchange.findings.find(f=>f.id===choices.value),n);}));
  choices.onchange=clear;
  function render(s,f,n){
   const c=s.context(),alive=()=>!dead&&n===serial&&form.isConnected;
   const resources=new Set(),players=new Set();release=()=>{for(const el of players){el.pause();el.removeAttribute('src');el.load();}for(const u of resources)URL.revokeObjectURL(u);resources.clear();players.clear();};
   add(form,'h3',`Review ${c.observationId} · R${c.baseReportRevision}`);add(form,'p',`${f.reviewStatus} · ${f.description}`);add(form,'p',f.uncertainty);add(form,'p','Original sources cited by this observation only. A verified source is not automatically an inspected source.');
   const rows=[];let packet=null,preparedInput=null;const status=add(form,'p','No proposal prepared.');status.setAttribute('aria-live','polite');
   const invalidate=()=>{packet=null;preparedInput=null;status.textContent='No current proposal prepared. Prepare again after any change.';};
   for(const src of c.sources){
    const a=project.assets.find(x=>x.sha256===src.sha256),row=add(form,'article');add(row,'h3',src.filename);add(row,'p',src.time_start_s!=null?`Cited interval: ${src.time_start_s}–${src.time_end_s} seconds · ${src.location_precision}`:`Still image · location ${src.location_precision}`);if(src.normalized_bbox)add(row,'p','Owner cited normalized region: '+JSON.stringify(src.normalized_bbox));
    const info=add(row,'p','Not retrieved.'),media=add(row,'div'),inspected=check(row,'I inspected this cited original / interval');const entry={src,inspected,ready:false};rows.push(entry);inspected.onchange=()=>{if(!entry.ready){inspected.checked=false;info.textContent='Retrieve and render this original first.';}invalidate();};
    let objectUrl=null,player=null;
    button(row,'Retrieve cited '+src.filename,()=>run(async()=>{entry.ready=false;inspected.checked=false;invalidate();if(player){player.pause();player.removeAttribute('src');player.load();players.delete(player);player=null;}if(objectUrl){URL.revokeObjectURL(objectUrl);resources.delete(objectUrl);objectUrl=null;}media.replaceChildren();info.textContent='Retrieving and verifying exact bytes…';try{const item=await s.retrieve(src.sha256);if(!alive())return;const mime=item.asset.mime||a.mime;if(!mime?.startsWith('image/')&&!mime?.startsWith('video/'))throw Error('Unsupported cited media type');objectUrl=URL.createObjectURL(item.blob.slice(0,item.blob.size,mime));resources.add(objectUrl);const video=mime.startsWith('video/'),el=add(media,video?'video':'img');const ready=()=>{if(!alive()||!el.isConnected)return;entry.ready=true;info.textContent='Exact bytes verified; media rendered. Inspect before checking the box.';};el.onerror=()=>{if(!alive()||!el.isConnected)return;entry.ready=false;inspected.checked=false;invalidate();info.textContent='Exact bytes verified; media decoding failed. Cannot cite as inspected in this form.';};if(video){player=el;players.add(el);el.controls=true;el.playsInline=true;el.preload='metadata';el.onloadedmetadata=()=>{if(src.time_start_s!=null){if(!Number.isFinite(el.duration)||src.time_start_s<0||src.time_end_s>el.duration||src.time_end_s<=src.time_start_s){el.onerror();return;}el.currentTime=src.time_start_s;el.onseeked=()=>{if(Math.abs(el.currentTime-src.time_start_s)<0.3)ready();};}else ready();};el.ontimeupdate=()=>{if(src.time_end_s!=null&&!el.paused&&el.currentTime>=src.time_end_s)el.pause();};}else{el.alt=src.filename;el.onload=ready;}el.src=objectUrl;info.textContent='Exact bytes verified; waiting for media rendering.';}catch(e){info.textContent='Retrieval failed; this source cannot be cited.';throw e;}}));
   }
   const action=select(form,'Proposed decision',[['','Choose decision'],['confirm','Support observation'],['correct','Correct classification'],['dismiss','Dismiss proposed observation'],['unsure','Keep uncertain']]);
   const typeWrap=add(form,'div'),type=select(typeWrap,'Suggested classification',[['','Choose classification'],...PGPhoneReview.types.map(t=>[t,t.replaceAll('-',' ')])]);typeWrap.hidden=true;
   const basis=select(form,'Review basis',[['','Choose basis'],['media-only','Original media only'],['in-hand-unchanged','Physical card in hand']]);const sameWrap=add(form,'div'),same=check(sameWrap,'Same physical copy and unchanged condition');sameWrap.hidden=true;
   const notes=field(form,'Explain your observation (1–2000 characters)','textarea');notes.maxLength=2000;notes.rows=3;
   const attest=check(form,'I acknowledge this is a pending proposal, not a confirmed grading decision.');
   action.onchange=()=>{typeWrap.hidden=action.value!=='correct';type.value='';invalidate();};basis.onchange=()=>{sameWrap.hidden=basis.value!=='in-hand-unchanged';same.checked=false;invalidate();};for(const el of [type,same,attest])el.onchange=invalidate;notes.oninput=invalidate;
   const input=()=>({action:action.value,basis:basis.value,correctedType:action.value==='correct'?type.value:null,sameCopy:same.checked,notes:notes.value,attest:attest.checked,inspected:rows.filter(r=>r.ready&&r.inspected.checked).map(r=>r.src.sha256)});
   button(form,'Prepare private R4 proposal',()=>run(async()=>{invalidate();try{const data=input(),q=await s.propose(data);if(!alive())return;packet=q;preparedInput=data;status.textContent=`Prepared ${q.proposal.observationId} · R${q.proposal.baseReportRevision} · ${q.proposal.action} · pending owner adjudication. No grade effect.`;}catch(e){status.textContent='Proposal not prepared: '+e.message;throw e;}}));
   async function fresh(){if(!packet||!preparedInput)throw Error('Prepare a current proposal first');const prior=packet,q=prior.proposal;const rebuilt=await s.propose(preparedInput,{eventId:q.eventId,timestamp:q.timestamp});if(!alive()||packet!==prior||PG.canonical(rebuilt)!==PG.canonical(prior))throw Error('Proposal changed; prepare again');return prior;}
   button(form,'Export private proposal JSON',()=>run(async()=>{try{const q=await fresh();const b=new Blob([JSON.stringify(q,null,2)],{type:'application/json'}),u=URL.createObjectURL(b);resources.add(u);const a=add(form,'a');a.href=u;a.download=`R4-${c.observationId}-review-${q.proposal.eventId}.json`;a.click();a.remove();setTimeout(()=>{URL.revokeObjectURL(u);resources.delete(u);},30000);status.textContent='Export requested. Select the saved JSON below to verify exact readback.';}catch(e){status.textContent='Export blocked: '+e.message;throw e;}}));
   const file=field(form,'Verify saved proposal JSON','input');file.type='file';file.accept='.json,application/json';file.onchange=()=>{const f=file.files[0];file.value='';if(!f)return;run(async()=>{try{const q=await fresh();if(f.size>65536)throw Error('Draft JSON exceeds 64 KiB');const parsed=await PGReviewDraft.parse(project,c.observationId,await f.text());if(!alive()||packet!==q||PG.canonical(parsed)!==PG.canonical(q))throw Error('Saved file differs from this prepared proposal');status.textContent='Private proposal readback verified · exact event and R4 association · pending owner adjudication.';}catch(e){status.textContent='Readback rejected: '+e.message;throw e;}});};
  }
  return ()=>{dead=true;clear();};
 }
 g.PGOwnerReviewUI={mount};
})(globalThis);
