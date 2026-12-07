"use strict";

const element = (id) => document.getElementById(id);
const info = element("notice");
let selectedModule = null;
let scanActive = false;
let statusInfo = {};

function notice(message, failure = false) {
  info.textContent = message;
  info.classList.toggle("error", failure);
}

async function api(path, method = "GET", input) {
  const headers = {};
  if (method !== "GET") headers["X-Admin-Password"] = element("admin-password").value;
  if (input !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(path, {
    method, headers, body: input === undefined ? undefined : JSON.stringify(input),
  });
  const data = await response.json();
  if (response.status === 401) {
    element("unlock").hidden = false;
    element("admin-password").focus();
  }
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function job(path, method, input) {
  const reply = await api(path, method, input);
  if (!reply.job) return reply;
  for (let attempt = 0; attempt < 80; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    const result = await api(`/api/jobs/${reply.job}`);
    if (result.pending) continue;
    if (!result.ok) throw new Error(result.error || "Job failed");
    return result;
  }
  throw new Error("The controller is still processing the job");
}

function node(tag, text) {
  const output = document.createElement(tag);
  if (text !== undefined) output.textContent = text;
  return output;
}

function button(label, handle) {
  const output = node("button", label);
  output.type = "button";
  output.addEventListener("click", () => action(output, handle));
  return output;
}

async function action(control, handle) {
  if (control) control.disabled = true;
  try {
    await handle();
  } catch (error) {
    notice(error.message, true);
  } finally {
    if (control) control.disabled = false;
  }
}

function bindForm(id, handle) {
  const form = element(id);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    action(form.querySelector('button[type="submit"]'), () => handle(new FormData(form)));
  });
}

async function readStatus() {
  statusInfo = await api("/api/status");
  const s = statusInfo;
  element("connection").textContent = s.wifi ? `${s.hostname}.local · ${s.ip}` : "Wi-Fi offline";
  element("unlock").hidden = !s.adminEnabled;
  element("app-link").hidden = !s.appSettings;
  element("app-title").textContent = s.app ? `${s.app} settings` : "App settings";
  const uptime = Math.floor(s.uptimeMs / 1000);
  const facts = [
    ["Firmware", `${s.firmware} · ${s.build}`],
    ["Uptime", `${Math.floor(uptime / 3600)}h ${Math.floor(uptime / 60) % 60}m`],
    ["Wi-Fi", s.wifi ? `${s.ssid || "Connected"} · ${s.rssi} dBm` : s.networkJoining ? "Connecting" : "Offline"],
    ["Network time", s.timeSynced ? new Date(s.epoch * 1000).toLocaleString() : "Waiting for SNTP"],
    ["Bus timeouts per minute", s.timeoutsPerMinute],
    ["Application", s.app ? [s.app, s.appMode].filter(Boolean).join(" · ") : "Bench console"],
  ];
  if (s.carrier?.supported) {
    const power = s.carrier;
    const reading = (value, unit) => typeof value === "number" ? `${value.toFixed(2)} ${unit}` : "Unavailable";
    facts.push(
      ["Display power", power.rail], ["Supply voltage", reading(power.voltage, "V")],
      ["Supply current", reading(power.current, "A")], ["Supply power", reading(power.power, "W")],
      ["Panel temperature", reading(power.temperature, "°C")],
    );
  }
  element("metrics").replaceChildren(...facts.map(([name, value]) => {
    const entry = node("div");
    entry.append(node("dt", name), node("dd", value));
    return entry;
  }));
}

async function moduleAction(address, operation, body = {}) {
  await job(`/api/modules/${address}/${operation}`, "POST", body);
  notice(`Module ${address} · ${operation} sent`);
}

async function readModules() {
  renderModules(await api("/api/modules"));
}

function moduleFirmware(module) {
  if (!module.bootloaderVersion) return module.firmware ?? "—";
  const version = module.applicationVersion;
  const boot = `boot ${module.bootloaderVersion}`;
  if (!version) return boot;
  const release = `${version >>> 24}.${(version >>> 16) & 255}.${(version >>> 8) & 255}`;
  const candidate = version & 255;
  return `${release}${candidate === 255 ? "" : `-rc.${candidate}`} · ${boot}`;
}

function renderModules(modules) {
  const rows = modules.map((m) => {
    const row = node("tr");
    const seen = m.lastSeenMsAgo === undefined ? "—" : `${Math.floor(m.lastSeenMsAgo / 1000)}s ago`;
    const flap = m.flap === undefined ? "—" : Number(m.flap).toFixed(2);
    const position = m.row ? `${m.row}, ${m.column} · ${m.drum}${m.enumMismatch ? ` · ENUM position ${m.enumPosition}` : ""}` : "—";
    const state = m.mode ? `${m.mode} / ${m.homed ? "homed" : "unhomed"}` : m.known ? "Seen" : "Missing";
    for (const value of [m.address, position, moduleFirmware(m), state, flap,
      m.currentMa === undefined ? "—" : `${m.currentMa} mA`, m.stop || "—", seen]) row.append(node("td", value));

    const cell = node("td");
    const tools = node("div");
    tools.className = "actions";
    if (m.known) {
      for (const operation of ["identify", "home", "test", "stop"])
        tools.append(button(operation, () => moduleAction(m.address, operation)));
      const target = node("input");
      target.type = "number";
      target.min = "0";
      target.max = "63";
      target.value = "0";
      target.setAttribute("aria-label", `Target flap for module ${m.address}`);
      tools.append(target, button("Go", () => {
        if (!target.validity.valid || target.value === "") throw new Error("Enter a valid flap number");
        return moduleAction(m.address, "flap", { flap: Number(target.value) });
      }));
    }
    tools.append(button(m.saved ? "Settings · saved" : "Settings", () => readModuleSettings(m.address)));
    cell.append(tools);
    row.append(cell);
    return row;
  });
  const table = element("module-rows");
  if (table.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
  if (rows.length === 0) {
    const row = node("tr");
    const cell = node("td", "No modules detected. Run a scan to refresh the list.");
    cell.colSpan = 9;
    row.append(cell);
    rows.push(row);
  }
  table.replaceChildren(...rows);
}

async function readModuleSettings(address) {
  const result = await job(`/api/modules/${address}/settings`);
  selectedModule = address;
  element("module-title").textContent = `Module ${address} settings`;
  element("settings-source").textContent = `Values from ${result.source}`;
  element("module-fields").replaceChildren(...result.keys.map((key) => {
    const label = node("label", key.name);
    const input = node("input");
    input.name = key.name;
    input.type = "number";
    input.required = true;
    input.value = result.values[key.name];
    label.append(input, node("small", `${key.help} (default ${key.default})`));
    return label;
  }));
  element("module-settings").hidden = false;
}

function renderLayout(board) {
  const rows = new Map();
  const cells = (board.cells || []).slice().sort((a, b) => a.row - b.row || a.column - b.column);
  for (const cell of cells) {
    if (!rows.has(cell.row)) {
      const row = node("div");
      row.className = "grid-row";
      row.append(node("strong", `Row ${cell.row}`));
      rows.set(cell.row, row);
    }
    const tile = node("div", `Col ${cell.column} · ${cell.drum}`);
    tile.className = "cell";
    tile.append(node("small", `Module ${cell.address}`));
    rows.get(cell.row).append(tile);
  }
  element("grid").replaceChildren(...(rows.size ? rows.values() : [node("p", "No board layout is configured.")]));
}

function activePage() {
  return document.querySelector("nav [aria-current]")?.hash.substring(1);
}

async function readUpdate(loadFields = false) {
  const update = await api("/api/update");
  const form = element("update-policy");
  if (loadFields) {
    for (const key of ["enabled", "prereleases", "automatic"]) form.elements[key].checked = update[key];
  }
  element("install-update").disabled = update.busy || !update.available;
  const percent = update.total ? Math.floor(100 * update.received / update.total) : 0;
  element("update-state").textContent = update.error || (
    update.busy ? (update.total ? `Updating firmware · ${percent}%` : "Checking firmware catalog…")
      : update.available ? `Version ${update.available} is available.` : `Installed ${update.version}`);
}

function sendFirmware(file, replace) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const progress = element("update-progress");
    xhr.open("POST", "/api/update/image");
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-Admin-Password", element("admin-password").value);
    if (replace) xhr.setRequestHeader("X-Replace-App", "true");
    progress.hidden = false;
    progress.value = 0;
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress.value = 100 * event.loaded / event.total; };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let message = "Firmware upload failed";
        try { message = JSON.parse(xhr.responseText).error || message; } catch {}
        reject(new Error(message));
      }
    };
    xhr.onerror = () => reject(new Error("Connection interrupted during firmware upload"));
    xhr.onloadend = () => { progress.hidden = true; };
    xhr.send(file);
  });
}

async function showPage() {
  const desired = location.hash.substring(1);
  const links = [...document.querySelectorAll("nav a")];
  const selected = links.find((link) => link.hash.substring(1) === desired && !link.hidden) || links[0];
  links.forEach((link) => {
    const current = link === selected;
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    element(link.hash.substring(1)).hidden = !current;
  });
  if (activePage() === "status" && statusInfo.carrier?.supported) {
    const board = await api("/api/settings/board");
    const fields = element("carrier-form").elements;
    for (const key of ["shuntMicroOhms", "oled", "statusLed", "panelLed"]) fields[key].value = board[key];
    fields.fan.checked = board.fan;
    element("carrier-settings").hidden = false;
  }
  if (activePage() === "update") await readUpdate(true);
  if (activePage() === "modules") await readModules();
  if (activePage() === "layout") {
    const board = await api("/api/board");
    renderLayout(board);
    element("board-json").value = JSON.stringify(board, null, 2);
  }
  if (activePage() === "network") {
    const network = await api("/api/settings/network");
    const fields = element("network-form").elements;
    for (const name of ["ssid", "hostname", "timezone"]) fields[name].value = network[name] || "";
    const mqtt = await api("/api/settings/mqtt");
    const broker = element("mqtt-form").elements;
    for (const name of ["host", "port", "username", "name"]) broker[name].value = mqtt[name];
    broker.tls.checked = mqtt.tls;
    element("admin-mode").textContent = statusInfo.adminEnabled ? "Writes require the admin password." : "Writes are open to the local network.";
  }
  if (activePage() === "app") {
    const settings = await job("/api/settings/app");
    element("app-json").value = JSON.stringify(settings.data, null, 2);
  }
}

element("scan").addEventListener("click", () => action(element("scan"), async () => {
  const result = await job("/api/modules/scan", "POST", {});
  notice(`Scan found ${result.found} modules`);
  await readModules();
}));
element("home-all").addEventListener("click", () => action(element("home-all"), async () => {
  await job("/api/modules/home-all", "POST", {});
  notice("Home command sent");
}));
element("forget").addEventListener("click", () => action(element("forget"), async () => {
  await job(`/api/modules/${selectedModule}/forget`, "POST", {});
  notice("Saved settings removed");
  await readModuleSettings(selectedModule);
}));
bindForm("module-settings", async (form) => {
  const values = Object.fromEntries([...form.entries()].map(([name, value]) => [name, Number(value)]));
  await job(`/api/modules/${selectedModule}/settings`, "PUT", values);
  notice("Module settings saved");
});
bindForm("board-form", async () => {
  const board = JSON.parse(element("board-json").value);
  await job("/api/board", "PUT", board);
  renderLayout(board);
  notice("Layout saved. Restart the controller to load it in the app.");
});
bindForm("network-form", async (form) => {
  const settings = Object.fromEntries(form);
  if (settings.open) settings.password = "";
  else if (!settings.password) delete settings.password;
  delete settings.open;
  await api("/api/settings/network", "PUT", settings);
  element("network-form").elements.password.value = "";
  notice("Connection requested. Reconnect to the controller if its address changes.");
});
bindForm("carrier-form", async (form) => {
  const options = Object.fromEntries(
    ["shuntMicroOhms", "oled", "statusLed", "panelLed"].map((key) => [key, Number(form.get(key))]),
  );
  options.fan = form.has("fan");
  await api("/api/settings/board", "PUT", options);
  await readStatus();
  notice("Controller board settings saved");
});
setInterval(() => {
  if (activePage() === "status" && statusInfo.carrier?.supported) readStatus().catch(() => {});
}, 2000);
bindForm("update-policy", async () => {
  const fields = element("update-policy").elements;
  const options = Object.fromEntries(["enabled", "prereleases", "automatic"].map((key) => [key, fields[key].checked]));
  await api("/api/update", "PUT", options);
  await readUpdate(true);
  notice("Firmware update settings saved");
});
element("install-update").addEventListener("click", (event) => action(event.currentTarget, async () => {
  if (!confirm("Install this firmware and restart the controller?")) return;
  await api("/api/update/install", "POST", {});
  notice("Firmware update started. Reconnect after the controller restarts.");
}));
bindForm("upload-update", async () => {
  const fields = element("upload-update").elements;
  if (!confirm("Install this firmware image and restart the controller?")) return;
  await sendFirmware(fields.image.files[0], fields.replace.checked);
  notice("Firmware verified. The controller is restarting.");
});
setInterval(() => {
  if (activePage() === "update" && element("update-progress").hidden) readUpdate().catch(() => {});
}, 1500);
bindForm("mqtt-form", async (form) => {
  const fields = element("mqtt-form").elements;
  const settings = {
    host: form.get("host").trim(), port: Number(form.get("port")),
    username: form.get("username"), name: form.get("name").trim(), tls: fields.tls.checked,
  };
  if (fields.clearPassword.checked) settings.password = "";
  else if (form.get("password")) settings.password = form.get("password");
  await api("/api/settings/mqtt", "PUT", settings);
  fields.password.value = "";
  fields.clearPassword.checked = false;
  notice("MQTT settings saved");
});
bindForm("admin-form", async (form) => {
  const password = form.get("password");
  await api("/api/settings/admin", "PUT", { password });
  element("admin-password").value = password;
  element("admin-form").reset();
  await readStatus();
  await showPage();
  notice("Write access updated");
});
bindForm("app-form", async () => {
  await job("/api/settings/app", "PUT", JSON.parse(element("app-json").value));
  notice("App settings saved");
});
bindForm("restore-form", async () => {
  const file = element("restore-file").files[0];
  const backup = JSON.parse(await file.text());
  const limit = statusInfo.maxRequestBytes;
  if (limit && new TextEncoder().encode(JSON.stringify(backup)).length > limit) {
    throw new Error(`Backup exceeds the controller's ${limit}-byte restore limit`);
  }
  const result = await job("/api/backup", "PUT", backup);
  notice(`Restored settings for ${result.restored} modules.${result.restartRequired ? " Restart to load the layout in the app." : ""}`);
});
addEventListener("hashchange", () => action(null, showPage));
const events = new EventSource("/api/events");
events.addEventListener("modules", async (event) => {
  if (scanActive) return;
  scanActive = true;
  try {
    if (activePage() === "modules") renderModules(JSON.parse(event.data));
    else if (activePage() === "status") await readStatus();
  } catch (error) {
    notice(error.message, true);
  } finally {
    scanActive = false;
  }
});
action(null, async () => { await readStatus(); await showPage(); });
