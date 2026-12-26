#include "card_reader.h"

#include <SPI.h>

#include "config.h"

/** The spark of a relay can freeze an RC522, so it is started afresh now and then. */
static const uint32_t RESET_EVERY_MS = 10000;

CardReader::CardReader() : chip(READER_SS_PIN, READER_RST_PIN) {}

void CardReader::begin() {
  SPI.begin();
  chip.PCD_Init();
  lastReset = millis();
}

String CardReader::read() {
  if (!chip.PICC_IsNewCardPresent() || !chip.PICC_ReadCardSerial()) {
    if (millis() - lastReset > RESET_EVERY_MS) begin();
    return "";
  }
  String uid;
  for (byte i = 0; i < chip.uid.size; i++) {
    char hex[3];
    snprintf(hex, sizeof(hex), "%02X", chip.uid.uidByte[i]);
    uid += hex;
  }
  chip.PICC_HaltA(); // a card that stays on the reader is not read again
  chip.PCD_StopCrypto1();
  return uid;
}
