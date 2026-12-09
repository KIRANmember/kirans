# Kiran AI — website prototype setup

This branch adds a floating Kiran AI chat panel to the existing authenticated dashboard and a Supabase Edge Function that calls Gemini.

## Important privacy limitation

This uses the Gemini Developer API free tier. Google's current pricing page states that free-tier content may be used to improve Google products. Therefore this prototype must use synthetic/non-identifying prompts only. It does not read or send medication records, dose logs, patient profile data, or device data to Gemini. Do not launch it for real patient health conversations until privacy, regulatory, provider-contract, and data-processing requirements have been reviewed and an appropriate paid/enterprise arrangement is selected.

## Setup

1. Create a Gemini API key in Google AI Studio: https://aistudio.google.com/app/apikey
2. Add it as a Supabase Edge Function secret named `GEMINI_API_KEY`. Never put it in website JavaScript, GitHub, or a public environment variable.
3. Optionally set `GEMINI_MODEL` to a model enabled for your project. Default: `gemini-2.5-flash`.
4. Deploy `supabase/functions/website-health-chat/index.ts` with JWT verification enabled.
5. Open the dashboard while signed in and test only with fictional/general non-identifying prompts.

The Edge Function verifies the caller's Supabase session and sends only the recent chat text to Gemini. It does not query the user's medication database. Conversation history is kept in browser memory only and is not saved to Supabase.

## Health-safety behavior

The assistant provides general educational information only. It must not diagnose, prescribe, alter medication instructions, or claim to have accessed medical records. It directs emergency symptoms to local emergency services.

## Test

- Signed-out invocation is rejected.
- Signed-in general non-identifying prompt returns a reply.
- No Gemini key is present in browser source or network payload.
- No medication/profile/dose data is read or transmitted.
