#pragma once
#include <Arduino.h>

/** One card tap. The library processes each eventId once, so a tap is safe to send again. */
struct Tap {
  String type; // "entry", "exit" or "break"
  String eventId;
  String cardUid;
  String occurredAt;    // empty while the clock is not set
  bool offline = false; // the gate opened before the library answered
};

Tap makeTap(const String &type, const String &cardUid);

/** The same JSON is sent to the library and kept in flash. */
String toJson(const Tap &tap);
bool fromJson(const String &json, Tap &tap);
