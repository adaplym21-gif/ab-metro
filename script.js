'use strict';
/* AB-Metronome – audio clock: Web Audio lookahead scheduler (setInterval only wakes the scheduler). */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const LS=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const store=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---------- Data ---------- */
const SUBS={quarter:[1,'Quarter','1'],eighth:[2,'Eighth','1 &'],eighthTrip:[3,'Eighth triplet','1 trip let'],sixteenth:[4,'Sixteenth','1 e & a'],
 sixteenthTrip:[6,'16th triplet','1 la li 2 la li'],thirtySecond:[8,'32nd','8 per beat'],quint:[5,'Quintuplet','1 2 3 4 5'],sext:[6,'Sextuplet','1 2 3 4 5 6']};
const SHORT={quarter:'1/4',eighth:'1/8',eighthTrip:'1/8 triol',sixteenth:'1/16',sixteenthTrip:'1/16 triol',thirtySecond:'1/32',quint:'kvintol',sext:'sextol'};
/* [group sizes, beam count, tuplet label] */
const NOTE={quarter:[[1],0],eighth:[[2],1],eighthTrip:[[3],1,'3'],sixteenth:[[4],2],sixteenthTrip:[[3,3],2,'3'],thirtySecond:[[8],3],quint:[[5],2,'5'],sext:[[6],2,'6']};
function noteSvg(k){
 const[g,b,lab]=NOTE[k],N=g.reduce((a,c)=>a+c,0),W=120;let s='',i=0;
 const X=j=>N===1?60:14+j*(W-34)/(N-1);
 g.forEach(c=>{const x0=X(i)+4.4,x1=X(i+c-1)+4.4;
  for(let j=0;j<c;j++,i++){const x=X(i);s+=`<ellipse cx="${x}" cy="44" rx="5" ry="3.6" transform="rotate(-20 ${x} 44)"/><line x1="${x+4.4}" y1="43" x2="${x+4.4}" y2="14" stroke-width="1.4"/>`;}
  for(let l=0;l<b;l++)s+=`<rect x="${x0-.7}" y="${14+l*5}" width="${x1-x0+1.4}" height="2.6" stroke="none"/>`;
  if(lab)s+=`<text x="${(x0+x1)/2}" y="9" text-anchor="middle" font-size="11" font-style="italic" stroke="none">${lab}</text>`;
 });
 return `<svg viewBox="0 0 ${W} 56" fill="currentColor" stroke="currentColor" aria-hidden="true">${s}</svg>`;
}
const SIGS=['1/4','2/4','3/4','4/4','5/4','6/4','7/4','8/4','9/8','12/8'];
const SOUNDS={click:'Classic Click',wood:'Woodblock',digital:'Digital Click',rim:'Rimshot',cow:'Cowbell',hat:'Hi-Hat',snare:'Snare',kick:'Kick'};
const ICON={metronome:'<path d="M8 21h8l-2.5-16h-3z"/><path d="M12 17l4-9"/>',training:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',patterns:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',presets:'<path d="M6 4h12v17l-6-4-6 4z"/>',songs:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',history:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',settings:'<path d="M5 8h14M5 16h14"/><circle cx="9" cy="8" r="2.2"/><circle cx="15" cy="16" r="2.2"/>'};
const THEMES={graphite:{bg:'#000000',panel:'#171717',text:'#ffffff',accent:'#ff0000'},black:{bg:'#000000',panel:'#121212',text:'#ffffff',accent:'#ff0000'},light:{bg:'#f0f0f0',panel:'#ffffff',text:'#1a1a1a',accent:'#e00000'}};
const DEF={glass:true,lang:/^cs/i.test(navigator.language)?'cs':'en',theme:{name:'graphite',c:{...THEMES.graphite}},bpm:120,num:4,den:4,sub:'quarter',pattern:[1],vol:{master:.8,accent:1,sub:.6},snd:{first:'click',beat:'wood',sub:'digital'},countIn:0,
 tapN:4,anim:true,auto:true};
let S=Object.assign(structuredClone(DEF),LS('pm.state',{}));
let T={active:false};
const I18N={en:{n_metronome:'METRONOME',n_training:'TRAINING',n_patterns:'PATTERNS',n_presets:'PRESETS',n_history:'HISTORY',n_settings:'SETTINGS',s_stop:'STOPPED',s_play:'PLAYING',s_pause:'PAUSED',s_count:'COUNT-IN',start:'START',stop:'STOP',pause:'PAUSE',resume:'RESUME',tap:'TAP',bar:'Bar',lbl_sig:'Time signature',lbl_custom:'Custom',lbl_countin:'Count-in bars',lbl_mode:'Mode',m_steps:'Tempo Trainer',m_ramp:'Ramp',m_pyr:'Pyramid',lbl_tstart:'Start BPM',lbl_ttarget:'Target / Max BPM',lbl_tinc:'Step BPM',lbl_tevery:'Change every',lbl_tunit:'Unit',u_bars:'bars',u_sec:'seconds',lbl_treps:'Repetitions',lbl_tdur:'Ramp length (s)',lbl_tcount:'Count-in',tstart:'START TRAINING',tstop:'STOP',idle:'Idle',finished:'Finished',stopped:'Stopped',next:'next change',left:'left',p_help:'Tap a step: off → on → accent. Applies to every beat.',pprev:'PREVIEW ▶/■',psave:'SAVE PATTERN',load:'LOAD',dup:'DUP',ren:'RENAME',category:'CATEGORY',del:'DEL',pr_save:'SAVE CURRENT AS PRESET',hclear:'CLEAR HISTORY',h_done:'✔ Completed',h_int:'✖ Interrupted',h_none:'No sessions yet',h_start:'Start',h_max:'Highest',h_target:'Target',p_name:'Pattern name',pr_name:'Preset name',new_name:'New name',c_del:'Delete preset?',c_hist:'Clear history?',c_reset:'Reset all settings?',h_audio:'SOUND',lbl_master:'Master volume',lbl_accentv:'Accent volume',lbl_subv:'Subdivision volume',lbl_first:'First beat sound',lbl_beat:'Beat sound',lbl_subs:'Subdivision sound',lbl_tap:'Tap tempo averaging (taps)',lbl_glass:'Liquid Glass',lbl_anim:'Animations',lbl_auto:'Auto-save',lbl_dbpm:'Default BPM',sreset:'RESET SETTINGS',h_look:'APPEARANCE',lbl_lang:'Language',lbl_theme:'Theme',th_graphite:'Graphite',th_black:'Black',th_light:'Light',th_custom:'Custom',lbl_cacc:'Accent color',lbl_cbg:'Background',lbl_cpanel:'Panels',lbl_ctext:'Text',snd_click:'Classic Click',snd_wood:'Woodblock',snd_digital:'Digital Click',snd_rim:'Rimshot',snd_cow:'Cowbell',snd_hat:'Hi-Hat',snd_snare:'Snare',snd_kick:'Kick',sh_quarter:'1/4',sh_eighth:'1/8',sh_eighthTrip:'1/8 triplet',sh_sixteenth:'1/16',sh_sixteenthTrip:'1/16 triplet',sh_thirtySecond:'1/32',sh_quint:'quintuplet',sh_sext:'sextuplet'},cs:{n_metronome:'METRONOM',n_training:'TRÉNINK',n_patterns:'VZORY',n_presets:'PŘEDVOLBY',n_history:'HISTORIE',n_settings:'NASTAVENÍ',s_stop:'ZASTAVENO',s_play:'HRAJE',s_pause:'POZASTAVENO',s_count:'NÁSTUP',start:'START',stop:'STOP',pause:'PAUZA',resume:'POKRAČOVAT',tap:'TAP',bar:'Takt',lbl_sig:'Taktové označení',lbl_custom:'Vlastní',lbl_countin:'Nástup (počet taktů)',lbl_mode:'Režim',m_steps:'Tempo trenér',m_ramp:'Plynulá změna',m_pyr:'Pyramida',lbl_tstart:'Počáteční BPM',lbl_ttarget:'Cílové / max. BPM',lbl_tinc:'Krok BPM',lbl_tevery:'Změna každých',lbl_tunit:'Jednotka',u_bars:'taktů',u_sec:'sekund',lbl_treps:'Opakování',lbl_tdur:'Délka změny (s)',lbl_tcount:'Nástup',tstart:'SPUSTIT TRÉNINK',tstop:'STOP',idle:'Nečinný',finished:'Dokončeno',stopped:'Zastaveno',next:'další změna',left:'zbývá',p_help:'Klepni na krok: vypnuto → zapnuto → akcent. Platí pro každou dobu.',pprev:'NÁHLED ▶/■',psave:'ULOŽIT VZOR',load:'NAČÍST',dup:'KOPIE',ren:'PŘEJMENOVAT',category:'KATEGORIE',del:'SMAZAT',pr_save:'ULOŽIT AKTUÁLNÍ JAKO PŘEDVOLBU',hclear:'SMAZAT HISTORII',h_done:'✔ Dokončeno',h_int:'✖ Přerušeno',h_none:'Zatím žádné tréninky',h_start:'Začátek',h_max:'Nejvyšší',h_target:'Cíl',p_name:'Název vzoru',pr_name:'Název předvolby',new_name:'Nový název',c_del:'Smazat předvolbu?',c_hist:'Smazat historii?',c_reset:'Obnovit všechna nastavení?',h_audio:'ZVUK',lbl_master:'Hlavní hlasitost',lbl_accentv:'Hlasitost akcentu',lbl_subv:'Hlasitost subdivizí',lbl_first:'Zvuk první doby',lbl_beat:'Zvuk doby',lbl_subs:'Zvuk subdivize',lbl_tap:'Tap tempo – průměr z (klepnutí)',lbl_glass:'Liquid Glass',lbl_anim:'Animace',lbl_auto:'Automatické ukládání',lbl_dbpm:'Výchozí BPM',sreset:'OBNOVIT NASTAVENÍ',h_look:'VZHLED',lbl_lang:'Jazyk',lbl_theme:'Motiv',th_graphite:'Grafit',th_black:'Černý',th_light:'Světlý',th_custom:'Vlastní',lbl_cacc:'Barva akcentu',lbl_cbg:'Pozadí',lbl_cpanel:'Panely',lbl_ctext:'Text',snd_click:'Klasické cvaknutí',snd_wood:'Woodblock',snd_digital:'Digitální klik',snd_rim:'Rimshot',snd_cow:'Kravský zvonec',snd_hat:'Hi-hat',snd_snare:'Snare',snd_kick:'Kopák',sh_quarter:'1/4',sh_eighth:'1/8',sh_eighthTrip:'1/8 triol',sh_sixteenth:'1/16',sh_sixteenthTrip:'1/16 triol',sh_thirtySecond:'1/32',sh_quint:'kvintol',sh_sext:'sextol'}};
Object.assign(I18N.en,{n_songs:'SONGS',song_workspace:'PROJECT LIBRARY',song_count_label:'saved songs',song_editor:'SONG DETAILS',song_title:'Title',song_artist:'Artist',song_notes:'Notes',song_current:'CURRENT METRONOME SETUP',song_save:'SAVE SONG',song_update:'UPDATE SONG',song_new:'NEW SONG',song_storage:'Songs are saved in this browser on this device.',song_library:'LIBRARY',song_hint:'Load a song to restore its tempo and rhythm setup.',song_search_label:'Search',song_search_placeholder:'Title, artist, or notes',song_load:'LOAD',song_delete:'DELETE',song_delete_confirm:'Delete this song?',song_empty:'No saved songs yet. Name the current setup and save it here.',song_no_results:'No songs match this search.',song_required:'Enter a song title.'});
Object.assign(I18N.cs,{n_songs:'SKLADBY',song_workspace:'KNIHOVNA PROJEKTU',song_count_label:'uložených skladeb',song_editor:'DETAILY SKLADBY',song_title:'Název',song_artist:'Interpret',song_notes:'Poznámka',song_current:'AKTUÁLNÍ NASTAVENÍ METRONOMU',song_save:'ULOŽIT SKLADBU',song_update:'AKTUALIZOVAT SKLADBU',song_new:'NOVÁ SKLADBA',song_storage:'Skladby se ukládají jen v tomto prohlížeči a zařízení.',song_library:'KNIHOVNA',song_hint:'Načtením obnovíš tempo a rytmické nastavení skladby.',song_search_label:'Hledat',song_search_placeholder:'Název, interpret nebo poznámka',song_load:'NAČÍST',song_delete:'SMAZAT',song_delete_confirm:'Smazat tuto skladbu?',song_empty:'Zatím tu nejsou skladby. Pojmenuj aktuální nastavení a ulož ho.',song_no_results:'Žádná skladba neodpovídá hledání.',song_required:'Zadej název skladby.'});
I18N.en.pwa_install='INSTALL';
I18N.cs.pwa_install='INSTALOVAT';
I18N.en.pwa_ios='To install on iPhone: open Share, then Add to Home Screen.';
I18N.cs.pwa_ios='Pro instalaci na iPhonu: otevřete Sdílet a zvolte Přidat na plochu.';
I18N.en.pwa_local='To install on a PC, open the app from an HTTPS website. A page opened directly from this ZIP cannot be installed.';
I18N.cs.pwa_local='Pro instalaci do PC otevři aplikaci z webové HTTPS adresy. Stránku otevřenou přímo z tohoto ZIPu nelze nainstalovat.';
I18N.en.pwa_browser='If no install prompt appears, use your browser menu to install the app or create a shortcut.';
I18N.cs.pwa_browser='Pokud se instalace nenabídne, použij nabídku prohlížeče a zvol instalaci aplikace nebo vytvoření zástupce.';
const tr=k=>(I18N[S.lang]||I18N.en)[k]??I18N.en[k]??k;

/* ---------- Audio ---------- */
let ctx,master,noiseBuf,timer,next=0,beat=0,step=0,measure=0,countLeft=0,running=false,paused=false,queue=[];
function initAudio(){
 if(ctx)return;ctx=new(window.AudioContext||window.webkitAudioContext)();
 master=ctx.createGain();master.connect(ctx.destination);
 noiseBuf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
 const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
}
function tone(t,v,f,d,type='sine',f2){
 const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);
 if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);
 g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);
 o.connect(g).connect(master);o.start(t);o.stop(t+d+.02);
}
function noise(t,v,d,f,type='highpass'){
 const s=ctx.createBufferSource(),fl=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noiseBuf;fl.type=type;fl.frequency.value=f;
 g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(fl).connect(g).connect(master);s.start(t);s.stop(t+d+.02);
}
/* p = pitch multiplier (first beat higher), a = accent */
const SND={
 click:(t,v,p,a)=>tone(t,v,1000*p*(a?1.4:1),.045,'square'),
 wood:(t,v,p,a)=>{tone(t,v,800*p*(a?1.3:1),.06,'triangle',500*p);},
 digital:(t,v,p,a)=>tone(t,v*.8,2000*p*(a?1.3:1),.025,'sine'),
 rim:(t,v,p)=>{tone(t,v*.7,500*p,.05,'square',350);noise(t,v*.5,.06,2000);},
 cow:(t,v,p)=>{tone(t,v*.5,560*p,.25,'square');tone(t,v*.5,845*p,.25,'square');},
 hat:(t,v,p,a)=>noise(t,v*.8,a?.12:.04,7000*p),
 snare:(t,v,p)=>{noise(t,v*.8,.15,1500);tone(t,v*.5,200*p,.08,'triangle');},
 kick:(t,v,p)=>tone(t,v*1.2,150*p,.2,'sine',45)
};
function playStep(t){
 const n=SUBS[S.sub][0];
 if(countLeft>0){ if(step===0){tone(t,S.vol.master*.0+1,beat===0?1760:1320,.05,'sine');} queue.push({t,beat,step,count:true});return; }
 const st=S.pattern[step]??1;queue.push({t,beat,step,m:measure});
 if(!st)return;
 const first=beat===0&&step===0,main=step===0;
 const key=first?S.snd.first:main?S.snd.beat:S.snd.sub;
 const vol=(first?1:main?.85:S.vol.sub)*(st===2?S.vol.accent*1.2:1);
 SND[key](t,clamp(vol,0,1.5),first?1.5:1,st===2||first);
}
function curBpm(t){ // ramp = continuous, evaluated per scheduled step
 if(T.active&&T.mode==='ramp'){const f=clamp((t-T.t0)/T.dur,0,1);S.bpm=T.from+(T.to-T.from)*f;}
 return S.bpm;
}
function advance(){
 const n=SUBS[S.sub][0];
 next+=60/curBpm(next)*4/S.den/n;
 if(++step>=n){step=0;if(++beat>=S.num){beat=0;barEnd();}}
}
function barEnd(){
 if(countLeft>0){countLeft--;return;}
 measure++;if(!T.active)return;
 if(T.mode==='ramp'){if(next-T.t0>=T.dur)T.done=true;}
 else{
  T.bars++;
  if(T.unit==='bars'?T.bars>=T.every:next-T.lvlT>=T.every){
   T.bars=0;T.lvlT=next;
   if(T.idx+1<T.levels.length)T.idx++;
   else if(--T.repsLeft>0)T.idx=0;
   else T.done=true;
   if(!T.done){S.bpm=T.levels[T.idx];}
  }
 }
 if(T.done){T.finished=true;setTimeout(()=>stop(),Math.max(0,(next-ctx.currentTime)*1000));}
 T.max=Math.max(T.max,S.bpm);
}
function scheduler(){while(next<ctx.currentTime+.12)playStep(next),advance();}
function start(){
 initAudio();if(running)return;ctx.resume();master.gain.value=S.vol.master;
 running=true;paused=false;beat=step=measure=0;queue=[];
 countLeft=T.active?(T.count?S.countIn||1:0):S.countIn;
 if(T.active){T.t0=T.lvlT=ctx.currentTime+.08;}
 next=ctx.currentTime+.08;timer=setInterval(scheduler,25);scheduler();
 $('#play').textContent=tr('stop');setStatus();requestAnimationFrame(draw);
}
function stop(){
 if(!running)return;clearInterval(timer);running=false;queue=[];
 if(ctx.state==='suspended')ctx.resume();
 if(T.active){logSession();T.active=false;$('#tstat').textContent=tr(T.finished?'finished':'stopped');}
 $('#play').textContent=tr('start');setStatus();paintBeats(-1,-1);
}
function pause(){
 if(!running)return;paused=!paused;paused?ctx.suspend():ctx.resume();$('#pause').textContent=tr(paused?'resume':'pause');setStatus();
}
function setStatus(){$('#status').textContent=tr(!running?'s_stop':paused?'s_pause':countLeft?'s_count':'s_play');}

/* ---------- Visuals (synced to audio time) ---------- */
function buildDots(){
 $('#beats').innerHTML=Array.from({length:S.num},(_,i)=>`<div class="d${i?'':' f'}"></div>`).join('');
 const n=SUBS[S.sub][0];$('#subs').innerHTML=Array.from({length:n},(_,i)=>`<div class="d">${i+1}</div>`).join('');
}
function paintBeats(b,s){
 $$('#beats .d').forEach((d,i)=>d.classList.toggle('on',i===b));
 $$('#subs .d').forEach((d,i)=>d.classList.toggle('on',i===s));
}
let lastDisp=0;
function draw(){
 if(!running)return;
 let ev;while(queue.length&&queue[0].t<=ctx.currentTime)ev=queue.shift();
 if(ev&&S.anim){paintBeats(ev.beat,ev.step);$('#measure').textContent=ev.count?tr('s_count'):tr('bar')+' '+(ev.m+1);setStatus();}
 if(T.active){tstatus();}
 if(Math.round(S.bpm)!==lastDisp){lastDisp=Math.round(S.bpm);$('#bpm').value=lastDisp;$('#slider').value=lastDisp;}
 requestAnimationFrame(draw);
}

/* ---------- Controls ---------- */
function setBpm(v){S.bpm=clamp(Math.round(v)||S.bpm,20,300);lastDisp=S.bpm;$('#bpm').value=S.bpm;$('#slider').value=S.bpm;persist();}
function persist(){if(S.auto)store('pm.state',S);}
function build(){
 $('#sig').innerHTML=SIGS.map(s=>`<option>${s}</option>`).join('');applyLang();
}
function applyLang(){
 document.documentElement.lang=S.lang;
 $$('[data-i]').forEach(e=>e.textContent=tr(e.dataset.i));
 $('#nav').innerHTML=['metronome','training','patterns','presets','songs','history','settings'].map(k=>`<button data-t="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${tr('n_'+k)}</span></button>`).join('');
 $('#subbtns').innerHTML=Object.keys(SUBS).map(k=>`<button data-k="${k}" aria-label="${tr('sh_'+k)}">${noteSvg(k)}<small>${tr('sh_'+k)}</small></button>`).join('');
 $$('.snd').forEach(e=>e.innerHTML=Object.keys(SOUNDS).map(k=>`<option value="${k}">${tr('snd_'+k)}</option>`).join(''));
 $('#song-search').placeholder=tr('song_search_placeholder');
 $('#song-save').textContent=tr($('#song-id').value?'song_update':'song_save');
 $('#play').textContent=tr(running?'stop':'start');$('#pause').textContent=tr(paused?'resume':'pause');
 if(!running)$('#measure').textContent=tr('bar')+' –';
 if(!T.active)$('#tstat').textContent=tr('idle');
 setStatus();sync();showTab(curTab);
}
/* Theme: colors are CSS variables set from the chosen preset or custom colors */
const themeColors=()=>S.theme.name==='custom'?S.theme.c:THEMES[S.theme.name];
function applyTheme(){
 const c=themeColors(),r=document.documentElement.style;
 r.setProperty('--bg',c.bg);r.setProperty('--p',c.panel);r.setProperty('--t',c.text);r.setProperty('--o',c.accent);
 const lum=parseInt(c.bg.slice(1,3),16)*.3+parseInt(c.bg.slice(3,5),16)*.59+parseInt(c.bg.slice(5,7),16)*.11;
 document.documentElement.dataset.glass=S.glass?'on':'off';r.colorScheme=lum>140?'light':'dark';document.querySelector('meta[name=theme-color]').content=c.bg;
}
function syncTheme(){const c=themeColors();$('#s-theme').value=S.theme.name;$('#c-accent').value=c.accent;$('#c-bg').value=c.bg;$('#c-panel').value=c.panel;$('#c-text').value=c.text;}
function sync(){
 $('#bpm').value=Math.round(S.bpm);$('#slider').value=S.bpm;$('#num').value=S.num;$('#den').value=S.den;
 $('#sig').value=S.num+'/'+S.den;$('#countin').value=S.countIn;
 $$('#subbtns button').forEach(b=>b.classList.toggle('on',b.dataset.k===S.sub));
 $('#s-master').value=S.vol.master;$('#s-accent').value=S.vol.accent;$('#s-sub').value=S.vol.sub;
 $('#s-first').value=S.snd.first;$('#s-beat').value=S.snd.beat;$('#s-subs').value=S.snd.sub;
 $('#s-tap').value=S.tapN;$('#s-anim').checked=S.anim;$('#s-auto').checked=S.auto;$('#s-dbpm').value=LS('pm.dbpm',120);$('#s-lang').value=S.lang;$('#s-glass').checked=S.glass;syncTheme();
 buildDots();buildSteps();if(ctx)master.gain.value=S.vol.master;
}
function setSub(k){S.sub=k;S.pattern=Array(SUBS[k][0]).fill(1);sync();persist();}
function setSig(n,d){S.num=clamp(+n||4,1,16);S.den=+d||4;sync();persist();}
let curTab='metronome';
function showTab(k){curTab=k;$$('.tab').forEach(x=>x.classList.toggle('on',x.id===k));$$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===k));
 if(k==='presets')listPresets();if(k==='songs')listSongs();if(k==='history')listHistory();if(k==='training')showLevels();}
$('#nav').onclick=e=>{const button=e.target.closest('button[data-t]');if(button)showTab(button.dataset.t);};
$('#s-lang').onchange=e=>{S.lang=e.target.value;applyLang();persist();};
$('#s-theme').onchange=e=>{if(e.target.value==='custom')S.theme.c={...themeColors()};S.theme.name=e.target.value;applyTheme();syncTheme();persist();};
['accent','bg','panel','text'].forEach(k=>$('#c-'+k).oninput=e=>{S.theme.c={...themeColors(),[k]:e.target.value};S.theme.name='custom';$('#s-theme').value='custom';applyTheme();persist();});
$('#bpmbox').onclick=e=>{const d=e.target.dataset.d;if(d)setBpm(S.bpm+ +d);};
$('#bpm').onchange=e=>setBpm(+e.target.value);$('#slider').oninput=e=>setBpm(+e.target.value);
$('#play').onclick=()=>{if(running){T.active=false;stop();}else start();};
$('#pause').onclick=pause;
$('#sig').onchange=e=>{const[a,b]=e.target.value.split('/');setSig(a,b);};
$('#num').onchange=e=>setSig(e.target.value,S.den);$('#den').onchange=e=>setSig(S.num,e.target.value);
$('#countin').onchange=e=>{S.countIn=clamp(+e.target.value||0,0,16);persist();};
$('#subbtns').onclick=e=>{const b=e.target.closest('button');if(b)setSub(b.dataset.k);};
let taps=[];
$('#tap').onclick=()=>{const n=performance.now();if(taps.length&&n-taps[taps.length-1]>2000)taps=[];taps.push(n);taps=taps.slice(-S.tapN);
 if(taps.length>1)setBpm(60000/((taps[taps.length-1]-taps[0])/(taps.length-1))*(S.den/4)/1);};
/* Settings */
const bind=(id,fn)=>$(id).oninput=e=>{fn(e.target);persist();if(ctx)master.gain.value=S.vol.master;};
bind('#s-master',e=>S.vol.master=+e.value);bind('#s-accent',e=>S.vol.accent=+e.value);bind('#s-sub',e=>S.vol.sub=+e.value);
bind('#s-first',e=>S.snd.first=e.value);bind('#s-beat',e=>S.snd.beat=e.value);bind('#s-subs',e=>S.snd.sub=e.value);
bind('#s-tap',e=>S.tapN=clamp(+e.value||4,2,8));bind('#s-glass',e=>{S.glass=e.checked;document.documentElement.dataset.glass=e.checked?'on':'off';});bind('#s-anim',e=>S.anim=e.checked);bind('#s-auto',e=>S.auto=e.checked);
bind('#s-dbpm',e=>store('pm.dbpm',clamp(+e.value||120,20,300)));
$('#sreset').onclick=()=>{if(!confirm(tr('c_reset')))return;if(running)stop();S=structuredClone(DEF);localStorage.removeItem('pm.state');applyTheme();applyLang();};

/* ---------- Pattern editor ---------- */
function buildSteps(){
 const n=SUBS[S.sub][0];if(S.pattern.length!==n)S.pattern=Array(n).fill(1);
 $('#steps').innerHTML=S.pattern.map((v,i)=>`<button class="s${v}" data-i="${i}">${i+1}<br>${['·','●','▲'][v]}</button>`).join('');
 const L=LS('pm.patterns',[]);
 $('#plist').innerHTML=L.map((p,i)=>`<div class="item"><b>${p.name}</b><small>${p.sub}: ${p.pattern.join('')}</small><button data-l="${i}">${tr('load')}</button><button data-x="${i}">${tr('del')}</button></div>`).join('');
}
$('#steps').onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i;S.pattern[i]=(S.pattern[i]+1)%3;buildSteps();persist();};
$('#pprev').onclick=()=>$('#play').click();
$('#psave').onclick=()=>{const name=prompt(tr('p_name'));if(!name)return;const L=LS('pm.patterns',[]);L.push({name,sub:S.sub,pattern:[...S.pattern]});store('pm.patterns',L);buildSteps();};
$('#plist').onclick=e=>{const L=LS('pm.patterns',[]),l=e.target.dataset.l,x=e.target.dataset.x;
 if(l!=null){S.sub=L[l].sub;S.pattern=[...L[l].pattern];sync();persist();}
 if(x!=null){L.splice(x,1);store('pm.patterns',L);buildSteps();}};

/* ---------- Training: trainer / ramp / pyramid ---------- */
const tv=id=>+$(id).value;
function levels(){
 const a=clamp(tv('#t-start'),20,300),b=clamp(tv('#t-target'),20,300),inc=Math.max(1,Math.abs(tv('#t-inc')));
 const m=$('#t-mode').value;let L=[];
 if(m==='steps'){const d=b>=a?1:-1;for(let x=a;d>0?x<b:x>b;x+=d*inc)L.push(x);L.push(b);}
 if(m==='pyramid'){for(let x=a;x<b;x+=inc)L.push(x);L.push(b);for(let x=b-inc;x>a;x-=inc)L.push(x);L.push(a);}
 return L;
}
function showLevels(){
 const L=levels(),mx=Math.max(...L,1);
 $('#levels').innerHTML=$('#t-mode').value==='ramp'?'':L.map((v,i)=>`<i title="${v}" class="${T.active&&i===T.idx?'on':''}" style="height:${v/mx*100}%"></i>`).join('');
}
function tstatus(){
 const left=T.mode==='ramp'?Math.max(0,Math.ceil(T.dur-(ctx.currentTime-T.t0)))+' s '+tr('left'):T.unit==='bars'?(T.every-T.bars)+' '+tr('u_bars'):Math.max(0,Math.ceil(T.every-(ctx.currentTime-T.lvlT)))+' s';
 $('#tstat').textContent=`${Math.round(S.bpm)} → ${T.target} BPM · ${tr('next')}: ${left}`;showLevels();
}
$('#tstart').onclick=()=>{
 if(running)stop();const m=$('#t-mode').value,a=clamp(tv('#t-start'),20,300),b=clamp(tv('#t-target'),20,300);
 T={active:true,mode:m,levels:levels(),idx:0,bars:0,unit:$('#t-unit').value,every:Math.max(1,tv('#t-every')),repsLeft:Math.max(1,tv('#t-reps')),
  from:a,to:b,dur:Math.max(5,tv('#t-dur')),target:b,count:$('#t-count').checked,max:a,startBpm:a,startedAt:Date.now(),t0:0,lvlT:0};
 S.bpm=a;setBpm(a);start();
};
$('#tstop').onclick=()=>stop();
$('#training').oninput=showLevels;
function logSession(){
 const H=LS('pm.history',[]);
 H.unshift({date:new Date().toISOString(),start:T.startBpm,max:Math.round(T.max),target:T.target,dur:Math.round((Date.now()-T.startedAt)/1000),done:!!T.finished});
 store('pm.history',H.slice(0,200));
}
function listHistory(){
 const H=LS('pm.history',[]);
 $('#hlist').innerHTML=H.length?H.map(h=>`<div class="item"><b>${new Date(h.date).toLocaleString()}</b><span>${tr(h.done?'h_done':'h_int')}</span><small>${tr('h_start')} ${h.start} · ${tr('h_max')} ${h.max} · ${tr('h_target')} ${h.target} · ${Math.floor(h.dur/60)}m ${h.dur%60}s</small></div>`).join(''):`<p class="c">${tr('h_none')}</p>`;
}
$('#hclear').onclick=()=>{if(confirm(tr('c_hist'))){store('pm.history',[]);listHistory();}};

/* ---------- Presets ---------- */
const EX=[
 {name:'Rock 8ths 100',cat:'Rock',data:{bpm:100,num:4,den:4,sub:'eighth',pattern:[2,1]}},
 {name:'16th Practice 80',cat:'Technique',data:{bpm:80,num:4,den:4,sub:'sixteenth',pattern:[2,1,1,1]}},
 {name:'Shuffle Triplets 90',cat:'Blues',data:{bpm:90,num:4,den:4,sub:'eighthTrip',pattern:[2,0,1]}},
 {name:'Waltz 3/4',cat:'Time sigs',data:{bpm:120,num:3,den:4,sub:'quarter',pattern:[1]}},
 {name:'Odd Meter 7/4',cat:'Time sigs',data:{bpm:140,num:7,den:4,sub:'eighth',pattern:[2,1]}},
 {name:'Double Stroke Builder',cat:'Technique',data:{bpm:60,num:4,den:4,sub:'sixteenth',pattern:[2,1,2,1]}}
];
const getPresets=()=>LS('pm.presets',null)||(store('pm.presets',EX),EX);
function listPresets(){
 const P=getPresets(),cats=[...new Set(P.map(p=>p.cat||'General'))];
 $('#prlist').innerHTML=cats.map(c=>`<div class="c">${c.toUpperCase()}</div>`+P.map((p,i)=>(p.cat||'General')===c?`<div class="item"><b>${p.name}</b><small>${p.data.bpm} BPM · ${p.data.num}/${p.data.den} · ${tr('sh_'+p.data.sub)}</small>
 <button data-a="load" data-i="${i}">${tr('load')}</button><button data-a="dup" data-i="${i}">${tr('dup')}</button><button data-a="ren" data-i="${i}">${tr('ren')}</button><button data-a="cat" data-i="${i}">${tr('category')}</button><button data-a="del" data-i="${i}">${tr('del')}</button></div>`:'').join('')).join('');
}
$('#pr-save').onclick=()=>{const name=prompt(tr('pr_name'));if(!name)return;const P=getPresets();
 P.push({name,cat:prompt(tr('category'),'General')||'General',data:{bpm:Math.round(S.bpm),num:S.num,den:S.den,sub:S.sub,pattern:[...S.pattern],snd:{...S.snd},vol:{...S.vol},countIn:S.countIn,
 train:{mode:$('#t-mode').value,start:$('#t-start').value,target:$('#t-target').value,inc:$('#t-inc').value,every:$('#t-every').value,unit:$('#t-unit').value,reps:$('#t-reps').value,dur:$('#t-dur').value}}});
 store('pm.presets',P);listPresets();};
$('#prlist').onclick=e=>{const a=e.target.dataset.a;if(!a)return;const P=getPresets(),i=+e.target.dataset.i,p=P[i];
 if(a==='load'){if(running)stop();const d=p.data;Object.assign(S,{bpm:d.bpm,num:d.num,den:d.den,sub:d.sub,pattern:[...d.pattern]});
  if(d.snd)S.snd={...d.snd};if(d.vol)S.vol={...d.vol};S.countIn=d.countIn||0;
  if(d.train)Object.entries(d.train).forEach(([k,v])=>{const el=$('#t-'+k);if(el)el.value=v;});sync();persist();}
 if(a==='dup')P.splice(i+1,0,{...structuredClone(p),name:p.name+' copy'});
 if(a==='ren'){const n=prompt(tr('new_name'),p.name);if(n)p.name=n;}
 if(a==='cat'){const n=prompt(tr('category'),p.cat||'General');if(n)p.cat=n;}
 if(a==='del'&&confirm(tr('c_del')))P.splice(i,1);
 store('pm.presets',P);listPresets();};

/* ---------- Song library ---------- */
function songSnapshot(){
 return {bpm:Math.round(S.bpm),num:S.num,den:S.den,sub:S.sub,pattern:[...S.pattern],
  snd:{...S.snd},vol:{...S.vol},countIn:S.countIn};
}
function applySongSnapshot(d){
 if(running)stop();
 Object.assign(S,{bpm:d.bpm,num:d.num,den:d.den,sub:d.sub,pattern:Array.isArray(d.pattern)?[...d.pattern]:[1]});
 if(d.snd)S.snd={...S.snd,...d.snd};if(d.vol)S.vol={...S.vol,...d.vol};S.countIn=d.countIn||0;
 sync();persist();
}
function songSetupText(d){
 return `${d.bpm} BPM · ${d.num}/${d.den} · ${tr('sh_'+d.sub)}`;
}
function resetSongEditor(){
 $('#song-id').value='';$('#song-title').value='';$('#song-artist').value='';$('#song-notes').value='';
 $('#song-save').textContent=tr('song_save');$('#song-title').focus();listSongs();
}
function listSongs(){
 const all=LS('pm.songs',[]),songs=Array.isArray(all)?all:[];
 const query=$('#song-search').value.trim().toLocaleLowerCase();
 const visible=songs.filter(s=>`${s.title} ${s.artist||''} ${s.notes||''}`.toLocaleLowerCase().includes(query))
  .sort((a,b)=>(b.updatedAt||b.createdAt||0)-(a.updatedAt||a.createdAt||0));
 $('#song-count').textContent=songs.length;
 $('#song-snapshot').textContent=songSetupText(songSnapshot());
 const list=$('#song-list');list.innerHTML='';
 if(!visible.length){
  const empty=document.createElement('p');empty.className='song-empty';
  empty.textContent=songs.length?tr('song_no_results'):tr('song_empty');list.append(empty);return;
 }
 visible.forEach(song=>{
  const card=document.createElement('article');card.className='song-card';
  if(song.id===$('#song-id').value)card.classList.add('editing');
  const info=document.createElement('div');info.className='song-info';
  const title=document.createElement('h3');title.textContent=song.title;info.append(title);
  if(song.artist){const artist=document.createElement('p');artist.className='song-artist';artist.textContent=song.artist;info.append(artist);}
  if(song.notes){const notes=document.createElement('p');notes.className='song-note';notes.textContent=song.notes;info.append(notes);}
  const meta=document.createElement('div');meta.className='song-meta';
  const bpm=document.createElement('strong');bpm.textContent=song.data.bpm;meta.append(bpm);
  const unit=document.createElement('span');unit.textContent='BPM';meta.append(unit);
  const meter=document.createElement('span');meter.textContent=`${song.data.num}/${song.data.den}`;meta.append(meter);
  const sub=document.createElement('span');sub.textContent=tr('sh_'+song.data.sub);meta.append(sub);
  const actions=document.createElement('div');actions.className='song-actions';
  [['load','song_load'],['delete','song_delete']].forEach(([action,label])=>{
   const button=document.createElement('button');button.type='button';button.dataset.songAction=action;
   button.dataset.songId=song.id;button.textContent=tr(label);actions.append(button);
  });
  card.append(info,meta,actions);list.append(card);
 });
}
$('#song-save').onclick=()=>{
 const title=$('#song-title');if(!title.value.trim()){title.focus();title.reportValidity();return;}
 const songs=LS('pm.songs',[]),list=Array.isArray(songs)?songs:[];
 const now=Date.now(),id=$('#song-id').value||`${now}-${Math.random().toString(36).slice(2,8)}`;
 const previous=list.find(s=>s.id===id);
 const song={id,title:title.value.trim(),artist:$('#song-artist').value.trim(),notes:$('#song-notes').value.trim(),
  data:songSnapshot(),createdAt:previous?.createdAt||now,updatedAt:now};
 const index=list.findIndex(s=>s.id===id);if(index<0)list.unshift(song);else list[index]=song;
 store('pm.songs',list);$('#song-id').value=id;$('#song-save').textContent=tr('song_update');listSongs();
};
$('#song-clear').onclick=resetSongEditor;
$('#song-search').oninput=listSongs;
$('#song-list').onclick=e=>{
 const button=e.target.closest('button[data-song-action]');if(!button)return;
 const songs=LS('pm.songs',[]),list=Array.isArray(songs)?songs:[],index=list.findIndex(s=>s.id===button.dataset.songId);
 if(index<0)return;
 const song=list[index];
 if(button.dataset.songAction==='load'){
  $('#song-id').value=song.id;$('#song-title').value=song.title;$('#song-artist').value=song.artist||'';$('#song-notes').value=song.notes||'';
  $('#song-save').textContent=tr('song_update');applySongSnapshot(song.data);showTab('metronome');
 }
 if(button.dataset.songAction==='delete'&&confirm(tr('song_delete_confirm'))){
  list.splice(index,1);store('pm.songs',list);if($('#song-id').value===song.id)resetSongEditor();listSongs();
 }
};

/* ---------- Init ---------- */
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&running&&!paused&&ctx.state==='suspended')ctx.resume();});
document.addEventListener('dblclick',e=>e.preventDefault());
applyTheme();build();
let pwaPrompt=null;
const pwaInstall=$('#pwa-install');
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();
 pwaPrompt=e;
 pwaInstall.hidden=false;
});
pwaInstall.onclick=async()=>{
 if(pwaPrompt){
  pwaPrompt.prompt();
  await pwaPrompt.userChoice;
  pwaPrompt=null;
  pwaInstall.hidden=true;
 }else if(isIos&&!isStandalone){
  alert(tr('pwa_ios'));
 }else if(location.protocol==='file:'){
  alert(tr('pwa_local'));
 }else{
  alert(tr('pwa_browser'));
 }
};
const isIos=/iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone=window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
if(isIos&&!isStandalone)pwaInstall.hidden=false;
window.addEventListener('appinstalled',()=>{pwaPrompt=null;pwaInstall.hidden=true;});
if('serviceWorker'in navigator)navigator.serviceWorker.register('service-worker.js').catch(()=>{});
