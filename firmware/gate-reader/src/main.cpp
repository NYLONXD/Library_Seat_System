// A gate with an RFID reader. It asks the library what to do with each card and opens the
// gate. Without a connection it opens anyway, keeps the taps in flash and sends them later.

#include <Arduino.h>

#include "card_reader.h"
#include "config.h"
#include "gate_panel.h"
#include "library_link.h"
#include "tap_queue.h"

static const uint32_t RETRY_MS = 3000;

static CardReader reader;
static GatePanel panel;
static TapQueue queue;

/** Sends the kept taps in order. A task of its own, so that a slow network never delays a student. */
static void sendKeptTaps(void *) {
  for (;;) {
    Tap tap;
    if (!queue.front(tap)) {
      delay(200);
      continue;
    }
    if (sendTap(tap).reply == Reply::None) delay(RETRY_MS);
    else queue.pop();
  }
}

/** Also a task of its own, so that the relay lets go on time while a tap is being sent. */
static void runPanel(void *) {
  for (;;) {
    panel.update();
    delay(10);
  }
}

/** Lets the student through now and tells the library later. */
static void openWithoutAnswer(Tap &tap) {
  panel.open();
  tap.offline = true;
  if (!queue.push(tap)) Serial.println("The flash is full: a tap is lost");
}

static void handleCard(const String &cardUid) {
  Tap tap = makeTap(panel.takeBreak() ? "break" : TAP_TYPE, cardUid);

  // Older taps go first, or an exit could overtake the entry before it.
  if (!queue.isEmpty()) {
    openWithoutAnswer(tap);
    return;
  }
  const Answer answer = sendTap(tap);
  if (answer.reply == Reply::None) openWithoutAnswer(tap);
  else if (answer.openGate) panel.open();
  else panel.refuse();
}

void setup() {
  Serial.begin(115200);
  panel.begin();
  reader.begin();
  if (!queue.begin()) Serial.println("Cannot use the flash: taps are lost while offline");
  beginNetwork();
  xTaskCreatePinnedToCore(sendKeptTaps, "send", 10240, nullptr, 1, nullptr, 0);
  xTaskCreatePinnedToCore(runPanel, "panel", 4096, nullptr, 2, nullptr, 1);
}

void loop() {
  const String cardUid = reader.read();
  if (!cardUid.isEmpty()) handleCard(cardUid);
  delay(10);
}
