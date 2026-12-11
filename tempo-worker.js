/* Local audio tempo estimation: spectral flux, band-weighted autocorrelation and sectional consensus. */
function estimateTempo(samples,sr){
 const size=1024,hop=Math.max(1,Math.round(sr/100)),hz=sr/hop,n=Math.floor((samples.length-size)/hop)+1;
 if(n<500)return null;
 const bands=5,flux=Array.from({length:bands},()=>new Float32Array(n)),prev=new Float32Array(size/2),re=new Float64Array(size),im=new Float64Array(size),win=new Float64Array(size),rev=new Uint16Array(size),band=new Uint8Array(size/2);
 for(let i=0;i<size;i++){win[i]=.5-.5*Math.cos(2*Math.PI*i/(size-1));let x=i,y=0;for(let j=0;j<10;j++){y=(y<<1)|(x&1);x>>=1;}rev[i]=y;}
 for(let k=1;k<size/2;k++){const f=k*sr/size;band[k]=f<120?0:f<280?1:f<850?2:f<2400?3:4;}
 const cos=new Float64Array(size/2),sin=new Float64Array(size/2);for(let k=0;k<size/2;k++){cos[k]=Math.cos(-2*Math.PI*k/size);sin[k]=Math.sin(-2*Math.PI*k/size);}
 let energy=0;
 for(let frame=0;frame<n;frame++){const offset=frame*hop;for(let i=0;i<size;i++){const v=samples[offset+i]||0;re[rev[i]]=v*win[i];im[i]=0;energy+=v*v;}for(let len=2;len<=size;len*=2){const half=len/2,step=size/len;for(let i=0;i<size;i+=len)for(let j=0;j<half;j++){const p=i+j,q=p+half,k=j*step,ar=re[q]*cos[k]-im[q]*sin[k],ai=re[q]*sin[k]+im[q]*cos[k];re[q]=re[p]-ar;im[q]=im[p]-ai;re[p]+=ar;im[p]+=ai;}}
  for(let k=1;k<size/2;k++){const mag=Math.log1p(Math.hypot(re[k],im[k])*2);if(frame>0)flux[band[k]][frame]+=Math.max(0,mag-prev[k]);prev[k]=mag;}
 }
 if(energy/(n*size)<1e-9)return null;
 // Remove local background; scale each band robustly so cymbals cannot drown out the kick.
 const weights=[1.6,1.3,1.0,.85,.65],env=new Float32Array(n),low=new Float32Array(n);
 for(let b=0;b<bands;b++){const raw=flux[b],clean=new Float32Array(n);let sum=0;const span=Math.round(hz*.25);for(let i=0;i<n;i++){sum+=raw[i];if(i>=span)sum-=raw[i-span];clean[i]=Math.max(0,raw[i]-.85*sum/Math.min(span,i+1));}const sorted=Array.from(clean).sort((a,b)=>a-b),scale=sorted[Math.floor(n*.95)];if(scale<.015)continue;for(let i=0;i<n;i++){const v=Math.min(4,clean[i]/scale)*weights[b];env[i]+=v;if(b<2)low[i]+=v;}}
 const minLag=Math.floor(hz*60/260),maxLag=Math.ceil(hz*60/40),limit=maxLag*4+4;
 function corrFor(x,start,end){const c=new Float64Array(limit+1);for(let lag=Math.max(1,Math.floor(minLag/3));lag<=limit&&lag<end-start;lag++){let dot=0,a=0,b=0;for(let i=start+lag;i<end;i++){const u=x[i],v=x[i-lag];dot+=u*v;a+=u*u;b+=v*v;}c[lag]=dot/Math.sqrt(a*b+1e-12);}return c;}
 const sections=[];const segment=Math.min(n,Math.round(hz*18)),stride=Math.max(1,Math.round(segment*.75));for(let start=0;start+segment<=n;start+=stride)sections.push([start,start+segment]);if(sections.at(-1)?.[1]!==n)sections.push([n-segment,n]);
 const at=(c,x)=>{const i=Math.floor(x);return i<1||i+1>=c.length?0:c[i]+(c[i+1]-c[i])*(x-i);};
 const grid=Array.from({length:441},(_,i)=>40+i*.5),scores=new Float64Array(grid.length),votes=new Uint16Array(grid.length);let used=0;
 for(const [start,end] of sections){let power=0;for(let i=start;i<end;i++)power+=env[i]**2;if(power/(end-start)<.02)continue;
  const c=corrFor(env,start,end),l=corrFor(low,start,end),local=new Float64Array(grid.length);let best=0;
  for(let j=0;j<grid.length;j++){const bpm=grid[j],p=60*hz/bpm;const beat=at(c,p),bass=at(l,p),harm=.36*at(c,p*2)+.14*at(c,p*3)+.10*at(c,p*4),sub=Math.max(at(c,p/2),at(c,p/3));const lowSub=Math.max(at(l,p/2),at(l,p/3));const prior=.94+.06*Math.exp(-Math.pow(Math.log2(bpm/115)/.8,2));const score=Math.max(0,(.78*beat+.22*bass+harm-.32*sub-.12*lowSub)*prior);local[j]=score;best=Math.max(best,score);}
  if(best<.20)continue;used++;for(let j=0;j<grid.length;j++){scores[j]+=local[j]/best;if(local[j]>=best*.86)votes[j]++;}
 }
 if(!used)return null;
 const peaks=[];for(let j=1;j<grid.length-1;j++)if(scores[j]>=scores[j-1]&&scores[j]>scores[j+1]){const d=scores[j-1]-2*scores[j]+scores[j+1],off=d<0?.5*(scores[j-1]-scores[j+1])/d:0;peaks.push({bpm:Math.round((grid[j]+Math.max(-.5,Math.min(.5,off))*.5)*10)/10,score:scores[j]/used,agreement:votes[j]/used});}
 peaks.sort((a,b)=>b.score-a.score);const best=peaks[0];if(!best||best.score<.42)return null;const alt=peaks.filter(p=>Math.abs(p.bpm-best.bpm)>3&&p.score>=best.score*.69).slice(0,4);
 const ambiguous=alt.some(p=>p.score>=best.score*.9)||best.agreement<.65;
 return {bpm:best.bpm,confidence:ambiguous?'approximate':'strong',alternatives:alt.map(p=>p.bpm),sections:used};
}
self.onmessage=e=>{try{self.postMessage({result:estimateTempo(e.data.samples,e.data.sampleRate)});}catch(err){self.postMessage({error:String(err)});}};