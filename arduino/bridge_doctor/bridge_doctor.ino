/* Bridge Doctor / Arduino Leonardo
 * HC-SR04 TRIG D8, ECHO D9; KY-020 D4; active HIGH buzzer D5; DHT11 D6.
 * Active HIGH vibration motor module IN D10, VCC 5V, GND common ground.
 * ADXL345 uses dedicated SDA/SCL, 3.3V power. Verify module I2C level shifting.
 * Libraries: Adafruit ADXL345, Adafruit Unified Sensor, DHT sensor library.
 * JSON telemetry 115200 baud; original validated sketch is kept separately.
 */
#include <Wire.h>
#include <Adafruit_Sensor.h>
#include <Adafruit_ADXL345_U.h>
#include <DHT.h>
#include <math.h>

constexpr uint8_t TILT_PIN = 4;
constexpr uint8_t BUZZER_PIN = 5;
constexpr uint8_t DHT_PIN = 6;
constexpr uint8_t TRIG_PIN = 8;
constexpr uint8_t ECHO_PIN = 9;
constexpr uint8_t VIBRATION_PIN = 10;
constexpr uint8_t VIBRATION_POWER = 200;  // PWM: 0=off, 255=maximum.
// Adjust LOW to HIGH if the actual KY-020 module has opposite polarity.
constexpr uint8_t TILT_ACTIVE_LEVEL = LOW;
constexpr unsigned long TILT_DEBOUNCE_MS = 80;
constexpr unsigned long ACCEL_INTERVAL_MS = 100;
constexpr unsigned long DISTANCE_INTERVAL_MS = 250;
constexpr unsigned long DHT_INTERVAL_MS = 2000;
constexpr unsigned long REPORT_INTERVAL_MS = 500;

Adafruit_ADXL345_Unified adxl(12345);
DHT dht(DHT_PIN, DHT11);
bool adxlReady = false, tiltRaw = false, tiltStable = false;
float accelX = NAN, accelY = NAN, accelZ = NAN;
float rollDeg = NAN, pitchDeg = NAN, distanceCm = NAN;
float temperatureC = NAN, humidityPercent = NAN;
unsigned long tiltChangedAt = 0, lastAccelAt = 0, lastDistanceAt = 0;
unsigned long lastDhtAt = 0, lastReportAt = 0;

void updateTiltAndBuzzer(unsigned long now) {
  const bool currentRaw = digitalRead(TILT_PIN) == TILT_ACTIVE_LEVEL;
  if (currentRaw != tiltRaw) { tiltRaw = currentRaw; tiltChangedAt = now; }
  if (now - tiltChangedAt >= TILT_DEBOUNCE_MS) tiltStable = tiltRaw;
  digitalWrite(BUZZER_PIN, tiltStable ? HIGH : LOW);
  analogWrite(VIBRATION_PIN, tiltStable ? VIBRATION_POWER : 0);
}

void updateAcceleration(unsigned long now) {
  if (!adxlReady || now - lastAccelAt < ACCEL_INTERVAL_MS) return;
  lastAccelAt = now;
  sensors_event_t event;
  adxl.getEvent(&event);
  accelX = event.acceleration.x;
  accelY = event.acceleration.y;
  accelZ = event.acceleration.z;
  // Static tilt only: vibration and linear acceleration distort these angles.
  rollDeg = atan2(accelY, accelZ) * 180.0F / PI;
  pitchDeg = atan2(-accelX, sqrt(accelY * accelY + accelZ * accelZ)) * 180.0F / PI;
}

void updateDistance(unsigned long now) {
  if (now - lastDistanceAt < DISTANCE_INTERVAL_MS) return;
  lastDistanceAt = now;
  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  const unsigned long echoUs = pulseIn(ECHO_PIN, HIGH, 30000UL);
  distanceCm = echoUs == 0 ? NAN : echoUs * 0.0343F / 2.0F;
}

void updateDht(unsigned long now) {
  if (now - lastDhtAt < DHT_INTERVAL_MS) return;
  lastDhtAt = now;
  const float humidity = dht.readHumidity();
  const float temperature = dht.readTemperature();
  if (!isfinite(humidity) || !isfinite(temperature)) {
    humidityPercent = NAN;
    temperatureC = NAN;
    return;
  }
  humidityPercent = humidity;
  temperatureC = temperature;
}

void printNumber(float value, uint8_t decimals = 2) {
  if (isfinite(value)) Serial.print(value, decimals);
  else Serial.print(F("null"));
}

void reportReadings(unsigned long now) {
  if (now - lastReportAt < REPORT_INTERVAL_MS) return;
  lastReportAt = now;
  // Leonardo USB Serial must never prevent the independent local alarm loop.
  if (!Serial) return;
  Serial.print(F("{\"type\":\"telemetry\",\"uptimeMs\":")); Serial.print(now);
  Serial.print(F(",\"tilted\":")); Serial.print(tiltStable ? F("true") : F("false"));
  Serial.print(F(",\"distanceCm\":")); printNumber(distanceCm, 1);
  Serial.print(F(",\"temperatureC\":")); printNumber(temperatureC, 1);
  Serial.print(F(",\"humidityPercent\":")); printNumber(humidityPercent, 1);
  Serial.print(F(",\"acceleration\":{\"x\":")); printNumber(accelX);
  Serial.print(F(",\"y\":")); printNumber(accelY);
  Serial.print(F(",\"z\":")); printNumber(accelZ);
  Serial.print(F("},\"rollDeg\":")); printNumber(rollDeg, 1);
  Serial.print(F(",\"pitchDeg\":")); printNumber(pitchDeg, 1);
  Serial.println(F("}"));
}

void setup() {
  pinMode(TILT_PIN, INPUT_PULLUP);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(VIBRATION_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  analogWrite(VIBRATION_PIN, 0);
  digitalWrite(TRIG_PIN, LOW);
  Serial.begin(115200); // Do not wait for a USB host.
  Wire.begin();
  dht.begin();
  adxlReady = adxl.begin();
  if (adxlReady) {
    // ±2g prioritizes static tilt resolution. Increase range for stronger impacts.
    adxl.setRange(ADXL345_RANGE_2_G);
    adxl.setDataRate(ADXL345_DATARATE_100_HZ);
  }
  tiltRaw = digitalRead(TILT_PIN) == TILT_ACTIVE_LEVEL;
  tiltStable = tiltRaw;
  tiltChangedAt = millis();
  lastDhtAt = millis(); // Allow DHT11 a two-second initial settling period.
}

void loop() {
  updateTiltAndBuzzer(millis());
  updateAcceleration(millis());
  updateDistance(millis());
  updateTiltAndBuzzer(millis());
  updateDht(millis());
  updateTiltAndBuzzer(millis());
  reportReadings(millis());
}
