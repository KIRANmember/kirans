import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins=new Set(["https://thekiran.in","https://www.thekiran.in","http://localhost:8888"]);
const reply=(body:unknown,status=200,origin="")=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":allowedOrigins.has(origin)?origin:"https://thekiran.in","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-cron-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const parts=(d:Date,tz:string)=>Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d).map(x=>[x.type,x.value])) as Record<string,string>;
const dayNo=(s:string)=>({Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[s]??0);
const dateIn=(d:Date,tz:string)=>{const p=parts(d,tz);return `${p.year}-${p.month}-${p.day}`;};
const plusDays=(s:string,n:number)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const monday=(s:string)=>plusDays(s,-((new Date(s+"T12:00:00Z").getUTCDay()+6)%7));
function localInstant(s:string,time:string,tz:string){const [y,m,d]=s.split("-").map(Number),[h,mi]=time.split(":").map(Number),target=Date.UTC(y,m-1,d,h,mi);let g=target;for(let i=0;i<3;i++){const p=parts(new Date(g),tz);g+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);}return new Date(g);}
async function reportData(db:any,uid:string,tz:string){
 const now=new Date(),end=dateIn(now,tz),start=plusDays(end,-6);
 const {data:meds,error:me}=await db.from("medications").select("id,medicine_name,reminder_times,pills_remaining,total_pills").eq("user_id",uid).eq("active",true);
 if(me)throw new Error("Could not read medication list.");
 const from=localInstant(start,"00:00",tz),{data:logs,error:le}=await db.from("medication_dose_logs").select("medication_id,scheduled_at,status").eq("user_id",uid).gte("scheduled_at",new Date(from.getTime()-3600000).toISOString()).lte("scheduled_at",new Date(now.getTime()+60000).toISOString()).limit(500);
 if(le)throw new Error("Could not read dose history.");
 const lm=new Map((logs||[]).map((x:any)=>[x.medication_id+"|"+new Date(x.scheduled_at).toISOString(),x.status])),doses:any[]=[];
 for(const m of meds||[])for(let i=0;i<7;i++)for(const t of m.reminder_times||[]){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))continue;const dt=localInstant(plusDays(start,i),t,tz);if(dt<=now)doses.push({medicine:m.medicine_name,status:lm.get(m.id+"|"+dt.toISOString())||"unconfirmed"});}
 const counts={scheduled:doses.length,taken:doses.filter(x=>x.status==="taken").length,missed:doses.filter(x=>x.status==="missed").length,skipped:doses.filter(x=>x.status==="skipped").length,unconfirmed:doses.filter(x=>x.status==="unconfirmed").length};
 const n=counts.taken+counts.missed,lowStock=(meds||[]).filter((m:any)=>+m.pills_remaining<=Math.ceil(+m.total_pills*.1)).map((m:any)=>({medicine:m.medicine_name,remaining:m.pills_remaining}));
 return {period:{start,end},counts,recordedAdherencePercent:n?Math.round(counts.taken/n*100):null,lowStock,medications:(meds||[]).map((m:any)=>({medicine:m.medicine_name,reminders:m.reminder_times,pillsRemaining:m.pills_remaining}))};
}
async function sendReport(to:string,subject:string,data:any){
 const key=Deno.env.get("GEMINI_API_KEY"),model=Deno.env.get("GEMINI_MODEL")||"gemini-3.5-flash-lite",resend=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("RESEND_FROM_EMAIL");
 if(!key||!resend||!from)throw new Error("AI or email delivery is not configured.");
 const prompt="Write a concise, supportive weekly medication-routine report using only these facts: "+JSON.stringify(data)+". Clearly distinguish confirmed taken, marked missed, skipped and unconfirmed. Missing logs mean unconfirmed, never infer taken or missed. Mention low stock and give 2 practical routine tips. No diagnosis, prescriptions or treatment changes. If data is limited, say so. Plain text, short headings, no asterisks.";
 const ai=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:.2,maxOutputTokens:650}})});
 const a=await ai.json();if(!ai.ok)throw new Error("AI report generation failed.");const narrative=a?.candidates?.[0]?.content?.parts?.map((x:any)=>x.text||"").join("\n").trim();if(!narrative)throw new Error("AI returned an empty report.");
 const summary=`Confirmed taken: ${data.counts.taken} | Marked missed: ${data.counts.missed} | Skipped: ${data.counts.skipped} | Unconfirmed: ${data.counts.unconfirmed}`;
 const html=`<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#29212d;line-height:1.65"><div style="background:#f1eaf5;padding:24px;border-radius:16px"><p style="color:#8058a2;letter-spacing:2px;font-size:11px">MEMORYMATE · WEEKLY REPORT</p><h1>Your medication routine</h1><p>${esc(data.period.start)} – ${esc(data.period.end)}</p></div><div style="padding:20px 5px"><p><b>${esc(summary)}</b></p><p>Recorded adherence: <b>${data.recordedAdherencePercent===null?"Not enough confirmed data":data.recordedAdherencePercent+"%"}</b></p><div>${esc(narrative).replace(/\n/g,"<br>")}</div><p style="font-size:12px;color:#777;margin-top:25px">This report summarises app records. A missing log does not prove a dose was missed, and a confirmation is not proof of ingestion. This is not a medical assessment. Do not change prescribed treatment based on this report.</p><p style="font-size:12px;color:#777">MemoryMate</p></div></div>`;
 const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${resend}`,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject,text:`MemoryMate weekly report\n${summary}\n\n${narrative}\n\nThis report summarises app records and is not a medical assessment.`,html})});
 const m=await mail.json().catch(()=>({}));if(!mail.ok)throw new Error("Email provider could not send the report.");return m.id||null;
}
async function sendForUser(db:any,uid:string,email:string,tz:string,test:boolean){
 const data=await reportData(db,uid,tz),subject=test?"Your MemoryMate weekly report preview":`Your MemoryMate weekly report · ${data.period.start} to ${data.period.end}`,messageId=await sendReport(email,subject,data);return {subject,messageId,data};
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("Origin")||"";
 if(req.method==="OPTIONS")return new Response("ok",{status:allowedOrigins.has(origin)?200:403,headers:{"Access-Control-Allow-Origin":allowedOrigins.has(origin)?origin:"https://thekiran.in","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-cron-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply({error:"Method not allowed."},405,origin);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!service)return reply({error:"Report service is not configured."},503,origin);
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const cron=req.headers.get("x-cron-token");
 if(cron){
  const {data:auth}=await db.from("weekly_report_cron_auth").select("token").eq("id",true).maybeSingle();if(!auth||auth.token!==cron)return reply({error:"Unauthorized."},401,origin);
  const {data:prefs,error}=await db.from("weekly_report_preferences").select("*").eq("enabled",true).not("consent_at","is",null);if(error)return reply({error:"Could not load preferences."},500,origin);
  let sent=0,failed=0;
  for(const p of prefs||[])try{
   const now=new Date(),local=parts(now,p.timezone);if(dayNo(local.weekday)!==p.day_of_week||+local.hour!==p.send_hour)continue;
   const week=monday(dateIn(now,p.timezone)),{data:existing}=await db.from("weekly_report_deliveries").select("id,status").eq("user_id",p.user_id).eq("week_start",week).maybeSingle();
   if(existing?.status==="sent"||existing?.status==="processing")continue;
   let deliveryId=existing?.id;
   if(existing){await db.from("weekly_report_deliveries").update({status:"processing",recipient_email:p.recipient_email,error_message:null,updated_at:new Date().toISOString()}).eq("id",deliveryId);}
   else{const {data:created,error:ce}=await db.from("weekly_report_deliveries").insert({user_id:p.user_id,week_start:week,recipient_email:p.recipient_email,status:"processing"}).select("id").single();if(ce)throw ce;deliveryId=created.id;}
   try{const r=await sendForUser(db,p.user_id,p.recipient_email,p.timezone,false);await db.from("weekly_report_deliveries").update({status:"sent",report_subject:r.subject,provider_message_id:r.messageId,sent_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",deliveryId);sent++;}
   catch(e){await db.from("weekly_report_deliveries").update({status:"failed",error_message:String(e.message||e).slice(0,400),updated_at:new Date().toISOString()}).eq("id",deliveryId);failed++;}
  }catch(e){console.error("Weekly report failed for",p.user_id,String(e));failed++;}
  return reply({ok:true,sent,failed},200,origin);
 }
 const auth=req.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";if(!token)return reply({error:"Sign in required."},401,origin);
 const {data:a,error:ae}=await db.auth.getUser(token),user=a?.user;if(ae||!user)return reply({error:"Session expired."},401,origin);
 const body=await req.json().catch(()=>null);if(!body||!["get_preferences","save_preferences","send_test"].includes(body.action))return reply({error:"Invalid action."},400,origin);
 if(body.action==="get_preferences"){
  const {data:preferences,error}=await db.from("weekly_report_preferences").select("recipient_email,enabled,day_of_week,send_hour,timezone,consent_at").eq("user_id",user.id).maybeSingle();if(error)return reply({error:"Could not load settings."},500,origin);
  const {data:deliveries}=await db.from("weekly_report_deliveries").select("week_start,status,sent_at,recipient_email").eq("user_id",user.id).order("created_at",{ascending:false}).limit(5);return reply({preferences,deliveries:deliveries||[]},200,origin);
 }
 if(body.action==="save_preferences"){
  const email=String(body.recipient_email||"").trim(),tz=String(body.timezone||"Asia/Kolkata"),day=Number(body.day_of_week),hour=Number(body.send_hour),enabled=body.enabled===true;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!Number.isInteger(day)||day<0||day>6||!Number.isInteger(hour)||hour<0||hour>23)return reply({error:"Enter a valid email and schedule."},400,origin);
  try{new Intl.DateTimeFormat("en",{timeZone:tz});}catch{return reply({error:"Invalid timezone."},400,origin);}
  if(enabled&&body.consent!==true)return reply({error:"Consent is required to enable email reports."},400,origin);
  const {error}=await db.from("weekly_report_preferences").upsert({user_id:user.id,recipient_email:email,enabled,day_of_week:day,send_hour:hour,timezone:tz,consent_at:enabled?new Date().toISOString():null,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(error)return reply({error:"Could not save settings."},500,origin);return reply({saved:true,enabled},200,origin);
 }
 const email=String(body.recipient_email||"").trim(),tz=String(body.timezone||"Asia/Kolkata");
 if(body.consent!==true)return reply({error:"Please confirm consent before sending a report email."},400,origin);
 if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)||email.length>254)return reply({error:"Enter a valid recipient email address."},400,origin);
 try{new Intl.DateTimeFormat("en",{timeZone:tz});}catch{return reply({error:"Invalid timezone."},400,origin);}
 try{const r=await sendForUser(db,user.id,email,tz,true);return reply({sent:true,to:email,subject:r.subject},200,origin);}catch(e){console.error("Test report error",String(e));return reply({error:e.message||"Could not send the test report."},502,origin);}
});
