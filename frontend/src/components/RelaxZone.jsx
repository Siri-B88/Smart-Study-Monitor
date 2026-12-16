import { useEffect, useRef, useState } from 'react';
import { CloudRain, Trees, Moon, Coffee, Play, Pause, Volume2, VolumeX, Heart, RotateCcw, Sparkles, Wind } from 'lucide-react';
import './RelaxZone.css';

const scenes = [
  {id:'rain', name:'Rainy Window', detail:'A quiet afternoon indoors', Icon:CloudRain, cutoff:900, tint:'#7776a4'},
  {id:'forest', name:'Forest Escape', detail:'A moment among the trees', Icon:Trees, cutoff:420, tint:'#5f987b'},
  {id:'night', name:'Midnight Calm', detail:'Under a peaceful sky', Icon:Moon, cutoff:180, tint:'#555184'},
  {id:'cafe', name:'Cozy Café', detail:'A warm little hideaway', Icon:Coffee, cutoff:650, tint:'#ad8065'}
];
const quotes = ['Rest is part of learning, too.', 'You can begin again whenever you are ready.', 'Small steps are still steps forward.', 'Make space for curiosity and kindness.'];
function readFavorite(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } }

function Landscape({scene}) {
  return <svg className="cozy-landscape" viewBox="0 0 800 300" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="cozy-sky" x2="0" y2="1"><stop stopColor={scene.tint}/><stop offset="1" stopColor={scene.id==='night'?'#a49bc5':'#ead9e9'}/></linearGradient></defs>
    <rect width="800" height="300" fill="url(#cozy-sky)"/>
    {scene.id==='forest' ? <><circle cx="640" cy="70" r="33" fill="#fff0b9"/><path d="M0 205 Q160 55 350 190 T800 130 V300 H0Z" fill="#8cb49b"/><path d="M0 240 Q220 120 400 230 T800 180 V300 H0Z" fill="#507e69"/>{[45,130,225,570,660,750].map((x,i)=><g key={x} transform={`translate(${x} ${i%2?165:140})`}><rect x="-5" y="0" width="10" height="100" fill="#725c57"/><path d="M-35 45 L0 -75 L35 45Z" fill="#376b58"/><path d="M-28 0 L0 -95 L28 0Z" fill="#66977a"/></g>)}<path d="M350 300 Q570 260 420 215 Q330 190 460 175" fill="none" stroke="#badde1" strokeWidth="28"/></> : scene.id==='night' ? <><circle cx="620" cy="72" r="43" fill="#fff0c5"/><circle cx="638" cy="57" r="39" fill="#7773a2"/>{Array.from({length:30},(_,i)=><circle key={i} cx={(i*137+18)%800} cy={(i*37+12)%175} r={i%3+1} fill="#fff3d4" opacity=".8"/>)}<path d="M0 255 Q130 90 300 250 T800 185 V300 H0Z" fill="#484969"/><path d="M0 280 Q210 170 420 260 T800 240 V300 H0Z" fill="#35364e"/></> : <><rect x="440" y="23" width="300" height="215" rx="12" fill="#554d70"/><rect x="453" y="36" width="274" height="189" rx="5" fill={scene.id==='rain'?'#a5b5cc':'#f4cfac'}/><path d="M453 175 Q510 110 580 185 T727 150 V225 H453Z" fill="#8e9da9"/><path d="M590 36 V225 M453 130 H727" stroke="#554d70" strokeWidth="9"/>{scene.id==='rain'&&Array.from({length:22},(_,i)=><line className="cozy-rain" key={i} x1={460+i*12} y1={45+i%4*35} x2={450+i*12} y2={70+i%4*35} stroke="#edf3ff" strokeWidth="2" opacity=".55" style={{animationDelay:`${i%5*.2}s`}}/>)}<rect y="248" width="800" height="52" fill="#937b80"/><rect x="500" y="231" width="62" height="34" rx="7" fill="#f4e6da"/><path d="M561 239 Q584 237 579 252 Q575 260 560 256" stroke="#f4e6da" strokeWidth="7" fill="none"/><path className="cozy-steam" d="M520 222 Q507 207 524 193 M540 222 Q527 207 544 193" stroke="#fff9ed" fill="none" strokeWidth="3"/><rect x="645" y="211" width="64" height="11" rx="3" fill="#a8c2a7"/><rect x="638" y="222" width="75" height="12" rx="3" fill="#e5b9ad"/><rect x="646" y="234" width="67" height="14" rx="3" fill="#c4b1df"/></>}
  </svg>;
}

// Original procedural ambience. No downloads, microphone or network requests.
function makeNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate*4, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for(let i=0;i<data.length;i++){ last=(last+.035*(Math.random()*2-1))/1.035; data[i]=last*3.5; }
  const source=ctx.createBufferSource(); source.buffer=buffer; source.loop=true;
  return source;
}
export default function RelaxZone({user}) {
  const key=`focus:favorite-sound:${user?.id ?? 'local'}`;
  const [favorite,setFavorite]=useState(()=>readFavorite(key));
  const [selected,setSelected]=useState(()=>scenes.some(s=>s.id===readFavorite(key))?readFavorite(key):'rain');
  const scene=scenes.find(s=>s.id===selected);
  const [playing,setPlaying]=useState(false), [volume,setVolume]=useState(35), [muted,setMuted]=useState(false), [error,setError]=useState('');
  const audio=useRef(null), generation=useRef(0), busy=useRef(false);
  const [duration,setDuration]=useState(5), [remaining,setRemaining]=useState(300), [deadline,setDeadline]=useState(null);
  const [breathing,setBreathing]=useState(false), [breathTick,setBreathTick]=useState(0), [quote,setQuote]=useState(0);
  function stopAudio(){ generation.current++; busy.current=false; const a=audio.current; audio.current=null; if(a){try{a.source.stop();}catch{} a.ctx.close().catch(()=>{});} }
  useEffect(()=>()=>{stopAudio();},[]);
  useEffect(()=>{const a=audio.current;if(a){a.filter.frequency.setTargetAtTime(scene.cutoff,a.ctx.currentTime,.2);a.gain.gain.setTargetAtTime(muted?0:volume/100*.45,a.ctx.currentTime,.08);}},[scene,volume,muted]);
  async function toggleSound(){
    if(playing){stopAudio();setPlaying(false);return;} if(busy.current)return;
    busy.current=true;const run=++generation.current;setError('');
    try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio is not supported in this browser.');const ctx=new Audio();const source=makeNoise(ctx);const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=scene.cutoff;const gain=ctx.createGain();gain.gain.value=muted?0:volume/100*.45;source.connect(filter).connect(gain).connect(ctx.destination);audio.current={ctx,source,filter,gain};await ctx.resume();if(run!==generation.current)return;source.start();setPlaying(true);}catch(e){if(run===generation.current){stopAudio();setError(e.message);setPlaying(false);}}finally{if(run===generation.current)busy.current=false;}
  }
  function saveFavorite(){const next=favorite===selected?'':selected;setFavorite(next);try{localStorage.setItem(key,next);}catch{setError('Preference could not be saved on this browser.');}}
  useEffect(()=>{if(deadline===null)return;const tick=()=>{const n=Math.max(0,Math.ceil((deadline-Date.now())/1000));setRemaining(n);if(n===0)setDeadline(null);};tick();const id=setInterval(tick,250);return()=>clearInterval(id);},[deadline]);
  useEffect(()=>{if(!breathing)return;const start=Date.now();const id=setInterval(()=>setBreathTick(Math.floor((Date.now()-start)/1000)%8),200);return()=>clearInterval(id);},[breathing]);
  const time=`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
  return <div className="cozy-zone">
    <section className={`cozy-hero cozy-${selected}`}><Landscape scene={scene}/><div className="cozy-hero-copy"><small>✦ YOUR LITTLE RETREAT</small><h1>The Cozy Corner</h1><p>Unwind, recharge, and return whenever you're ready.</p><span>{scene.name}</span></div></section>
    <div className="cozy-heading"><h2>Find your atmosphere</h2><p>Choose a mood that feels right for you.</p></div>
    <div className="cozy-scenes">{scenes.map(({id,name,detail,Icon,tint})=><button key={id} className={`cozy-scene ${selected===id?'chosen':''}`} style={{'--scene-tint':tint}} onClick={()=>setSelected(id)} aria-pressed={selected===id}><Icon size={32}/><strong>{name}</strong><span>{detail}</span></button>)}</div>
    <section className="cozy-panel cozy-player"><div className={`cozy-disc ${playing?'spinning':''}`} style={{background:scene.tint}}><scene.Icon size={32}/></div><div className="cozy-player-text"><small>AMBIENT SOUND • GENERATED LOCALLY</small><h2>{scene.name}</h2><p>{playing?'Playing soft synthesized ambience':'Ready when you are'}</p></div><button className="cozy-round" onClick={toggleSound} aria-label={playing?'Pause sound':'Play sound'}>{playing?<Pause/>:<Play/>}</button><button className={`cozy-icon ${favorite===selected?'hearted':''}`} onClick={saveFavorite} aria-label="Toggle favourite soundscape" aria-pressed={favorite===selected}><Heart fill={favorite===selected?'currentColor':'none'}/></button><div className="cozy-volume"><button className="cozy-icon" onClick={()=>setMuted(v=>!v)} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX/>:<Volume2/>}</button><input aria-label="Volume" type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></div>{error&&<p className="cozy-error" role="alert">{error}</p>}</section>
    <div className="cozy-tools"><section className="cozy-panel cozy-breath"><h2><Wind size={20}/> A quiet moment</h2><p>Breathe comfortably. Stop whenever you like.</p><div className={`cozy-orbit ${breathing?'breathing':''}`}><div>{breathing?(breathTick<4?'Breathe in':'Breathe out'):'Relax'}</div></div><button className="cozy-primary" onClick={()=>{setBreathTick(0);setBreathing(v=>!v);}}>{breathing?'Stop guide':'Begin breathing guide'}</button></section><section className="cozy-panel cozy-break"><h2><Coffee size={20}/> Take a little break</h2><p>Look away from the screen, stretch gently or get some water.</p><div className="cozy-time">{time}</div><div className="cozy-durations">{[5,10,15].map(n=><button key={n} disabled={deadline!==null} aria-pressed={duration===n} onClick={()=>{setDuration(n);setRemaining(n*60);}}>{n} min</button>)}</div><div className="cozy-actions"><button className="cozy-primary" disabled={remaining===0} onClick={()=>{if(deadline!==null){setRemaining(Math.max(0,Math.ceil((deadline-Date.now())/1000)));setDeadline(null);}else setDeadline(Date.now()+remaining*1000);}}>{deadline!==null?'Pause':remaining<duration*60?'Resume':'Start break'}</button><button className="cozy-icon" aria-label="Reset break timer" onClick={()=>{setDeadline(null);setRemaining(duration*60);}}><RotateCcw/></button></div>{remaining===0&&<p role="status">Break complete. Continue whenever you feel ready.</p>}</section></div>
    <section className="cozy-quote"><Sparkles size={27}/><div><small>A LITTLE REMINDER</small><h2>“{quotes[quote]}”</h2></div><button onClick={()=>setQuote(q=>(q+1)%quotes.length)}>Another thought ↗</button></section>
    <p className="cozy-note">Sounds are synthesized, not recordings. Audio and timers stop when you leave this page. Your favourite is saved only in this browser.</p>
  </div>;
}
