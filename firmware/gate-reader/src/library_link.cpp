#include "library_link.h"

#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>

#include "config.h"
#ifdef ROOT_CA
#include <WiFiClientSecure.h>
#endif

static const int CONNECT_TIMEOUT_MS = 1500;
static const int ANSWER_TIMEOUT_MS = 3000;

void beginNetwork() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false); // answers faster
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configTime(0, 0, NTP_SERVER);
}

Answer sendTap(const Tap &tap) {
  Answer answer;
  if (WiFi.status() != WL_CONNECTED) return answer;

#ifdef ROOT_CA
  WiFiClientSecure client;
  client.setCACert(ROOT_CA);
#else
  WiFiClient client;
#endif
  HTTPClient http;
  http.setConnectTimeout(CONNECT_TIMEOUT_MS);
  http.setTimeout(ANSWER_TIMEOUT_MS);
  if (!http.begin(client, String(SERVER_URL) + "/api/gate/" + tap.type)) return answer;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Gate-Id", GATE_ID);
  http.addHeader("X-Gate-Key", GATE_KEY);

  const int status = http.POST(toJson(tap));
  const String body = status > 0 ? http.getString() : "";
  http.end();

  if (status == 200) {
    // Something else on the network can also answer 200, such as a Wi-Fi login page.
    JsonDocument doc;
    const bool isJson = deserializeJson(doc, body) == DeserializationError::Ok;
    if (isJson && tap.eventId == (doc["eventId"] | "")) {
      answer.reply = Reply::Answered;
      answer.openGate = doc["openGate"] | false;
    }
  } else if (status == 400 || status == 409) {
    answer.reply = Reply::Refused;
  }
  Serial.printf("%s %s: %d %s\n", tap.type.c_str(), tap.cardUid.c_str(), status, body.c_str());
  return answer;
}
