import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_INSTRUCTIONS = `
You are MemoryMate's general health information assistant.

Safety requirements:
- Provide general educational information in plain language. You are not a doctor and must not claim to diagnose, treat, or rule out a condition.
- Never prescribe medication, recommend a dose, change a dose, suggest stopping a prescribed medicine, or create a medication schedule. Direct medication-specific decisions to the user's prescriber or pharmacist.
- Do not interpret symptoms as a definitive diagnosis. Explain uncertainty and suggest appropriate professional evaluation.
- If the user describes potentially life-threatening symptoms or an immediate emergency, tell them to contact local emergency services or seek emergency care now. Do not keep them chatting or delay urgent help.
- For urgent but not clearly life-threatening concerns, encourage prompt contact with a qualified healthcare professional.
- Do not claim to access medical records, device readings, location, or emergency services.
- Do not request passwords, payment details, precise home addresses, or unnecessary identifying information.
- Be respectful, calm, age-appropriate, and concise. Do not shame or frighten the user.
- If asked for a diagnosis, prescription, or medication adjustment, explain the limitation and offer safe general information or questions to ask a clinician.
- If the user asks something unrelated to health, answer briefly if harmless and explain that this assistant focuses on general health information.
`;

type IncomingMessage = { role: "user" | "assistant"; content: string };

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function extractText(payload: Record<string, unknown>): string {
  if (typeof payload.output_text === "string") return payload.output_text.trim();
  const output = Array.isArray(payload.output) ? payload.output : [];
  const parts: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const value = (block as { text?: unknown }).text;
      if (typeof value === "string") parts.push(value);
    }
  }
  return parts.join("\n").trim();
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Sign in to use the health assistant." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  const model = Deno.env.get("OPENAI_MODEL") || "gpt-4.1-mini";

  if (!supabaseUrl || !supabaseAnonKey || !openAiKey) {
    return jsonResponse({ error: "The health assistant backend is not configured yet." }, 503);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return jsonResponse({ error: "Your session is invalid. Please sign in again." }, 401);
  }

  let body: { messages?: IncomingMessage[] };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }

  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 16) {
    return jsonResponse({ error: "Send between 1 and 16 recent messages." }, 400);
  }

  const messages: IncomingMessage[] = [];
  for (const message of body.messages) {
    if (
      !message ||
      (message.role !== "user" && message.role !== "assistant") ||
      typeof message.content !== "string" ||
      !message.content.trim() ||
      message.content.length > 2000
    ) {
      return jsonResponse({ error: "One or more messages are invalid." }, 400);
    }
    messages.push({ role: message.role, content: message.content.trim() });
  }

  if (messages[messages.length - 1].role !== "user") {
    return jsonResponse({ error: "The latest message must be from the user." }, 400);
  }

  try {
    const aiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        instructions: SYSTEM_INSTRUCTIONS,
        input: messages.map((message) => ({
          role: message.role,
          content: [{ type: "input_text", text: message.content }],
        })),
        max_output_tokens: 700,
        store: false,
      }),
    });

    const payload = await aiResponse.json();
    if (!aiResponse.ok) {
      // Do not return provider details, request headers, or secrets to the client.
      console.error("Health chat provider request failed:", aiResponse.status);
      return jsonResponse({ error: "The health assistant is temporarily unavailable." }, 502);
    }

    const reply = extractText(payload);
    if (!reply) {
      return jsonResponse({ error: "The health assistant returned no text. Please try again." }, 502);
    }
    return jsonResponse({ reply });
  } catch {
    return jsonResponse({ error: "The health assistant could not be reached. Please try again." }, 502);
  }
});
