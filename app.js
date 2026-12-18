'use strict';
{
const CFG=window.FB_CONFIG||{};
const CW=190,CH=88,PW=150,PH=48,HG=22,VG=72,RH=CH+VG;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S={people:new Map(),members:new Map(),meM:null,family:null,loaded:false,focus:null,focusAuto:true,sel:null,me:null,view:'tree',up:3,down:2,tx:0,ty:0,k:1,ww:0,wh:0,fc:{x:0,y:0},needFit:true,anim:false,selMoved:false,noClick:false,whoX:false,online:true};
const SC={V:'var(--v)',M:'var(--m)',own:'var(--own)',P:'var(--par)','':'var(--none)'};
const SN={V:'Vaterseite',M:'Mutterseite',own:'Eigene Familie',P:'Familie der Partner','':'Noch nicht verbunden'};
const PHL={father:'+ Vater',mother:'+ Mutter',partner:'+ Partner/in',child:'+ Kind'};
let TOKEN=null,since=null,syncing=false,resync=false,pollT=0,IX={kids:new Map(),partners:new Map()},RC=null,deferredInstall=null;
const PHC=new Map(),PHQ=new Set(),PHT=new Set();

/* ---------- helpers ---------- */
const lsGet=k=>{try{return localStorage.getItem(k)}catch{return null}};
const lsSet=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
const P=id=>S.people.get(id), ok=id=>typeof id==='string'&&S.people.has(id);
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const G=(p,m,w,n)=>p&&p.sex==='m'?m:p&&p.sex==='w'?w:n;
const str=v=>typeof v==='string'?v:v==null?'':String(v);
const yearOf=s=>(str(s).match(/\d{4}/)||[''])[0];
const nm=p=>p?([str(p.first),str(p.last)].filter(Boolean).join(' ').trim()||'Name unbekannt'):'Unbekannt';
const first=p=>p?(str(p.first)||str(p.last)||'Unbekannt'):'Unbekannt';
const ini=p=>((str(p.first).trim()[0]||'')+(str(p.last).trim()[0]||'')).toUpperCase()||'?';
const can=()=>!!TOKEN;
const newId=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10)).replace(/[^A-Za-z0-9_-]/g,'');
function yrs(p){const b=yearOf(p.born),d=yearOf(p.died),dead=!!str(p.died).trim();if(b&&d)return b+' – '+d;if(b)return dead?'* '+b+' · †':'* '+b;if(d)return '† '+d;return dead?'†':''}
const byBirth=(a,b)=>(yearOf(a.born)||'9999').localeCompare(yearOf(b.born)||'9999')||String(a.ca||'').localeCompare(String(b.ca||''));
const sorted=()=>[...S.people.values()].sort((a,b)=>nm(a).localeCompare(nm(b),'de'));
const optList=(ex,none)=>(none!=null?`<option value="">${esc(none)}</option>`:'')+sorted().filter(p=>!ex||!ex.has(p.id)).map(p=>`<option value="${esc(p.id)}">${esc(nm(p)+(yrs(p)?' ('+yrs(p)+')':''))}</option>`).join('');
const PF=['first','last','birth','sex','born','bplace','died','dplace','note','photo','fatherId','motherId','partners'];
function dataOf(p){const d={};for(const k of PF){const v=p&&p[k];if(k==='partners'){if(Array.isArray(v)&&v.length)d.partners=[...v]}else if(v!=null&&v!=='')d[k]=v}return d}
const clean=o=>{for(const k of Object.keys(o))if(o[k]===''||o[k]==null)delete o[k];return o};
const memberName=id=>{if(!id)return '';if(S.meM&&id===S.meM.id)return 'dir';const m=S.members.get(id);return m&&m.name?String(m.name):''};
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

/* ---------- server ---------- */
async function rpc(fn,args){
  if(!CFG.url||!CFG.key)throw{code:'config'};
  let r;
  try{r=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'apikey':CFG.key,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(args)})}
  catch(e){throw{code:'offline'}}
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}
  if(!r.ok)throw{code:(j&&j.message)||'http_'+r.status,status:r.status};
  return j;
}

/* ---------- photos ---------- */
const okData=s=>typeof s==='string'&&s.length<400000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
function photoSrc(p){
  const id=p&&typeof p.photo==='string'?p.photo:'';if(!id)return '';
  let d=PHC.get(id);if(d)return d;
  d=lsGet('fb-ph-'+id);if(d&&okData(d)){PHC.set(id,d);return d}
  if(!PHT.has(id)){PHQ.add(id);clearTimeout(photoSrc.t);photoSrc.t=setTimeout(loadPhotos,60)}
  return '';
}
async function loadPhotos(){
  const ids=[...PHQ].slice(0,60);ids.forEach(i=>{PHQ.delete(i);PHT.add(i)});if(!ids.length||!TOKEN)return;
  try{const r=await rpc('fb_photos',{p_token:TOKEN,p_ids:ids});let n=0;for(const [k,v] of Object.entries(r||{}))if(okData(v)){PHC.set(k,v);lsSet('fb-ph-'+k,v);n++}if(n)drawAll()}
  catch{ids.forEach(i=>PHT.delete(i))}
  if(PHQ.size)loadPhotos();
}
const avatar=p=>{const u=photoSrc(p);return `<span class="av">${u?`<img src="${esc(u)}" alt="">`:esc(ini(p))}</span>`};
async function uploadPhoto(file){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej({code:'unsupported_type',message:'Dieses Bild kann nicht gelesen werden. Bitte ein JPG- oder PNG-Foto wählen.'});i.src=url});
    const s=Math.min(1,400/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    const d=c.toDataURL('image/jpeg',.82);
    const id=await rpc('fb_photo_put',{p_token:TOKEN,p_data:d});
    if(typeof id!=='string')throw{code:'bad_photo'};
    PHC.set(id,d);lsSet('fb-ph-'+id,d);return id;
  }finally{URL.revokeObjectURL(url)}
}

/* ---------- graph ---------- */
function reindex(){
  const K=new Map(),PR=new Map(),add=(m,a,b)=>{if(!m.has(a))m.set(a,new Set());m.get(a).add(b)};
  for(const p of S.people.values()){
    for(const par of [p.fatherId,p.motherId])if(ok(par)&&par!==p.id)add(K,par,p.id);
    for(const q of (Array.isArray(p.partners)?p.partners:[]))if(ok(q)&&q!==p.id){add(PR,p.id,q);add(PR,q,p.id)}
    if(ok(p.fatherId)&&ok(p.motherId)&&p.fatherId!==p.motherId){add(PR,p.fatherId,p.motherId);add(PR,p.motherId,p.fatherId)}
  }
  IX={kids:K,partners:PR};
}
const kids=id=>[...(IX.kids.get(id)||[])].map(P).sort(byBirth);
const partnersOf=id=>[...(IX.partners.get(id)||[])].map(P);
const explicitPartners=id=>{const p=P(id),s=new Set((p&&Array.isArray(p.partners)?p.partners:[]).filter(ok));for(const q of S.people.values())if(Array.isArray(q.partners)&&q.partners.includes(id))s.add(q.id);s.delete(id);return [...s]};
function sibs(id){const p=P(id);if(!p)return[];const s=new Set();for(const par of [p.fatherId,p.motherId])if(ok(par))for(const c of IX.kids.get(par)||[])s.add(c);s.delete(id);return [...s].map(P).sort(byBirth)}
function anc(id){const m=new Map([[id,{d:0,via:''}]]),q=[id];while(q.length){const x=q.shift(),e=m.get(x),p=P(x);if(!p)continue;for(const [par,s] of [[p.fatherId,'V'],[p.motherId,'M']])if(ok(par)&&!m.has(par)){m.set(par,{d:e.d+1,via:e.d===0?s:e.via});q.push(par)}}return m}
function blood(meA,t){const tA=anc(t);let b=null;for(const [a,e] of tA){const m=meA.get(a);if(m){const sc=m.d+e.d;if(!b||sc<b.sc)b={sc,up:m.d,down:e.d,via:m.via}}}return b}
const sideOf=b=>b.up===0?'own':b.up===1?(b.down===0?b.via:'own'):b.via;
function bl(p,b,me){
  const {up,down}=b;
  if(!up&&!down)return 'Ich';
  if(!down)return up===1?G(p,'Vater','Mutter','Elternteil'):cap('ur'.repeat(up-2)+'groß'+G(p,'vater','mutter','elternteil'));
  if(!up)return down===1?G(p,'Sohn','Tochter','Kind'):cap('ur'.repeat(down-2)+G(p,'enkel','enkelin','enkelkind'));
  if(up===1&&down===1){const m=P(me),h=m&&((p.fatherId&&m.fatherId&&p.fatherId!==m.fatherId)||(p.motherId&&m.motherId&&p.motherId!==m.motherId));return h?'Halb'+G(p,'bruder','schwester','geschwister'):G(p,'Bruder','Schwester','Geschwister')}
  if(down===1)return up===2?G(p,'Onkel','Tante','Onkel/Tante'):cap('ur'.repeat(up-3)+'groß'+G(p,'onkel','tante','onkel/-tante'));
  if(up===1)return down===2?G(p,'Neffe','Nichte','Neffe/Nichte'):cap('ur'.repeat(down-3)+'groß'+G(p,'neffe','nichte','neffe/-nichte'));
  if(up===down)return G(p,'Cousin','Cousine','Cousin/e')+(up>2?' '+(up-1)+'. Grades':'');
  return G(p,'Verwandter','Verwandte','Verwandt');
}
function calcRel(t){
  const {me,meA}=RC,p=P(t);if(!me||!p)return{l:'',s:''};
  const b=blood(meA,t);if(b)return{l:bl(p,b,me),s:sideOf(b)};
  const PR=IX.partners;
  if(PR.get(me)?.has(t))return{l:G(p,'Partner','Partnerin','Partner/in'),s:'own'};
  for(const r of PR.get(t)||[]){const br=blood(meA,r);if(!br)continue;const s=sideOf(br);
    if(br.up===1&&br.down===0)return{l:G(p,'Stiefvater','Stiefmutter','Stiefelternteil'),s};
    if(br.up===1&&br.down===1)return{l:G(p,'Schwager','Schwägerin','Schwager/Schwägerin'),s:'own'};
    if(br.up===0&&br.down===1)return{l:G(p,'Schwiegersohn','Schwiegertochter','Schwiegerkind'),s:'own'};
    if(br.up===2&&br.down===1)return{l:G(p,'Onkel','Tante','Onkel/Tante'),s};
    return{l:G(p,'Partner','Partnerin','Partner/in')+' von '+first(P(r)),s}}
  for(const mp of PR.get(me)||[]){const bb=blood(anc(mp),t);if(!bb)continue;
    if(bb.up===1&&bb.down===0)return{l:G(p,'Schwiegervater','Schwiegermutter','Schwiegerelternteil'),s:'P'};
    if(bb.up===1&&bb.down===1)return{l:G(p,'Schwager','Schwägerin','Schwager/Schwägerin'),s:'P'};
    if(bb.up===0&&bb.down===1)return{l:G(p,'Stiefsohn','Stieftochter','Stiefkind'),s:'own'};
    return{l:bl(p,bb,mp)+' von '+first(P(mp)),s:'P'}}
  return{l:'',s:''};
}
function rel(id){if(!RC){const me=ok(S.me)?S.me:ok(S.focus)?S.focus:null;RC={me,meA:me?anc(me):new Map(),c:new Map()}}if(!RC.c.has(id)){let r=calcRel(id);if(r&&r.l==='Ich'&&id!==S.me)r={...r,l:''};RC.c.set(id,r)}return RC.c.get(id)}
const relFull=r=>r.l&&r.l!=='Ich'&&(r.s==='V'||r.s==='M')&&!/^(Vater|Mutter|Elternteil)$/.test(r.l)?r.l+' · '+SN[r.s]:r.l;

/* ---------- tree layout ---------- */
function layout(){
  const f=S.focus,W=can(),items=[],wires=[],sides=[],mA=new Map(),mD=new Map();
  const slotsA=(p,g)=>{const r=[];for(const k of ['father','mother']){const pid=p[k+'Id'];if(ok(pid)&&pid!==p.id)r.push({id:pid,k,w:measA(pid,g+1)});else if(W)r.push({ph:k,k,w:PW})}return r};
  function measA(id,g){const key=id+'|'+g;if(mA.has(key))return mA.get(key);const p=P(id);let w=CW;if(g<S.up&&p){const sl=slotsA(p,g);if(sl.length)w=Math.max(CW,sl.reduce((a,s)=>a+s.w,0)+HG*(sl.length-1))}mA.set(key,w);return w}
  function placeA(id,g,left,y,foc){
    const p=P(id),w=measA(id,g);let cx=left+w/2;
    if(g<S.up&&p){const sl=slotsA(p,g);if(sl.length){
      const span=sl.reduce((a,s)=>a+s.w,0)+HG*(sl.length-1),py=y-RH,my=py+CH/2,yb=foc?y-VG/2:y,pts=[];let x=left+(w-span)/2;
      for(const s of sl){
        if(s.id){const c=placeA(s.id,g+1,x,py,false);pts.push({cx:c,hw:CW/2,y1:py+CH,ph:0});if(foc)sides.push({id:s.id,k:s.k,x:c})}
        else{const c=x+s.w/2;items.push({t:'p',k:s.ph,for:id,x:c-PW/2,y:py+(CH-PH)/2});pts.push({cx:c,hw:PW/2,y1:py+(CH+PH)/2,ph:1})}
        x+=s.w+HG}
      if(pts.length===2){const [a,b]=pts;cx=(a.cx+b.cx)/2;wires.push({d:`M${a.cx+a.hw} ${my}H${b.cx-b.hw}`,dash:a.ph||b.ph});wires.push({d:`M${cx} ${my}V${yb}`,dash:a.ph&&b.ph})}
      else{const a=pts[0];cx=a.cx;wires.push({d:`M${cx} ${a.y1}V${yb}`,dash:a.ph})}
    }}
    if(!foc)items.push({t:'c',id,x:cx-CW/2,y});
    return cx;
  }
  function grpD(id){const ps=partnersOf(id),byP=new Map(ps.map(q=>[q.id,[]])),unk=[],groups=[];for(const c of kids(id)){const o=c.fatherId===id?c.motherId:c.fatherId;if(o&&byP.has(o))byP.get(o).push(c);else unk.push(c)}if(unk.length)groups.push({pi:0,ch:unk});ps.forEach((q,i)=>{const l=byP.get(q.id);if(l.length)groups.push({pi:i+1,ch:l})});return{ps,groups}}
  function measD(id,g,foc){const key=id+'|'+g;if(mD.has(key))return mD.get(key);const {ps,groups}=grpD(id);let bw=CW+ps.length*(CW+HG);if(foc&&W&&!ps.length)bw+=HG+PW;let cw=0,n=0;if(g<S.down){for(const gr of groups)for(const c of gr.ch){cw+=measD(c.id,g+1,false).w;n++}if(foc&&W){cw+=PW;n++}cw+=HG*Math.max(0,n-1)}const r={w:Math.max(bw,cw),bw,cw,ps,groups};mD.set(key,r);return r}
  function placeD(id,g,left,y,foc,blx){
    const m=measD(id,g,foc),bx=blx??left+(m.w-m.bw)/2,cy=y+CH/2;
    if(!foc)items.push({t:'c',id,x:bx,y});
    m.ps.forEach((q,i)=>{const x=bx+(i+1)*(CW+HG);items.push({t:'c',id:q.id,x,y});wires.push({d:`M${x-HG} ${cy}H${x}`})});
    if(foc&&W&&!m.ps.length){const x=bx+CW+HG;items.push({t:'p',k:'partner',for:id,x,y:y+(CH-PH)/2});wires.push({d:`M${x-HG} ${cy}H${x}`,dash:1})}
    if(g<S.down){
      let x=foc?bx+m.bw/2-m.cw/2:left+(m.w-m.cw)/2;const ny=y+RH,by=ny-VG/2;
      for(const gr of m.groups){
        const cxs=[];for(const c of gr.ch){cxs.push(placeD(c.id,g+1,x,ny,false));x+=measD(c.id,g+1,false).w+HG}
        const dx=gr.pi===0?bx+CW/2:bx+gr.pi*(CW+HG)-HG/2,sy=gr.pi===0?y+CH:cy;
        wires.push({d:`M${dx} ${sy}V${by}M${Math.min(dx,...cxs)} ${by}H${Math.max(dx,...cxs)}`+cxs.map(c=>`M${c} ${by}V${ny}`).join('')});
      }
      if(foc&&W){const pc=x+PW/2,dx=m.ps.length?bx+CW+HG/2:bx+CW/2,sy=m.ps.length?cy:y+CH;items.push({t:'p',k:'child',for:id,x,y:ny+(CH-PH)/2});wires.push({d:`M${dx} ${sy}V${by}H${pc}V${ny+(CH-PH)/2}`,dash:1})}
    }
    return bx+CW/2;
  }
  const fx=placeA(f,0,0,0,true),fl=fx-CW/2,fp=P(f),hasPar=S.up>0&&fp&&(ok(fp.fatherId)||ok(fp.motherId)||W);
  items.push({t:'c',id:f,x:fl,y:0});
  const sb=sibs(f),sc=[];let sx=fl;
  for(let i=sb.length-1;i>=0;i--){sx-=CW+HG;items.push({t:'c',id:sb[i].id,x:sx,y:0});sc.push(sx+CW/2)}
  const by=-VG/2;
  if(hasPar)wires.push({d:`M${fx} ${by}V0`,dash:!(ok(fp.fatherId)||ok(fp.motherId))});
  if(sc.length)wires.push({d:`M${Math.min(...sc)} ${by}H${fx}`+sc.map(c=>`M${c} ${by}V0`).join('')+(hasPar?'':`M${fx} ${by}V0`)});
  placeD(f,0,0,0,true,fl);
  return{items,wires,sides};
}

/* ---------- render tree ---------- */
function drawTree(){
  const world=$('world'),f=S.focus;
  if(!ok(f)){world.innerHTML='';return}
  const fid=document.activeElement?.closest?.('#world .card')?.dataset.id;
  const L=layout();let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const it of L.items){const w=it.t==='c'?CW:PW,h=it.t==='c'?CH:PH;x0=Math.min(x0,it.x);y0=Math.min(y0,it.y);x1=Math.max(x1,it.x+w);y1=Math.max(y1,it.y+h)}
  const sideY=y0-50;if(L.sides.length)y0=sideY;
  const pad=70,ox=pad-x0,oy=pad-y0;S.ww=x1-x0+pad*2;S.wh=y1-y0+pad*2;S.fc={x:fl(L)+ox+CW/2,y:oy+CH/2};
  function fl(L){const it=L.items.find(i=>i.t==='c'&&i.id===f);return it?it.x:0}
  const out=[`<svg class="wires" width="${S.ww}" height="${S.wh}" aria-hidden="true"><g transform="translate(${ox} ${oy})">${L.wires.map(w=>`<path${w.dash?' class="d"':''} d="${w.d}"/>`).join('')}</g></svg>`];
  const meRef=ok(S.me)?S.me:f;
  for(const s of L.sides){const r=rel(s.id);const lbl=(s.k==='father'?'Vaterseite':'Mutterseite')+(f===meRef?'':' von '+first(P(f)));out.push(`<div class="sidel" style="left:${s.x+ox}px;top:${sideY+oy}px;--c:${SC[r.s]||SC[s.k==='father'?'V':'M']}">${esc(lbl)}</div>`)}
  for(const it of L.items){
    if(it.t==='c'){const p=P(it.id),r=rel(it.id),y=yrs(p);
      out.push(`<button class="card${it.id===f?' focus':''}${it.id===S.sel?' sel':''}" data-id="${esc(it.id)}" style="left:${it.x+ox}px;top:${it.y+oy}px;--c:${SC[r.s]}" aria-label="${esc(nm(p)+(r.l?', '+relFull(r):''))}">${it.id===S.me?'<span class="me">Ich</span>':''}${avatar(p)}<span class="tx"><b>${esc(nm(p))}</b>${y?`<span class="yr">${esc(y)}</span>`:''}${r.l&&r.l!=='Ich'?`<span class="rl">${esc(r.l)}</span>`:''}</span></button>`)}
    else{const s=rel(it.for).s,c=(s==='V'||s==='M'||s==='P')&&it.k!=='child'&&it.k!=='partner'?SC[s]:it.k==='father'?SC.V:it.k==='mother'?SC.M:SC.own;
      out.push(`<button class="ph" data-ph="${it.k}" data-for="${esc(it.for)}" style="left:${it.x+ox}px;top:${it.y+oy}px;--c:${c}" aria-label="${esc(PHL[it.k].slice(2)+' von '+nm(P(it.for))+' hinzufügen')}">${PHL[it.k]}</button>`)}
  }
  world.style.width=S.ww+'px';world.style.height=S.wh+'px';world.innerHTML=out.join('');
  if(fid){const el=world.querySelector(`.card[data-id="${CSS.escape(fid)}"]`);el&&el.focus({preventScroll:true})}
  if(S.needFit){S.needFit=false;fit(false,S.anim);S.anim=false}
  else if(S.selMoved){S.selMoved=false;requestAnimationFrame(()=>ensureVisible())}
}
function setT(tx,ty,k,anim){
  const w=$('world');S.tx=tx;S.ty=ty;S.k=k;
  if(anim&&!matchMedia('(prefers-reduced-motion: reduce)').matches){w.classList.add('anim');clearTimeout(setT.t);setT.t=setTimeout(()=>w.classList.remove('anim'),480)}else w.classList.remove('anim');
  w.style.transform=`translate(${tx}px,${ty}px) scale(${k})`;
}
function fit(all,anim){
  const st=$('stage'),w=st.clientWidth,h=st.clientHeight;if(!w||!h||!S.ww)return;
  let k=Math.min(w/S.ww,h/S.wh)*.97;k=all?Math.min(1,Math.max(.18,k)):Math.min(1,Math.max(.6,k));
  if(S.ww*k<=w+1&&S.wh*k<=h+1)setT((w-S.ww*k)/2,(h-S.wh*k)/2,k,anim);
  else setT(w/2-S.fc.x*k,h/2-S.fc.y*k,k,anim);
}
function zoomAt(px,py,nk){nk=Math.min(1.8,Math.max(.18,nk));const wx=(px-S.tx)/S.k,wy=(py-S.ty)/S.k;setT(px-wx*nk,py-wy*nk,nk)}
function ensureVisible(){
  const el=$('world').querySelector('.card.sel');if(!el)return;
  const st=$('stage').getBoundingClientRect(),r=el.getBoundingClientRect(),pn=$('panel');
  let bottom=st.bottom;if(!pn.hidden&&getComputedStyle(pn).position==='absolute')bottom=Math.min(bottom,pn.getBoundingClientRect().top);
  let dx=0,dy=0;const m=20;
  if(r.left<st.left+m)dx=st.left+m-r.left;else if(r.right>st.right-m)dx=st.right-m-r.right;
  if(r.top<st.top+m)dy=st.top+m-r.top;else if(r.bottom>bottom-m)dy=Math.max(st.top+m-r.top,bottom-m-r.bottom);
  if(dx||dy)setT(S.tx+dx,S.ty+dy,S.k,true);
}

/* ---------- panel ---------- */
function chip(id){const q=P(id),r=rel(id);return `<button class="chip" data-go="${esc(id)}" style="--c:${SC[r.s]}"><i></i>${esc(nm(q))}</button>`}
function drawPanel(){
  const el=$('panel'),p=P(S.sel);
  if(!p){el.hidden=true;el.innerHTML='';return}
  el.hidden=false;
  const r=rel(p.id),W=can(),dt=(a,b)=>b?`<dt>${a}</dt><dd>${esc(b)}</dd>`:'';
  const born=[str(p.born),p.bplace&&'in '+str(p.bplace)].filter(Boolean).join(' '),died=[str(p.died),p.dplace&&'in '+str(p.dplace)].filter(Boolean).join(' ');
  const ps=partnersOf(p.id),sb=sibs(p.id),ks=kids(p.id),pars=[p.fatherId,p.motherId].filter(ok);
  const grp=(l,ids)=>ids.length?`<div class="rg"><span>${l}</span><div class="chips">${ids.map(chip).join('')}</div></div>`:'';
  const adds=[];if(W){if(!ok(p.fatherId))adds.push(['father','Vater','V']);if(!ok(p.motherId))adds.push(['mother','Mutter','M']);adds.push(['sibling','Geschwister','own'],['partner','Partner/in','own'],['child','Kind','own'])}
  const sideOfPar=r.s==='V'||r.s==='M'||r.s==='P'?r.s:null;
  const fmt=t=>{const d=t?new Date(t):null;return d&&!isNaN(d)?d.toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'}):''};
  const by=id=>{const n=memberName(id);return n?' von '+esc(n):''};
  let meta=`Eingetragen${by(p.cb)}${p.ca?' am '+fmt(p.ca):''}`;
  if(p.ua&&p.ca&&new Date(p.ua)-new Date(p.ca)>60000)meta+=` · zuletzt geändert${by(p.ub)} am ${fmt(p.ua)}`;
  const inApp=[...S.members.values()].filter(m=>m.person===p.id&&!m.revoked).map(m=>m.id===S.meM?.id?'du':m.name).filter(Boolean);
  el.innerHTML=`<button class="ib" id="p-x" aria-label="Schließen">×</button>
  <div class="phd" style="--c:${SC[r.s]}">${avatar(p)}<div><h2>${esc(nm(p))}</h2>${p.birth?`<div class="gb">geb. ${esc(p.birth)}</div>`:''}${r.l?`<div class="rl">${esc(r.l==='Ich'?'Das bist du':relFull(r))}</div>`:''}</div></div>
  ${born||died?`<dl class="facts">${dt('Geboren',born)}${dt('Gestorben',died)}</dl>`:''}
  ${p.note?`<p class="pnote">${esc(p.note)}</p>`:''}
  <div class="acts">${S.focus!==p.id?'<button class="btn sm" data-a="focus">Hier zentrieren</button>':''}${W?'<button class="btn sm" data-a="edit">Bearbeiten</button>':''}${S.me!==p.id?'<button class="btn sm" data-a="me">Das bin ich</button>':''}</div>
  ${adds.length?`<h3>Verwandte von ${esc(first(p))} hinzufügen</h3><div class="addg">${adds.map(([k,l,s])=>`<button data-add="${k}" style="--c:${(k==='father'||k==='mother')&&sideOfPar?SC[sideOfPar]:SC[s]}">+ ${l}</button>`).join('')}</div>`:''}
  ${pars.length+ps.length+sb.length+ks.length?`<h3>Familie</h3>${grp('Eltern',pars)}${grp(ps.length>1?'Partner':'Partner/in',ps.map(q=>q.id))}${grp('Geschwister',sb.map(q=>q.id))}${grp('Kinder',ks.map(q=>q.id))}`:''}
  <p class="meta">${meta}${inApp.length?'<br>In der App dabei: '+esc(inApp.join(', ')):''}</p>
  ${W?'<div class="del" id="p-del"><button class="dbtn" data-a="del">Person löschen</button></div>':''}`;
}

/* ---------- list ---------- */
const match=(p,q)=>!q||[p.first,p.last,p.birth,p.born,p.bplace,p.died,p.dplace,p.note].map(str).join(' ').toLowerCase().includes(q);
function drawList(){
  const q=$('lq').value.trim().toLowerCase(),rows=[...S.people.values()].map(p=>({p,r:rel(p.id)})),order=['V','M','own','P',''];
  const n=rows.length,cnt=s=>rows.filter(x=>(x.r.s||'')===s).length;
  $('bar').innerHTML=n?order.filter(cnt).map(s=>`<div style="--c:${SC[s]};flex:${cnt(s)} 1 auto" title="${SN[s]}: ${cnt(s)}">${SN[s]} ${cnt(s)}</div>`).join(''):'';
  const ref=ok(S.me)?S.me:S.focus;$('lref').textContent=ref?(S.me===ref?'Verwandtschaft bezogen auf dich.':'Verwandtschaft bezogen auf '+nm(P(ref))+'. Wähle „Das bin ich“ bei dir selbst, damit sie zu dir passt.'):'';
  const html=order.map(s=>{const it=rows.filter(x=>(x.r.s||'')===s&&match(x.p,q)).sort((a,b)=>byBirth(a.p,b.p));if(!it.length)return'';
    return `<section class="grp" style="--c:${SC[s]}"><h2>${SN[s]}</h2>${it.map(({p,r})=>`<button class="lrow" data-go="${esc(p.id)}" style="--c:${SC[r.s]}">${avatar(p)}<span class="tx"><b>${esc(nm(p))}</b><span class="yr">${esc([yrs(p),str(p.bplace)].filter(Boolean).join(' · '))}</span></span><span class="rl">${esc(r.l)}</span></button>`).join('')}</section>`}).join('');
  $('list').innerHTML=html||(n?'<p class="lnote">Niemand passt zur Suche.</p>':'<p class="lnote">Noch niemand eingetragen.</p>');
}

/* ---------- overall draw ---------- */
let raf=0;
function drawAll(){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
function draw(){
  if($('app').hidden)return;
  RC=null;const n=S.people.size,has=n>0,tree=S.view==='tree';
  const fam=S.family&&S.family.name?String(S.family.name):'Familienbaum';$('fam').textContent=fam;document.title=fam;
  if(has&&!ok(S.focus)){S.focus=ok(S.me)?S.me:[...S.people.values()].sort((a,b)=>String(a.ca||'').localeCompare(String(b.ca||'')))[0].id;S.needFit=true}
  if(S.sel&&!ok(S.sel))S.sel=null;
  $('count').textContent=has?'· '+n+(n===1?' Person':' Personen'):'';
  $('b-add').hidden=!S.loaded||!has;
  $('b-inst').hidden=!deferredInstall||standalone();
  $('v-tree').setAttribute('aria-pressed',tree);$('v-list').setAttribute('aria-pressed',!tree);
  $('stage').hidden=!tree;$('listv').hidden=tree;
  $('empty').hidden=!(S.loaded&&!has)||!tree;
  $('gens').hidden=$('zoom').hidden=!has;
  $('z-me').hidden=!ok(S.me);
  const showWho=has&&S.loaded&&!ok(S.me)&&!S.whoX;
  if(showWho&&$('who').hidden)$('who-s').innerHTML=optList(null,'Bitte wählen …');
  $('who').hidden=!showWho||!tree;
  const showInst=tree&&!showWho&&S.loaded&&isIOS()&&!standalone()&&!lsGet('fb-inst-x');
  if(showInst)$('inst-code').textContent=(S.meM&&S.meM.role==='admin'?S.family?.admin:S.family?.invite)||'';
  $('inst').hidden=!showInst;
  if(tree)drawTree();else drawList();
  drawPanel();
}

/* ---------- writing ---------- */
const errText=e=>{const c=e&&e.code;return c==='offline'?'Keine Verbindung. Bitte später noch einmal versuchen.':c==='invalid_token'?'Dein Zugang gilt nicht mehr.':c==='bad_photo'?'Dieses Foto kann nicht gespeichert werden.':c==='unsupported_type'?(e.message||'Dieses Bildformat wird nicht unterstützt.'):'Speichern hat nicht geklappt. Bitte gleich noch einmal versuchen.'};
async function write(puts,dels){
  const now=new Date().toISOString(),me=S.meM?S.meM.id:null;
  for(const {id,data} of puts){const o=P(id);S.people.set(id,{...data,partners:Array.isArray(data.partners)?[...data.partners]:[],id,cb:o?o.cb:me,ca:o?o.ca:now,ub:me,ua:now})}
  for(const id of dels)S.people.delete(id);
  reindex();drawAll();
  try{await rpc('fb_write',{p_token:TOKEN,p_put:puts,p_del:dels})}
  catch(e){since=null;sync();if(e&&e.code==='invalid_token')logout('Dein Zugang gilt nicht mehr. Bitte mit einem Einladungscode neu beitreten.');throw e}
  cacheSave();sync();
}
async function runUndo(steps){
  const puts=[],dels=[];for(const s of steps){if(s.prev===null)dels.push(s.id);else puts.push({id:s.id,data:s.prev})}
  try{await write(puts,dels);toast('Rückgängig gemacht.')}catch(e){toast(errText(e))}
}
async function saveNew(v){
  const t=P(v.to),rel=t?v.rel:'none',steps=[],docs=new Map();
  const doc=id=>{if(!docs.has(id)){const p=P(id);steps.push({id,prev:p?dataOf(p):null});docs.set(id,p?dataOf(p):{})}return docs.get(id)};
  let nid=v.pick||null;const isNew=!nid;if(isNew)nid=newId();
  if(isNew)Object.assign(doc(nid),clean({first:v.first,last:v.last,birth:v.birth,sex:v.sex,born:v.born,bplace:v.bplace,died:v.died,dplace:v.dplace,note:v.note,photo:v.photo}));
  if(rel==='father'||rel==='mother')doc(t.id)[rel+'Id']=nid;
  else if(rel==='partner'){const d=doc(t.id);d.partners=[...new Set([...(d.partners||[]),nid])]}
  else if(rel==='child'){const role=t.sex==='w'?'mother':t.sex==='m'?'father':v.role,d=doc(nid);d[role+'Id']=t.id;if(v.other)d[(role==='father'?'mother':'father')+'Id']=v.other}
  else if(rel==='sibling'){for(const k of ['father','mother']){if(v.share!=='both'&&v.share!==k)continue;let pid=t[k+'Id'];if(!ok(pid)){pid=newId();doc(pid).sex=k==='father'?'m':'w';doc(t.id)[k+'Id']=pid}doc(nid)[k+'Id']=pid}}
  await write([...docs].map(([id,data])=>({id,data})),[]);
  if(v.isMe)await setMe(nid,true);
  if(!ok(S.focus)||!t){S.focus=nid;S.needFit=true}
  S.sel=t?t.id:nid;
  const who=nm(isNew?{first:v.first,last:v.last}:P(nid));
  const lbl={father:'als Vater',mother:'als Mutter',sibling:'als Geschwister',partner:'als Partner/in',child:'als Kind'}[rel];
  toast(lbl?`${who} ist ${lbl} von ${first(t)} eingetragen.`:`${who} ist eingetragen.`,()=>runUndo(steps));
}
async function saveEdit(id,v){
  const p=P(id),steps=[{id,prev:dataOf(p)}],d=dataOf(p);
  for(const k of ['first','last','birth','sex','born','bplace','died','dplace','note']){if(v[k])d[k]=v[k];else delete d[k]}
  if(v.fa)d.fatherId=v.fa;else delete d.fatherId;
  if(v.mo)d.motherId=v.mo;else delete d.motherId;
  if(v.photo)d.photo=v.photo;else if(v.nophoto)delete d.photo;
  const drop=explicitPartners(id).filter(q=>!v.keep.includes(q));
  if(drop.length){d.partners=(d.partners||[]).filter(q=>!drop.includes(q));if(!d.partners.length)delete d.partners}
  const puts=[{id,data:d}];
  for(const q of drop){const o=P(q);if(o&&Array.isArray(o.partners)&&o.partners.includes(id)){steps.push({id:q,prev:dataOf(o)});const od=dataOf(o);od.partners=(od.partners||[]).filter(x=>x!==id);if(!od.partners.length)delete od.partners;puts.push({id:q,data:od})}}
  await write(puts,[]);
  toast('Gespeichert.',()=>runUndo(steps));
}
async function delPerson(id){
  const p=P(id),steps=[],puts=[];
  for(const q of [...S.people.values()]){if(q.id===id)continue;const d=dataOf(q);let ch=false;
    if(d.fatherId===id){delete d.fatherId;ch=true}if(d.motherId===id){delete d.motherId;ch=true}
    if(d.partners&&d.partners.includes(id)){d.partners=d.partners.filter(x=>x!==id);if(!d.partners.length)delete d.partners;ch=true}
    if(ch){steps.push({id:q.id,prev:dataOf(q)});puts.push({id:q.id,data:d})}}
  steps.push({id,prev:dataOf(p)});
  const nf=S.focus===id?[p.fatherId,p.motherId,...kids(id).map(c=>c.id),S.me].find(x=>ok(x)&&x!==id):null;
  await write(puts,[id]);
  if(S.focus===id||!ok(S.focus)){S.focus=nf||null;S.needFit=true}
  S.sel=null;toast(nm(p)+' wurde gelöscht.',()=>runUndo(steps));
}
async function setMe(id,quiet){
  S.me=id;lsSet('fb-me',id);
  if(S.focusAuto||!ok(S.focus)){S.focus=id;S.needFit=true;S.anim=true}
  drawAll();if(!quiet)toast('Der Baum zeigt die Verwandtschaft jetzt aus deiner Sicht.');
  try{await rpc('fb_profile',{p_token:TOKEN,p_person:id});if(S.meM)S.meM.person=id;const m=S.meM&&S.members.get(S.meM.id);if(m)m.person=id}catch{}
}

/* ---------- dialog ---------- */
const D={mode:'add',tid:null,sexTouched:false};
const FIELDS=['f-rel','f-to','f-pick','f-first','f-last','f-birth','f-sex','f-born','f-bplace','f-died','f-dplace','f-note','f-other','f-role','f-share','f-fa','f-mo','f-isme','f-nophoto'];
function defRel(t){return !t?'none':!ok(t.fatherId)?'father':!ok(t.motherId)?'mother':'child'}
function openDlg(mode,tid,vals={}){
  if(!can())return;
  const any=S.people.size>0,p=mode==='edit'?P(tid):null;if(mode==='edit'&&!p)return;
  D.mode=mode;D.tid=tid||null;D.sexTouched=mode==='edit';
  $('dlg-t').textContent=mode==='edit'?'Angaben zu '+first(p)+' bearbeiten':any?'Person hinzufügen':'Mit dir beginnen';
  $('f-err').textContent='';$('f-to').innerHTML=optList(null,null);
  const t=P(tid);$('f-to').value=ok(tid)?tid:ok(S.sel)?S.sel:ok(S.focus)?S.focus:'';
  $('f-rel').value=any?(vals.rel||defRel(P($('f-to').value))):'none';
  const src=p||{};
  for(const k of ['first','last','birth','born','bplace','died','dplace','note'])$('f-'+k).value=src[k]||'';
  $('f-sex').value=src.sex||'';$('f-photo').value='';$('f-nophoto').checked=false;$('f-isme').checked=!any;
  $('f-share').value='both';$('f-role').value='father';$('f-pick').value='';
  if(p){$('f-fa').innerHTML=optList(new Set([p.id]),'– nicht eingetragen –');$('f-mo').innerHTML=optList(new Set([p.id]),'– nicht eingetragen –');$('f-fa').value=ok(p.fatherId)?p.fatherId:'';$('f-mo').value=ok(p.motherId)?p.motherId:'';
    const ex=explicitPartners(p.id);$('f-pts').innerHTML=ex.length?`<div style="font-size:14px;font-weight:700;color:var(--mut)">Partner/in</div>`+ex.map(q=>`<label class="ck"><input type="checkbox" data-pt="${esc(q)}" checked> ${esc(nm(P(q)))}</label>`).join(''):''}
  for(const [k,v] of Object.entries(vals.f||{})){const el=$(k);if(!el)continue;if(el.type==='checkbox')el.checked=!!v;else el.value=v}
  if(vals.f&&'f-sex' in vals.f)D.sexTouched=true;
  syncDlg(true);
  if(!$('dlg').open)$('dlg').showModal();
  ($('r-sent').hidden?$('f-first'):$('f-rel')).focus();
}
function syncDlg(init){
  const any=S.people.size>0,edit=D.mode==='edit',rel=any&&!edit?$('f-rel').value:'none',to=P($('f-to').value);
  $('r-sent').hidden=edit||!any;$('r-to').hidden=rel==='none';
  if(!edit&&rel!=='none'){const ex=new Set([to?.id]);const cur=$('f-pick').value;$('f-pick').innerHTML=optList(ex,'Nein – neue Person anlegen');$('f-pick').value=ex.has(cur)?'':cur}
  $('r-pick').hidden=edit||rel==='none';
  const pick=!$('r-pick').hidden&&$('f-pick').value;
  $('r-new').hidden=!!pick;
  $('r-child').hidden=rel!=='child';
  if(rel==='child'){const cur=$('f-other').value,ps=to?partnersOf(to.id):[];$('f-other').innerHTML='<option value="">unbekannt / noch nicht eingetragen</option>'+ps.map(q=>`<option value="${esc(q.id)}">${esc(nm(q))}</option>`).join('');$('f-other').value=ps.some(q=>q.id===cur)&&!init?cur:(init&&ps.length===1?ps[0].id:(ps.some(q=>q.id===cur)?cur:''))}
  $('r-role').hidden=rel!=='child'||!to||to.sex==='m'||to.sex==='w';
  if(to)$('f-role-l').textContent=first(to)+' ist für das Kind';
  $('r-share').hidden=rel!=='sibling';
  $('r-links').hidden=!edit;$('r-isme').hidden=edit||ok(S.me);
  $('r-photo').hidden=false;$('r-nophoto').hidden=!(edit&&P(D.tid)?.photo);
  if(!D.sexTouched&&!edit&&!pick){$('f-sex').value=rel==='father'?'m':rel==='mother'?'w':rel==='partner'&&to?(to.sex==='m'?'w':to.sex==='w'?'m':''):''}
  let h='';
  if(to&&(rel==='father'||rel==='mother')&&ok(to[rel+'Id']))h=`${first(to)} hat schon ${rel==='father'?'einen Vater':'eine Mutter'} (${nm(P(to[rel+'Id']))}). Diese Angabe ersetzt die Verknüpfung.`;
  if(to&&rel==='sibling'){const miss=($('f-share').value!=='mother'&&!ok(to.fatherId))||($('f-share').value!=='father'&&!ok(to.motherId));if(miss)h='Geschwister hängen über gemeinsame Eltern zusammen. Fehlende Eltern werden mit „Name unbekannt“ angelegt – ihr könnt sie später ergänzen.'}
  $('f-hint').textContent=h;$('f-hint').hidden=!h;
  $('dlg-ok').textContent=pick?'Verknüpfen':'Speichern';
}
function readForm(){
  const g=id=>$(id).value.trim();
  return{rel:S.people.size&&D.mode!=='edit'?$('f-rel').value:'none',to:$('f-to').value,pick:$('r-pick').hidden?'':$('f-pick').value,
    first:g('f-first'),last:g('f-last'),birth:g('f-birth'),sex:$('f-sex').value,born:g('f-born'),bplace:g('f-bplace'),died:g('f-died'),dplace:g('f-dplace'),note:$('f-note').value.trim(),
    other:$('r-child').hidden?'':$('f-other').value,role:$('f-role').value,share:$('f-share').value,fa:$('f-fa').value,mo:$('f-mo').value,
    keep:[...$('f-pts').querySelectorAll('[data-pt]')].filter(c=>c.checked).map(c=>c.dataset.pt),isMe:!$('r-isme').hidden&&$('f-isme').checked,
    nophoto:$('f-nophoto').checked,file:!$('r-photo').hidden&&!$('r-new').hidden?$('f-photo').files[0]:null};
}
function check(v){
  const isAnc=(a,b)=>anc(b).has(a);
  if(D.mode==='edit'){
    if(!v.first&&!v.last)return 'Bitte mindestens Vor- oder Nachnamen eintragen.';
    for(const k of ['fa','mo'])if(v[k]&&isAnc(D.tid,v[k]))return nm(P(v[k]))+' ist ein Nachkomme von '+first(P(D.tid))+' und kann nicht Elternteil sein.';
    if(v.fa&&v.fa===v.mo)return 'Vater und Mutter müssen verschiedene Personen sein.';
    return '';
  }
  if(v.rel!=='none'&&!ok(v.to))return 'Bitte wählen, zu wem die Person gehört.';
  if(!v.pick&&!v.first&&!v.last)return 'Bitte mindestens Vor- oder Nachnamen eintragen.';
  if(v.pick){
    if(v.pick===v.to)return 'Eine Person kann nicht mit sich selbst verknüpft werden.';
    if((v.rel==='father'||v.rel==='mother')&&isAnc(v.to,v.pick))return nm(P(v.pick))+' ist ein Nachkomme von '+first(P(v.to))+' und kann nicht Elternteil sein.';
    if(v.rel==='child'&&isAnc(v.pick,v.to))return nm(P(v.pick))+' ist ein Vorfahr von '+first(P(v.to))+' und kann nicht Kind sein.';
  }
  return '';
}
let busy=false;
$('frm').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  const v=readForm(),err=check(v);$('f-err').textContent=err;if(err)return;
  busy=true;$('dlg-ok').disabled=true;
  try{
    if(v.file){$('dlg-ok').textContent='Foto wird hochgeladen …';v.photo=await uploadPhoto(v.file)}
    await (D.mode==='edit'?saveEdit(D.tid,v):saveNew(v));
    $('dlg').close();drawAll();
  }catch(x){$('f-err').textContent=errText(x);syncDlg()}
  finally{busy=false;$('dlg-ok').disabled=false;if($('dlg').open)syncDlgLabel()}
});
function syncDlgLabel(){$('dlg-ok').textContent=!$('r-pick').hidden&&$('f-pick').value?'Verknüpfen':'Speichern'}
$('dlg-x').onclick=()=>$('dlg').close();
for(const id of ['f-rel','f-to'])$(id).addEventListener('change',()=>syncDlg(true));
for(const id of ['f-pick','f-share'])$(id).addEventListener('change',()=>syncDlg());
$('f-sex').addEventListener('change',()=>{D.sexTouched=true});

/* ---------- small UI ---------- */
let tT=0;
function toast(msg,undo){const t=$('toast');t.innerHTML='<span></span>'+(undo?'<button type="button">Rückgängig</button>':'');t.firstChild.textContent=msg;t.hidden=false;if(undo)t.querySelector('button').onclick=()=>{t.hidden=true;undo()};clearTimeout(tT);tT=setTimeout(()=>t.hidden=true,undo?9000:4500)}
function note(msg){$('note').textContent=msg||'';$('note').hidden=!msg}
function setFocus(id){S.focus=id;S.focusAuto=false;S.needFit=true;S.anim=true;S.view='tree';drawAll()}
function select(id){S.sel=id;S.selMoved=true;drawAll()}

/* ---------- events ---------- */
{
  const st=$('stage'),pts=new Map();let drag=null,pinch=null,moved=false;
  st.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;if(e.target.closest('.float,#empty'))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===1){drag={x:e.clientX,y:e.clientY,tx:S.tx,ty:S.ty};moved=false}
    else if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,k:S.k};moved=true;try{st.setPointerCapture(e.pointerId)}catch{}}});
  st.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size>=2&&pinch){const [a,b]=[...pts.values()],r=st.getBoundingClientRect();zoomAt((a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top,pinch.k*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d);return}
    if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!moved&&Math.hypot(dx,dy)>6){moved=true;st.classList.add('grab');try{st.setPointerCapture(e.pointerId)}catch{}}
    if(moved)setT(drag.tx+dx,drag.ty+dy,S.k)});
  const end=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(pts.size<2)pinch=null;
    if(!pts.size){drag=null;st.classList.remove('grab');if(moved){S.noClick=true;setTimeout(()=>S.noClick=false,60)}}
    else{const [a]=[...pts.values()];drag={x:a.x,y:a.y,tx:S.tx,ty:S.ty}}};
  st.addEventListener('pointerup',end);st.addEventListener('pointercancel',end);
  st.addEventListener('wheel',e=>{if(e.target.closest('.float,#empty'))return;e.preventDefault();const r=st.getBoundingClientRect();
    if(e.ctrlKey||e.metaKey)zoomAt(e.clientX-r.left,e.clientY-r.top,S.k*Math.exp(-e.deltaY*(e.deltaMode?0.05:0.003)));
    else setT(S.tx-e.deltaX*(e.deltaMode?30:1),S.ty-e.deltaY*(e.deltaMode?30:1),S.k)},{passive:false});
  st.addEventListener('click',e=>{if(S.noClick)return;const c=e.target.closest('.card');
    if(c){const id=c.dataset.id;if(S.sel===id&&S.focus!==id)setFocus(id);else select(id);return}
    const ph=e.target.closest('.ph');if(ph){openDlg('add',ph.dataset.for,{rel:ph.dataset.ph});return}
    if(e.target===st||e.target.id==='world'||e.target.closest('svg.wires')){if(S.sel){S.sel=null;drawAll()}}});
  $('z-in').onclick=()=>zoomAt(st.clientWidth/2,st.clientHeight/2,S.k*1.25);
  $('z-out').onclick=()=>zoomAt(st.clientWidth/2,st.clientHeight/2,S.k/1.25);
  $('z-fit').onclick=()=>fit(true,true);
  $('z-me').onclick=()=>{if(ok(S.me))setFocus(S.me)};
  $('s-up').onchange=e=>{S.up=+e.target.value;S.needFit=true;S.anim=true;drawAll()};
  $('s-down').onchange=e=>{S.down=+e.target.value;S.needFit=true;S.anim=true;drawAll()};
  $('v-tree').onclick=()=>{S.view='tree';S.needFit=true;drawAll()};
  $('v-list').onclick=()=>{S.view='list';drawAll()};
  $('b-add').onclick=()=>openDlg('add',ok(S.sel)?S.sel:S.focus,{});
  $('e-start').onclick=()=>openDlg('add',null,{});
  $('who-ok').onclick=()=>{const id=$('who-s').value;if(ok(id))setMe(id)};
  $('who-x').onclick=()=>{S.whoX=true;try{sessionStorage.setItem('familienbaum-who','1')}catch{}drawAll()};
  $('lq').addEventListener('input',()=>drawList());
  $('list').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)select(b.dataset.go)});
  $('panel').addEventListener('click',async e=>{
    const go=e.target.closest('[data-go]');if(go){const id=go.dataset.go;if(S.view==='tree'){S.sel=id;setFocus(id)}else select(id);return}
    const ad=e.target.closest('[data-add]');if(ad){openDlg('add',S.sel,{rel:ad.dataset.add});return}
    const a=e.target.closest('[data-a]')?.dataset.a,id=S.sel;
    if(e.target.closest('#p-x')){S.sel=null;drawAll();return}
    if(a==='focus')setFocus(id);
    else if(a==='edit')openDlg('edit',id);
    else if(a==='me')setMe(id);
    else if(a==='del'){$('p-del').innerHTML=`<span>${esc(nm(P(id)))} wirklich löschen? Verknüpfungen zu anderen werden gelöst.</span><button class="btn sm ddo" data-a="del2">Ja, löschen</button><button class="btn sm" data-a="del0">Abbrechen</button>`}
    else if(a==='del0')drawPanel();
    else if(a==='del2'){try{await delPerson(id)}catch(x){toast(errText(x))}drawAll()}
  });
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dlg').open){if(!$('qres').hidden){$('qres').hidden=true;return}if(S.sel){S.sel=null;drawAll()}}});
  /* search */
  const q=$('q'),qr=$('qres');let hits=[],hi=0;
  const showQ=()=>{const s=q.value.trim().toLowerCase();if(!s){qr.hidden=true;return}RC=null;hits=sorted().filter(p=>match(p,s)).slice(0,8);hi=0;
    qr.innerHTML=hits.length?hits.map((p,i)=>`<button type="button" data-go="${esc(p.id)}" class="${i===0?'on':''}" style="--c:${SC[rel(p.id).s]}">${avatar(p)}<span><b>${esc(nm(p))}</b><br><small>${esc([yrs(p),rel(p.id).l].filter(Boolean).join(' · '))}</small></span></button>`).join(''):'<p style="margin:8px 10px;color:var(--mut)">Niemand gefunden.</p>';qr.hidden=false;
    for(const im of qr.querySelectorAll('.av'))im.style.cssText='width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--c);color:#fff;font-weight:700;font-size:14px;overflow:hidden;flex:none'};
  const pickQ=id=>{qr.hidden=true;q.value='';S.sel=id;setFocus(id)};
  q.addEventListener('input',showQ);q.addEventListener('focus',showQ);
  q.addEventListener('keydown',e=>{if(qr.hidden||!hits.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();hi=(hi+(e.key==='ArrowDown'?1:hits.length-1))%hits.length;[...qr.children].forEach((b,i)=>b.classList.toggle('on',i===hi))}else if(e.key==='Enter'){e.preventDefault();pickQ(hits[hi].id)}});
  qr.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)pickQ(b.dataset.go)});
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.srch'))qr.hidden=true});
}


/* ---------- sync with server ---------- */
function applyState(s,full){
  if(full)S.people=new Map();
  for(const r of s.people||[]){
    if(typeof r.id!=='string')continue;
    if(r.deleted){S.people.delete(r.id);continue}
    const d=r.data&&typeof r.data==='object'&&!Array.isArray(r.data)?r.data:{};
    S.people.set(r.id,{...d,partners:Array.isArray(d.partners)?d.partners.filter(x=>typeof x==='string'):[],id:r.id,cb:r.cb,ub:r.ub,ca:r.ca,ua:r.ua});
  }
  S.members=new Map((s.members||[]).map(m=>[m.id,m]));S.meM=s.me||null;S.family=s.family||null;
  if(S.meM&&typeof S.meM.person==='string'&&S.meM.person&&S.meM.person!==S.me){S.me=S.meM.person;lsSet('fb-me',S.me);if(S.focusAuto){S.focus=S.me;S.needFit=true}}
  if(!S.loaded){S.loaded=true;S.needFit=true}
  reindex();drawAll();cacheSave();
}
async function sync(){
  if(!TOKEN)return;if(syncing){resync=true;return}syncing=true;
  try{
    const s=await rpc('fb_state',{p_token:TOKEN,p_since:since});
    applyState(s,since===null);
    since=new Date(new Date(s.now).getTime()-30000).toISOString();
    setOnline(true);
  }catch(e){
    if(e&&e.code==='invalid_token'){syncing=false;logout('Dein Zugang auf diesem Gerät gilt nicht mehr. Bitte mit einem Einladungscode neu beitreten.');return}
    setOnline(false);
  }finally{syncing=false;if(resync){resync=false;sync()}}
}
function setOnline(on){S.online=on;note(on?'':S.loaded?'Keine Verbindung – du siehst den zuletzt geladenen Stand.':'Keine Verbindung. Der Familienbaum lädt, sobald du wieder online bist.')}
function cacheSave(){clearTimeout(cacheSave.t);cacheSave.t=setTimeout(()=>{if(TOKEN)lsSet('fb-cache',JSON.stringify({people:[...S.people.values()],members:[...S.members.values()],me:S.meM,family:S.family}))},300)}
function loadCache(){try{const c=JSON.parse(lsGet('fb-cache')||'null');if(!c||!Array.isArray(c.people))return;S.people=new Map(c.people.map(p=>[p.id,p]));S.members=new Map((c.members||[]).map(m=>[m.id,m]));S.meM=c.me||null;S.family=c.family||null;S.loaded=true;S.needFit=true;reindex()}catch{}}
function startPolling(){clearInterval(pollT);pollT=setInterval(()=>{if(document.visibilityState==='visible')sync()},20000)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
addEventListener('online',()=>sync());
let lastFocusSync=0;
addEventListener('focus',()=>{if(Date.now()-lastFocusSync>5000){lastFocusSync=Date.now();sync()}});

/* ---------- join / leave ---------- */
function showApp(){$('join').hidden=true;$('top').hidden=false;$('app').hidden=false;drawAll()}
function showJoin(code,msg){
  $('top').hidden=true;$('app').hidden=true;$('join').hidden=false;
  $('j-code').value=code||'';$('j-err').textContent=msg||'';
  $('j-ios').hidden=!(isIOS()&&!standalone()&&code);$('j-ios-code').textContent=code||'';
  if(!$('j-name').value)$('j-name').value=lsGet('fb-name')||'';
}
function logout(msg){
  TOKEN=null;since=null;clearInterval(pollT);
  for(const k of ['fb-token','fb-cache','fb-me'])lsSet(k,null);
  S.people=new Map();S.members=new Map();S.meM=null;S.family=null;S.loaded=false;S.me=null;S.focus=null;S.sel=null;S.focusAuto=true;reindex();
  showJoin('',msg);
}
$('j-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const code=$('j-code').value.trim(),name=$('j-name').value.trim();
  if(code.replace(/[^a-z0-9]/gi,'').length<8){$('j-err').textContent='Bitte den Einladungscode eingeben, z. B. FB-AB12-CD34.';return}
  if(!name){$('j-err').textContent='Bitte deinen Namen eingeben, damit die anderen sehen, wer etwas eingetragen hat.';return}
  $('j-ok').disabled=true;$('j-err').textContent='';
  try{
    const r=await rpc('fb_join',{p_code:code,p_name:name});
    TOKEN=r.token;lsSet('fb-token',TOKEN);lsSet('fb-name',name);since=null;S.whoX=false;
    try{history.replaceState(null,'',location.pathname)}catch{}
    showApp();note('Familienbaum wird geladen …');await sync();startPolling();
    toast(r.role==='admin'?'Willkommen! Du verwaltest diesen Familienbaum.':'Willkommen im Familienbaum!');
  }catch(x){$('j-err').textContent=x&&x.code==='invalid_code'?'Dieser Code stimmt nicht. Bitte prüfen oder nach einem neuen Code fragen.':x&&x.code==='offline'?'Keine Verbindung zum Internet.':'Beitreten hat nicht geklappt. Bitte noch einmal versuchen.'}
  finally{$('j-ok').disabled=false}
});

/* ---------- invite ---------- */
const inviteLink=()=>location.origin+location.pathname.replace(/index\.html$/,'')+'?code='+encodeURIComponent(S.family&&S.family.invite||'');
const famLabel=()=>{const n=S.family&&S.family.name||'';return n&&n!=='Familienbaum'?`unseren Familienbaum „${n}“`:'unseren Familienbaum'};
const inviteText=()=>`Hallo! Wir bauen gemeinsam ${famLabel()}. Mach mit und trag deine Verwandten ein:\n${inviteLink()}\n\nFalls nach einem Code gefragt wird: ${S.family&&S.family.invite||''}`;
$('b-inv').onclick=()=>{
  if(!S.family||!S.family.invite){toast('Noch nicht geladen – bitte gleich noch einmal versuchen.');return}
  $('i-code').textContent=S.family.invite;
  $('i-wa').href='https://wa.me/?text='+encodeURIComponent(inviteText());
  $('i-share').hidden=!navigator.share;
  $('inv').showModal();
};
$('i-share').onclick=async()=>{try{await navigator.share({title:'Familienbaum',text:inviteText()})}catch{}};
$('i-copy').onclick=async()=>{try{await navigator.clipboard.writeText(inviteText());toast('Einladung kopiert – jetzt zum Beispiel in WhatsApp einfügen.')}catch{toast('Kopieren ging nicht. Der Link lautet: '+inviteLink())}};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();

/* ---------- settings ---------- */
function drawSettings(){
  const adm=!!(S.meM&&S.meM.role==='admin'),st=standalone(),code=(adm?S.family?.admin:S.family?.invite)||'';
  $('s-name').value=S.meM&&S.meM.name||'';
  $('s-admin').hidden=!adm;
  if(adm){$('s-fam').value=S.family&&S.family.name||'';$('s-adm').textContent=S.family&&S.family.admin?'Dein Verwalter-Code für deine anderen Geräte (nicht weitergeben): '+S.family.admin:''}
  $('s-inst').textContent=st?'Die App ist auf diesem Gerät installiert.':deferredInstall?'Du kannst den Familienbaum als App installieren – mit eigenem Symbol auf dem Startbildschirm.':isIOS()?'iPhone/iPad: In Safari auf das Teilen-Symbol tippen und „Zum Home-Bildschirm“ wählen. Beim ersten Öffnen der App einmal den Code eingeben: '+code:'Android: im Chrome-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen. Computer: in Chrome oder Edge auf das Installieren-Symbol in der Adresszeile klicken.';
  $('s-inst-b').hidden=!deferredInstall||st;
  const ms=[...S.members.values()];
  $('s-members').innerHTML=ms.map(m=>{const p=ok(m.person)?nm(P(m.person)):'',sd=m.seen?new Date(m.seen):null,seen=sd&&!isNaN(sd)?sd.toLocaleDateString('de-DE'):'',me=S.meM&&m.id===S.meM.id;
    return `<div class="mrow${m.revoked?' off':''}"><div><b>${esc(m.name||'Ohne Namen')}</b>${m.role==='admin'?'<span class="tag">Verwaltung</span>':''}${me?' <small style="display:inline">(du, dieses Gerät)</small>':''}<small>${esc([p&&'im Baum: '+p,adm&&seen&&'zuletzt aktiv: '+seen,m.revoked&&'entfernt'].filter(Boolean).join(' · '))}</small></div>${adm&&!me?`<button class="btn sm" data-m="${esc(m.id)}" data-act="${m.revoked?'restore':'revoke'}">${m.revoked?'Wieder zulassen':'Entfernen'}</button>`:''}</div>`}).join('')||'<p class="small">Noch niemand.</p>';
}
async function adminDo(act,arg,msg){
  try{const f=await rpc('fb_admin',{p_token:TOKEN,p_action:act,p_arg:arg});if(f&&S.family)Object.assign(S.family,f);await sync();drawSettings();drawAll();toast(msg)}
  catch(e){toast(e&&e.code==='not_admin'?'Das darf nur die Verwaltung.':errText(e))}
}
$('b-set').onclick=()=>{drawSettings();$('set').showModal()};
$('s-name-ok').onclick=async()=>{const n=$('s-name').value.trim();if(!n)return;try{await rpc('fb_profile',{p_token:TOKEN,p_name:n});lsSet('fb-name',n);await sync();drawSettings();toast('Name gespeichert.')}catch(e){toast(errText(e))}};
$('s-fam-ok').onclick=()=>{const n=$('s-fam').value.trim();if(n)adminDo('rename',n,'Name des Familienbaums gespeichert.')};
$('s-newcode').onclick=()=>adminDo('new_invite',null,'Neuer Einladungscode erstellt.');
$('s-members').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b)adminDo(b.dataset.act,b.dataset.m,b.dataset.act==='revoke'?'Zugang entfernt.':'Zugang wieder erlaubt.')});
$('s-out').onclick=()=>{if(confirm('Auf diesem Gerät abmelden? Zum Zurückkommen brauchst du wieder einen Einladungscode.')){$('set').close();logout('')}};

/* ---------- install ---------- */
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;drawAll()});
addEventListener('appinstalled',()=>{deferredInstall=null;drawAll();toast('App installiert – du findest sie jetzt auf deinem Startbildschirm.')});
$('s-inst-b').onclick=$('b-inst').onclick=async()=>{if(!deferredInstall)return;const d=deferredInstall;deferredInstall=null;d.prompt();try{await d.userChoice}catch{}drawAll();if($('set').open)drawSettings()};
$('inst-x').onclick=()=>{lsSet('fb-inst-x','1');drawAll()};
$('who-new').onclick=()=>openDlg('add',ok(S.focus)?S.focus:null,{rel:'child',f:{'f-isme':true}});

/* ---------- boot ---------- */
function boot(){
  if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
  const u=new URL(location.href),code=u.searchParams.get('code')||'';
  try{S.whoX=!!sessionStorage.getItem('familienbaum-who')}catch{}
  TOKEN=lsGet('fb-token');S.me=lsGet('fb-me');
  if(!CFG.url||!CFG.key){showJoin('','Die App ist noch nicht eingerichtet.');return}
  if(TOKEN){
    if(code){try{history.replaceState(null,'',u.pathname)}catch{}}
    loadCache();showApp();if(!S.loaded)note('Familienbaum wird geladen …');sync();startPolling();
  }else showJoin(code);
}
boot();
}
