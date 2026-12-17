#include "network_console.h"
#include "console_io.h"

#include <improv.h>
#include <vector>
#include "sfctl_network.h"

namespace sfctl {
namespace {

void sendPacket(uint8_t type, const uint8_t *data, size_t count) {
  uint8_t frame[266];
  memcpy(frame, IMPROV_MAGIC, 6);
  frame[6] = improv::IMPROV_SERIAL_VERSION;
  frame[7] = type;
  frame[8] = static_cast<uint8_t>(count);
  if (count) memcpy(frame + 9, data, count);
  uint8_t checksum = 0;
  for (size_t i = 0; i < 9 + count; ++i) checksum += frame[i];
  frame[9 + count] = checksum;
  frame[10 + count] = '\n';
  Console.write(frame, 11 + count);
}

void sendValue(uint8_t type, uint8_t value) {
  sendPacket(type, &value, 1);
}

void sendState(improv::State state) { sendValue(improv::TYPE_CURRENT_STATE, state); }
void sendError(improv::Error error) { sendValue(improv::TYPE_ERROR_STATE, error); }

void rpc(improv::Command command, const std::vector<std::string> &args = {}) {
  auto response = improv::build_rpc_response(command, args, false);
  sendPacket(improv::TYPE_RPC_RESPONSE, response.data(), response.size());
}

std::string url(const network::Status &status) {
  return "http://" + std::string(status.hostname) + ".local/";
}

enum class Word { found, end, malformed };

Word readWord(const std::string &line, size_t &offset, std::string &value) {
  while (offset < line.size() && isspace(static_cast<unsigned char>(line[offset]))) ++offset;
  if (offset == line.size()) return Word::end;
  value.clear();
  if (line[offset] == '"') {
    const size_t end = line.find('"', ++offset);
    if (end == std::string::npos) return Word::malformed;
    value = line.substr(offset, end - offset);
    offset = end + 1;
    if (offset < line.size() && !isspace(static_cast<unsigned char>(line[offset]))) return Word::malformed;
  } else {
    const size_t start = offset++;
    while (offset < line.size() && !isspace(static_cast<unsigned char>(line[offset]))) ++offset;
    value = line.substr(start, offset - start);
  }
  return Word::found;
}

}  // namespace

bool NetworkConsole::command(const std::string &line) {
  size_t offset = 0;
  std::string cmd, action, ssid, password, extra;
  if (readWord(line, offset, cmd) != Word::found) return false;
  if (strcasecmp(cmd.c_str(), "radio") == 0) {
    const Word next = readWord(line, offset, action);
    const bool on = next == Word::found && strcasecmp(action.c_str(), "on") == 0;
    const bool off = next == Word::found && strcasecmp(action.c_str(), "off") == 0;
    if (next == Word::end) {
      Console.println(network::radioOff() ? "radio off" : "radio on");
    } else if ((on || off) && readWord(line, offset, extra) == Word::end) {
#ifdef SFCTL_RADIO_OFF
      Console.println("this build keeps the radio off");
#else
      Console.println(network::setRadio(on) ? (on ? "radio on saved; restart to apply" : "radio off saved; restart to apply")
                                            : "could not save the radio setting");
#endif
    } else {
      Console.println("usage: radio | radio on | radio off");
    }
    return true;
  }
  if (strcasecmp(cmd.c_str(), "wifi") != 0) return false;

  if (network::radioOff()) {
    Console.println("Wi-Fi unavailable: radio off ('radio on', then restart)");
    return true;
  }
  const Word next = readWord(line, offset, action);
  if (next == Word::end) {
    const auto status = network::status();
    const char *mode = status.state == NetworkState::online ? "connected" :
                       status.state == NetworkState::setup ? "setup hotspot" :
                       status.state == NetworkState::connecting ? "connecting" : "offline";
    Console.printf("Wi-Fi %s, hostname %s, IP %s", mode, status.hostname, IPAddress(status.ip).toString().c_str());
    if (status.state == NetworkState::online) Console.printf(", RSSI %ld dBm", long(status.rssi));
    if (status.provision == network::Provision::failed) Console.print(", last setup attempt failed");
    Console.println();
    return true;
  }
  if (next == Word::found && strcasecmp(action.c_str(), "forget") == 0 && readWord(line, offset, extra) == Word::end) {
    Console.println(network::forget() ? "Wi-Fi forget queued" : "Wi-Fi setup busy");
    return true;
  }
  if (next == Word::found && strcasecmp(action.c_str(), "set") == 0 && readWord(line, offset, ssid) == Word::found) {
    const Word pass = readWord(line, offset, password);
    if (pass != Word::malformed && readWord(line, offset, extra) == Word::end) {
      Console.println(network::setCredentials(ssid.c_str(), password.c_str()) ?
                     "Wi-Fi connection queued" : "Wi-Fi settings invalid or setup busy");
      return true;
    }
  }
  Console.println("usage: wifi | wifi set <ssid> <pass> | wifi forget");
  return true;
}

void NetworkConsole::packet(uint8_t version, uint8_t type, const uint8_t *data, size_t len, bool checksum) {
  if (version != improv::IMPROV_SERIAL_VERSION || type != improv::TYPE_RPC || !checksum ||
      len < 2 || size_t(data[1]) + 2 != len) {
    sendError(improv::ERROR_INVALID_RPC);
    return;
  }
  const auto command = static_cast<improv::Command>(data[0]);
  if (command != improv::WIFI_SETTINGS && len != 2) { sendError(improv::ERROR_INVALID_RPC); return; }
  switch (command) {
    case improv::GET_CURRENT_STATE: {
      sendError(improv::ERROR_NONE);
      const bool configured = network::up();
      sendState(waiting ? improv::STATE_PROVISIONING : configured ? improv::STATE_PROVISIONED : improv::STATE_AUTHORIZED);
      if (configured && !waiting) rpc(command, {url(network::status())});
      break;
    }
    case improv::GET_DEVICE_INFO:
      sendError(improv::ERROR_NONE);
      rpc(command, {"Split-flap controller", "0.1", ESP.getChipModel(), "Split-flap"});
      break;
    case improv::WIFI_SETTINGS: {
      data += 2;
      len -= 2;
      std::string ssid, password;
      if (!readCredential(ssid, data, len) || !readCredential(password, data, len) || len != 0) {
        sendError(improv::ERROR_INVALID_RPC);
        return;
      }
      if (waiting || !(token = network::setCredentials(ssid.c_str(), password.c_str()))) {
        sendError(improv::ERROR_UNABLE_TO_CONNECT);
        return;
      }
      started = millis();
      waiting = true;
      sendError(improv::ERROR_NONE);
      sendState(improv::STATE_PROVISIONING);
      break;
    }
    case improv::GET_WIFI_NETWORKS:
      scanToken = network::requestScan();
      scanStarted = millis();
      waitingScan = true;
      break;
    default:
      sendError(improv::ERROR_UNKNOWN_RPC);
  }
}

void NetworkConsole::service() {
  if (waitingScan) {
    network::ScanItem items[network::MAX_SCAN_ITEMS];
    size_t count = 0;
    if (network::scanResults(scanToken, items, count) || millis() - scanStarted >= 12000) {
      for (size_t i = 0; i < count; ++i)
        rpc(improv::GET_WIFI_NETWORKS, {items[i].ssid, std::to_string(items[i].rssi), items[i].secured ? "YES" : "NO"});
      rpc(improv::GET_WIFI_NETWORKS);
      waitingScan = false;
    }
  }
  if (!waiting) return;
  const auto status = network::status();
  if (status.token == token && status.provision == network::Provision::saved && status.state == NetworkState::online) {
    waiting = false;
    sendState(improv::STATE_PROVISIONED);
    rpc(improv::WIFI_SETTINGS, {url(status)});
  } else if ((status.token == token && status.provision == network::Provision::failed) || millis() - started >= 15000) {
    waiting = false;
    sendState(network::up() ? improv::STATE_PROVISIONED : improv::STATE_AUTHORIZED);
    sendError(improv::ERROR_UNABLE_TO_CONNECT);
  }
}

}  // namespace sfctl
