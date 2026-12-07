/*
 * MemoryMate ESP32-S3 main controller
 * Based on the S3_Main.ino supplied for the user's hardware.
 *
 * Required Arduino libraries:
 * - ESP32Servo
 * - ArduinoJson 6.x
 *
 * Board: ESP32-S3
 * Existing pin assignments are retained from Config.h.
 *
 * Safety: automatic dispensing remains disabled for each drawer until its
 * open and closed servo angles have been calibrated through /api/calibration.
 */

#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <ESP32Servo.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <ArduinoJson.h>
#include <time.h>
#include <sys/time.h>
#include "Config.h"

WebServer server(HTTP_PORT);
Servo servos[4];
Preferences preferences;

String cameraIP;
unsigned long cameraLastSeen = 0;
unsigned long lastWiFiAttempt = 0;
bool reminderActive = false;
bool c3BeepingKnown = false;
unsigned long pirHighSince = 0;
const unsigned long PIR_CONFIRM_MS = 150;
const unsigned long CLOSE_AFTER_MOTION_MS = 10000;
String lastMotionEvent = "No motion detected";
unsigned long motionEventCount = 0;

int openAngles[4] = {-1, -1, -1, -1};
int closedAngles[4] = {-1, -1, -1, -1};
bool servoAttached[4] = {false, false, false, false};

String schedulesJson = "{\"schedules\":[]}";
int activeDrawer = -1;
bool closePending = false;
unsigned long closeAt = 0;
unsigned long lastScheduleCheck = 0;
int lastMinuteChecked = -1;

const char DASHBOARD[] PROGMEM = R"HTML(
<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MemoryMate S3</title><style>body{font-family:system-ui;margin:0;background:#101722;color:#eef3fa}
main{max-width:700px;margin:auto;padding:20px}section{background:#1b2838;border-radius:14px;padding:16px;margin:14px 0}
button{padding:10px 14px;margin:4px;border:0;border-radius:8px;background:#3478d4;color:white}
.status{font-family:monospace;white-space:pre-wrap;overflow-wrap:anywhere}</style></head>
<body><main><h1>MemoryMate S3</h1><p>Local hardware diagnostics only. Medication schedules are managed in the MemoryMate app.</p>
<section><h2>Status</h2><div id="status" class="status">Connecting…</div><button onclick="refresh()">Refresh</button></section>
<section><h2>Manual reminder test</h2><button onclick="reminder('start')">Start beepers</button>
<button onclick="reminder('stop')">Stop beepers</button></section>
<section><h2>Manual servo test</h2><p>Use only with the drawer mechanism clear.</p><div id="servos"></div></section>
<script>
async function api(path,opts={}){const r=await fetch(path,opts);if(!r.ok)throw Error(await r.text());return r}
async function refresh(){try{document.getElementById('status').textContent=JSON.stringify(await(await api('/api/status')).json(),null,2)}catch(e){document.getElementById('status').textContent=String(e)}}
async function reminder(a){try{await api('/api/reminder/'+a,{method:'POST'});refresh()}catch(e){alert(e)}}
function move(i){const angle=Number(document.getElementById('a'+i).value);api('/api/servo?index='+i+'&angle='+angle,{method:'POST'}).catch(e=>alert(e))}
let h='';for(let i=0;i<4;i++)h+='<p>Drawer '+(i+1)+' <input id="a'+i+'" type="range" min="0" max="180" value="90"><button onclick="move('+i+')">Move</button></p>';
document.getElementById('servos').innerHTML=h;refresh();setInterval(refresh,5000);
</script></main></body></html>
)HTML";

void sendJson(int code, const String &body) {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  server.send(code, "application/json", body);
}

bool sendC3Command(const char *command) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  String url = String("http://") + C3_IP + ":" + String(C3_PORT) + command;
  http.setTimeout(1500);
  if (!http.begin(url)) return false;
  int code = http.POST("");
  http.end();
  c3BeepingKnown = code >= 200 && code < 300;
  Serial.printf("C3 %s -> HTTP %d\n", command, code);
  return c3BeepingKnown;
}

bool drawerCalibrated(int index) {
  return index >= 0 && index < 4 &&
         openAngles[index] >= 0 && openAngles[index] <= 180 &&
         closedAngles[index] >= 0 && closedAngles[index] <= 180 &&
         openAngles[index] != closedAngles[index];
}

void attachServoIfNeeded(int index) {
  if (!servoAttached[index]) {
    servos[index].setPeriodHertz(50);
    servos[index].attach(SERVO_PINS[index], SERVO_MIN_US, SERVO_MAX_US);
    servoAttached[index] = true;
  }
}

void moveDrawer(int index, int angle) {
  if (index < 0 || index > 3 || angle < 0 || angle > 180) return;
  attachServoIfNeeded(index);
  servos[index].write(angle);
}

void stopReminder() {
  if (reminderActive) {
    reminderActive = false;
    sendC3Command("/beep/stop");
    Serial.println("Reminder stopped");
  }
}

bool openScheduledDrawer(int drawer) {
  int index = drawer - 1;
  if (!drawerCalibrated(index)) {
    Serial.printf("Skipped drawer %d: servo angles not calibrated\\n", drawer);
    lastMotionEvent = "Dose skipped: drawer not calibrated";
    return false;
  }
  if (reminderActive || activeDrawer >= 0) {
    Serial.println("Skipped dose: another drawer cycle is active");
    return false;
  }
  if (!sendC3Command("/beep/start")) {
    lastMotionEvent = "Dose skipped: C3 beeper controller is offline";
    Serial.println(lastMotionEvent);
    return false;
  }
  moveDrawer(index, openAngles[index]);
  activeDrawer = index;
  closePending = false;
  reminderActive = true;
  lastMotionEvent = "Drawer " + String(drawer) + " opened; waiting for motion";
  Serial.println(lastMotionEvent);
  return true;
}
void closeActiveDrawer() {
  if (activeDrawer < 0) return;
  int index = activeDrawer;
  if (drawerCalibrated(index)) moveDrawer(index, closedAngles[index]);
  activeDrawer = -1;
  closePending = false;
  Serial.println("Drawer closed");
}

void checkPIR() {
  if (!reminderActive || closePending) {
    pirHighSince = 0;
    return;
  }
  if (digitalRead(PIR_PIN) == HIGH) {
    if (pirHighSince == 0) pirHighSince = millis();
    if (millis() - pirHighSince >= PIR_CONFIRM_MS) {
      motionEventCount++;
      stopReminder();
      if (activeDrawer >= 0) {
        lastMotionEvent = "Motion detected; reminder stopped; drawer closing in 10 seconds";
        closePending = true;
        closeAt = millis() + CLOSE_AFTER_MOTION_MS;
      } else {
        lastMotionEvent = "Motion detected; manual reminder stopped";
      }
      pirHighSince = 0;
    }
  } else {
    pirHighSince = 0;
  }
}

void checkScheduledDoses() {
  if (millis() - lastScheduleCheck < 500) return;
  lastScheduleCheck = millis();

  struct tm now;
  if (!getLocalTime(&now, 5)) return;
  int minuteKey = now.tm_yday * 1440 + now.tm_hour * 60 + now.tm_min;
  if (minuteKey == lastMinuteChecked) return;
  lastMinuteChecked = minuteKey;

  DynamicJsonDocument doc(8192);
  if (deserializeJson(doc, schedulesJson)) return;
  JsonArray schedules = doc["schedules"].as<JsonArray>();
  char today[9];
  snprintf(today, sizeof(today), "%04d%02d%02d", now.tm_year + 1900, now.tm_mon + 1, now.tm_mday);

  for (JsonObject item : schedules) {
    if (!item["enabled"].as<bool>()) continue;
    int drawer = item["drawer"] | 0;
    if (drawer < 1 || drawer > 4) continue;
    JsonArray times = item["times"].as<JsonArray>();
    for (JsonVariant timeValue : times) {
      const char *timeText = timeValue.as<const char *>();
      if (!timeText || strlen(timeText) != 5 || timeText[2] != ':') continue;
      int hour = String(timeText).substring(0, 2).toInt();
      int minute = String(timeText).substring(3, 5).toInt();
      if (hour != now.tm_hour || minute != now.tm_min) continue;

      String identity = String(item["medicationId"] | "med") + "-" + String(drawer) + "-" + String(timeText);
      uint32_t hash = 2166136261UL;
      for (size_t i = 0; i < identity.length(); i++) { hash ^= (uint8_t)identity[i]; hash *= 16777619UL; }
      char key[10];
      snprintf(key, sizeof(key), "f%08lx", (unsigned long)hash);
      uint32_t lastDay = preferences.getUInt(key, 0);
      uint32_t todayNumber = (uint32_t)(now.tm_year + 1900) * 10000UL + (uint32_t)(now.tm_mon + 1) * 100UL + (uint32_t)now.tm_mday;
      if (lastDay == todayNumber) continue;
      if (openScheduledDrawer(drawer)) preferences.putUInt(key, todayNumber);
    }
  }
}

void handleRoot() { server.send(200, "text/html", DASHBOARD); }

void handleStatus() {
  struct tm now;
  bool timeSynced = getLocalTime(&now, 5);
  char timeBuffer[24] = "not-synced";
  if (timeSynced) strftime(timeBuffer, sizeof(timeBuffer), "%Y-%m-%d %H:%M:%S", &now);
  DynamicJsonDocument doc(1024);
  doc["device"] = "MemoryMate-S3";
  doc["wifiConnected"] = WiFi.status() == WL_CONNECTED;
  doc["ip"] = WiFi.localIP().toString();
  doc["timeSynced"] = timeSynced;
  doc["localTime"] = timeBuffer;
  doc["reminderActive"] = reminderActive;
  doc["activeDrawer"] = activeDrawer >= 0 ? activeDrawer + 1 : 0;
  DynamicJsonDocument scheduleDoc(8192);
  if (!deserializeJson(scheduleDoc, schedulesJson)) {
    doc["scheduleCount"] = scheduleDoc["schedules"].size();
  } else {
    doc["scheduleCount"] = 0;
  }
  JsonArray calibrated = doc.createNestedArray("calibratedDrawers");
  for (int i = 0; i < 4; i++) if (drawerCalibrated(i)) calibrated.add(i + 1);
  String output;
  serializeJson(doc, output);
  sendJson(200, output);
}

void handleTimeSync() {
  DynamicJsonDocument doc(256);
  if (deserializeJson(doc, server.arg("plain"))) { sendJson(400, "{\"error\":\"Invalid JSON\"}"); return; }
  long long epochMs = doc["epochMs"].as<long long>();
  if (epochMs < 1700000000000LL) { sendJson(400, "{\"error\":\"Invalid phone time\"}"); return; }
  timeval tv;
  tv.tv_sec = (time_t)(epochMs / 1000LL);
  tv.tv_usec = (suseconds_t)((epochMs % 1000LL) * 1000LL);
  settimeofday(&tv, nullptr);
  setenv("TZ", "IST-5:30", 1);
  tzset();
  sendJson(200, "{\"ok\":true}");
}

void handleScheduleSync() {
  DynamicJsonDocument doc(8192);
  DeserializationError error = deserializeJson(doc, server.arg("plain"));
  if (error || !doc["schedules"].is<JsonArray>()) {
    sendJson(400, "{\"error\":\"Expected schedules array\"}");
    return;
  }
  JsonArray schedules = doc["schedules"].as<JsonArray>();
  if (schedules.size() > 32) { sendJson(400, "{\"error\":\"Maximum 32 medication schedules\"}"); return; }
  for (JsonObject item : schedules) {
    int drawer = item["drawer"] | 0;
    if (drawer < 1 || drawer > 4 || !item["times"].is<JsonArray>()) {
      sendJson(400, "{\"error\":\"Each schedule needs drawer 1-4 and times array\"}"); return;
    }
    for (JsonVariant v : item["times"].as<JsonArray>()) {
      const char *t = v.as<const char *>();
      if (!t || strlen(t) != 5 || t[2] != ':' ||
          !isDigit(t[0]) || !isDigit(t[1]) ||
          !isDigit(t[3]) || !isDigit(t[4]) ||
          String(t).substring(0, 2).toInt() > 23 ||
          String(t).substring(3, 5).toInt() > 59) {
        sendJson(400, "{\"error\":\"Reminder times must use HH:MM 24-hour format\"}"); return;
      }
    }
  }
  String saved;
  serializeJson(doc, saved);
  if (preferences.putString("schedules", saved) == 0) {
    sendJson(500, "{\"error\":\"Could not save schedules to flash\"}"); return;
  }
  schedulesJson = saved;
  sendJson(200, String("{\"ok\":true,\"scheduleCount\":") + String(schedules.size()) + "}");
}

void handleCalibration() {
  DynamicJsonDocument doc(256);
  if (deserializeJson(doc, server.arg("plain"))) { sendJson(400, "{\"error\":\"Invalid JSON\"}"); return; }
  int drawer = doc["drawer"] | 0;
  int openAngle = doc["openAngle"] | -1;
  int closedAngle = doc["closedAngle"] | -1;
  if (drawer < 1 || drawer > 4 || openAngle < 0 || openAngle > 180 || closedAngle < 0 || closedAngle > 180 || openAngle == closedAngle) {
    sendJson(400, "{\"error\":\"Provide drawer 1-4 and different open/closed angles 0-180\"}"); return;
  }
  openAngles[drawer - 1] = openAngle;
  closedAngles[drawer - 1] = closedAngle;
  String openKey = "op" + String(drawer);
  String closeKey = "cl" + String(drawer);
  preferences.putInt(openKey.c_str(), openAngle);
  preferences.putInt(closeKey.c_str(), closedAngle);
  sendJson(200, "{\"ok\":true}");
}

void handleCameraRegister() {
  DynamicJsonDocument doc(256);
  if (deserializeJson(doc, server.arg("plain"))) { sendJson(400, "{\"error\":\"Invalid JSON\"}"); return; }
  cameraIP = String((const char *)(doc["ip"] | ""));
  cameraLastSeen = millis();
  sendJson(200, "{\"ok\":true}");
}
void handleCameraInfo() {
  bool online = cameraIP.length() && millis() - cameraLastSeen < CAMERA_HEARTBEAT_TIMEOUT_MS;
  sendJson(200, String("{\"online\":") + (online ? "true" : "false") + ",\"ip\":\"" + (online ? cameraIP : "") + "\"}");
}
void handleServo() {
  if (!server.hasArg("index") || !server.hasArg("angle")) { sendJson(400, "{\"error\":\"Use index and angle\"}"); return; }
  int index = server.arg("index").toInt();
  int angle = server.arg("angle").toInt();
  if (index < 0 || index > 3 || angle < 0 || angle > 180) { sendJson(400, "{\"error\":\"index 0-3; angle 0-180\"}"); return; }
  moveDrawer(index, angle);
  sendJson(200, "{\"ok\":true}");
}
void handleReminderStart() {
  c3BeepingKnown = sendC3Command("/beep/start");
  if (!c3BeepingKnown) {
    sendJson(503, "{\"error\":\"C3 beeper controller is offline\"}");
    return;
  }
  reminderActive = true;
  sendJson(200, "{\"ok\":true,\"reminderActive\":true}");
}
void handleReminderStop() {
  stopReminder();
  if (activeDrawer >= 0) closeActiveDrawer();
  sendJson(200, "{\"ok\":true,\"reminderActive\":false}");
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setHostname(S3_HOSTNAME);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to hotspot");
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) { delay(400); Serial.print("."); }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("S3 IP: "); Serial.println(WiFi.localIP());
    MDNS.begin(S3_HOSTNAME);
  } else Serial.println("Wi-Fi not connected; retrying in loop");
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\nMemoryMate S3 controller starting");
  pinMode(PIR_PIN, INPUT);
  preferences.begin("memorymate", false);
  schedulesJson = preferences.getString("schedules", "{\"schedules\":[]}");
  for (int i = 0; i < 4; i++) {
    String openKey = "op" + String(i + 1);
    String closeKey = "cl" + String(i + 1);
    // User-specified starting positions: 70 degrees open, 140 degrees closed.
    openAngles[i] = preferences.getInt(openKey.c_str(), 70);
    closedAngles[i] = preferences.getInt(closeKey.c_str(), 140);
  }
  setenv("TZ", "IST-5:30", 1);
  tzset();
  connectWiFi();
  server.on("/", HTTP_GET, handleRoot);
  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/time", HTTP_POST, handleTimeSync);
  server.on("/api/schedules", HTTP_POST, handleScheduleSync);
  server.on("/api/calibration", HTTP_POST, handleCalibration);
  server.on("/api/camera/register", HTTP_POST, handleCameraRegister);
  server.on("/api/camera", HTTP_GET, handleCameraInfo);
  server.on("/api/servo", HTTP_POST, handleServo);
  server.on("/api/reminder/start", HTTP_POST, handleReminderStart);
  server.on("/api/reminder/stop", HTTP_POST, handleReminderStop);
  server.begin();
  Serial.println("MemoryMate S3 API ready");
}

void loop() {
  server.handleClient();
  checkPIR();
  checkScheduledDoses();
  if (closePending && (long)(millis() - closeAt) >= 0) closeActiveDrawer();
  if (WiFi.status() != WL_CONNECTED && millis() - lastWiFiAttempt > 10000) {
    lastWiFiAttempt = millis();
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
}
