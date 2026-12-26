#pragma once
#include <Arduino.h>

#include "tap.h"

/**
 * Taps the library has not processed yet, oldest first. They are kept in flash, so they
 * survive a power cut. Safe to use from both the reading and the sending task.
 */
class TapQueue {
public:
  bool begin();
  bool isEmpty();
  bool push(const Tap &tap);
  bool front(Tap &tap);
  void pop();

private:
  static String pathOf(uint32_t number);

  SemaphoreHandle_t lock = nullptr;
  uint32_t first = 1; // the oldest tap
  uint32_t next = 1;  // the number the next tap gets
};
