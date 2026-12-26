#pragma once
#include <Arduino.h>

/** The relay that opens the gate, the lights, the buzzer and the Break button. Never waits. */
class GatePanel {
public:
  void begin();
  /** Call this often: it ends light, sound and relay pulses on time and reads the button. */
  void update();
  void open();
  void refuse();
  /** True if Break was pressed in the last 15 seconds. A tap uses it up. */
  bool takeBreak();

private:
  void readBreakButton();

  uint32_t relayUntil = 0;
  uint32_t greenUntil = 0;
  uint32_t redUntil = 0;
  uint32_t buzzerUntil = 0;
  uint32_t breakUntil = 0;
  bool isPressed = false;
  uint32_t sameSince = 0;
};
