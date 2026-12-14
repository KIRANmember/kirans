# MemoryMate mobile app

A focused medication companion for the PillMate box and PillStrap band.

## App scope

- Supabase email/password sign-in
- Add and view medicines, dose quantities, reminder times and drawer assignment
- View recorded dose history
- SOS flow: request foreground location, prepare an SMS with a Google Maps location link for saved emergency contacts, then open the phone dialer for 112
- Device screen for the intended connection flow: PillStrap band ↔ ESP-NOW ↔ PillMate box ↔ Wi-Fi ↔ app/cloud

## Device integration status

The mobile UI describes the agreed device architecture. Live pairing, Wi-Fi provisioning, schedule delivery and device-reported dose events are not implemented yet. Those require inspection of the existing ESP32 firmware and its message format. The app does not claim a device is connected until a real handshake is implemented.

The box should retain its latest valid schedule locally and queue dose events while offline; this needs to be implemented and verified in the box firmware.

## Local development

1. Install Node.js LTS.
2. Run `npm install` in this folder.
3. Copy `.env.example` to `.env`.
4. Add the Supabase project URL and publishable key. Never put a service-role or secret key in the mobile app.
5. Install EAS CLI and sign in to your Expo account (`npm install -g eas-cli`, then `eas login`).
6. From this folder, link the project once with `eas build:configure` if prompted, then build the installable APK with `eas build --platform android --profile preview`.
7. Download the APK from the EAS build page and install it on your Android phone. Expo Go is not the intended user testing workflow.

## Emergency SOS

The SOS button requests foreground location only when the user activates it. It prepares an SMS containing a Google Maps link for emergency contacts saved on the device; the user must review and send the SMS. After the SMS composer is closed, MemoryMate opens the phone dialer for 112. A standard phone call does not guarantee that GPS coordinates are delivered to the 112 operator. The feature requires location permission, an available SMS app, and mobile/network service. It is not a replacement for the official 112 India emergency system.

## Backend

The app uses the existing Supabase project and existing medication and dose-log tables. It does not create, alter, or delete database objects. Row Level Security remains responsible for user data isolation.

## Current limitations

- Medication schedules currently use the existing fixed daily reminder-time fields.
- Dose history displays records already written to the database; device-originated event ingestion is pending firmware integration.
- Device status is informational until the real box handshake and sync protocol are implemented.
