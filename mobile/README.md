# MemoryMate mobile app

React Native + Expo starter for the MemoryMate medication companion app.

## Current foundation

- White-and-blue medical interface
- Email/password sign-in and sign-up through the existing Supabase Auth project
- Persistent mobile auth session
- Home overview backed by the signed-in user's medication records
- Medication list and add-medication flow
- Weekly dose history with taken / missed / skipped caregiver confirmations
- Device and profile sections reserved for the existing dashboard workflows

## Setup

1. Install Node.js LTS and the Expo Go app on your Android phone.
2. From this folder, install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env`.
4. In Supabase Project Settings, copy the Project URL and the **publishable** key into the two environment variables. Never put a service-role or secret key in this app.
5. Start the app:

   ```bash
   npx expo start
   ```

6. Scan the QR code with Expo Go.

## Backend

This app uses the existing Supabase project and existing tables. It does not create, alter, or delete database objects. Row Level Security remains responsible for user data isolation.

## Next implementation stages

1. Complete medication scheduling parity (alternate/weekly/custom days, hourly interval, courses and drawer assignment).
2. Device Wi-Fi setup and robust ESP32 sync.
3. Voice recording, WAV conversion and secure voice-reminder storage.
4. Refill workflows, caregiver preferences and alert status.
5. Reporting, accessibility and production release hardening.

## Important

Dose status is not inferred from opening a drawer or motion detection. A dose is marked taken only when a user or authorised caregiver confirms it.
