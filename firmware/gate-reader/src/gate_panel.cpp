#include "gate_panel.h"

#include "config.h"

static const uint32_t RELAY_MS = 800;
static const uint32_t LIGHT_MS = 1500;
static const uint32_t SHORT_BEEP_MS = 80;
static const uint32_t LONG_BEEP_MS = 600;
static const uint32_t BREAK_MS = 15000;
/** The contacts of a button bounce for some milliseconds. */
static const uint32_t BOUNCE_MS = 30;

/** Also right when millis() starts again from zero after 49 days. */
static bool isBefore(uint32_t end) { return static_cast<int32_t>(end - millis()) > 0; }

void GatePanel::begin() {
  for (const int pin : {RELAY_PIN, GREEN_LED_PIN, RED_LED_PIN, BUZZER_PIN, BREAK_LED_PIN}) {
    digitalWrite(pin, LOW);
    pinMode(pin, OUTPUT);
  }
  pinMode(BREAK_BUTTON_PIN, INPUT_PULLUP);
  relayUntil = greenUntil = redUntil = buzzerUntil = breakUntil = sameSince = millis();
}

void GatePanel::update() {
  readBreakButton();
  digitalWrite(RELAY_PIN, isBefore(relayUntil));
  digitalWrite(GREEN_LED_PIN, isBefore(greenUntil));
  digitalWrite(RED_LED_PIN, isBefore(redUntil));
  digitalWrite(BUZZER_PIN, isBefore(buzzerUntil));
  digitalWrite(BREAK_LED_PIN, isBefore(breakUntil));
}

/** Only pressing counts. A button held down after the tap must not start a break for the next student. */
void GatePanel::readBreakButton() {
  const bool isDown = String(TAP_TYPE) == "exit" && digitalRead(BREAK_BUTTON_PIN) == LOW;
  if (isDown == isPressed) {
    sameSince = millis();
  } else if (millis() - sameSince >= BOUNCE_MS) {
    isPressed = isDown;
    if (isPressed) breakUntil = millis() + BREAK_MS;
  }
}

void GatePanel::open() {
  relayUntil = millis() + RELAY_MS;
  greenUntil = millis() + LIGHT_MS;
  redUntil = millis();
  buzzerUntil = millis() + SHORT_BEEP_MS;
}

void GatePanel::refuse() {
  greenUntil = millis();
  redUntil = millis() + LIGHT_MS;
  buzzerUntil = millis() + LONG_BEEP_MS;
}

bool GatePanel::takeBreak() {
  const bool isBreak = isBefore(breakUntil);
  breakUntil = millis();
  return isBreak;
}
