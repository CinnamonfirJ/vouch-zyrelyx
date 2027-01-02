#pragma once
#ifndef VOUCH_BENCH
#define VOUCH_BENCH 1
#endif
#ifndef VOUCH_OLED_SSD1306
#define VOUCH_OLED_SSD1306 0
#endif
#ifndef VOUCH_SERVO
#define VOUCH_SERVO 0
#endif
#ifndef VOUCH_IMU
#define VOUCH_IMU 0
#endif
#ifndef VOUCH_LIGHT
#define VOUCH_LIGHT 0
#endif
#define PROBE_PIN 4
#define OLED_SDA 21
#define OLED_SCL 22
#define SD_CS 5
#define SERVO_PIN 13
#define LID_PIN 27
#define RELEASE_PIN 26
#define LIGHT_PIN 34
#define LED_PIN 2
#define SERVO_LOCKED 10
#define SERVO_OPEN 85
#define SAMPLE_MS 30000UL
#define RELAY_MS 5000UL
#define MAX_LOG_BYTES 900000UL
#define SERVICE_UUID "76bd1000-1c14-4de7-b261-fb749752a199"
#define RX_UUID "76bd1001-1c14-4de7-b261-fb749752a199"
#define TX_UUID "76bd1002-1c14-4de7-b261-fb749752a199"
// Supply deployment keys in untracked secrets.h. Blank trust roots always HOLD.
#if __has_include("secrets.h")
#include "secrets.h"
#endif
#ifndef PROFILE_PUBLIC_KEY
#define PROFILE_PUBLIC_KEY ""
#endif
#ifndef PHARMACIST_PUBLIC_KEY
#define PHARMACIST_PUBLIC_KEY ""
#endif
#ifndef VOUCH_SYNC_URL
#define VOUCH_SYNC_URL ""
#endif
#ifndef VOUCH_SYNC_TOKEN
#define VOUCH_SYNC_TOKEN ""
#endif
#ifndef VOUCH_WIFI_SSID
#define VOUCH_WIFI_SSID ""
#define VOUCH_WIFI_PASSWORD ""
#endif

