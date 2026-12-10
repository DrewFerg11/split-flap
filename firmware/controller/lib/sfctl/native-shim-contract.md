# Native controller shim contract

The native bench build needs the same bus requests, settings and console
behavior as the ESP32 build. This inventory follows the controller distributed
with the module seam at `ddcf1d7`. The existing PlatformIO `native` environment
tests the hardware-free core and excludes `lib/sfctl`.

## Bus, console and settings

| Interface | Controller use and required behavior |
| --- | --- |
| `HardwareSerial::begin(baud, SERIAL_8N1, rx, tx)` | The module bus uses 250,000 baud, eight data bits, no parity and one stop bit. The ESP32 default is UART2 on GPIO16 and GPIO17. S3 and C3 use UART1 on GPIO5 and GPIO6. |
| `HardwareSerial::available()`, `read()` | Return the count of bytes ready now and consume the oldest byte. `read()` returns −1 when empty. The sender discards exactly the bytes already pending before a request. While receiving, the frame parser consumes bytes in order. |
| `HardwareSerial::write(buffer, length)`, `flush()` | Queue outgoing bytes in order. `flush()` completes only after the last stop bit, 40 microseconds per byte at the bus rate. The controller deasserts DE as soon as it returns. RX and the virtual clock must continue progressing during a flush and a response wait. |
| `pinMode`, `digitalWrite`, `digitalRead` | Configure output and pull-up pins, drive DE and the ENUM head, and read the optional active-low bus power alert. Negative pin numbers denote absent peripherals. Apply changes at the current virtual time. |
| `Serial.begin(115200)`, readiness, `available()`, `read()` | The bench console polls input bytes and parses lines. No-byte reads return −1. The USB-console startup path checks connection readiness with a bounded timeout. |
| `Serial.print`, `printf`, `println`, `write` | Preserve text and raw byte order. `printf` supports the integer widths, strings and floating-point formatting used by the console. `println` also accepts no argument. The provisioning adapter sends binary packets with `write`. |
| `Preferences::begin(namespace, readOnly)`, `end()` | Open an independent namespace handle. Reads cannot create namespaces, and read-only handles cannot write. Reopening after `end()` must see committed data, including after a process restart. |
| `getBytesLength`, `getBytes`, `putBytes`, `isKey`, `remove` | Return exact byte counts on success and zero for missing or failed reads and writes. An undersized destination cannot return a truncated success. Keys are scoped to their namespace. Migration and deletion distinguish a missing key from a failed removal. |
| `millis()`, `micros()`, `delay(ms)` | Use one virtual clock. Preserve 32-bit unsigned elapsed-time arithmetic. Delays advance virtual time and let the bus and modules progress. The inspected bus and console paths do not call `delayMicroseconds()`; a shim that supplies it should use the same clock. |
| `esp_random()`, `constrain(value, low, high)` | Enumeration uses the low byte of the random word. Use a seed-controlled stream for repeatable native runs, advancing it on every call. Clamp inclusively for the console. |
| `CONFIG_IDF_TARGET_ESP32`, `CONFIG_IDF_TARGET_ESP32S3`, `CONFIG_IDF_TARGET_ESP32C3`, `ARDUINO_USB_CDC_ON_BOOT` | Select the board pin mapping, default UART and optional startup wait. The ESP32 bench mapping is the initial native target. |

## Runtime and task boundary

`sfctl.cpp` currently starts a dedicated UART worker with `xTaskCreate`
or `xTaskCreatePinnedToCore`. Its queue is bounded and copies entries.
`xQueueSend` with a zero wait may fail when full. `xQueueReceive` waits
for work or its tick deadline. The blocking request and enumeration calls
queue work and wait on a binary semaphore using `xSemaphoreCreateBinaryStatic`,
`xSemaphoreGive` and `xSemaphoreTake`. Callback work runs on the bus worker,
and `xTaskGetCurrentTaskHandle` is used to distinguish it from callers.
`vTaskDelay(1)` gives time back to the scheduler during polling.

`console.cpp` starts a separate task. `Runtime` records the display producer
task and restricts mutations to it. A single-threaded native controller needs
a cooperative entry point for these loops and their blocking requests.
Replacing task creation with a success return would leave queued requests
unserviced.

## Platform service boundary

The hardware-free `sfctl_core` supplies the parser, calibration, display
model and policies. The ESP32 runtime also brings up LittleFS and ArduinoJson
board configuration, board services, optional S3 Wire and U8g2 peripherals,
network provisioning, Wi-Fi and SNTP, the web API, MQTT and firmware updates.
Those adapters bring their own dependencies, including Improv, ESP-IDF
HTTP/MQTT/OTA and mbedTLS. They are outside the single-threaded bench shim.
The native entry point needs a way to select bench services before it can
build the bus and console sources without the ESP32 runtime.

Source entry points are [the bus worker](src/sfctl.cpp),
[the console](src/console.cpp), and [the runtime](src/runtime.cpp).
