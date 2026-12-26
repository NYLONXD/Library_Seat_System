#pragma once
#include <Arduino.h>
#include <MFRC522.h>

/** An RC522 reader. */
class CardReader {
public:
  CardReader();
  void begin();
  /** The number of a card that has just been put on the reader, or nothing. */
  String read();

private:
  MFRC522 chip;
  uint32_t lastReset = 0;
};
