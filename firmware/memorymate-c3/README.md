# MemoryMate ESP32-C3 beeper controller

1. Install the ESP32 board package in Arduino IDE.
2. Copy `Config.h` and `Secrets.example.h` into this sketch folder; rename the secrets copy to `Secrets.h`.
3. Set the phone hotspot credentials in `Secrets.h`.
4. Select the correct ESP32-C3 board and port, compile and upload.
5. Open Serial Monitor at 115200 baud and confirm the C3 IP. The S3 Config.h expects `10.43.107.65`; if this differs, update C3_IP in the S3 Config.h.
6. The C3 exposes `POST /beep/start`, `POST /beep/stop`, and `GET /api/status`.

Pins retained from the supplied C3 Config.h: beeper 1 on GPIO 1 and beeper 2 on GPIO 2.
