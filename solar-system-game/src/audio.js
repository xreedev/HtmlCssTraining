let ctx,master,hum,humG,rush,rushG,rushF,muted=false;
export function startAudio(){
  if(ctx){ctx.resume();return;} const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return; ctx=new AC();
  master=ctx.createGain();master.gain.value=muted?0:.5;master.connect(ctx.destination);
  humG=ctx.createGain();humG.gain.value=0;const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=190;humG.connect(lp);lp.connect(master);
  hum=[48,48.7,96.4].map(f=>{const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=f;o.connect(humG);o.start();return [o,f];});
  const b=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){l=l*.97+(Math.random()*2-1)*.03;d[i]=l*5;}
  rush=ctx.createBufferSource();rush.buffer=b;rush.loop=true;rushF=ctx.createBiquadFilter();rushF.type='bandpass';rushF.Q.value=.6;rushG=ctx.createGain();rushG.gain.value=0;
  rush.connect(rushF);rushF.connect(rushG);rushG.connect(master);rush.start();
}
export function engine(power,warp){ if(!ctx)return;const t=ctx.currentTime;humG.gain.setTargetAtTime(.05+power*.13+warp*.05,t,.15);hum.forEach(([o,f])=>o.frequency.setTargetAtTime(f*(1+power*.35+warp*.6),t,.25));
  rushG.gain.setTargetAtTime(.04+power*.22+warp*.6,t,.2);rushF.frequency.setTargetAtTime(150+power*350+warp*900,t,.3);}
export function tone(freqs,{dur=.18,gap=.09,type='sine',vol=.16}={}){ if(!ctx)return;freqs.forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*gap;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.02);});}
export const sfx={select:()=>tone([660],{dur:.09,vol:.08}),tick:()=>tone([880],{dur:.05,vol:.05}),found:()=>tone([523,659,784,1047],{dur:.55,gap:.1}),warp:()=>tone([110,165,220,330],{dur:.7,gap:.13,type:'triangle',vol:.14}),drop:()=>tone([330,196],{dur:.4,type:'triangle'}),hit:()=>tone([70,52],{dur:.3,gap:.03,type:'square',vol:.2}),warn:()=>tone([740,740],{dur:.1,gap:.15,type:'square',vol:.05})};
export function toggleMute(){muted=!muted;if(ctx)master.gain.setTargetAtTime(muted?0:.5,ctx.currentTime,.05);return muted;}
export function suspend(){ if(ctx){humG.gain.setTargetAtTime(0,ctx.currentTime,.1);rushG.gain.setTargetAtTime(0,ctx.currentTime,.1);} }
