#pragma once
#include "tap.h"

enum class Reply {
  Answered, // processed, now or earlier
  Refused,  // never going to be accepted, so there is no use in sending it again
  None,     // not processed, so it must be sent again
};

struct Answer {
  Reply reply = Reply::None;
  bool openGate = false;
};

/** Connects to Wi-Fi and sets the clock. Both go on in the background and recover by themselves. */
void beginNetwork();

/** Sends a tap to the gate agent or the library. Takes a few seconds at most. */
Answer sendTap(const Tap &tap);
