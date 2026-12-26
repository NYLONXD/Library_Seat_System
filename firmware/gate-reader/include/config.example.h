#pragma once

// Copy this file to config.h and fill it in. Git ignores config.h, because it holds the gate key.

#define WIFI_SSID "library-gates"
#define WIFI_PASSWORD "change-me"

// Where taps go: the gate agent on this gate's computer, or the library server itself.
#define SERVER_URL "http://192.168.1.50:4100"
// Needed only if SERVER_URL starts with https://
// #define ROOT_CA "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n"

#define GATE_ID "NORTH-1"
#define GATE_KEY "the key that npm run gate:add printed"

// What a tap at this reader means: "entry" at the entrance and beside the sofas, or "exit".
// With "exit", the Break button works too.
#define TAP_TYPE "entry"

#define NTP_SERVER "pool.ntp.org"

// Wiring for an ESP32 DevKit. The RC522 also uses SCK 18, MISO 19 and MOSI 23, and runs on 3.3 V.
#define READER_SS_PIN 5
#define READER_RST_PIN 22
#define RELAY_PIN 26
#define GREEN_LED_PIN 25
#define RED_LED_PIN 33
#define BUZZER_PIN 27
#define BREAK_BUTTON_PIN 32 // connects to ground when pressed
#define BREAK_LED_PIN 21
