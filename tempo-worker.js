/* Offline multiband onset-autocorrelation tempo estimate. */
function estimateTempo(samples,sr){
 const hop=Math.max(1,Math.round(sr/100)),hz=sr/hop,n=Math.floor(samples.length/hop);
 if(n<hz*5)return null;
 const novelty=new Float32Array(n),prev=[0,0,0],smooth=[0,0,0];
 const a=1-Math.exp(-2*Math.PI*150/sr),b=1-Math.exp(-2*Math.PI*1800/sr);
 let low=0,mid=0,peak=0;
 for(let i=0;i<n;i++){let e0=0,e1=0,e2=0;for(let j=0;j<hop;j++){const x=samples[i*hop+j]||0;low+=a*(x-low);mid+=b*(x-mid);e0+=low*low;e1+=(mid-low)**2;e2+=(x-mid)**2;}const energies=[e0,e1,e2];let flux=0;for(let k=0;k<3;k++){const log=Math.log1p(1000*Math.sqrt(energies[k]/hop));smooth[k]=.45*log+.55*smooth[k];flux+=Math.max(0,smooth[k]-prev[k]);prev[k]=smooth[k];}novelty[i]=flux;peak=Math.max(peak,flux);}
 if(peak<.035)return null;
 const env=new Float32Array(n);let sum=0;const window=Math.round(hz*.25);
 for(let i=0;i<n;i++){sum+=novelty[i];if(i>=window)sum-=novelty[i-window];env[i]=Math.max(0,novelty[i]-sum/Math.min(i+1,window)*.8);}
 let total=0,active=0;for(const x of env){total+=x*x;if(x>peak*.035)active++;}
 if(total<.02||active<12)return null;
 const minLag=Math.floor(hz*60/230),maxLag=Math.ceil(hz*60/45),maxCorr=Math.min(n-1,maxLag*4+3),corr=new Float64Array(maxCorr+1);
 for(let lag=minLag;lag<=maxCorr;lag++){let dot=0,l=0,r=0;for(let i=lag;i<n;i++){const x=env[i],y=env[i-lag];dot+=x*y;l+=x*x;r+=y*y;}corr[lag]=dot/Math.sqrt(l*r+1e-12);}
 const at=x=>{if(x<minLag||x>=maxCorr)return 0;const i=Math.floor(x);return corr[i]+(corr[i+1]-corr[i])*(x-i);};
 let best=null;
 for(let lag=minLag+1;lag<maxLag;lag++){if(corr[lag]<corr[lag-1]||corr[lag]<corr[lag+1]||corr[lag]<.065)continue;const denom=corr[lag-1]-2*corr[lag]+corr[lag+1],delta=denom<0?.5*(corr[lag-1]-corr[lag+1])/denom:0,refined=lag+Math.max(-.5,Math.min(.5,delta)),bpm=60*hz/refined;const pulse=corr[lag],harmonics=.38*at(refined*2)+.17*at(refined*3)+.12*at(refined*4),sub=Math.max(at(refined/2),at(refined/3),at(refined/4));const score=(pulse+harmonics-.48*sub)*(1+.10*Math.exp(-Math.pow(Math.log2(bpm/115)/.6,2)));if(!best||score>best.score)best={bpm,score,pulse};}
 if(!best||best.pulse<.10||best.score<.18)return null;
 return {bpm:Math.round(best.bpm*10)/10,confidence:best.pulse>=.30?'strong':'approximate'};
}
self.onmessage=e=>{try{self.postMessage({result:estimateTempo(e.data.samples,e.data.sampleRate)});}catch(err){self.postMessage({error:String(err)});}};