"use strict";

const element = (id) => document.getElementById(id);
const info = element("notice");
let selectedModule = null;
let scanActive = false;
let statusInfo = {};
let firmwareModule = null;
let firmwareUid = null;   // the module the Firmware panel was opened for
let moduleList = [];
let layoutCells = [];   // board.json cells, for Assign to cell
let imageList = [];
const expandedModules = new Set();   // addresses whose More strip is open
const flapTargets = new Map();       // address -> the flap number last typed, kept across refreshes

// A message clears after a few seconds (an error stays longer), so an old one isn't read as current state.
let noticeTimer = 0;
function notice(message, failure = false) {
  info.textContent = message;
  info.classList.toggle("error", failure);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { info.textContent = ""; }, failure ? 15000 : 6000);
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

async function job(path, method, input, attempts = 80) {
  const reply = await api(path, method, input);
  if (!reply.job) return reply;
  for (let attempt = 0; attempt < attempts; attempt++) {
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

// The display as it stands (App page): every cell of the layout with the flap its module reports. The layout
// has no module sizes, so a drum that carries words is drawn six columns wide (200 mm against 33) and any other one.
let liveLayout = null;
const LIVE_COLOURS = { yellow: "#e8c45c", blue: "#5b8fd6", orange: "#e39a52", green: "#6bbd8b", red: "#dd5e4e", white: "#ececea" };
const LIVE_SYMBOLS = {   // viewBox and shapes; any other symbol shows its name
  "#ball": ["0 0 24 24", '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7.5l3.6 2.6-1.4 4.2h-4.4l-1.4-4.2z"/>'],
  "#star": ["0 0 24 24", '<path d="M12 2.2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.1l-6.1 3.5 1.5-6.8L2.2 9.2l6.9-.7z"/>'],
  "#trophy": ["0 0 24 24", '<path d="M8 3h8l1-1 1 1-1 2-1 0v4a4 4 0 01-3 3.9V16h3v2H8v-2h3v-3.1A4 4 0 018 9V5H7L6 3l1-1z"/><path d="M8 6H5v2a3 3 0 003 3zM16 6h3v2a3 3 0 01-3 3z" fill="none" stroke="currentColor" stroke-width="1.2"/>'],
  "#boot": ["0 0 32 14", '<path d="M2.6 10.6L2.1 5Q2.1 2.6 4.5 2.3L10 2.7Q12 1.3 13.6 2.1L15.2 3.3Q22 5.6 28 7.3Q30.5 8.1 30.4 10.1L30.3 10.8" fill="none" stroke="currentColor"/><path d="M2.4 10.4L30.4 10.7L30 12.1L3 11.9ZM2.4 3.6L4.3 3.1L4.7 7.2L2.3 7.5ZM15 3.9L16.3 4.3L12.3 10.5L11 10.5ZM17.5 4.6L18.8 5L14.8 10.5L13.5 10.5ZM20 5.3L21.3 5.7L17.3 10.6L16 10.6Z"/>'],
  "#net": ["0 0 24 24", '<g fill="none" stroke="currentColor"><path d="M7 7.5h10l3 3.5v7.5M7 7.5l-3 3.5v7.5M4 11h16M8 7.5v11M12 7.5v11M16 7.5v11M4 14.7h16M5.5 9.3h13" stroke-width=".7"/><path d="M2.5 19.5V5h19v14.5" stroke-width="1.9"/><path d="M1 19.6h22"/></g>'],
};

const answering = (m) => m.known && m.lastSeenMsAgo !== undefined && m.lastSeenMsAgo < 60000;

function renderLive(modules) {
  const drums = liveLayout?.drums || {};
  const wide = {};
  for (const [drum, items] of Object.entries(drums)) {
    wide[drum] = items.filter((item) => /^[^|#:]{4,}$/.test(item)).length > 5 ? 6 : 1;
  }
  const rows = new Map();
  for (const cell of (liveLayout?.cells || []).slice().sort((a, b) => a.row - b.row || a.column - b.column)) {
    if (!rows.has(cell.row)) rows.set(cell.row, []);
    rows.get(cell.row).push(cell);
  }
  element("live").hidden = !rows.size;
  if (!rows.size) return;
  const board = element("live-board");
  const columns = Math.max(...[...rows.values()].map((cells) => cells.reduce((sum, c) => sum + (wide[c.drum] || 1), 0)));
  // As large as fits: the page's width, about 42rem of height, and no flap over 4rem.
  board.style.setProperty("--w", `min(4rem, ${(42 / rows.size / 1.45).toFixed(3)}rem, calc((min(100vw, 74rem) - 3rem) / ${columns} - 2px))`);
  const shape = JSON.stringify([...rows.values()].map((cells) => cells.map((cell) => wide[cell.drum] || 1)));
  if (board.dataset.shape !== shape) {
    board.dataset.shape = shape;
    board.replaceChildren(...[...rows.values()].map((cells) => {
      const row = node("div");
      row.className = "live-row";
      row.append(...cells.map((cell) => {
        const flap = node("span");
        flap.style.setProperty("--n", wide[cell.drum] || 1);
        return flap;
      }));
      return row;
    }));
  }
  let missing = 0, unhomed = 0;
  const words = [];
  [...rows.values()].forEach((cells, r) => {
    const line = [];
    cells.forEach((cell, c) => {
      const flap = board.children[r].children[c];
      const module = modules.find((m) => m.known && m.row === cell.row && m.column === cell.column);
      const items = drums[cell.drum] || [];
      const seen = module && answering(module);
      const placed = seen && module.flap !== undefined;
      if (!seen) missing++;
      else if (!placed) unhomed++;
      // A drum whose flaps the layout does not name shows the flap's number.
      const item = !placed ? "" : items.length ? items[Math.round(module.flap) % items.length] : String(Math.round(module.flap));
      const symbol = Object.hasOwn(LIVE_SYMBOLS, item) ? LIVE_SYMBOLS[item] : null;
      const colour = item.startsWith("c:") ? item.slice(2) : "";
      const text = item.startsWith("#") ? item.split(/[#-]/).pop().toUpperCase() : colour ? "" : item.split("|")[0];
      if (text || colour) line.push(text || colour);
      const known = flap.dataset.item;
      flap.className = `lf${placed ? "" : " missing"}`;
      if (known === item) return;
      flap.dataset.item = item;
      flap.style.background = colour ? LIVE_COLOURS[colour] || colour : "";
      flap.style.setProperty("--k", Math.min(1, ((wide[cell.drum] || 1) > 1 ? 11.5 : 2.2) / Math.max(1, text.length)).toFixed(3));
      if (symbol) flap.innerHTML = `<svg viewBox="${symbol[0]}" fill="currentColor">${symbol[1]}</svg>`;
      else flap.textContent = text;
      if (known !== undefined) flap.classList.add("turned");
    });
    if (line.length) words.push(line.join(" "));
  });
  board.setAttribute("aria-label", words.join(", ") || "Blank");
  element("live-note").textContent = ["On the display now",
    missing ? `${missing} module${missing === 1 ? "" : "s"} not answering` : "",
    unhomed ? `${unhomed} not homed` : ""].filter(Boolean).join(" · ");
}

async function readStatus() {
  statusInfo = await api("/api/status");
  const s = statusInfo;
  element("connection").textContent = s.wifi ? `${s.hostname}.local · ${s.ip}` : "Wi-Fi offline";
  element("unlock").hidden = !s.adminEnabled;
  element("app-link").hidden = !s.app;
  element("app-title").textContent = s.appTitle || s.app || "App";
  const fault = element("power-fault");
  fault.textContent = s.carrier?.fault || "";
  fault.hidden = !s.carrier?.fault;
  if (activePage() !== "status") {
    showPause((await api("/api/controls")).controls);
    return;
  }
  const [controls, modules] = await Promise.all([
    api("/api/controls").then((result) => result.controls),
    api("/api/modules"),
  ]);
  showPause(controls);
  const app = controls.filter((control) => control.group === "app");

  // Display: the app and what it shows (with the mode chosen, when that differs: "Results (auto)"), the
  // modules' health, and the app's own readings.
  const modeControl = app.find((c) => c.type === "select" && (c.options || []).includes(s.appMode));
  const shown = s.appMode ? s.appMode[0].toUpperCase() + s.appMode.slice(1) : "";
  const appText = !s.app ? "None: controller firmware only"
    : [s.appTitle || s.app, shown].filter(Boolean).join(" · ") +
      (modeControl && modeControl.value !== s.appMode ? ` (${modeControl.value})` : "");
  const known = modules.filter((m) => m.known);
  // Counted against every module there should be: the layout's cells, and any module found outside it.
  const expected = modules.filter((m) => m.known || m.row).length;
  const unhomed = known.filter((m) => m.mode && !m.homed).length;
  const outdated = known.filter((m) => m.outdated).length;
  const modulesText = !known.length ? "None found: use Find modules"
    : [`${known.filter(answering).length} of ${expected} answering`, unhomed ? `${unhomed} unhomed` : "all homed",
      outdated ? `${outdated} outdated` : "", `${s.timeoutsPerMinute} timeouts/min`].filter(Boolean).join(" · ");
  const display = [["App", appText, s.app ? "#app" : ""]];
  if (s.carrier?.supported) display.push(["Display power", String(s.carrier.rail).replace(/^Display /, "").replace(/^./, (c) => c.toUpperCase())]);
  display.push(["Modules", modulesText, "#modules"]);
  const readings = app.filter((c) => !c.writable && c.value !== undefined);
  if (readings.length) {
    const lines = node("span");
    for (const c of readings) lines.append(node("small", `${c.name}: ${controlValue(c)}`));
    display.push([`${s.appTitle || "App"} data`, lines, "#app"]);
  }

  // Power: only what the board measures (current and power need a shunt; temperature a TMP117).
  const power = [];
  const reading = (name, value, unit) => {
    if (typeof value === "number") power.push([name, `${value.toFixed(2)} ${unit}`]);
  };
  if (s.carrier?.supported) {
    const measured = s.carrier.board === "controller-mini" ? "Module" : "Supply";   // where mini measures current
    reading("Supply voltage", s.carrier.voltage, "V");
    reading("Module voltage", s.carrier.moduleVoltage, "V");
    reading(`${measured} current`, s.carrier.current, "A");
    reading(`${measured} power`, s.carrier.power, "W");
    reading("Panel temperature", s.carrier.temperature, "°C");
  }

  element("module-power").hidden = !s.carrier?.moduleSwitch;
  element("module-power-state").textContent = s.carrier?.moduleSwitch || "";

  // Controller: firmware in the Update page's words, uptime, Wi-Fi, time.
  const development = String(s.build).startsWith("dev-");
  const appBuild = s.project && s.project !== "controller";
  const firmware = node("span", `${appBuild ? s.appTitle || s.project : "Controller firmware"} ${development ? "· development build" : s.build}`);
  const firmwareNote = [development ? s.build : "", appBuild ? `includes controller firmware ${s.controllerVersion}` : ""]
    .filter(Boolean).join(" · ");
  if (firmwareNote) firmware.append(node("small", firmwareNote));
  const uptime = Math.floor(s.uptimeMs / 1000);
  const days = Math.floor(uptime / 86400);
  const signal = s.rssi >= -60 ? "strong" : s.rssi >= -72 ? "good" : "weak";
  const controller = [
    ["Firmware", firmware, "#update"],
    ["Uptime", `${days ? `${days}d ` : ""}${Math.floor(uptime / 3600) % 24}h ${Math.floor(uptime / 60) % 60}m`],
    ["Wi-Fi", s.wifi ? `${s.ssid || "Connected"} · ${signal} (${s.rssi} dBm)` : s.networkJoining ? "Connecting" : "Offline",
      "#network"],
    ["Time", s.timeSynced ? new Date(s.epoch * 1000).toLocaleString() : "Waiting for network time"],
  ];

  const group = (title, facts) => {
    const list = node("dl");
    list.className = "metrics";
    list.append(...facts.map(([name, value, link]) => {
      const entry = node(link ? "a" : "div");
      if (link) {
        entry.href = link;
        entry.className = "tile";
      }
      const detail = node("dd");
      detail.append(value);   // text, or an element with a note under it
      entry.append(node("dt", name), detail);
      return entry;
    }));
    return [node("h3", title), list];
  };
  element("metrics").replaceChildren(...group("Display", display),
    ...(power.length ? group("Power", power) : []), ...group("Controller", controller));
}

// Updates paused (the Display "pause" control): a banner on every page, with Resume.
function showPause(controls) {
  const pause = controls.find((control) => control.id === "pause");
  // The App page has the Paused/Active button itself.
  element("paused").hidden = pause?.value !== "ON" || activePage() === "app";
}

async function moduleAction(address, operation, body = {}) {
  await job(`/api/modules/${address}/${operation}`, "POST", body);
  notice(`Module ${address} · ${operation} sent`);
}

async function readModules() {
  renderModules(await api("/api/modules"));
}

async function readLayoutCells() {
  const board = await api("/api/board");
  layoutCells = Array.isArray(board.cells) ? board.cells : [];
}

// A picker of the layout's cells and a button that binds this module's UID to the chosen one.
function assignTools(m) {
  const picker = node("select");
  picker.setAttribute("aria-label", `Cell for module ${m.address}`);
  picker.append(new Option("Assign to cell…", ""));
  for (const cell of layoutCells) {
    const owner = cell.uid && cell.uid !== m.uid ? " (another module)" : "";
    picker.append(new Option(`Row ${cell.row}, column ${cell.column} · ${cell.drum}${owner}`, `${cell.row},${cell.column}`));
  }
  if (m.row) picker.value = `${m.row},${m.column}`;
  const assign = button("Assign", async () => {
    if (!picker.value) throw new Error("Choose a cell first");
    const [row, column] = picker.value.split(",").map(Number);
    await job(`/api/modules/${m.address}/map`, "POST", { row, column, uid: m.uid });
    await readLayoutCells();
    element("restart-note").hidden = false;
    notice(`Module ${m.address} assigned to row ${row}, column ${column}. Restart to apply it.`);
  });
  return [picker, assign];
}

// Module firmware versions are numeric: major, minor, patch and release candidate in one byte each (255 = final).
function versionText(version) {
  if (version > 0 && version < 0x100) return `dev ${version}`;   // 0.0.0-rc.N: a development build
  const release = `${version >>> 24}.${(version >>> 16) & 255}.${(version >>> 8) & 255}`;
  const candidate = version & 255;
  return `${release}${candidate === 255 ? "" : `-rc.${candidate}`}`;
}

const CHIPS = { 0x466: "STM32", 0x1000: "PY32" };

function boardText(chip, revision) {
  if (!chip) return "—";
  return `${CHIPS[chip] || `chip 0x${chip.toString(16)}`} · v0.${revision}`;
}

function badge(text, kind) {
  const output = node("span", text);
  output.className = `badge ${kind || ""}`;
  return output;
}

function moduleFirmware(module) {
  const cell = node("td");
  if (!module.bootloaderVersion) {
    cell.textContent = module.firmware ?? "—";
    return cell;
  }
  const version = module.applicationVersion;
  cell.textContent = version ? `${versionText(version)} · boot ${module.bootloaderVersion}`
    : `no application · boot ${module.bootloaderVersion}`;
  const update = module.update;
  if (update && update.state) {
    const label = update.reason ? `${update.state}: ${update.reason}` : update.state;
    cell.append(badge(label, update.state));
  } else if (module.outdated) {
    cell.append(badge(`update to ${versionText(module.latestVersion)}`, "outdated"));
  }
  return cell;
}

function renderModules(modules) {
  // Board order: by row, then column; modules without a cell after them, by address.
  const place = (m) => [m.row ?? Infinity, m.column ?? Infinity, m.address];
  modules = modules.slice().sort((a, b) => {
    const [x, y] = [place(a), place(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  const rows = modules.flatMap((m) => {
    const row = node("tr");
    const seen = m.lastSeenMsAgo === undefined ? "—" : `${Math.floor(m.lastSeenMsAgo / 1000)}s ago`;
    // Module: address and cell, the board under it.
    const name = node("td");
    const title = node("strong", String(m.address));
    const where = m.row ? `Row ${m.row}, column ${m.column} · ${m.drum}` : "No cell";
    name.append(title, where + (m.enumMismatch ? ` · ENUM position ${m.enumPosition}` : ""),
      node("small", boardText(m.chipId, m.boardRevision)));
    // State: mode and homing, then the flap; current while it moves, the last stop only when it wasn't clean.
    const state = node("td", m.mode ? `${m.mode} · ${m.homed ? "homed" : "unhomed"}` : m.known ? "Seen" : "Missing");
    const detail = [m.flap === undefined ? "" : `flap ${Number(m.flap).toFixed(2)}`,
      m.mode && m.mode !== "idle" && m.currentMa !== undefined ? `${m.currentMa} mA` : "",
      m.stop && !["done", "-"].includes(m.stop) ? `last stop: ${m.stop}` : ""].filter(Boolean).join(" · ");
    if (detail) state.append(node("small", detail));
    row.append(name, moduleFirmware(m), state, node("td", seen));

    const cell = node("td");
    const tools = node("div");
    tools.className = "actions";
    const more = node("div");
    more.className = "actions";
    if (m.known) {
      tools.append(button("identify", () => moduleAction(m.address, "identify")),
        button("home", () => moduleAction(m.address, "home")));
      const target = node("input");
      target.type = "number";
      target.min = "0";
      target.max = "63";
      target.value = flapTargets.get(m.address) ?? "0";
      target.setAttribute("aria-label", `Target flap for module ${m.address}`);
      // Select the number on focus, so a new one can be typed straight over it.
      target.addEventListener("focus", () => target.select());
      target.addEventListener("mouseup", (event) => event.preventDefault());
      target.addEventListener("input", () => flapTargets.set(m.address, target.value));
      target.addEventListener("keydown", (event) => { if (event.key === "Enter") go.click(); });
      const go = button("Go", () => {
        if (!target.validity.valid || target.value === "") throw new Error("Enter a valid flap number");
        return moduleAction(m.address, "flap", { flap: Number(target.value) });
      });
      tools.append(target, go);
      more.append(button("test", () => moduleAction(m.address, "test")),
        button("stop", () => moduleAction(m.address, "stop")));
      if (m.uid && layoutCells.length) more.append(...assignTools(m));
    }
    if (m.known && m.bootloaderVersion) {
      if (m.outdated) tools.append(button("Update", () => installImage([m.address], m.latestImage, false)));
      more.append(button("Firmware", () => {
        if (!element("module-firmware").hidden && firmwareModule === m.address) closePanel("module-firmware");
        else openFirmware(m.address);
      }));
    }
    more.append(button(m.saved ? "Settings · saved" : "Settings", () => {
      if (!element("module-settings").hidden && selectedModule === m.address) return closePanel("module-settings");
      return readModuleSettings(m.address);
    }));
    const open = expandedModules.has(m.address);
    const toggle = button(open ? "Less ▴" : "More ▾", () => {
      if (expandedModules.has(m.address)) expandedModules.delete(m.address);
      else expandedModules.add(m.address);
      renderModules(moduleList);
    });
    toggle.classList.add("secondary");
    toggle.setAttribute("aria-expanded", String(open));
    tools.append(toggle);
    cell.append(tools);
    row.append(cell);
    if (!open) return [row];
    const strip = node("tr");
    strip.className = "more-row";
    const stripCell = node("td");
    stripCell.colSpan = 5;
    stripCell.append(more);
    strip.append(stripCell);
    return [row, strip];
  });
  moduleList = modules;
  // Placement can give the panel's address to another module: close the panel rather than act on the wrong one.
  const shown = modules.find((m) => m.address === firmwareModule);
  if (!element("module-firmware").hidden && firmwareUid && shown?.uid !== firmwareUid) {
    closePanel("module-firmware");
    notice(`Module ${firmwareModule} changed address; open its Firmware panel again`, true);
  }
  const outdated = modules.filter((m) => m.known && m.outdated).length;
  element("update-outdated").hidden = !outdated;
  element("update-outdated").textContent = `Update outdated (${outdated})`;
  const table = element("module-rows");
  if (table.contains(document.activeElement) && ["INPUT", "SELECT"].includes(document.activeElement.tagName)) return;
  if (rows.length === 0) {
    const row = node("tr");
    const cell = node("td", "No modules detected. Select Find modules to place them.");
    cell.colSpan = 5;
    row.append(cell);
    rows.push(row);
  }
  table.replaceChildren(...rows);
}

function closePanel(id) {
  element(id).hidden = true;
  if (id === "module-settings") selectedModule = null;
  if (id === "module-firmware") {
    firmwareModule = null;
    element("erase-confirm").value = "";
  }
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

async function readImages() {
  const result = await api("/api/module-images");
  // By board, newest version first; development builds (0.0.0-rc.N) after the releases.
  const dev = (image) => image.version > 0 && image.version < 0x100;
  imageList = result.images.slice().sort((a, b) => dev(a) - dev(b) ||
    boardText(a.chipId, a.boardRevision).localeCompare(boardText(b.chipId, b.boardRevision)) || b.version - a.version);
  const update = result.update;
  element("images-state").textContent = update.transferring ? `Updating modules with ${update.image}…`
    : update.busy ? `${update.queued} module update${update.queued === 1 ? "" : "s"} queued`
      : imageList.length ? "" : "No module images yet. Upload one, or enable daily checks on the Update page.";
  element("image-rows").replaceChildren(...imageList.map((image) => {
    const row = node("tr");
    row.append(node("td", image.name), node("td", boardText(image.chipId, image.boardRevision)),
      node("td", versionText(image.version)),
      node("td", image.added ? new Date(image.added * 1000).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—"),
      node("td", `${(image.size / 1024).toFixed(1)} KB`));
    const cell = node("td");
    cell.append(button("Delete", async () => {
      if (!confirm(`Delete ${image.name}?`)) return;
      await api(`/api/module-images/${image.name}/delete`, "POST", {});
      notice(`${image.name} deleted`);
      await readImages();
    }));
    row.append(cell);
    return row;
  }));
}

async function installImage(addresses, image, revert) {
  await job("/api/modules/update", "POST", { image, addresses, revert });
  notice(`${revert ? "Older version" : "Update"} queued for module${addresses.length === 1 ? "" : "s"} ${addresses.join(", ")}`);
  await readImages();
}

function openFirmware(address) {
  const module = moduleList.find((m) => m.address === address);
  if (!module) return;
  firmwareModule = address;
  firmwareUid = module.uid || null;
  // Erase checks the UID on the controller; without one it can't, so it waits for Find modules to report it.
  element("firmware-erase").disabled = !firmwareUid;
  element("firmware-erase").title = firmwareUid ? "" : "Select Find modules first, so the controller knows this module's UID";
  element("firmware-title").textContent = `Module ${address} firmware`;
  element("firmware-facts").textContent = `${boardText(module.chipId, module.boardRevision)} · installed ${
    module.applicationVersion ? versionText(module.applicationVersion) : "none"} · bootloader ${module.bootloaderVersion}`;
  const fits = imageList.filter((image) => image.chipId === module.chipId && image.boardRevision === module.boardRevision);
  element("firmware-image").replaceChildren(...(fits.length ? fits.map((image) => {
    const option = node("option", `${versionText(image.version)} · ${image.name}`);
    option.value = image.name;
    option.selected = image.name === module.latestImage;
    return option;
  }) : [node("option", "No images for this board")]));
  element("erase-phrase").textContent = `erase ${address}`;
  element("erase-confirm").value = "";
  element("module-firmware").hidden = false;
  element("module-firmware").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function sendImage(file) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const progress = element("image-progress");
    xhr.open("POST", `/api/module-images/${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-Admin-Password", element("admin-password").value);
    progress.hidden = false;
    progress.value = 0;
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress.value = 100 * event.loaded / event.total; };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let message = "Image upload failed";
        try { message = JSON.parse(xhr.responseText).error || message; } catch {}
        reject(new Error(message));
      }
    };
    xhr.onerror = () => reject(new Error("Connection interrupted during image upload"));
    xhr.onloadend = () => { progress.hidden = true; };
    xhr.send(file);
  });
}

// Each cell offers its own drum's flaps (from board.json, so whatever app is installed); choosing one moves the
// module showing that cell there. The app would undo a manual move, so every move pauses it first (it may have
// been resumed on the App page since the last one).
async function moveCell(module, flap, label) {
  await api("/api/controls/pause", "POST", { value: "ON" });
  await job(`/api/modules/${module.address}/flap`, "POST", { flap, uid: module.uid ?? undefined });
  notice(`Row ${module.row}, column ${module.column}: ${label}. The app is paused; untick Pause updates on the App page to resume.`);
}

function renderLayout(board, modules = []) {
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
    const module = modules.find((m) => m.known && m.row === cell.row && m.column === cell.column);
    const items = board.drums?.[cell.drum] || [];
    const picker = node("select");
    picker.setAttribute("aria-label", `Flap for row ${cell.row}, column ${cell.column}`);
    items.forEach((item, flap) => picker.append(new Option(`${flap} · ${item === "" ? "(blank)" : item}`, flap)));
    if (module && module.flap !== undefined && items.length) picker.value = String(Math.round(module.flap) % items.length);
    picker.disabled = !module || !module.homed || !items.length;
    picker.addEventListener("change", () => action(picker, () =>
      moveCell(module, Number(picker.value), picker.selectedOptions[0].textContent)));
    tile.append(picker, node("small", module ? `Module ${module.address}${module.homed ? "" : " · not homed"}`
      : `Module ${cell.address ?? "?"} · not found`));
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
    // A build without update counts leaves "count" out, and the setting with it.
    element("count-setting").hidden = update.count === undefined;
    form.elements.count.checked = update.count ?? false;
  }
  element("install-update").disabled = update.busy || !update.available;
  element("check-update").disabled = update.busy || update.checking || !update.enabled;
  const percent = update.total ? Math.floor(100 * update.received / update.total) : 0;
  // Installed and available side by side, so an offered version can be compared with what runs now.
  // An app build is one image: the app with the controller firmware compiled in. Name the app by its title.
  const development = update.version.startsWith("dev-");
  const app = update.project !== "controller";
  const name = app ? statusInfo.appTitle || update.project : "Controller firmware";
  element("version-installed").textContent = development ? `${name} · development build` : `${name} ${update.version}`;
  element("version-installed-note").textContent = [development ? update.version : "",
    app ? (update.controllerVersion ? `app · includes controller firmware ${update.controllerVersion}` : "app")
      : "no app installed"].filter(Boolean).join(" · ");
  element("version-available").textContent = update.available ? `${name} ${update.available}`
    : !update.enabled ? "Checks are off" : update.lastCheck ? "Up to date" : "Not checked yet";
  element("version-available-note").textContent = [
    update.available && development ? "a development build counts as older than any release" : "",
    update.lastCheck ? `last checked ${new Date(update.lastCheck * 1000).toLocaleString()}` : ""].filter(Boolean).join(" · ");
  element("module-catalog").textContent = update.moduleImages || "";
  element("update-state").textContent = update.error || (
    update.busy && update.total ? `Updating firmware · ${percent}%`
      : update.busy || update.checking ? "Checking firmware catalog…" : "");
  if (loadFields) element("app-picker").elements.prereleases.checked = update.prereleases;
  const choice = element("app-choice");
  const apps = update.apps || [];
  const listed = JSON.stringify(apps);
  // The app running now, by title: switching to anything else removes it.
  const runningName = update.project !== "controller" ? statusInfo.appTitle || update.project : "";
  if (choice.dataset.listed !== listed) {
    choice.dataset.listed = listed;
    choice.replaceChildren(...apps.map((app) => {
      const option = document.createElement("option");
      option.value = app.project;
      const base = app.project !== "controller" && app.controllerVersion ? ` · controller ${app.controllerVersion}` : "";
      // The plain controller firmware is listed too: installing it is how an app is removed.
      const name = app.project === "controller" ? "No app: controller only" : app.name;
      const removes = !app.running && runningName ? ` · removes ${runningName}` : "";
      option.textContent = `${name} ${app.version}${app.prerelease ? " (pre-release)" : ""}${base}${app.running ? " · running" : removes}`;
      return option;
    }));
    const other = apps.find((app) => !app.running);
    if (other) choice.value = other.project;
  }
  if (update.apps && !apps.length) choice.replaceChildren(new Option("No apps for this board"));
  choice.disabled = update.busy || !apps.length;
  element("app-picker").querySelector("[type=submit]").disabled = update.busy || !apps.length;
  element("list-apps").disabled = update.busy;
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
    if (current) {
      link.setAttribute("aria-current", "page");
      const nav = link.parentElement;   // on a phone the menu scrolls: bring the current page's link into it
      nav.scrollLeft = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
    }
    else link.removeAttribute("aria-current");
    element(link.hash.substring(1)).hidden = !current;
  });
  if (activePage() !== "status") readStatus().catch(() => {});   // the pause banner, for this page
  if (activePage() === "status") await readStatus();
  if (activePage() === "status" && statusInfo.carrier?.supported) {
    const board = await api("/api/settings/board");
    const fields = element("carrier-form").elements;
    // Only controller-rail has the shunt setting, the panel and the fan. A hidden field must not block saving.
    for (const label of element("carrier-form").querySelectorAll("[data-rail]")) {
      label.hidden = !board.panel;
      label.querySelector("input, select").disabled = !board.panel;
    }
    fields.statusLed.value = board.statusLed;
    if (board.panel) {
      for (const key of ["shuntMicroOhms", "oled", "panelLed"]) fields[key].value = board[key];
      fields.fan.checked = board.fan;
    }
    // Only boards that limit motor starts report it.
    element("motor-limit").hidden = fields.motorLimit.disabled = board.motorLimit === undefined;
    fields.motorLimit.checked = board.motorLimit === true;
    element("carrier-settings").hidden = false;
  }
  if (activePage() === "update") await readUpdate(true);
  if (activePage() === "modules") {
    await readImages();
    await readLayoutCells();
    await readModules();
    await showCycle();
    await readModuleOptions();
  }
  if (activePage() === "layout") {
    const board = await api("/api/board");
    renderLayout(board, await api("/api/modules"));
    element("board-json").value = JSON.stringify(board, null, 2);
    element("starter-board").hidden = !statusInfo.appStarterBoard;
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
    element("app-advanced").hidden = !statusInfo.appSettings;
    job("/api/app/log").then((reply) => {
      element("app-log").hidden = false;
      if (element("app-log").open) readAppLog(reply);   // still open from an earlier visit: show the fresh rows
    }).catch(() => { element("app-log").hidden = true; });
    await readControls();
    liveLayout = await api("/api/board");
    renderLive(await api("/api/modules"));
  }
}

// The App page: the entities the app and the controller register for Home Assistant, as form controls.
// Display text stays a Home Assistant and console command: on the page it could only spell characters, not the
// club, symbol and colour flaps (the Layout page sets any flap).
const DISPLAY_CONTROLS = ["pause", "home", "stop"];
let controlsShown = "";

function controlValue(control) {
  if (control.value === undefined || control.value === "None") return "—";
  if (control.device_class === "timestamp") {
    const time = new Date(control.value);
    return Number.isNaN(time.getTime()) ? control.value : time.toLocaleString();
  }
  return control.unit_of_measurement ? `${control.value} ${control.unit_of_measurement}` : control.value;
}

// After a command is accepted, the controller re-reads the values on its next pass. Until then a refresh
// would show the old value, so the control keeps what the user chose for a moment.
const CONTROL_HOLD_MS = 2500;

async function sendControl(control, value, message) {
  await api(`/api/controls/${control.id}`, "POST", { value });
  const target = document.querySelector(`[data-control="${control.id}"]`);
  if (target) target.dataset.hold = String(Date.now() + CONTROL_HOLD_MS);
  notice(message);
  await readControls();
}

// Pause updates as a state button: "Paused" (amber) or "Active" (green); a click switches it.
function pauseButton(control) {
  const state = node("button");
  state.type = "button";
  state.dataset.control = control.id;
  state.title = control.help || "";
  showPauseState(state, control.value === "ON");
  state.addEventListener("click", () => action(state, async () => {
    const pause = !state.classList.contains("paused");
    await sendControl(control, pause ? "ON" : "OFF", pause ? "Updates paused" : "Updates active: the app moves the modules");
    showPauseState(state, pause);
    element("paused").hidden = !pause || activePage() === "app";
  }));
  return state;
}
function showPauseState(state, paused) {
  state.className = `state ${paused ? "paused" : "active"}`;
  state.textContent = paused ? "Paused" : "Active";
  state.setAttribute("aria-pressed", String(paused));
}

function controlElement(control) {
  const { id, name, type } = control;
  if (id === "pause") return pauseButton(control);
  if (!control.writable) {
    const reading = node("div");
    const value = node("strong", controlValue(control));
    value.dataset.control = id;
    reading.append(node("small", name), value);
    return reading;
  }
  if (type === "button") return button(name, () => sendControl(control, "PRESS", `${name} sent`));
  if (type === "switch") {
    const label = node("label");
    label.className = "check";
    const input = node("input");
    input.type = "checkbox";
    input.dataset.control = id;
    input.addEventListener("change", () => action(input, () =>
      sendControl(control, input.checked ? "ON" : "OFF", `${name} ${input.checked ? "on" : "off"}`)));
    label.append(input, ` ${name}`);
    return label;
  }
  // A short choice (two to five short options) is a row of buttons: one click, and every option in view.
  const choices = control.options || [];
  if (type === "select" && choices.length >= 2 && choices.length <= 5 && choices.every((o) => o.length <= 10)) {
    const box = node("div");
    box.className = "control";
    const group = node("div");
    group.className = "segmented";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", name);
    group.dataset.control = id;
    for (const option of control.options || []) {
      const choice = node("button", option.length < 3 ? option.toUpperCase() : option);
      choice.type = "button";
      choice.dataset.value = option;
      choice.setAttribute("role", "radio");
      if (control.optionHelp?.[option]) choice.title = control.optionHelp[option];
      choice.addEventListener("click", () => action(group, async () => {
        markChoice(group, option);
        applyWhen(id, option);
        await sendControl(control, option, `${name}: ${option}`);
      }));
      group.append(choice);
    }
    box.append(node("strong", name), group);
    if (control.optionHelp || control.help) {
      const about = node("small");
      about.className = "choice-help";
      group.about = { element: about, texts: control.optionHelp || {}, help: control.help || "" };
      box.append(about);
    }
    markChoice(group, control.value);
    return box;
  }
  if (type === "select") {
    const label = node("label", name);
    const select = node("select");
    select.dataset.control = id;
    select.append(...(control.options || []).map((option) => new Option(option, option)));
    select.addEventListener("change", () => action(select, () => {
      applyWhen(id, select.value);
      return sendControl(control, select.value, `${name}: ${select.value}`);
    }));
    label.append(select);
    return label;
  }
  const form = node("form");
  form.className = "control-form";
  const label = node("label", name);
  const input = node("input");
  input.dataset.control = id;
  if (type === "number") {
    input.type = "number";
    for (const key of ["min", "max", "step"]) if (control[key] !== undefined) input[key] = control[key];
  } else {
    input.maxLength = control.max ?? 255;
  }
  input.addEventListener("input", () => { input.dataset.edited = "1"; });   // keep typed text until it is sent
  const send = node("button", type === "text" ? "Send" : "Set");
  send.type = "submit";
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    action(send, async () => {
      const sent = String(input.value);   // the input stays editable while the request runs
      await sendControl(control, sent, `${name} sent`);
      if (String(input.value) === sent) delete input.dataset.edited;
    });
  });
  label.append(input);
  form.append(label, send);
  return form;
}

function markChoice(group, value) {
  for (const choice of group.children) {
    const on = choice.dataset.value === value;
    choice.classList.toggle("on", on);
    choice.setAttribute("aria-checked", String(on));
  }
  // The chosen option's description, when the app gives one ("optionHelp").
  if (group.about) group.about.element.textContent = group.about.texts[value] || group.about.help;
}

// "when": {"<control id>": [values]} – a control that applies only while another has one of those values
// (Premier League: the table stat in table mode). Hidden otherwise.
const controlValues = {};
function applyWhen(id, value) {
  if (id !== undefined) controlValues[id] = value;
  for (const item of document.querySelectorAll("#app-controls [data-when]")) {
    const when = JSON.parse(item.dataset.when);
    item.hidden = !Object.entries(when).every(([other, values]) =>
      controlValues[other] === undefined || values.includes(controlValues[other]));
  }
}

// A control with the one-line explanation its entity carries ("help"), shown under it.
function withHelp(control) {
  const item = controlElement(control);
  if (!control.help || item.querySelector?.(".segmented")) return item;   // buttons show their own help
  const box = node("div");
  box.className = "control";
  box.append(item, node("small", control.help));
  return box;
}

// App page: writable controls in the panels their "section" names (in order of first use); read-only values in
// one status line under the title.
function appLayout(app) {
  const sections = new Map();
  for (const control of app.filter((c) => c.writable)) {
    const title = control.section || "Settings";
    if (!sections.has(title)) sections.set(title, []);
    const item = withHelp(control);
    if (control.when) item.dataset.when = JSON.stringify(control.when);
    sections.get(title).push(item);
  }
  const panels = [...sections].map(([title, items]) => {
    const panel = node("div");
    panel.className = "panel";
    const fields = node("div");
    fields.className = "fields";
    fields.append(...items);
    panel.append(node("h3", title), fields);
    return panel;
  });
  const readings = app.filter((c) => !c.writable).map((control) => {
    const reading = node("span");
    const value = node("strong", controlValue(control));
    value.dataset.control = control.id;
    reading.append(`${control.name}: `, value);
    if (control.help) reading.title = control.help;
    return reading;
  });
  element("app-status").replaceChildren(...readings);
  element("app-status").hidden = !readings.length;
  return panels;
}

async function readControls() {
  const { controls } = await api("/api/controls");
  const app = controls.filter((control) => control.group === "app");
  const display = DISPLAY_CONTROLS.map((id) => controls.find((control) => control.id === id)).filter(Boolean);
  const layout = JSON.stringify([...app, ...display].map(({ value, ...definition }) => definition));
  if (layout !== controlsShown) {
    controlsShown = layout;
    element("app-controls").replaceChildren(...appLayout(app));
    element("app-controls").hidden = !app.length;
    element("display-controls").replaceChildren(...display.map((control) => {
      const item = controlElement(control);   // a toolbar: the explanation is the tooltip
      if (control.help) item.title = control.help;
      return item;
    }));
  }
  for (const control of [...app, ...display]) {
    const target = document.querySelector(`[data-control="${control.id}"]`);
    // Leave a control alone while it is being used: focused, waiting on its own request (disabled), or
    // holding typed input that hasn't been sent.
    if (!target || target === document.activeElement || target.disabled || target.dataset.edited ||
        Date.now() < Number(target.dataset.hold || 0) ||
        control.value === undefined) continue;
    controlValues[control.id] = control.value;
    if (target.tagName === "STRONG") target.textContent = controlValue(control);
    else if (target.classList.contains("segmented")) markChoice(target, control.value);
    else if (target.classList.contains("state")) showPauseState(target, control.value === "ON");
    else if (target.type === "checkbox") target.checked = control.value === "ON";
    else if (target.tagName === "SELECT") {
      if ([...target.options].some((option) => option.value === control.value)) target.value = control.value;
    } else target.value = control.value;
  }
  applyWhen();
}

// Modules page, Advanced: keep development builds (releases don't count as newer than them).
async function readModuleOptions() {
  const settings = await api("/api/settings/modules");
  element("module-advanced").elements.keepDevBuilds.checked = settings.keepDevBuilds;
}
bindForm("module-advanced", async () => {
  const keepDevBuilds = element("module-advanced").elements.keepDevBuilds.checked;
  await api("/api/settings/modules", "PUT", { keepDevBuilds });
  notice(keepDevBuilds ? "Development builds are kept: releases don't replace them"
    : "Releases now count as newer than development builds: Update outdated will replace them");
  await readModules();
});

// Flap cycle: home all, then step every module together until stopped.
async function showCycle() {
  const status = await api("/api/status");
  element("cycle-state").textContent = status.cycling ? "Cycling. Stop cycle (or Stop all) ends it; the app stays paused."
    : "Homes every module, then steps them all together until stopped. The app is paused while it runs.";
}
bindForm("cycle-form", async (form) => {
  const step = Number(form.get("step")), intervalMs = Math.round(Number(form.get("interval")) * 1000);
  await job("/api/modules/cycle", "POST", { step, intervalMs });
  notice(`Cycle started: home, then ${step} flap${step === 1 ? "" : "s"} every ${intervalMs / 1000} s`);
  await showCycle();
});
element("cycle-stop").addEventListener("click", () => action(element("cycle-stop"), async () => {
  await job("/api/modules/cycle", "POST", { stop: true });
  notice("Cycle stopped");
  await showCycle();
}));

element("place").addEventListener("click", () => action(element("place"), async () => {
  notice("Finding modules…");
  const result = await job("/api/modules/place", "POST", {}, 400);   // a long chain with clashes can take a while
  notice(`${result.found} module${result.found === 1 ? "" : "s"} placed`);
  await readModules();
}));
element("scan").addEventListener("click", () => action(element("scan"), async () => {
  const result = await job("/api/modules/scan", "POST", {});
  notice(`${result.found} module${result.found === 1 ? "" : "s"} answered`);
  await readModules();
}));
element("restart").addEventListener("click", () => action(element("restart"), async () => {
  if (!confirm("Restart the controller now?")) return;
  await api("/api/restart", "POST", {});
  element("restart-note").hidden = true;
  notice("Restarting. The page reconnects when the controller is back.");
}));
element("home-all").addEventListener("click", () => action(element("home-all"), async () => {
  await job("/api/modules/home-all", "POST", {});
  notice("Home command sent");
}));
element("settings-close").addEventListener("click", () => closePanel("module-settings"));
element("firmware-close").addEventListener("click", () => closePanel("module-firmware"));
addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || activePage() !== "modules") return;
  for (const id of ["module-firmware", "module-settings"]) if (!element(id).hidden) closePanel(id);
});
element("update-outdated").addEventListener("click", () => action(element("update-outdated"), async () => {
  const result = await job("/api/modules/update-outdated", "POST", {});
  notice(result.modules ? `Updating ${result.modules} module${result.modules === 1 ? "" : "s"}` : "All modules are up to date");
  await readImages();
}));
bindForm("module-firmware", async (form) => {
  if (!imageList.some((image) => image.name === form.get("image"))) throw new Error("Choose an image for this board");
  await installImage([firmwareModule], form.get("image"), false);
});
element("firmware-revert").addEventListener("click", () => action(element("firmware-revert"), async () => {
  const image = element("firmware-image").value;
  if (!imageList.some((entry) => entry.name === image)) throw new Error("Choose an image for this board");
  await installImage([firmwareModule], image, true);
}));
element("firmware-erase").addEventListener("click", () => action(element("firmware-erase"), async () => {
  const typed = element("erase-confirm").value;
  if (typed.trim() !== `erase ${firmwareModule}`) throw new Error(`Type "erase ${firmwareModule}" to confirm`);
  await job(`/api/modules/${firmwareModule}/erase`, "POST", { confirm: typed, uid: firmwareUid ?? undefined });
  element("erase-confirm").value = "";
  notice(`Module ${firmwareModule} erased: it waits in its bootloader for an image`);
}));
bindForm("image-upload", async () => {
  const file = element("image-upload").elements.image.files[0];
  await sendImage(file);
  element("image-upload").reset();
  notice(`${file.name} stored`);
  await readImages();
  await readModules();
});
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
  renderLayout(board, await api("/api/modules"));
  notice("Layout saved. Restart the controller to load it in the app.");
});
element("starter-board").addEventListener("click", (event) => action(event.currentTarget, async () => {
  if (!confirm("Load the app's starter layout into the editor? Unsaved changes to the board JSON are discarded.")) return;
  const board = await api("/api/board/starter");
  element("board-json").value = JSON.stringify(board, null, 2);
  renderLayout(board);   // not saved yet: shown without modules, so nothing moves from an unsaved layout
  notice("The app's starter layout is loaded below, not saved. It replaces any module IDs mapped here: save it, then restart.");
}));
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
    ["shuntMicroOhms", "oled", "statusLed", "panelLed"].filter((key) => form.has(key))
      .map((key) => [key, Number(form.get(key))]),
  );
  for (const key of ["fan", "motorLimit"])
    if (!element("carrier-form").elements[key].disabled) options[key] = form.has(key);
  await api("/api/settings/board", "PUT", options);
  await readStatus();
  notice("Controller board settings saved");
});
for (const button of document.querySelectorAll("[data-power]")) {
  button.addEventListener("click", () => action(button, async () => {
    await api("/api/power", "POST", { action: button.dataset.power });
    notice("Module power requested");
    await readStatus();
  }));
}
setInterval(() => {
  if (activePage() === "app") readControls().catch(() => {});
}, 2000);
// Status tiles, and the pause banner on every page, every 5 s.
setInterval(() => { readStatus().catch(() => {}); }, 5000);
element("resume").addEventListener("click", (event) => action(event.currentTarget, async () => {
  await api("/api/controls/pause", "POST", { value: "OFF" });
  element("paused").hidden = true;
  notice("Updates resumed");
}));
// Settings JSON loads when opened, unless it holds unsaved edits; a load that finishes after the user started
// typing is dropped.
element("app-json").addEventListener("input", () => { element("app-json").dataset.edited = "1"; });
// An app's log (/api/app/log), when it has one: shown under Match log, loaded when opened.
async function readAppLog(given) {
  const reply = given || await job("/api/app/log");
  const lines = reply.data?.log || [];
  element("app-log-lines").replaceChildren(...(lines.length ? lines.map((line) => {
    const item = node("li", ` ${line.text}`);
    item.prepend(node("small", new Date(line.at).toLocaleTimeString()));
    return item;
  }) : [node("li", "Nothing logged since the controller started.")]));
}
element("app-log").addEventListener("toggle", () => {
  if (element("app-log").open) readAppLog().catch((error) => notice(error.message, true));
});

element("app-advanced").addEventListener("toggle", () => {
  const editor = element("app-json");
  if (!element("app-advanced").open || editor.dataset.edited) return;
  job("/api/settings/app").then((settings) => {
    if (!editor.dataset.edited) editor.value = JSON.stringify(settings.data, null, 2);
  }).catch((error) => notice(error.message, true));
});
bindForm("update-policy", async () => {
  const fields = element("update-policy").elements;
  const keys = ["enabled", "prereleases", "automatic", ...(element("count-setting").hidden ? [] : ["count"])];
  const options = Object.fromEntries(keys.map((key) => [key, fields[key].checked]));
  await api("/api/update", "PUT", options);
  await readUpdate(true);
  notice("Firmware update settings saved");
});
// Module images: the same catalog check as the Update page; new module images arrive with it.
element("images-check").addEventListener("click", (event) => action(event.currentTarget, async () => {
  await api("/api/update/check", "POST", {});
  element("images-state").textContent = "Checking the release catalog…";
  for (let i = 0; i < 60; ++i) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const update = await api("/api/update");
    if (!update.checking && !update.busy) {
      await readImages();
      notice(update.error ? `Check failed: ${update.error}` : update.moduleImages || "Catalog checked");
      return;
    }
  }
  await readImages();
}));
element("check-update").addEventListener("click", (event) => action(event.currentTarget, async () => {
  await api("/api/update/check", "POST", {});
  await readUpdate();
}));
element("install-update").addEventListener("click", (event) => action(event.currentTarget, async () => {
  if (!confirm("Install this firmware and restart the controller?")) return;
  await api("/api/update/install", "POST", {});
  notice("Firmware update started. Reconnect after the controller restarts.");
}));
element("list-apps").addEventListener("click", (event) => action(event.currentTarget, async () => {
  await api("/api/update/apps", "POST", { prereleases: element("app-picker").elements.prereleases.checked });
  notice("Reading the firmware catalog…");
}));
bindForm("app-picker", async (form) => {
  const app = JSON.parse(element("app-choice").dataset.listed || "[]").find((item) => item.project === form.get("project"));
  if (!app) return;
  const running = statusInfo.appTitle || statusInfo.app;
  const target = app.project === "controller" ? "the controller firmware with no app" : `${app.name} ${app.version}`;
  const warning = running && !app.running ? `This removes ${running}. ` : "";
  if (!confirm(`${warning}Install ${target} and restart the controller?`)) return;
  await api("/api/update/apps/install", "POST", { project: app.project });
  notice(`Installing ${app.name}. Reconnect after the controller restarts${app.running ? "" : ", then check the Layout page"}.`);
});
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
  const editor = element("app-json");
  const sent = editor.value;   // the editor stays editable during the save; only this text is saved
  await job("/api/settings/app", "PUT", JSON.parse(sent));
  if (editor.value === sent) delete editor.dataset.edited;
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
// Black page or light page, remembered by this browser.
function showTheme() {
  element("theme").setAttribute("aria-label", document.documentElement.dataset.theme === "light" ? "Black page" : "Light page");
}
element("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("theme", theme); } catch { /* storage blocked: this visit only */ }
  showTheme();
});
showTheme();
const events = new EventSource("/api/events");
events.addEventListener("modules", async (event) => {
  if (scanActive) return;
  scanActive = true;
  try {
    if (activePage() === "modules") {
      renderModules(JSON.parse(event.data));
      await readImages();
    }
    else if (activePage() === "app" && liveLayout) renderLive(JSON.parse(event.data));
    else if (activePage() === "status") await readStatus();
  } catch (error) {
    notice(error.message, true);
  } finally {
    scanActive = false;
  }
});
action(null, async () => { await readStatus(); await showPage(); });
