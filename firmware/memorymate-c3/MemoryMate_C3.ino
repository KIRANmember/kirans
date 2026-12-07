#include <WiFi.h>
#include <WebServer.h>
#include "Config.h"

WebServer server(80);
const int BEEPER_PINS[2] = {BEEPER_1_PIN, BEEPER_2_PIN};
bool beeping = false;
bool beeperState = false;
unsigned long lastToggle = 0;
unsigned long lastWiFiAttempt = 0;
const unsigned long BEEP_INTERVAL_MS = 500;

void handleBeepStart() {
  beeping = true; beeperState = true;
  digitalWrite(BEEPER_PINS[0], HIGH); digitalWrite(BEEPER_PINS[1], HIGH);
  lastToggle = millis();
  server.send(200, "application/json", "{\"ok\":true,\"beeping\":true}");
}
void handleBeepStop() {
  beeping = false; beeperState = false;
  digitalWrite(BEEPER_PINS[0], LOW); digitalWrite(BEEPER_PINS[1], LOW);
  server.send(200, "application/json", "{\"ok\":true,\"beeping\":false}");
}
void handleStatus() {
  String json = "{\"device\":\"MemoryMate-C3\",\"wifiConnected\":";
  json += WiFi.status() == WL_CONNECTED ? "true," : "false,";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",\"beeping\":";
  json += beeping ? "true}" : "false}";
  server.send(200, "application/json", json);
}
void connectWiFi() {
  WiFi.mode(WIFI_STA); WiFi.setHostname("memorymate-c3");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) delay(400);
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("C3 IP address: "); Serial.println(WiFi.localIP());
  } else Serial.println("C3 Wi-Fi connection failed; retrying in loop");
}
void updateBeepers() {
  if (!beeping) return;
  if (millis() - lastToggle >= BEEP_INTERVAL_MS) {
    lastToggle = millis(); beeperState = !beeperState;
    digitalWrite(BEEPER_PINS[0], beeperState); digitalWrite(BEEPER_PINS[1], beeperState);
  }
}
void setup() {
  Serial.begin(115200); delay(800);
  for (int i = 0; i < 2; i++) { pinMode(BEEPER_PINS[i], OUTPUT); digitalWrite(BEEPER_PINS[i], LOW); }
  connectWiFi();
  server.on("/beep/start", HTTP_POST, handleBeepStart);
  server.on("/beep/stop", HTTP_POST, handleBeepStop);
  server.on("/api/status", HTTP_GET, handleStatus);
  server.begin();
  Serial.println("MemoryMate C3 API ready");
}
void loop() {
  server.handleClient(); updateBeepers();
  if (WiFi.status() != WL_CONNECTED && millis() - lastWiFiAttempt >= 10000) {
    lastWiFiAttempt = millis(); WiFi.disconnect(); WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
}
