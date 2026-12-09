import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set(["https://thekiran.in", "https://www.thekiran.in", "http://localhost:8888"]);
const SYSTEM_INSTRUCTION = `You are Kiran AI, a general health-information assistant for The Kiran.
Give clear, cautious, plain-language educational information. You are not a doctor.
Never diagnose, prescribe, recommend a dose, change or stop a medicine, or create a treatment plan.
For medicine-specific decisions, direct the person to their doctor or pharmacist.
If the user describes possible emergency symptoms, tell them to contact local emergency services or seek emergency care immediately; do not delay help.
Do not claim to have accessed medical records, medication schedules, devices, or emergency services.
Do not ask for identifying information. Keep answers concise and explain uncertainty.
This prototype does not have access to the user's medication schedule.`;

type ChatMessage = { role: "user" | "assistant"; content: string };
function respond(body: Record<string, unknown>, status = 200, origin = "") {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") || "";
  const corsOrigin = allowedOrigins.has(origin) ? origin : "";
  if (request.method === "OPTIONS") {
    if (!corsOrigin) return new Response("Origin not allowed", { status: 403 });
    return new Response("ok", { headers: {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    }});
  }
  if (!corsOrigin) return respond({ error: "Origin not allowed." }, 403);
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405, corsOrigin);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond({ error: "Please sign in to use Kiran AI." }, 401, corsOrigin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return respond({ error: "Kiran AI is not configured yet. Please try again later." }, 503, corsOrigin);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return respond({ error: "Your session has expired. Please sign in again." }, 401, corsOrigin);

  let body: { messages?: ChatMessage[] };
  try { body = await request.json(); } catch { return respond({ error: "Invalid request." }, 400, corsOrigin); }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 12) {
    return respond({ error: "Please send up to 12 recent messages." }, 400, corsOrigin);
  }
  const messages: ChatMessage[] = [];
  for (const item of body.messages) {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string" ||
        !item.content.trim() || item.content.length > 1600) {
      return respond({ error: "A message is invalid or too long." }, 400, corsOrigin);
    }
    messages.push({ role: item.role, content: item.content.trim() });
  }
  if (messages[messages.length - 1].role !== "user") return respond({ error: "The last message must be from you." }, 400, corsOrigin);

  try {
    const result = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 650, temperature: 0.3 },
      }),
    });
    const payload = await result.json();
    if (!result.ok) {
      console.error("Gemini request failed:", result.status, payload?.error?.message || "No provider message returned");
      return respond({ error: result.status === 404 ? "The AI model configured for Kiran AI is unavailable. Please try again shortly." : "Kiran AI is temporarily unavailable. Please try again." }, 502, corsOrigin);
    }
    const reply = payload?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "")
      .join("\n").trim();
    if (!reply) return respond({ error: "Kiran AI could not create a response. Please try again." }, 502, corsOrigin);
    return respond({ reply }, 200, corsOrigin);
  } catch {
    return respond({ error: "Kiran AI could not be reached. Please try again." }, 502, corsOrigin);
  }
});
