# MemoryMate direct ESP32 integration

This folder contains a staged firmware implementation based on the S3 and C3 source files supplied by the project owner.

## Architecture

- ESP32-S3 is the main controller: four servos, PIR sensor, schedule storage, local HTTP API.
- ESP32-C3 is the beeper controller: two beeper outputs and HTTP start/stop endpoints.
- Android phone runs MemoryMate and creates the Wi-Fi hotspot.
- The app sends the phone's current epoch time and the active medication schedules directly to the S3.

## Important hardware safety

The configured starting positions are 70 degrees open and 140 degrees closed for each drawer. Keep the drawer mechanism clear and verify these positions physically on each drawer before relying on automatic dispensing. The app also pre-fills these values in Drawer calibration; save them to the S3.

The current implementation treats PIR as a motion event only. It does not infer that medicine was swallowed. The app must still ask the user to confirm a dose.

## Arduino IDE setup

1. Open the S3 sketch in `memorymate-s3/MemoryMate_S3.ino`.
2. Install the Arduino library **ArduinoJson 6.x** and **ESP32Servo**.
3. Copy `Config.h` and `Secrets.example.h` into the sketch folder; rename the secrets copy to `Secrets.h`.
4. Replace the placeholder hotspot credentials in `Secrets.h`. Do not upload that file to GitHub.
5. Select the correct ESP32-S3 board and port, compile, then upload.
6. Open Serial Monitor at 115200 baud. Note the S3 IP address printed after it joins the phone hotspot.
7. Repeat for the C3 sketch in `memorymate-c3/MemoryMate_C3.ino`, using its own `Config.h` and `Secrets.h`. Confirm the C3 receives the expected address `10.43.107.65`; if the hotspot assigns a different address, update `C3_IP` in the S3 Config.h and re-upload the S3.

## App connection

In MemoryMate > Device, enter the S3 IP address printed in its Serial Monitor (not the C3 address), tap Connect, then Sync schedules. Assign each medicine to drawer 1–4 before syncing. Unassigned medicines are not sent to the box.

The S3 API uses:
- `GET /api/status`
- `POST /api/time`
- `POST /api/schedules`
- `POST /api/calibration`
- `POST /api/servo?index=0..3&angle=0..180`
- `POST /api/reminder/start` and `/api/reminder/stop`

## First power-on test

Do not rely on automatic dispensing until:
- both boards join the same phone hotspot;
- the S3 status reports Wi-Fi connected and time synced after app sync;
- all four drawer angles have been physically calibrated and saved;
- each drawer has been manually tested with the mechanism clear;
- the beeper start/stop and PIR-close sequence has been tested repeatedly.

The first release intentionally does not decrement pill stock automatically or mark a dose as taken from PIR motion. Those actions require a separate, explicit confirmation flow.
