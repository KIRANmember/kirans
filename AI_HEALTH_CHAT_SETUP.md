# MemoryMate AI Health Chat — setup

This feature is isolated on `feature/ai-health-chatbot`. It does not edit `mobile/App.tsx`, shared authentication, database policies, or existing medication/device code.

## What's included

- `mobile/features/health/HealthChatScreen.tsx`: React Native chat screen.
- `supabase/functions/health-chat/index.ts`: authenticated Supabase Edge Function that calls the OpenAI Responses API.
- Conversation history is stored locally on the signed-in device using the existing AsyncStorage dependency. It is scoped by Supabase user ID and is not uploaded to a new database table.

## Backend secrets

Set these secrets in the Supabase project used by MemoryMate:

- `OPENAI_API_KEY`: OpenAI API key. Keep this only in Supabase Edge Function secrets.
- `OPENAI_MODEL`: optional model override; defaults to `gpt-4.1-mini`.

The function also uses the standard `SUPABASE_URL` and `SUPABASE_ANON_KEY` Edge Function environment values. The mobile app does not receive the OpenAI key or any service-role key.

Deploy from the repository root:

```bash
supabase secrets set OPENAI_API_KEY=your_key_here
supabase secrets set OPENAI_MODEL=gpt-4.1-mini
supabase functions deploy health-chat
```

Do not commit real keys to GitHub, put them in `mobile/.env`, or prefix them with `EXPO_PUBLIC_`.

## Connect the screen to the app

The existing app's `mobile/App.tsx` owns the current tab/navigation flow. The project instructions say not to independently modify that shared file. After the main developer approves a navigation entry, import the component:

```tsx
import HealthChatScreen from './features/health/HealthChatScreen';
```

Render it from the existing authenticated shell, passing the current user's ID:

```tsx
<HealthChatScreen userId={session.user.id} onBack={() => setTab('Home')} />
```

Use the app's agreed tab/navigation integration rather than adding a second navigation system.

## Safety and privacy notes

- The function requires a valid Supabase access token and validates the user before calling the AI provider.
- The OpenAI key remains server-side.
- The function limits requests to 16 recent messages and 2,000 characters per message.
- Provider request storage is disabled with `store: false`.
- The chat screen explains that responses are general information, not diagnosis or medication instructions.
- Urgent symptoms should be handled by local emergency services or in-person care, not by waiting for a chatbot.
- Local conversation history remains on the device until the user clears it or removes app data. A future cross-device history feature needs a separately reviewed database design and RLS policies; this branch intentionally does not change them.

## Test checklist

1. Sign in to MemoryMate in the existing Expo app.
2. Deploy the `health-chat` Edge Function and configure the backend secrets.
3. Open the new screen through an approved navigation entry.
4. Send a general health-information question and confirm a response arrives.
5. Close and reopen the screen; verify local history reloads.
6. Clear history and verify it disappears.
7. Sign out and sign in as another user; verify that user's local conversation is separate.
8. Try without a valid session and confirm the backend rejects the request.
9. Confirm no OpenAI key appears in app bundles, logs, or client environment variables.

This is an initial feature implementation, not a clinically validated medical service. Review privacy, moderation, abuse controls, provider terms, and production monitoring before release.
