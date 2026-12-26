#include "tap_queue.h"

#include <LittleFS.h>

static const char *FOLDER = "/queue";

namespace {
/** Holds the lock until the end of the block. */
struct Locked {
  explicit Locked(SemaphoreHandle_t lock) : lock(lock) { xSemaphoreTake(lock, portMAX_DELAY); }
  ~Locked() { xSemaphoreGive(lock); }
  SemaphoreHandle_t lock;
};
} // namespace

String TapQueue::pathOf(uint32_t number) { return String(FOLDER) + "/" + number; }

bool TapQueue::begin() {
  lock = xSemaphoreCreateMutex();
  if (!LittleFS.begin(true)) return false; // formats the flash on first use
  LittleFS.mkdir(FOLDER);

  uint32_t lowest = UINT32_MAX, highest = 0;
  File folder = LittleFS.open(FOLDER);
  for (File file = folder.openNextFile(); file; file = folder.openNextFile()) {
    const uint32_t number = strtoul(file.name(), nullptr, 10);
    if (number == 0) continue;
    lowest = min(lowest, number);
    highest = max(highest, number);
  }
  if (highest > 0) {
    first = lowest;
    next = highest + 1;
  }
  return true;
}

bool TapQueue::isEmpty() {
  Locked guard(lock);
  return first == next;
}

bool TapQueue::push(const Tap &tap) {
  Locked guard(lock);
  File file = LittleFS.open(pathOf(next), "w");
  if (!file) return false;
  const String json = toJson(tap);
  const bool isWritten = file.print(json) == json.length();
  file.close(); // LittleFS keeps the file only once it is closed, and then completely
  if (!isWritten) {
    LittleFS.remove(pathOf(next));
    return false;
  }
  next++;
  return true;
}

bool TapQueue::front(Tap &tap) {
  Locked guard(lock);
  while (first != next) {
    File file = LittleFS.open(pathOf(first));
    if (file && fromJson(file.readString(), tap)) return true;
    file.close();
    LittleFS.remove(pathOf(first)); // missing or damaged: go on with the next one
    first++;
  }
  return false;
}

void TapQueue::pop() {
  Locked guard(lock);
  if (first == next) return;
  LittleFS.remove(pathOf(first));
  first++;
}
