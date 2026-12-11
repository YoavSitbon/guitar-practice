// Real-time, sample-clock metronome. No recording or repeating audio file.
class GuitarMetronome extends AudioWorkletProcessor {
  constructor(){
    super();this.active=false;this.tempo=80;this.voice='google';this.accent=false;this.phase=1;this.beat=-1;this.age=Infinity;this.hitAccent=false;this.hitVoice='google';
    this.port.onmessage=({data:m})=>{
      if(m.type==='settings'){this.tempo=Math.max(30,Math.min(300,Number(m.bpm)||80));this.voice=m.voice||'google';this.accent=!!m.accent;}
      if(m.type==='start'){this.active=true;this.phase=1;this.beat=-1;this.age=Infinity;}
      if(m.type==='stop'){this.active=false;this.age=Infinity;}
    };
  }
  sample(v,t,accent){
    const f=accent?1.16:1;let x=0;
    if(v==='google')x=(Math.sin(2*Math.PI*1700*f*t)*.65+Math.sin(2*Math.PI*2450*f*t)*.22)*Math.exp(-t*145);
    else if(v==='wood')x=(Math.sin(2*Math.PI*810*f*t)*.7+Math.sin(2*Math.PI*1450*f*t)*.3)*Math.exp(-t*87);
    else if(v==='digital')x=Math.sin(2*Math.PI*1050*f*t)*Math.exp(-t*48);
    else if(v==='rim')x=(Math.sin(2*Math.PI*1900*f*t)*.5+Math.sin(2*Math.PI*(3200*t+44000*t*t))*.5)*Math.exp(-t*125);
    else x=Math.sin(2*Math.PI*590*f*t)*Math.exp(-t*70)*.65;
    return x*Math.min(1,t*4500)*(accent?1:.82)*.88;
  }
  process(inputs,outputs){
    const channels=outputs[0];if(!channels.length)return true;
    const step=this.tempo/(60*sampleRate);
    for(let i=0;i<channels[0].length;i++){
      let value=0;
      if(this.active){
        if(this.phase>=1){this.phase-=1;this.beat=(this.beat+1)%4;this.age=0;this.hitAccent=this.accent&&this.beat===0;this.hitVoice=this.voice;this.port.postMessage({type:'beat',beat:this.beat});}
        if(this.age<.11*sampleRate)value=this.sample(this.hitVoice,this.age/sampleRate,this.hitAccent);
        this.age++;this.phase+=step;
      }
      for(const channel of channels)channel[i]=value;
    }
    return true;
  }
}
registerProcessor('guitar-metronome',GuitarMetronome);
