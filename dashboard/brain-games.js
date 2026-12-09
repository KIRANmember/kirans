(()=>{
const choices=document.getElementById("brain-game-choices"),area=document.getElementById("brain-game-area"),report=document.getElementById("brain-wellness-report"),history=document.getElementById("brain-game-history");
if(!choices||!area||!report||!history)return;
const STORE="memorymate_brain_game_reports_v1";
const wordsPool=["garden","river","lantern","pencil","orange","window","planet","button","forest","ticket","mirror","candle","basket","cloud","bridge","coffee"];
let game=null,startedAt=0,sequence=[],wordSet=[],roundTimer=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle=a=>[...a].sort(()=>Math.random()-.5);
const readHistory=()=>{try{return JSON.parse(localStorage.getItem(STORE)||"[]")}catch{return []}};
const saveHistory=items=>{try{localStorage.setItem(STORE,JSON.stringify(items.slice(0,10)))}catch{}};
const showHistory=()=>{const items=readHistory();history.innerHTML=items.length?items.map(x=>'<article class="brain-history-item"><strong>'+esc(x.name)+'</strong><span>'+esc(x.date)+'</span><span>'+x.score+'% · '+x.correct+'/'+x.total+' correct</span></article>').join(""):'<p class="muted">Your completed game reports will appear here on this device.</p>';};
const startClock=()=>{startedAt=Date.now()};
const finish=(name,skill,correct,total,tip)=>{
 const seconds=Math.max(1,Math.round((Date.now()-startedAt)/1000)),score=Math.round(correct/total*100);
 const summary=score>=80?"You completed most of this activity accurately.":score>=50?"You worked through a useful practice challenge.":"You gave the activity a try — practice is about taking part, not chasing a score.";
 const entry={name,score,correct,total,seconds,date:new Date().toLocaleString()};
 const items=readHistory();items.unshift(entry);saveHistory(items);showHistory();report.hidden=false;
 report.innerHTML='<div class="brain-report-head"><h3>Your '+esc(name)+' wellness report</h3><span class="brain-score">'+score+'%</span></div><div class="brain-report-stats"><div><strong>'+correct+'/'+total+'</strong><span>Correct</span></div><div><strong>'+seconds+' sec</strong><span>Time taken</span></div><div><strong>'+esc(skill)+'</strong><span>Skill practised</span></div></div><p>'+summary+'</p><p><strong>Gentle suggestion:</strong> '+esc(tip)+'</p><p class="muted">This is a summary of this game session only. It is not a measure of your brain health or a medical assessment.</p><button type="button" class="submit" id="brain-play-again">Play another game</button>';
 document.getElementById("brain-play-again").onclick=()=>{report.hidden=true;area.innerHTML='<p class="muted">Choose a game above to begin another activity.</p>';};
 area.innerHTML='<p class="brain-complete">Game completed! Your report is ready below.</p>';
};
const cancelTimer=()=>{if(roundTimer){clearTimeout(roundTimer);roundTimer=null}};
const begin=kind=>{
 cancelTimer();game=kind;report.hidden=true;startClock();
 if(kind==="number"){
  const length=4+Math.floor(Math.random()*3);sequence=Array.from({length},()=>Math.floor(Math.random()*10)).join("");
  area.innerHTML='<h3>Number recall</h3><p>Remember this number. It will disappear in a few seconds.</p><div class="brain-number" id="brain-number">'+sequence+'</div><p class="muted">Take your time to remember it.</p>';
  roundTimer=setTimeout(()=>{area.innerHTML='<h3>Number recall</h3><label for="brain-answer">Enter the number you remember</label><input id="brain-answer" class="brain-answer" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Type the number"><button type="button" class="submit" id="brain-submit">Check answer</button>';document.getElementById("brain-submit").onclick=()=>{const answer=document.getElementById("brain-answer").value.replace(/\D/g,"");let correct=0;for(let i=0;i<Math.min(answer.length,sequence.length);i++)if(answer[i]===sequence[i])correct++;finish("Number recall","Working memory",correct,sequence.length,"Try repeating a short number sequence once or twice, then recall it without looking.");};},4500);
 }else if(kind==="words"){
  wordSet=shuffle(wordsPool).slice(0,5);
  area.innerHTML='<h3>Word recall</h3><p>Remember these five words. They will disappear in a few seconds.</p><div class="brain-word-list">'+wordSet.map(w=>'<span>'+esc(w)+'</span>').join("")+'</div><p class="muted">Read through them at a comfortable pace.</p>';
  roundTimer=setTimeout(()=>{area.innerHTML='<h3>Word recall</h3><label for="brain-answer">Type the words you remember, separated by commas</label><textarea id="brain-answer" class="brain-answer" rows="3" placeholder="Enter the words you remember"></textarea><button type="button" class="submit" id="brain-submit">Check recall</button>';document.getElementById("brain-submit").onclick=()=>{const answer=document.getElementById("brain-answer").value.toLowerCase().split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);const correct=wordSet.filter(w=>answer.includes(w)).length;finish("Word recall","Recall",correct,wordSet.length,"Try grouping words into a little story or picture to make them easier to remember.");};},6000);
 }else if(kind==="pattern"){
  sequence=Array.from({length:5},()=>Math.floor(Math.random()*9));
  area.innerHTML='<h3>Pattern memory</h3><p>Watch the tiles light up, then repeat the same order.</p><div class="brain-grid" id="brain-grid">'+Array.from({length:9},(_,i)=>'<button type="button" disabled data-tile="'+i+'" aria-label="Tile '+(i+1)+'"></button>').join("")+'</div><p class="muted" id="brain-pattern-status">Watch the pattern…</p>';
  let step=0;const flash=()=>{if(step>=sequence.length){const grid=document.getElementById("brain-grid");grid.querySelectorAll("button").forEach(b=>b.disabled=false);document.getElementById("brain-pattern-status").textContent="Now tap the five tiles in the same order.";let taps=[];grid.onclick=e=>{const b=e.target.closest("button[data-tile]");if(!b||taps.length>=sequence.length)return;const n=Number(b.dataset.tile);taps.push(n);b.classList.add("chosen");if(taps.length===sequence.length){const correct=taps.filter((v,i)=>v===sequence[i]).length;finish("Pattern memory","Visual attention",correct,sequence.length,"Look for a simple route or shape in the pattern before repeating it.");}};return;}const b=document.querySelector('[data-tile="'+sequence[step]+'"]');if(b)b.classList.add("lit");roundTimer=setTimeout(()=>{if(b)b.classList.remove("lit");step++;roundTimer=setTimeout(flash,350);},650);};roundTimer=setTimeout(flash,500);
 }
};
choices.addEventListener("click",e=>{const b=e.target.closest("[data-game]");if(!b)return;begin(b.dataset.game)});
showHistory();
const style=document.createElement("style");
style.textContent=[
"#brain-games .game-choice-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:18px 0}",
"#brain-games .game-choice{display:flex;flex-direction:column;gap:6px;text-align:left;padding:16px;border:1px solid #c9dfd1;border-radius:13px;background:#f4faf6;color:#194b35;cursor:pointer;font:inherit}",
"#brain-games .game-choice strong{font-size:16px}#brain-games .game-choice span{font-size:13px;color:#557363}",
"#brain-games .brain-game-area,#brain-games .brain-report{margin-top:14px;padding:18px;border:1px solid #d7e5dc;border-radius:14px;background:#fbfdfb}",
"#brain-games .brain-number{font-size:34px;letter-spacing:9px;font-weight:800;text-align:center;padding:24px;color:#185d40}",
"#brain-games .brain-word-list{display:flex;flex-wrap:wrap;gap:9px;margin:18px 0}",
"#brain-games .brain-word-list span{padding:9px 13px;background:#e8f4ec;border-radius:9px;font-weight:700;color:#20563d}",
"#brain-games .brain-answer{display:block;width:100%;box-sizing:border-box;padding:12px;border:1px solid #b8d4c2;border-radius:10px;font:inherit;margin:10px 0 14px;color:#173d2b;background:white}",
"#brain-games .brain-grid{display:grid;grid-template-columns:repeat(3,minmax(54px,76px));gap:9px;justify-content:center;margin:18px auto}",
"#brain-games .brain-grid button{height:65px;border:1px solid #b8d4c2;border-radius:12px;background:#edf5ef;cursor:pointer}",
"#brain-games .brain-grid button.lit{background:#23764f;box-shadow:0 0 0 4px #d6ebdc}",
"#brain-games .brain-grid button.chosen{background:#b7dfc4;border:2px solid #23764f}",
"#brain-games .brain-report-head{display:flex;justify-content:space-between;align-items:center;gap:10px}",
"#brain-games .brain-score{font-size:24px;font-weight:800;color:#23764f}",
"#brain-games .brain-report-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}",
"#brain-games .brain-report-stats div{background:#eef6f0;padding:12px;border-radius:10px;display:flex;flex-direction:column;gap:3px}",
"#brain-games .brain-report-stats strong{font-size:18px;color:#194b35}",
"#brain-games .brain-report-stats span,.brain-history-item span{font-size:12px;color:#5c7465}",
"#brain-games .brain-history{margin-top:20px}",
"#brain-games .brain-history-item{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:11px 0;border-bottom:1px solid #e4eee7}"
].join("\n");
document.head.appendChild(style);
})();