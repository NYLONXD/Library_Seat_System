#include "tap.h"

#include <ArduinoJson.h>
#include <esp_random.h>
#include <time.h>

/** A random (version 4) UUID. The chip has a true random number generator. */
static String newEventId() {
  uint8_t bytes[16];
  esp_fill_random(bytes, sizeof(bytes));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  String id;
  for (int i = 0; i < 16; i++) {
    char hex[3];
    snprintf(hex, sizeof(hex), "%02x", bytes[i]);
    if (i == 4 || i == 6 || i == 8 || i == 10) id += '-';
    id += hex;
  }
  return id;
}

/** The time in UTC, or nothing until the clock has been set over the network. */
static String nowIso() {
  const time_t now = time(nullptr);
  if (now < 1700000000) return "";
  struct tm utc;
  gmtime_r(&now, &utc);
  char text[21];
  strftime(text, sizeof(text), "%Y-%m-%dT%H:%M:%SZ", &utc);
  return text;
}

Tap makeTap(const String &type, const String &cardUid) {
  Tap tap;
  tap.type = type;
  tap.eventId = newEventId();
  tap.cardUid = cardUid;
  tap.occurredAt = nowIso();
  return tap;
}

String toJson(const Tap &tap) {
  JsonDocument doc;
  doc["type"] = tap.type;
  doc["eventId"] = tap.eventId;
  doc["cardUid"] = tap.cardUid;
  if (!tap.occurredAt.isEmpty()) doc["occurredAt"] = tap.occurredAt;
  doc["offline"] = tap.offline;
  String json;
  serializeJson(doc, json);
  return json;
}

bool fromJson(const String &json, Tap &tap) {
  JsonDocument doc;
  if (deserializeJson(doc, json) != DeserializationError::Ok) return false;
  tap.type = doc["type"] | "";
  tap.eventId = doc["eventId"] | "";
  tap.cardUid = doc["cardUid"] | "";
  tap.occurredAt = doc["occurredAt"] | "";
  tap.offline = doc["offline"] | false;
  return !tap.type.isEmpty() && !tap.eventId.isEmpty();
}
