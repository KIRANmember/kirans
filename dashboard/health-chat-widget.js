(() => {
  if (document.getElementById("kiran-ai-launcher")) return;
  const style=document.createElement("style");
  style.textContent="#kiran-ai-launcher{position:fixed;right:24px;bottom:24px;z-index:9998;border:0;border-radius:999px;padding:15px 20px;background:#26764e;color:#fff;font:700 15px system-ui;box-shadow:0 8px 28px #173f2d35;cursor:pointer}"+
  "#kiran-ai-panel{position:fixed;right:24px;bottom:88px;z-index:9999;width:min(410px,calc(100vw - 28px));height:min(640px,calc(100vh - 120px));display:none;flex-direction:column;background:#fff;border:1px solid #cfe0d5;border-radius:18px;box-shadow:0 18px 60px #173f2d30;overflow:hidden;color:#163829;font:14px system-ui}"+
  "#kiran-ai-panel.open{display:flex}#kiran-ai-head{padding:16px;background:#edf7ef;border-bottom:1px solid #d6e8db;display:flex;justify-content:space-between;align-items:center}"+
  "#kiran-ai-head strong{font-size:17px}#kiran-ai-head small{display:block;color:#587363;margin-top:3px}#kiran-ai-close{border:0;background:transparent;font-size:24px;cursor:pointer;color:#315b43}"+
  "#kiran-ai-disclaimer{margin:10px 12px;padding:9px 10px;border-radius:10px;background:#fff8e7;color:#6c5623;font-size:11px;line-height:1.45}"+
  "#kiran-ai-messages{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}.kiran-ai-msg{max-width:88%;padding:10px 12px;border-radius:13px;white-space:pre-wrap;line-height:1.5;overflow-wrap:anywhere}"+
  ".kiran-ai-user{align-self:flex-end;background:#e1f1e6;color:#17452d;border:1px solid #b9d9c3}.kiran-ai-bot{align-self:flex-start;background:#f0f6f1;color:#1c3d2b}"+
  "#kiran-ai-form{padding:12px;border-top:1px solid #e1ece4;display:flex;gap:7px;align-items:stretch}#kiran-ai-input{min-width:0;flex:1;resize:none;border:1px solid #b8d4c2;border-radius:10px;padding:10px;font:inherit;background:#fff!important;color:#173d2b!important;-webkit-text-fill-color:#173d2b;caret-color:#26764e;color-scheme:light}"+
  "#kiran-ai-send,#kiran-ai-mic{border:0;border-radius:10px;padding:0 13px;background:#26764e;color:white;font-weight:700;cursor:pointer}#kiran-ai-mic{background:#e5f3e9;color:#205c3e;border:1px solid #b8d4c2;font-size:18px;min-width:44px}#kiran-ai-mic.listening{background:#b8322a;color:#fff}"+
  "#kiran-ai-input::placeholder{color:#66796d!important;opacity:1}#kiran-ai-input:focus{outline:3px solid #a9d9b9;outline-offset:1px}#kiran-ai-send:disabled{opacity:.5;cursor:not-allowed}#kiran-ai-speak{padding:0 12px 10px;color:#587363;font-size:11px}.kiran-ai-action{align-self:flex-start;border:1px solid #26764e;background:#fff;color:#205c3e;border-radius:9px;padding:9px 12px;font-weight:800;cursor:pointer}@media(max-width:520px){#kiran-ai-launcher{right:14px;bottom:14px}#kiran-ai-panel{right:10px;bottom:76px;height:min(78vh,640px)}}";
  document.head.append(style);
  const launcher=document.createElement("button");launcher.id="kiran-ai-launcher";launcher.type="button";launcher.textContent="🎙 Talk to Kiran AI";
  const panel=document.createElement("section");panel.id="kiran-ai-panel";panel.setAttribute("aria-label","Kiran AI voice medication assistant");
  panel.innerHTML='<header id="kiran-ai-head"><div><strong>Kiran AI</strong><small>Your medication and wellness companion</small></div><button id="kiran-ai-close" type="button" aria-label="Close assistant">×</button></header><div id="kiran-ai-disclaimer"><strong>Privacy &amp; safety:</strong> When you use Kiran, your saved medicine schedule and recent dose records are read securely and sent to the configured AI provider to answer your question. A scheduled dose is not proof it was taken. Kiran does not diagnose or prescribe. Contact your doctor or pharmacist before starting or changing medicines.<label style="display:flex;gap:7px;align-items:flex-start;margin-top:9px"><input id="kiran-ai-consent" type="checkbox" style="margin-top:2px"> I agree to use my saved medication records with Kiran AI.</label></div><div id="kiran-ai-messages" aria-live="polite"><div class="kiran-ai-msg kiran-ai-bot">Hi! I can check your saved medicines and dose history. Tap the microphone and ask, “Have I taken my medicine today?”</div></div><div id="kiran-ai-speak"><label><input id="kiran-ai-voice-replies" type="checkbox" checked> Speak replies aloud</label></div><form id="kiran-ai-form"><textarea id="kiran-ai-input" rows="2" maxlength="1600" placeholder="Ask Kiran or use the microphone…" required></textarea><button id="kiran-ai-mic" type="button" title="Speak" aria-label="Start voice input">🎙</button><button id="kiran-ai-send" type="submit">Send</button></form>';
  document.body.append(launcher,panel);
  const messagesEl=panel.querySelector("#kiran-ai-messages"),input=panel.querySelector("#kiran-ai-input"),send=panel.querySelector("#kiran-ai-send"),mic=panel.querySelector("#kiran-ai-mic"),voiceReplies=panel.querySelector("#kiran-ai-voice-replies"),consent=panel.querySelector("#kiran-ai-consent");
  send.disabled=true;mic.disabled=true;consent.addEventListener("change",()=>{send.disabled=!consent.checked;mic.disabled=!consent.checked;if(consent.checked&&panel.classList.contains("open"))startVoiceAssistant();});
  const history=[];let client=null,recognition=null,listening=false,voiceFinal=false;
  const add=(text,role)=>{const el=document.createElement("div");el.className="kiran-ai-msg "+(role==="user"?"kiran-ai-user":"kiran-ai-bot");const displayText=role==="assistant"?String(text).replace(/\*\*(.*?)\*\*/g,"$1").replace(/^\s*\*\s+/gm,"• ").replace(/\*/g,""):text;el.textContent=displayText;messagesEl.append(el);messagesEl.scrollTop=messagesEl.scrollHeight;return el;};
  const speak=text=>{if(!voiceReplies.checked||!("speechSynthesis"in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang="en-IN";u.rate=.96;window.speechSynthesis.speak(u);};
  launcher.onclick=()=>{panel.classList.add("open");if(consent.checked)startVoiceAssistant();};
  panel.querySelector("#kiran-ai-close").onclick=()=>{panel.classList.remove("open");if(listening&&recognition)recognition.stop();if("speechSynthesis"in window)window.speechSynthesis.cancel();};
  const stopListening=()=>{listening=false;mic.classList.remove("listening");mic.textContent="🎙";};
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(SR){recognition=new SR();recognition.lang="en-IN";recognition.interimResults=true;recognition.continuous=false;recognition.onstart=()=>{voiceFinal=false;listening=true;mic.classList.add("listening");mic.textContent="■";};recognition.onresult=e=>{let finalText="",interim="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal){finalText+=t;voiceFinal=true;}else interim+=t;}input.value=(finalText||interim).trim();};recognition.onerror=()=>{voiceFinal=false;stopListening();};recognition.onend=()=>{stopListening();if(voiceFinal&&input.value.trim())panel.querySelector("#kiran-ai-form").requestSubmit();};}
  function startVoiceAssistant(){if(!recognition){add("Voice input is not supported in this browser. Please use Chrome or type your question.","assistant");return;}if(listening)return;try{recognition.start();}catch(_){stopListening();}}
  mic.onclick=()=>{if(!recognition){add("Voice input is not supported in this browser. Please use Chrome or type your question.","assistant");return;}if(listening){recognition.stop();return;}try{recognition.start();}catch(_){stopListening();}};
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
  panel.querySelector("#kiran-ai-form").onsubmit=async e=>{
    e.preventDefault();const text=input.value.trim();if(!consent.checked){add("Please agree to let Kiran use your saved medication records before continuing.","assistant");return;}if(!text||send.disabled)return;
    send.disabled=true;input.value="";add(text,"user");history.push({role:"user",content:text});
    const pending=add("Checking your medication records…","assistant");
    try{
      const localAction=await markDoseFromStatement(text);
      if(localAction){pending.remove();history.push({role:"assistant",content:localAction.reply});add(localAction.reply,"assistant");speak(localAction.reply);return;}
      const db=await getClient();
      const {data,error}=await db.functions.invoke("website-health-chat",{body:{messages:history.slice(-12),localTime:new Date().toString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}});
      if(error){let detail="Kiran AI is temporarily unavailable. Please try again.";try{const response=error.context;if(response&&typeof response.clone==="function"){const payload=await response.clone().json();if(payload?.error)detail=payload.error;}}catch{}throw new Error(detail);}
      if(!data||typeof data.reply!=="string")throw new Error(data?.error||"No response received.");
      pending.remove();history.push({role:"assistant",content:data.reply});add(data.reply,"assistant");speak(data.reply);
    }catch(err){pending.remove();add(err?.message||"Kiran AI is temporarily unavailable. Please try again.","assistant");}
    finally{send.disabled=!consent.checked;mic.disabled=!consent.checked;input.focus();}
  };
})();