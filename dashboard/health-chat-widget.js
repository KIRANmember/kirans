(() => {
  if (document.getElementById("kiran-ai-launcher")) return;
  const style=document.createElement("style");
  style.textContent="#kiran-ai-launcher{position:fixed;right:26px;bottom:26px;z-index:9998;width:76px;height:76px;border:0;border-radius:50%;padding:0;background:radial-gradient(circle at 32% 25%,#d7fff0 0%,#70c9a4 22%,#26764e 62%,#123d2d 100%);box-shadow:0 0 0 9px #26764e18,0 10px 35px #173f2d45;cursor:pointer;animation:kiranOrbFloat 3.2s ease-in-out infinite;color:#fff;font:700 11px system-ui;text-shadow:0 1px 5px #123d2d;display:grid;place-items:center}"+
  "#kiran-ai-launcher:before{content:'';position:absolute;inset:-9px;border:1px solid #55a98266;border-radius:50%;animation:kiranOrbPulse 2.8s ease-out infinite}"+
  "#kiran-ai-panel{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;flex-direction:column;gap:24px;background:radial-gradient(ellipse at 50% 42%,#f2faf4 0%,#e7f2eb 46%,#dcebe2 100%);color:#173d2b;font:15px system-ui;overflow:hidden}"+
  "#kiran-ai-panel.open{display:flex}#kiran-ai-head{position:absolute;top:0;left:0;right:0;padding:22px 26px;display:flex;justify-content:space-between;align-items:center}#kiran-ai-head strong{font-size:20px}#kiran-ai-head small{display:block;color:#587363;margin-top:4px}"+
  "#kiran-ai-close{border:0;background:#ffffffa8;border-radius:50%;width:42px;height:42px;font-size:26px;cursor:pointer;color:#315b43}"+
  "#kiran-ai-disclaimer{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(430px,calc(100vw - 36px));padding:22px;border-radius:20px;background:#fffdf3;box-shadow:0 18px 60px #173f2d25;color:#66562d;font-size:13px;line-height:1.55;z-index:3}"+
  "#kiran-ai-disclaimer label{display:flex;gap:9px;align-items:flex-start;margin-top:14px;font-weight:650;color:#3c513f}"+
  "#kiran-ai-orb{position:relative;width:clamp(170px,34vw,260px);height:clamp(170px,34vw,260px);border:0;border-radius:50%;cursor:pointer;background:radial-gradient(circle at 34% 27%,#f0fff8 0%,#a6e6c9 12%,#58b98d 32%,#26764e 61%,#123d2d 100%);box-shadow:inset -18px -22px 45px #092c2080,inset 14px 13px 35px #ffffff80,0 0 35px #4eaa7c66,0 0 95px #4eaa7c40;animation:kiranOrbFloat 4s ease-in-out infinite;transition:transform .25s,filter .25s}"+
  "#kiran-ai-orb:before,#kiran-ai-orb:after{content:'';position:absolute;border:1px solid #4a9b7166;border-radius:50%;inset:-14px;animation:kiranOrbPulse 3s ease-out infinite}#kiran-ai-orb:after{inset:-29px;animation-delay:1.1s}"+
  "#kiran-ai-panel.listening #kiran-ai-orb{filter:saturate(1.3) brightness(1.12);transform:scale(1.04);animation:kiranOrbFloat 1.5s ease-in-out infinite,kiranOrbGlow 1.3s ease-in-out infinite alternate}"+
  "#kiran-ai-panel.speaking #kiran-ai-orb{filter:hue-rotate(14deg) brightness(1.18);animation:kiranOrbFloat 1.1s ease-in-out infinite,kiranOrbGlow 1s ease-in-out infinite alternate}"+
  "#kiran-ai-orb-label{font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#2f6448}#kiran-ai-status{min-height:28px;text-align:center;font-size:17px;color:#254c36}#kiran-ai-transcript{width:min(620px,calc(100vw - 40px));min-height:28px;max-height:100px;overflow:auto;text-align:center;color:#557161;font-size:14px;line-height:1.5}"+
  "#kiran-ai-speak{position:absolute;bottom:22px;left:24px;color:#587363;font-size:12px}#kiran-ai-speak input{accent-color:#26764e}#kiran-ai-disclaimer[hidden]{display:none!important}"+
  "@keyframes kiranOrbFloat{0%,100%{translate:0 0}50%{translate:0 -9px}}@keyframes kiranOrbPulse{0%{transform:scale(.94);opacity:.7}100%{transform:scale(1.12);opacity:0}}@keyframes kiranOrbGlow{from{box-shadow:inset -18px -22px 45px #092c2080,inset 14px 13px 35px #ffffff80,0 0 45px #4eaa7c88,0 0 110px #4eaa7c55}to{box-shadow:inset -18px -22px 45px #092c2080,inset 14px 13px 35px #ffffff80,0 0 70px #4eaa7cbb,0 0 145px #4eaa7c88}}"+
  "@media(max-width:520px){#kiran-ai-launcher{right:18px;bottom:18px;width:68px;height:68px}#kiran-ai-head{padding:18px}#kiran-ai-status{font-size:15px}#kiran-ai-speak{bottom:14px;left:16px}}";
  document.head.append(style);
  const launcher=document.createElement("button");launcher.id="kiran-ai-launcher";launcher.type="button";launcher.setAttribute("aria-label","Open Kiran AI voice assistant");launcher.innerHTML='<span>✦</span>';
  const panel=document.createElement("section");panel.id="kiran-ai-panel";panel.setAttribute("aria-label","Kiran AI voice assistant");
  panel.innerHTML='<header id="kiran-ai-head"><div><strong>Kiran AI</strong><small>Your medication and wellness companion</small></div><button id="kiran-ai-close" type="button" aria-label="Close assistant">×</button></header><div id="kiran-ai-disclaimer"><strong>Before we begin</strong><br>Your saved medication schedule and recent dose records may be securely shared with our AI provider to answer your questions. Kiran can provide general health information, but it is not a doctor. For medicine decisions, consult your doctor or pharmacist.<label><input id="kiran-ai-consent" type="checkbox"> I agree to use my saved medication records with Kiran AI.</label></div><button id="kiran-ai-orb" type="button" aria-label="Tap to speak to Kiran"></button><div id="kiran-ai-orb-label">KIRAN AI</div><div id="kiran-ai-status">Tap the orb and start talking</div><div id="kiran-ai-transcript" aria-live="polite"></div><div id="kiran-ai-speak"><label><input id="kiran-ai-voice-replies" type="checkbox" checked> Speak replies aloud</label></div>';
  document.body.append(launcher,panel);
  const orb=panel.querySelector("#kiran-ai-orb"),statusEl=panel.querySelector("#kiran-ai-status"),transcriptEl=panel.querySelector("#kiran-ai-transcript"),voiceReplies=panel.querySelector("#kiran-ai-voice-replies"),consent=panel.querySelector("#kiran-ai-consent"),disclaimer=panel.querySelector("#kiran-ai-disclaimer");
  const history=[];let client=null,recognition=null,listening=false,voiceFinal=false,speaking=false,waiting=false;
  const setStatus=t=>{statusEl.textContent=t;};
  const clean=t=>String(t).replace(/\*\*(.*?)\*\*/g,"$1").replace(/^\s*\*\s+/gm,"• ").replace(/\*/g,"");
  const speak=text=>{if(!voiceReplies.checked||!("speechSynthesis"in window)){setStatus("Tap the orb to speak again");return;}window.speechSynthesis.cancel();speaking=true;panel.classList.add("speaking");setStatus("Kiran is speaking…");const u=new SpeechSynthesisUtterance(clean(text));u.lang="en-IN";u.rate=.96;u.onend=()=>{speaking=false;panel.classList.remove("speaking");if(panel.classList.contains("open"))setStatus("Tap the orb to continue talking");};window.speechSynthesis.speak(u);};
  const stopListening=()=>{listening=false;panel.classList.remove("listening");};
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(SR){recognition=new SR();recognition.lang="en-IN";recognition.interimResults=true;recognition.continuous=false;recognition.onstart=()=>{voiceFinal=false;listening=true;panel.classList.add("listening");setStatus("Listening…");};recognition.onresult=e=>{let finalText="",interim="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal){finalText+=t;voiceFinal=true;}else interim+=t;}transcriptEl.textContent=(finalText||interim).trim();};recognition.onerror=e=>{voiceFinal=false;stopListening();setStatus(e.error==="not-allowed"?"Please allow microphone access in your browser.":"I couldn't hear that. Tap the orb to try again.");};recognition.onend=()=>{stopListening();if(voiceFinal&&transcriptEl.textContent.trim())handleQuestion(transcriptEl.textContent.trim());else if(!waiting&&!speaking&&panel.classList.contains("open"))setStatus("Tap the orb to speak");};}
  function startVoiceAssistant(){if(!recognition){setStatus("Voice input isn't supported here. Please use Chrome.");return;}if(listening||waiting||speaking)return;transcriptEl.textContent="";try{recognition.start();}catch(_){setStatus("Tap the orb to speak");}}
  launcher.onclick=()=>{panel.classList.add("open");if(!localStorage.getItem("kiran-ai-voice-consent")){disclaimer.hidden=false;setStatus("Please review and accept to begin");}else{disclaimer.hidden=true;startVoiceAssistant();}};
  panel.querySelector("#kiran-ai-close").onclick=()=>{panel.classList.remove("open");if(listening&&recognition)recognition.stop();if("speechSynthesis"in window)window.speechSynthesis.cancel();speaking=false;panel.classList.remove("speaking");};
  consent.addEventListener("change",()=>{if(consent.checked){localStorage.setItem("kiran-ai-voice-consent","yes");disclaimer.hidden=true;startVoiceAssistant();}});
  orb.onclick=()=>{if(!localStorage.getItem("kiran-ai-voice-consent")){disclaimer.hidden=false;setStatus("Please accept the privacy notice first");return;}if(listening){recognition.stop();return;}startVoiceAssistant();};
  async function getClient(){if(!window.supabase||!window.PILLMATE_SUPABASE_URL||!window.PILLMATE_SUPABASE_ANON_KEY)throw new Error("The dashboard connection is not ready. Refresh and sign in again.");if(!client)client=window.supabase.createClient(window.PILLMATE_SUPABASE_URL,window.PILLMATE_SUPABASE_ANON_KEY);const {data,error}=await client.auth.getSession();if(error||!data.session)throw new Error("Please sign in again to use Kiran AI.");return client;}
  async function markDoseFromStatement(text){
    if(!/\b(i took|i have taken|mark|record|log)\b/i.test(text))return null;
    const db=await getClient(),{data:{session}}=await db.auth.getSession();
    const {data:meds,error}=await db.from("medications").select("id,medicine_name,reminder_times").eq("user_id",session.user.id).eq("active",true);
    if(error)throw new Error("I couldn't load your medicines to record that dose.");
    const q=text.toLowerCase(),med=meds.find(m=>q.includes(String(m.medicine_name).toLowerCase()));
    if(!med)return {reply:"Which saved medicine did you take? Tell me its name and I’ll ask you to confirm the dose before recording it."};
    const now=new Date(),times=(med.reminder_times||[]).filter(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t));
    if(!times.length)return {reply:"I found "+med.medicine_name+", but it has no saved reminder time. Please update its schedule before recording a dose."};
    const candidates=times.map(t=>{const [h,m]=t.split(":").map(Number),dt=new Date(now);dt.setHours(h,m,0,0);return dt;}).filter(dt=>dt<=now).sort((a,b)=>b-a);
    if(!candidates.length)return {reply:"None of the saved reminder times for "+med.medicine_name+" has passed yet today. I haven’t recorded a dose. If you took it early, please use the dose history to select the correct scheduled time."};
    const scheduled=candidates[0];
    if(!window.confirm("Confirm that you took "+med.medicine_name+" for the "+scheduled.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})+" dose today? This will save it as TAKEN."))return {reply:"No change made. I haven't marked the dose as taken."};
    const {error:saveError}=await db.from("medication_dose_logs").upsert({user_id:session.user.id,medication_id:med.id,scheduled_at:scheduled.toISOString(),status:"taken",confirmed_by:session.user.id,confirmed_at:new Date().toISOString()},{onConflict:"medication_id,scheduled_at"});
    if(saveError)throw new Error("I couldn't save the dose confirmation: "+saveError.message);
    return {reply:"Done — I've recorded "+med.medicine_name+" as taken for "+scheduled.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})+" today. Your dose history is updated."};
  }
  async function handleQuestion(text){
    if(!text||waiting)return;waiting=true;setStatus("Checking your medication records…");
    try{
      const localAction=await markDoseFromStatement(text);
      if(localAction){const reply=localAction.reply;history.push({role:"user",content:text},{role:"assistant",content:reply});transcriptEl.textContent=reply;speak(reply);return;}
      const db=await getClient();
      history.push({role:"user",content:text});
      const {data,error}=await db.functions.invoke("website-health-chat",{body:{messages:history.slice(-12),localTime:new Date().toString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}});
      if(error){let detail="Kiran AI is temporarily unavailable. Please try again.";try{const response=error.context;if(response&&typeof response.clone==="function"){const payload=await response.clone().json();if(payload?.error)detail=payload.error;}}catch{}throw new Error(detail);}
      if(!data||typeof data.reply!=="string")throw new Error(data?.error||"No response received.");
      history.push({role:"assistant",content:data.reply});transcriptEl.textContent=clean(data.reply);speak(data.reply);
    }catch(err){transcriptEl.textContent=err?.message||"Kiran AI is temporarily unavailable.";setStatus("Something went wrong");}
    finally{waiting=false;}
  }
})();