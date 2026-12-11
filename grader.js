/* Tomato Grader engine: finds every tomato in a photo, outlines it and grades it.
 * The functions between the markers are copied unchanged from the tested grader page
 * (Tomato ripeness grader, 10 Dec 2026), so results match the published test figures.
 *  - mlFeat: 156 colour features, identical to training (OpenCV HSV_FULL integer maths, sRGB CIELAB)
 *  - predictM: gradient-boosting model in JSON (frozen models v1)
 *  - detectFruits: colour mask, holes filled, touching fruit split by a distance-transform watershed,
 *    outline = convex hull, non-fruit shapes rejected
 */
var TG=(function(){
"use strict";
/* ---- copied from the tested page: begin ---- */
const SBIN=[0.15,0.3,0.5,0.7,1.01];
function labCV(R,G,B){const l=u=>{u/=255;return u<=.04045?u/12.92:Math.pow((u+.055)/1.055,2.4)};const r=l(R),g=l(G),b=l(B);
  const X=(r*.412453+g*.357580+b*.180423)/.950456,Y=r*.212671+g*.715160+b*.072169,Z=(r*.019334+g*.119193+b*.950227)/1.088754;
  const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;return [Y>.008856?116*f(Y)-16:903.3*Y,500*(f(X)-f(Y)),200*(f(Y)-f(Z))]}
function rint(x){const f=Math.floor(x),r=x-f;return r>0.5?f+1:r<0.5?f:(f%2===0?f:f+1)}
function pct(a,q){const p=(a.length-1)*q/100,lo=Math.floor(p),hi=Math.min(lo+1,a.length-1);return a[lo]+(a[hi]-a[lo])*(p-lo)}
function mlFeat(d,W,x0,y0,x1,y1){
  const w=x1-x0,h=y1-y0,H=[],S=[],V=[],R=[],G=[],B=[],inE=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const j=4*((y0+y)*W+x0+x),r=d[j],g=d[j+1],b=d[j+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),dd=mx-mn;
    // OpenCV's integer HSV_FULL arithmetic (hsv_shift 12), reproduced exactly
    const sdiv=mx>0?rint(1044480/mx):0,hdiv=dd>0?rint(1048576/(6*dd)):0,S8=(dd*sdiv+2048)>>12;
    let h8=mx===r?g-b:mx===g?b-r+2*dd:r-g+4*dd;h8=Math.floor((h8*hdiv+2048)/4096);if(h8<0)h8+=256;h8=Math.min(255,Math.max(0,h8));
    const ex=(x-(w-1)/2)/(0.8*w/2),ey=(y-(h-1)/2)/(0.8*h/2);
    H.push(h8*360/256);S.push(S8/255);V.push(mx/255);R.push(r);G.push(g);B.push(b);inE.push(ex*ex+ey*ey<=1)}
  let m=H.map((_,i)=>inE[i]&&V[i]>=.15&&S[i]>=.15);if(m.filter(Boolean).length<30)m=inE.slice();
  const hs=new Array(144).fill(0);let tot=0;const Ls=[],As=[],Bs=[];
  for(let i=0;i<H.length;i++){if(!m[i])continue;
    const s=S[i];if(s>=SBIN[0]&&s<=SBIN[4]){let sb=s<.3?0:s<.5?1:s<.7?2:3;hs[Math.min(35,Math.floor(H[i]/10))*4+sb]++;tot++}
    const L=labCV(R[i],G[i],B[i]);Ls.push(L[0]);As.push(L[1]);Bs.push(L[2])}
  const f=hs.map(v=>v/Math.max(tot,1));
  for(const a of[Ls,As,Bs]){const s=a.slice().sort((p,q)=>p-q);for(const q of[10,50,90])f.push(pct(s,q))}
  const mean=a=>a.reduce((p,q)=>p+q,0)/a.length;f.push(mean(As)/(Math.abs(mean(Bs))+1e-3));
  let hh=[];for(let i=0;i<H.length;i++)if(m[i]&&S[i]>=.3)hh.push(H[i]);if(!hh.length)for(let i=0;i<H.length;i++)if(m[i])hh.push(H[i]);
  let red=0,grn=0;for(const v of hh){const rd=v<=34||v>=330;if(rd)red++;else if(v>=46&&v<=200)grn++}
  const n=Math.max(hh.length,1);f.push(100*(n-grn)/n,100*red/n);return f}
function predictM(M,f){const s=M.baseline.slice();
  for(const it of M.trees)it.forEach((t,k)=>{let i=0;while(!t[i][4])i=f[t[i][0]]<=t[i][1]?t[i][2]:t[i][3];s[k]+=t[i][5]});
  const n=M.stages.length,z=[...Array(n).keys()].map(c=>s[M.classes.indexOf(c)]),mx=Math.max(...z),e=z.map(v=>Math.exp(v-mx)),t=e.reduce((p,q)=>p+q,0);return e.map(v=>v/t)}
// Fruit finder: coloured pixels -> clean mask -> holes filled -> touching fruit split by a distance-transform watershed -> outline = convex hull
function detectFruits(cand,W,H,hue,opt){
  const N=W*H;let m=new Uint8Array(N);
  // field mode: leaves are as colourful as fruit, so only pixels that have turned (not green) are used
  for(let i=0;i<N;i++)m[i]=opt.field?(cand[i]===1&&!(hue[i]>=opt.gMin&&hue[i]<=200)?1:0):(cand[i]?1:0);
  const morph=(a,er)=>{const o=new Uint8Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=er?1:0;
      for(let dy=-1;dy<=1&&(er?v:!v);dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;const q=(xx<0||yy<0||xx>=W||yy>=H)?0:a[yy*W+xx];if(er&&!q){v=0;break}if(!er&&q){v=1;break}}
      o[y*W+x]=v}return o};
  m=morph(morph(m,true),false);m=morph(morph(m,true),false);           // opening twice: removes specks and thin bridges
  const out=new Uint8Array(N),q=new Int32Array(N);let hd=0,tl=0;      // fill holes (highlights, calyx) by flooding the background from the border
  for(let x=0;x<W;x++)for(const y of[0,H-1]){const i=y*W+x;if(!m[i]&&!out[i]){out[i]=1;q[tl++]=i}}
  for(let y=0;y<H;y++)for(const x of[0,W-1]){const i=y*W+x;if(!m[i]&&!out[i]){out[i]=1;q[tl++]=i}}
  while(hd<tl){const p=q[hd++],x=p%W,y=(p-x)/W;for(const [nx,ny] of[[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(nx<0||ny<0||nx>=W||ny>=H)continue;const n=ny*W+nx;if(!m[n]&&!out[n]){out[n]=1;q[tl++]=n}}}
  for(let i=0;i<N;i++)if(!out[i])m[i]=1;
  const dist=new Int32Array(N);const BIG=1<<28;                        // chamfer 3-4 distance to background
  for(let i=0;i<N;i++)dist[i]=m[i]?BIG:0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!dist[i])continue;let v=dist[i];
    if(x>0)v=Math.min(v,dist[i-1]+3);if(y>0){v=Math.min(v,dist[i-W]+3);if(x>0)v=Math.min(v,dist[i-W-1]+4);if(x<W-1)v=Math.min(v,dist[i-W+1]+4)}if(v>=BIG)v=3;dist[i]=v}
  for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){const i=y*W+x;if(!dist[i])continue;let v=dist[i];
    if(x<W-1)v=Math.min(v,dist[i+1]+3);if(y<H-1){v=Math.min(v,dist[i+W]+3);if(x<W-1)v=Math.min(v,dist[i+W+1]+4);if(x>0)v=Math.min(v,dist[i+W-1]+4)}dist[i]=v}
  const comp=new Int32Array(N),cs=[0];let C=0;                          // connected blobs
  for(let i=0;i<N;i++){if(!m[i]||comp[i])continue;C++;hd=0;tl=0;q[tl++]=i;comp[i]=C;let mx=0;
    while(hd<tl){const p=q[hd++],x=p%W,y=(p-x)/W;if(dist[p]>mx)mx=dist[p];for(const [nx,ny] of[[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(nx<0||ny<0||nx>=W||ny>=H)continue;const n=ny*W+nx;if(m[n]&&!comp[n]){comp[n]=C;q[tl++]=n}}}
    cs.push({n:tl,max:mx})}
  const minA=Math.max(300,N*.003);
  const cands=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,c=comp[i];if(!c||cs[c].n<minA)continue;const v=dist[i];if(v<0.5*cs[c].max)continue;
    let pk=true;for(let dy=-1;dy<=1&&pk;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=W||yy>=H)continue;if(dist[yy*W+xx]>v){pk=false;break}}if(pk)cands.push(i)}
  cands.sort((a,b)=>dist[b]-dist[a]);
  const seeds=[];                                                        // one seed per fruit: a second peak counts only if a valley separates it
  for(const p of cands){const px=p%W,py=(p-px)/W,c=comp[p];let keep=true;
    for(const s of seeds){if(comp[s]!==c)continue;const sx=s%W,sy=(s-sx)/W,dd=Math.hypot(px-sx,py-sy);if(dd*3<Math.max(dist[p],dist[s])){keep=false;break}
      let low=1e9;const n=Math.max(2,Math.ceil(dd));for(let t=0;t<=n;t++){const x=Math.round(sx+(px-sx)*t/n),y=Math.round(sy+(py-sy)*t/n);low=Math.min(low,dist[y*W+x])}
      if(low>0.75*Math.min(dist[p],dist[s])){keep=false;break}}
    if(keep)seeds.push(p)}
  const lab=new Int32Array(N);const buckets=[];let top=0;              // watershed: flood each blob downhill from its seeds
  seeds.forEach((s,k)=>{lab[s]=k+1;(buckets[dist[s]]=buckets[dist[s]]||[]).push(s);if(dist[s]>top)top=dist[s]});
  for(let lv=top;lv>=0;lv--){const b=buckets[lv];if(!b)continue;while(b.length){const p=b.pop(),x=p%W,y=(p-x)/W;
      for(const [nx,ny] of[[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(nx<0||ny<0||nx>=W||ny>=H)continue;const n=ny*W+nx;if(!m[n]||lab[n]||comp[n]!==comp[p])continue;lab[n]=lab[p];const dv=Math.min(dist[n],lv);(buckets[dv]=buckets[dv]||[]).push(n)}}}
  const R=seeds.map((s,k)=>({id:k+1,n:0,x0:W,y0:H,x1:-1,y1:-1,edge:[]})),sizes=[0];
  for(let i=0;i<N;i++){const l=lab[i];if(!l)continue;const r=R[l-1],x=i%W,y=(i-x)/W;r.n++;if(x<r.x0)r.x0=x;if(x>r.x1)r.x1=x;if(y<r.y0)r.y0=y;if(y>r.y1)r.y1=y;
    if(x===0||y===0||x===W-1||y===H-1||lab[i-1]!==l||lab[i+1]!==l||lab[i-W]!==l||lab[i+W]!==l)r.edge.push([x,y])}
  for(const r of R){sizes.push(r.n);r.hull=hull(r.edge);r.touch=r.x0<=1||r.y0<=1||r.x1>=W-2||r.y1>=H-2;delete r.edge;
    let a=0;const h=r.hull;for(let j=0;j<h.length;j++){const [x1,y1]=h[j],[x2,y2]=h[(j+1)%h.length];a+=x1*y2-x2*y1}
    r.solidity=r.n/Math.max(1,Math.abs(a)/2);const bw=r.x1-r.x0+1,bh=r.y1-r.y0+1;r.aspect=Math.max(bw,bh)/Math.min(bw,bh);
    // a tomato is compact and roundish: reject sprawling or stringy blobs (leaves, stems, background)
    r.fruitLike=r.solidity>=0.8&&r.aspect<=2.2&&r.n<=0.7*N}
  const kept=R.filter(r=>r.n>=minA&&r.fruitLike),rejected=R.filter(r=>r.n>=minA&&!r.fruitLike).length;
  return {lab,sizes,regions:kept,rejected}}
function hull(P){if(P.length<3)return P;P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lo=[],up=[];for(const p of P){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
  for(let i=P.length-1;i>=0;i--){const p=P[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
  up.pop();lo.pop();return lo.concat(up)}
/* ---- copied from the tested page: end ---- */
function hsv(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d>0){if(mx===r)h=((g-b)/d)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;if(h<0)h+=360}
  return [h,mx?d/mx:0,mx]}
const DEF={gMin:32,sMin:40,wb:true,cx:true,field:false};
/* analyze(ImageData, options, models) -> every fruit with its outline, three-stage label and six-stage USDA stage.
 * Same steps as the page's run(): white balance from the background (mask only), colour mask, fruit finder,
 * then both models on the original pixels inside each fruit's box. */
function analyze(img,o,M){
  o=Object.assign({},DEF,o||{});const W=img.width,H=img.height,N=W*H,d=img.data;
  let gr=1,gg=1,gb=1;
  if(o.wb){let a=0,b=0,c=0,n=0;for(let i=0;i<N;i++){const r=d[4*i],g=d[4*i+1],bl=d[4*i+2],mx=Math.max(r,g,bl),mn=Math.min(r,g,bl);if(mx>110&&mx<250&&mx-mn<.18*mx){a+=r;b+=g;c+=bl;n++}}
    if(n>N*.02&&a&&b&&c){const m=(a+b+c)/3,cl=v=>Math.min(1.6,Math.max(.6,v));gr=cl(m/a);gg=cl(m/b);gb=cl(m/c)}}
  const hue=new Float32Array(N),cand=new Uint8Array(N),sMin=o.sMin/100;
  for(let i=0;i<N;i++){const r=Math.min(1,d[4*i]*gr/255),g=Math.min(1,d[4*i+1]*gg/255),b=Math.min(1,d[4*i+2]*gb/255);
    const [h,s,v]=hsv(r,g,b);hue[i]=h;
    if(s>=sMin&&v>=.15){cand[i]=(o.cx&&h>=o.gMin&&h<=200&&v<.32)?2:1}}
  const det=detectFruits(cand,W,H,hue,o);
  const fruits=det.regions.map((r,i)=>{let p3=null,p6=null;
    if(r.x1-r.x0>8&&r.y1-r.y0>8){const f=mlFeat(d,W,r.x0,r.y0,r.x1+1,r.y1+1);if(M&&M.m3)p3=predictM(M.m3,f);if(M&&M.m6)p6=predictM(M.m6,f)}
    const am=p=>p?p.indexOf(Math.max(...p)):-1;
    return {i:i+1,x0:r.x0,y0:r.y0,x1:r.x1,y1:r.y1,n:r.n,hull:r.hull,touch:r.touch,p3,k3:am(p3),p6,k6:am(p6)}});
  return {W,H,fruits,rejected:det.rejected};
}
/* ---- v1.1: grading inside network outlines ----
 * mlFeatMask is mlFeat with one change: a pixel counts only if it is inside the same 80% ellipse of the box AND
 * belongs to this fruit's outline, so a neighbouring fruit or leaf inside the box no longer leaks into the colour
 * features. Features and models are otherwise identical (frozen v1). */
function mlFeatMask(d,W,x0,y0,x1,y1,own,id){
  const w=x1-x0,h=y1-y0,H=[],S=[],V=[],R=[],G=[],B=[],inE=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const j=4*((y0+y)*W+x0+x),r=d[j],g=d[j+1],b=d[j+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),dd=mx-mn;
    const sdiv=mx>0?rint(1044480/mx):0,hdiv=dd>0?rint(1048576/(6*dd)):0,S8=(dd*sdiv+2048)>>12;
    let h8=mx===r?g-b:mx===g?b-r+2*dd:r-g+4*dd;h8=Math.floor((h8*hdiv+2048)/4096);if(h8<0)h8+=256;h8=Math.min(255,Math.max(0,h8));
    const ex=(x-(w-1)/2)/(0.8*w/2),ey=(y-(h-1)/2)/(0.8*h/2),mine=own[(y0+y)*W+x0+x]===id;
    H.push(h8*360/256);S.push(S8/255);V.push(mx/255);R.push(r);G.push(g);B.push(b);inE.push(mine&&ex*ex+ey*ey<=1)}
  if(inE.filter(Boolean).length<30)for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++)inE[k]=own[(y0+y)*W+x0+x]===id;
  let m=H.map((_,i)=>inE[i]&&V[i]>=.15&&S[i]>=.15);if(m.filter(Boolean).length<30)m=inE.slice();
  const hs=new Array(144).fill(0);let tot=0;const Ls=[],As=[],Bs=[];
  for(let i=0;i<H.length;i++){if(!m[i])continue;
    const s=S[i];if(s>=SBIN[0]&&s<=SBIN[4]){let sb=s<.3?0:s<.5?1:s<.7?2:3;hs[Math.min(35,Math.floor(H[i]/10))*4+sb]++;tot++}
    const L=labCV(R[i],G[i],B[i]);Ls.push(L[0]);As.push(L[1]);Bs.push(L[2])}
  if(!Ls.length)return null;
  const f=hs.map(v=>v/Math.max(tot,1));
  for(const a of[Ls,As,Bs]){const s=a.slice().sort((p,q)=>p-q);for(const q of[10,50,90])f.push(pct(s,q))}
  const mean=a=>a.reduce((p,q)=>p+q,0)/a.length;f.push(mean(As)/(Math.abs(mean(Bs))+1e-3));
  let hh=[];for(let i=0;i<H.length;i++)if(m[i]&&S[i]>=.3)hh.push(H[i]);if(!hh.length)for(let i=0;i<H.length;i++)if(m[i])hh.push(H[i]);
  let red=0,grn=0;for(const v of hh){const rd=v<=34||v>=330;if(rd)red++;else if(v>=46&&v<=200)grn++}
  const n=Math.max(hh.length,1);f.push(100*(n-grn)/n,100*red/n);return f}
/* outline of one fruit: Moore-neighbour trace of its largest connected piece, then Douglas-Peucker to ~1 px */
function traceOutline(own,W,H,id,x0,y0,x1,y1){
  const bw=x1-x0+3,bh=y1-y0+3,g=new Uint8Array(bw*bh);              // 1-px empty border around the box
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(own[y*W+x]===id)g[(y-y0+1)*bw+(x-x0+1)]=1;
  const comp=new Int32Array(bw*bh),q=new Int32Array(bw*bh);let C=0,bestC=0,bestN=0,bestStart=-1;
  for(let i=0;i<g.length;i++){if(!g[i]||comp[i])continue;C++;let hd=0,tl=0;q[tl++]=i;comp[i]=C;
    while(hd<tl){const p=q[hd++];for(const n of[p-1,p+1,p-bw,p+bw])if(g[n]&&!comp[n]){comp[n]=C;q[tl++]=n}}
    if(tl>bestN){bestN=tl;bestC=C;bestStart=i}}
  if(bestStart<0)return {poly:[],n:0};
  const D=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]],inC=(x,y)=>comp[y*bw+x]===bestC;
  const sx=bestStart%bw,sy=(bestStart-sx)/bw,pts=[[sx,sy]];               // raster-first pixel: its west neighbour is empty
  let cx=sx,cy=sy,dir=0,guard=0;
  if(bestN>1)while(guard++<8*bestN+16){let mv=-1;
    for(let k=0;k<8;k++){const dd=(dir+6+k)%8;if(inC(cx+D[dd][0],cy+D[dd][1])){mv=dd;break}}
    if(mv<0)break;cx+=D[mv][0];cy+=D[mv][1];dir=mv;if(cx===sx&&cy===sy)break;pts.push([cx,cy])}
  const P=pts.map(p=>[p[0]+x0-1,p[1]+y0-1]);
  const dp=(a,b,tol)=>{if(b-a<2)return [P[a]];let mx=-1,mi=a;const [ax,ay]=P[a],[bx,by]=P[b],L=Math.hypot(bx-ax,by-ay)||1;
    for(let i=a+1;i<b;i++){const dd=Math.abs((bx-ax)*(ay-P[i][1])-(ax-P[i][0])*(by-ay))/L;if(dd>mx){mx=dd;mi=i}}
    return mx>tol?dp(a,mi,tol).concat(dp(mi,b,tol)):[P[a]]};
  // a closed contour starts and ends side by side, so split it at the point farthest from the start first
  let far=0,fd=-1;for(let i=1;i<P.length;i++){const dd=Math.hypot(P[i][0]-P[0][0],P[i][1]-P[0][1]);if(dd>fd){fd=dd;far=i}}
  const poly=P.length>6?dp(0,far,1.0).concat(dp(far,P.length-1,1.0),[P[P.length-1]]):P;
  return {poly,n:bestN}}
/* grade(ImageData, SEG.detect output, models): same fruit objects as analyze(), outlines from the network */
function gradeOutlines(img,seg,M){
  const W=img.width,H=img.height,N=W*H,d=img.data,own=seg.own,minA=Math.max(60,N*.0004);
  const st={};for(let i=0;i<N;i++){const l=own[i];if(!l)continue;const x=i%W,y=(i-x)/W;let s=st[l];
    if(!s)s=st[l]={n:0,x0:W,y0:H,x1:-1,y1:-1};s.n++;if(x<s.x0)s.x0=x;if(x>s.x1)s.x1=x;if(y<s.y0)s.y0=y;if(y>s.y1)s.y1=y}
  const am=p=>p?p.indexOf(Math.max(...p)):-1,fruits=[];
  seg.dets.forEach(det=>{const s=st[det.id];if(!s||s.n<minA)return;
    const o=traceOutline(own,W,H,det.id,s.x0,s.y0,s.x1,s.y1);if(o.poly.length<3)return;
    let p3=null,p6=null;
    if(s.x1-s.x0>8&&s.y1-s.y0>8){const f=mlFeatMask(d,W,s.x0,s.y0,s.x1+1,s.y1+1,own,det.id);if(f){if(M&&M.m3)p3=predictM(M.m3,f);if(M&&M.m6)p6=predictM(M.m6,f)}}
    fruits.push({x0:s.x0,y0:s.y0,x1:s.x1,y1:s.y1,n:s.n,hull:o.poly,touch:s.x0<=1||s.y0<=1||s.x1>=W-2||s.y1>=H-2,conf:det.score,p3,k3:am(p3),p6,k6:am(p6)})});
  // number fruit top-to-bottom, left-to-right (rows of about one fruit height)
  const rowH=fruits.length?fruits.map(f=>f.y1-f.y0).sort((a,b)=>a-b)[fruits.length>>1]:1;
  fruits.sort((a,b)=>Math.floor((a.y0+a.y1)/2/rowH)-Math.floor((b.y0+b.y1)/2/rowH)||a.x0-b.x0);
  fruits.forEach((f,i)=>f.i=i+1);
  return {W,H,fruits,rejected:0,method:"net"}}
return {analyze,mlFeat,mlFeatMask,traceOutline,gradeOutlines,predictM,DEF};
})();
