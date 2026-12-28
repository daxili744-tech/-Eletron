/* Bridge Doctor / Arduino UNO
 * HC-SR04 TRIG D8, ECHO D9; KY-020 D4; active HIGH buzzer D5; DHT11 D6.
 * Active HIGH vibration motor module IN D10, VCC 5V, GND common ground.
 * ADXL345 uses dedicated SDA/SCL, 3.3V power. Verify module I2C level shifting.
 * Libraries: Adafruit ADXL345, Adafruit Unified Sensor, DHT sensor library.
 * A1 raw FIFO samples + JSON snapshots at 115200 baud; original validated sketch is kept separately.
 */
#include <Wire.h>
#include <Adafruit_Sensor.h>
#include <Adafruit_ADXL345_U.h>
#include <DHT.h>
#include <math.h>

constexpr uint8_t TILT_PIN = 4;
constexpr uint8_t BUZZER_PIN = 5;
constexpr uint8_t DHT_PIN = 6;
// Set to 1 only for an existing D11/D12 harness.
#ifndef BRIDGE_D11_D12
#define BRIDGE_D11_D12 0
#endif
#if BRIDGE_D11_D12
constexpr uint8_t TRIG_PIN = 11;
constexpr uint8_t ECHO_PIN = 12;
#else
constexpr uint8_t TRIG_PIN = 8;
constexpr uint8_t ECHO_PIN = 9;
#endif
constexpr uint8_t VIBRATION_PIN = 10;
constexpr uint8_t VIBRATION_POWER = 200;  // PWM: 0=off, 255=maximum.
// Adjust LOW to HIGH if the actual KY-020 module has opposite polarity.
constexpr uint8_t TILT_ACTIVE_LEVEL = LOW;
constexpr unsigned long TILT_DEBOUNCE_MS = 80;
constexpr unsigned long ACCEL_INTERVAL_MS = 5;
constexpr unsigned long DISTANCE_INTERVAL_MS = 100;
constexpr unsigned long DHT_INTERVAL_MS = 2000;
constexpr unsigned long REPORT_INTERVAL_MS = 100;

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

uint32_t sequence = 0;
bool discontinuity = true;

bool readBytes(uint8_t reg, uint8_t length) {
  Wire.beginTransmission(ADXL345_DEFAULT_ADDRESS);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  return Wire.requestFrom(uint8_t(ADXL345_DEFAULT_ADDRESS), length) == length;
}

int16_t readAxis() {
  uint16_t lowByteValue = Wire.read();
  return int16_t(lowByteValue | (uint16_t(Wire.read()) << 8));
}

void updateAcceleration(unsigned long now) {
  if (!adxlReady || now - lastAccelAt < ACCEL_INTERVAL_MS) return;
  lastAccelAt = now;
  if (!readBytes(ADXL345_REG_FIFO_STATUS, 1)) {
    discontinuity = true;
    accelX = accelY = accelZ = NAN;
    return;
  }
  uint8_t count = Wire.read() & 0x3f;
  if (count >= 32) discontinuity = true;
  // Bound each pass so the local alarm keeps running even under backpressure.
  for (uint8_t i = 0; i < count && i < 12; ++i) {
    if (!readBytes(ADXL345_REG_DATAX0, 6)) {
      discontinuity = true;
      accelX = accelY = accelZ = NAN;
      return;
    }
    const int16_t x = readAxis(), y = readAxis(), z = readAxis();
    const float scale = ADXL345_MG2G_MULTIPLIER * SENSORS_GRAVITY_STANDARD;
    accelX = x * scale;
    accelY = y * scale;
    accelZ = z * scale;
    // One sequence increment per real sample. Skip one ID after an uncertain gap.
    if (discontinuity) { ++sequence; discontinuity = false; }
    Serial.print(F("A1,")); Serial.print(sequence++);
    Serial.print(','); Serial.print(x);
    Serial.print(','); Serial.print(y);
    Serial.print(','); Serial.println(z);
    delayMicroseconds(6); // FIFO needs at least 5 us before the next data read.
  }
}

void updateAngles() {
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
  const unsigned long echoUs = pulseInLong(ECHO_PIN, HIGH, 30000UL);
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
  updateAngles();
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
  Wire.setWireTimeout(5000, true);
  dht.begin();
  adxlReady = adxl.begin();
  if (adxlReady) {
    // ±2g prioritizes static tilt resolution. Increase range for stronger impacts.
    adxl.setRange(ADXL345_RANGE_2_G);
    adxl.setDataRate(ADXL345_DATARATE_200_HZ);
    adxl.writeRegister(ADXL345_REG_FIFO_CTL, 0); // clear any previous samples
    adxl.writeRegister(ADXL345_REG_FIFO_CTL, 0x80); // stream, no interrupt pin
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
  updateAcceleration(millis());
  updateDht(millis());
  updateAcceleration(millis());
  updateTiltAndBuzzer(millis());
  reportReadings(millis());
}
