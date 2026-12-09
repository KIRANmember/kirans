(() => {
  if (document.getElementById("kiran-ai-launcher")) return;
  const style = document.createElement("style");
  style.textContent = `
    #kiran-ai-launcher{position:fixed;right:24px;bottom:24px;z-index:9998;border:0;border-radius:999px;padding:15px 20px;background:#26764e;color:#fff;font:700 15px system-ui;box-shadow:0 8px 28px #173f2d35;cursor:pointer}
    #kiran-ai-panel{position:fixed;right:24px;bottom:88px;z-index:9999;width:min(390px,calc(100vw - 28px));height:min(590px,calc(100vh - 120px));display:none;flex-direction:column;background:#fff;border:1px solid #cfe0d5;border-radius:18px;box-shadow:0 18px 60px #173f2d30;overflow:hidden;color:#163829;font:14px system-ui}
    #kiran-ai-panel.open{display:flex}#kiran-ai-head{padding:16px;background:#edf7ef;border-bottom:1px solid #d6e8db;display:flex;justify-content:space-between;align-items:center}
    #kiran-ai-head strong{font-size:17px}#kiran-ai-head small{display:block;color:#587363;margin-top:3px}
    #kiran-ai-close{border:0;background:transparent;font-size:24px;cursor:pointer;color:#315b43}
    #kiran-ai-disclaimer{margin:12px;padding:10px;border-radius:10px;background:#fff8e7;color:#6c5623;font-size:11px;line-height:1.45}
    #kiran-ai-messages{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
    .kiran-ai-msg{max-width:88%;padding:10px 12px;border-radius:13px;white-space:pre-wrap;line-height:1.5;overflow-wrap:anywhere}
    .kiran-ai-user{align-self:flex-end;background:#e1f1e6;color:#17452d;border:1px solid #b9d9c3}.kiran-ai-bot{align-self:flex-start;background:#f0f6f1;color:#1c3d2b}
    #kiran-ai-form{padding:12px;border-top:1px solid #e1ece4;display:flex;gap:8px}
    #kiran-ai-input{min-width:0;flex:1;resize:none;border:1px solid #b8d4c2;border-radius:10px;padding:10px;font:inherit;background:#fff!important;color:#173d2b!important;-webkit-text-fill-color:#173d2b;caret-color:#26764e; color-scheme:light;}
    #kiran-ai-send{border:0;border-radius:10px;padding:0 15px;background:#26764e;color:white;font-weight:700;cursor:pointer}
    #kiran-ai-input::placeholder{color:#66796d!important;opacity:1}#kiran-ai-input:focus{outline:3px solid #a9d9b9;outline-offset:1px}#kiran-ai-send:disabled{opacity:.5;cursor:not-allowed}
    @media(max-width:520px){#kiran-ai-launcher{right:14px;bottom:14px}#kiran-ai-panel{right:10px;bottom:76px;height:min(72vh,590px)}}
  `;
  document.head.append(style);
  const launcher = document.createElement("button");
  launcher.id = "kiran-ai-launcher"; launcher.type = "button"; launcher.textContent = "✚  Ask Kiran AI";
  const panel = document.createElement("section"); panel.id = "kiran-ai-panel"; panel.setAttribute("aria-label","Kiran AI health assistant");
  panel.innerHTML = '<header id="kiran-ai-head"><div><strong>Kiran AI</strong><small>Your health information companion</small></div><button id="kiran-ai-close" type="button" aria-label="Close chat">×</button></header><div id="kiran-ai-disclaimer"><strong>Prototype privacy notice:</strong> This free-tier demo sends the text you type to Google Gemini, where it may be used to improve Google products. Do not enter names, contact details, medicine lists, diagnoses, symptoms tied to your identity, or other private health information. Not for medical decisions or emergencies.</div><div id="kiran-ai-messages" aria-live="polite"><div class="kiran-ai-msg kiran-ai-bot">Hello! I can help explain general health topics and prepare questions for a healthcare professional. What would you like to understand?</div></div><form id="kiran-ai-form"><textarea id="kiran-ai-input" rows="2" maxlength="1600" placeholder="Ask a general health question…" required></textarea><button id="kiran-ai-send" type="submit">Send</button></form>';
  document.body.append(launcher,panel);
  const messagesEl=panel.querySelector("#kiran-ai-messages"), input=panel.querySelector("#kiran-ai-input"), send=panel.querySelector("#kiran-ai-send");
  const history=[];
  const add=(text,role)=>{const el=document.createElement("div");el.className="kiran-ai-msg "+(role==="user"?"kiran-ai-user":"kiran-ai-bot");el.textContent=text;messagesEl.append(el);messagesEl.scrollTop=messagesEl.scrollHeight;};
  launcher.onclick=()=>panel.classList.add("open");
  panel.querySelector("#kiran-ai-close").onclick=()=>panel.classList.remove("open");
  panel.querySelector("#kiran-ai-form").onsubmit=async(e)=>{
    e.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;
    if(!window.supabase||!window.PILLMATE_SUPABASE_URL||!window.PILLMATE_SUPABASE_ANON_KEY){add("The dashboard connection is not ready. Refresh and sign in again.","assistant");return;}
    send.disabled=true;input.value="";add(text,"user");history.push({role:"user",content:text});
    const pending=document.createElement("div");pending.className="kiran-ai-msg kiran-ai-bot";pending.textContent="Thinking…";messagesEl.append(pending);messagesEl.scrollTop=messagesEl.scrollHeight;
    try{
      const client=window.supabase.createClient(window.PILLMATE_SUPABASE_URL,window.PILLMATE_SUPABASE_ANON_KEY);
      const {data:{session},error:sessionError}=await client.auth.getSession();
      if(sessionError||!session)throw new Error("Please sign in again to use Kiran AI.");
      const {data,error}=await client.functions.invoke("website-health-chat",{body:{messages:history.slice(-12)}});
      if(error){let detail="Kiran AI is temporarily unavailable. Please try again.";try{const response=error.context;if(response&&typeof response.clone==="function"){const payload=await response.clone().json();if(payload?.error)detail=payload.error;}}catch{}throw new Error(detail);}if(!data||typeof data.reply!=="string")throw new Error(data?.error||"No response received.");
      pending.remove();history.push({role:"assistant",content:data.reply});add(data.reply,"assistant");
    }catch(err){pending.remove();add(err?.message||"Kiran AI is temporarily unavailable. Please try again.","assistant");}
    finally{send.disabled=false;input.focus();}
  };
})();