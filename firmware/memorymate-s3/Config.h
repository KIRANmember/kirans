#pragma once
#include "Secrets.h"

#define S3_HOSTNAME "memorymate-s3"
#define HTTP_PORT 80

// Keep the pin assignments from the supplied S3 firmware.
#define PIR_PIN 1
#define C3_IP "10.43.107.65"
#define C3_PORT 80
static const int SERVO_PINS[4] = {15, 16, 17, 18};
#define SERVO_MIN_US 1000
#define SERVO_MAX_US 2000
#define CAMERA_HEARTBEAT_TIMEOUT_MS 30000
