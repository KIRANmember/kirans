(()=>{
const init=()=>{
 const root=document.getElementById("brain-game-choices"),area=document.getElementById("brain-game-area"),report=document.getElementById("brain-wellness-report"),history=document.getElementById("brain-game-history");
 if(!root||!area||!report||!history)return;
 const STORE="memorymate_brain_game_reports_v1";
 const wordPool=["garden","river","lantern","pencil","orange","window","planet","button","forest","ticket","mirror","candle","basket","cloud","bridge","coffee","mountain","silver","journey","pocket","bottle","sunshine","library","harbour","rainbow","compass","bicycle","whisper","meadow","diamond","blanket","strawberry","thunder","keyboard","calendar","feather","island","camera","marble","rocket","violet","tunnel","notebook","waterfall","seashell","backpack","sunflower","triangle","painting","kitchen","starlight","footprint","pineapple","chocolate","envelope","butterfly","headphones","snowflake","telescope","adventure"];
 let session=null,timer=null,roundToken=0;
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const read=()=>{try{return JSON.parse(localStorage.getItem(STORE)||"[]")}catch(_){return[]}};
 const refresh=()=>{const rows=read();history.innerHTML=rows.length?rows.map(x=>{const total=Number(x.total)||0,correct=Number(x.correct)||0,rounds=Number(x.rounds)||0,started=Number(x.startedRounds)||rounds,accuracy=Number.isFinite(Number(x.accuracy))?Math.max(0,Math.min(100,Number(x.accuracy))):(total?Math.round(correct/total*100):null),date=x.date||"Previous session",summary=rounds?rounds+" completed rounds · "+(accuracy===null?"Not scored":accuracy+"% accuracy"):started?started+" round started · Not scored":"No rounds completed";return '<article class="brain-history-item"><strong>'+esc(x.name||"Brain game")+'</strong><span>'+esc(date)+'</span><span>'+summary+'</span></article>'}).join(""):'<p class="muted">Your completed game reports will appear here on this device.</p>'};
 const shuffle=a=>[...a].sort(()=>Math.random()-.5);
 const stats=()=>'<div class="brain-session-stats"><span><b>'+session.rounds+'</b> rounds</span><span><b>'+session.correct+'/'+session.total+'</b> correct</span><span><b>Level '+session.level+'</b> reached</span></div>';
 const setArea=html=>{area.innerHTML=html;};
 const updateProgress=()=>{const el=document.getElementById("brain-session-progress");if(el)el.innerHTML=stats()};
 const stopTimer=()=>{if(timer){clearTimeout(timer);clearInterval(timer);timer=null}};
 const quit=()=>{
  if(!session)return;
  stopTimer();roundToken++;
  const elapsed=Math.max(1,Math.round((Date.now()-session.started)/1000)),accuracy=session.total?Math.round(session.correct/session.total*100):0;
  const entry={name:session.name,rounds:session.rounds,startedRounds:session.startedRounds||session.rounds,correct:session.correct,total:session.total,accuracy:session.total?accuracy:null,level:session.level,seconds:elapsed,date:new Date().toLocaleString()};
  const rows=read();rows.unshift(entry);try{localStorage.setItem(STORE,JSON.stringify(rows.slice(0,10)))}catch(_){}
  refresh();report.hidden=false;
  report.innerHTML='<h3>Your '+esc(session.name)+' wellness report</h3><h2>'+accuracy+'% accuracy</h2>'+stats()+'<p><strong>Time played:</strong> '+Math.floor(elapsed/60)+' min '+(elapsed%60)+' sec</p><p>You completed '+session.rounds+' rounds and reached level '+session.level+'. Each round became more challenging as you continued.</p><p><strong>Wellness note:</strong> This report summarises only this game session. It is not a measure of brain health and is not a medical or cognitive assessment.</p><button type="button" class="submit" id="brain-session-again">Play again</button>';
  session=null;setArea('<p class="brain-complete">Session ended. Your report is ready below.</p>');
  document.getElementById("brain-session-again").addEventListener("click",()=>{report.hidden=true;setArea('<p class="muted">Choose a game above to begin a new session.</p>')});
 };
 const controls=()=>'<div class="brain-session-toolbar"><span id="brain-session-progress">'+stats()+'</span><button type="button" class="brain-quit" id="brain-quit">Quit &amp; view report</button></div>';
 const bindQuit=()=>{const b=document.getElementById("brain-quit");if(b)b.addEventListener("click",quit)};
 const beginRound=()=>{
  if(!session)return;
  stopTimer();const token=++roundToken;session.level++;const level=session.level;
  if(session.kind==="number"){
   const length=Math.min(3+level,40),seq=Array.from({length},()=>Math.floor(Math.random()*10)).join("");
   const displayMs=Math.max(1800,5000-Math.floor(level/3)*250);
   setArea(controls()+'<h3>Number recall · Level '+level+'</h3><p>Remember this sequence. It disappears in '+(displayMs/1000).toFixed(1)+' seconds.</p><div class="brain-number">'+esc(seq)+'</div>');
   bindQuit();timer=setTimeout(()=>{if(token!==roundToken||!session)return;setArea(controls()+'<h3>Number recall · Level '+level+'</h3><p>Enter as many digits as you can remember, in the correct order.</p><input id="brain-answer" class="brain-answer" inputmode="numeric" autocomplete="off" maxlength="40" placeholder="Type the number"><button type="button" class="submit" id="brain-submit">Submit round</button>');bindQuit();document.getElementById("brain-submit").addEventListener("click",()=>{const v=document.getElementById("brain-answer").value.replace(/\D/g,"");let n=0;for(let i=0;i<Math.min(v.length,seq.length);i++)if(v[i]===seq[i])n++;session.correct+=n;session.total+=seq.length;session.rounds++;updateProgress();nextRound("Number sequence: "+n+" of "+seq.length+" digits matched.");});},displayMs);
  }else if(session.kind==="words"){
   const count=Math.min(3+level,wordPool.length),selected=shuffle(wordPool).slice(0,count),displayMs=Math.max(2500,6500-Math.floor(level/3)*300);
   setArea(controls()+'<h3>Word recall · Level '+level+'</h3><p>Remember these '+count+' words. They disappear in '+(displayMs/1000).toFixed(1)+' seconds.</p><div class="brain-word-list">'+selected.map(w=>'<span>'+esc(w)+'</span>').join("")+'</div>');
   bindQuit();timer=setTimeout(()=>{if(token!==roundToken||!session)return;setArea(controls()+'<h3>Word recall · Level '+level+'</h3><p>Type the words you remember, separated by commas.</p><textarea id="brain-answer" class="brain-answer" rows="3" placeholder="Enter remembered words"></textarea><button type="button" class="submit" id="brain-submit">Submit round</button>');bindQuit();document.getElementById("brain-submit").addEventListener("click",()=>{const v=document.getElementById("brain-answer").value.toLowerCase().split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);const n=selected.filter(w=>v.includes(w)).length;session.correct+=n;session.total+=selected.length;session.rounds++;updateProgress();nextRound("Words recalled: "+n+" of "+selected.length+".");});},displayMs);
  }else{
   const length=Math.min(3+level,100),seq=Array.from({length},()=>Math.floor(Math.random()*9)),flashMs=Math.max(180,650-Math.floor(level/2)*35);let step=0,taps=[];
   setArea(controls()+'<h3>Pattern memory · Level '+level+'</h3><p>Watch the '+length+'-tile sequence, then repeat it in order.</p><div class="brain-grid">'+Array.from({length:9},(_,i)=>'<button type="button" disabled data-t="'+i+'" aria-label="Tile '+(i+1)+'"></button>').join("")+'</div><p id="brain-pattern-status">Watch the pattern…</p>');
   bindQuit();const grid=area.querySelector(".brain-grid");const flash=()=>{if(token!==roundToken||!session)return;if(step>=seq.length){grid.querySelectorAll("button").forEach(b=>b.disabled=false);area.querySelector("#brain-pattern-status").textContent="Your turn — repeat the sequence.";grid.addEventListener("click",e=>{const tile=e.target.closest("[data-t]");if(!tile||taps.length>=seq.length)return;const value=Number(tile.dataset.t);taps.push(value);tile.classList.add("chosen");if(taps.length===seq.length){const n=taps.filter((v,i)=>v===seq[i]).length;session.correct+=n;session.total+=seq.length;session.rounds++;updateProgress();nextRound("Pattern tiles matched: "+n+" of "+seq.length+".");}});return;}const tile=grid.querySelector('[data-t="'+seq[step]+'"]');tile.classList.add("lit");timer=setTimeout(()=>{tile.classList.remove("lit");step++;timer=setTimeout(flash,Math.max(120,300-Math.floor(level/3)*15));},flashMs);};timer=setTimeout(flash,450);
  }
 };
 const nextRound=message=>{
  if(!session)return;const accuracy=session.total?Math.round(session.correct/session.total*100):0;
  setArea(controls()+'<p class="brain-round-feedback">'+esc(message)+'</p><p>Session accuracy so far: <strong>'+accuracy+'%</strong>. The next round will be harder.</p><button type="button" class="submit" id="brain-next">Next level</button>');
  bindQuit();document.getElementById("brain-next").addEventListener("click",beginRound);
 };
 root.querySelectorAll("[data-game]").forEach(b=>b.addEventListener("click",()=>{
  if(session)return;
  report.hidden=true;session={kind:b.dataset.game,name:b.dataset.game==="number"?"Number recall":b.dataset.game==="words"?"Word recall":"Pattern memory",started:Date.now(),level:0,rounds:0,startedRounds:0,correct:0,total:0};
  beginRound();
 }));
 refresh();
 const style=document.createElement("style");style.textContent=[
 "#brain-games .brain-session-toolbar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px}",
 "#brain-games .brain-session-stats{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;color:#557363}",
 "#brain-games .brain-session-stats b{color:#194b35;font-size:16px}",
 "#brain-games .brain-quit{background:#fff;border:1px solid #b65b51;color:#963d35;border-radius:9px;padding:9px 12px;font-weight:700;cursor:pointer}",
 "#brain-games .brain-number{font-size:clamp(25px,6vw,42px);letter-spacing:5px;overflow-wrap:anywhere;text-align:center;padding:22px 5px;color:#185d40;font-weight:800}",
 "#brain-games .brain-word-list{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}",
 "#brain-games .brain-word-list span{background:#e8f4ec;padding:8px 11px;border-radius:8px;color:#20563d;font-weight:700}",
 "#brain-games .brain-answer{display:block;width:100%;box-sizing:border-box;padding:12px;border:1px solid #b8d4c2;border-radius:10px;font:inherit;margin:12px 0;color:#173d2b;background:#fff}",
 "#brain-games .brain-grid{display:grid;grid-template-columns:repeat(3,minmax(48px,72px));gap:8px;justify-content:center;margin:18px auto}",
 "#brain-games .brain-grid button{height:60px;border:1px solid #b8d4c2;border-radius:11px;background:#edf5ef;cursor:pointer}",
 "#brain-games .brain-grid button.lit{background:#23764f;box-shadow:0 0 0 4px #d6ebdc}",
 "#brain-games .brain-grid button.chosen{background:#b7dfc4;border:2px solid #23764f}",
 "#brain-games .brain-round-feedback{font-weight:700;color:#23764f}",
 "#brain-games .brain-history-item{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #e4eee7}"
 ].join("\n");document.head.appendChild(style);
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();