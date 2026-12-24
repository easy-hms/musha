const invoke = window.__TAURI__.core.invoke;
const byId = (id) => document.getElementById(id);
const buttons = [...document.querySelectorAll("[data-action]")];
const dialog = byId("confirmation");
const lanForm = byId("lan-form");
const lanAddress = byId("lan-address");
const lanError = byId("lan-error");
const confirmations = {
  stop: [
    "Stop the clinic server?",
    "Staff will lose access until you start the clinic again.",
    "Stop server",
  ],
  restart: [
    "Restart the clinic server?",
    "Staff will briefly lose access while the clinic restarts.",
    "Restart server",
  ],
  quit: [
    "Quit Easy HMS Musha Console?",
    "This stops the clinic server. Staff cannot connect until you reopen the console.",
    "Quit launcher",
  ],
  configure_lan: [
    "Change the staff HTTPS address?",
    "The clinic restarts briefly. Staff must use the new link and trust the clinic certificate on each device.",
    "Apply and restart",
  ],
  install_update: [
    "Install this update?",
    "The clinic stays online while the package downloads. It will then stop briefly, back up SQLite, and install the update.",
    "Install update",
  ],
};
const actions = {
  open_clinic: "Opening the clinic…",
  start: "Starting the clinic…",
  stop: "Waiting for clinic requests to finish…",
  restart: "Restarting the clinic…",
  quit: "Stopping the clinic before exit…",
  copy_staff_link: "Copying the HTTPS link…",
  test_staff_link: "Testing HTTPS from this host…",
  backup: "Backing up SQLite…",
  diagnostics: "Preparing a diagnostics file…",
  check_update: "Checking the signed update channel…",
  install_update: "Downloading and verifying the update, then backing up the clinic…",
  configure_lan: "Setting up staff HTTPS…",
  reveal_certificate: "Showing the certificate file…",
};
let current;
let release;
let pending;
let pendingArgs = {};
let lanEdited = false;
let announceTimer;
let busy = false;
let refreshing = false;

function text(id, value) {
  const element = byId(id);
  if (element.textContent !== value) element.textContent = value;
}

function show(id, value) {
  byId(id).hidden = !value;
  text(id, value || "");
}

function render() {
  const ready = Boolean(current?.localUrl);
  const enabled = {
    start: current && !current.running,
    stop: current?.running,
    restart: ready,
    quit: current,
    open_clinic: ready,
    copy_staff_link: current?.staffUrl,
    test_staff_link: ready && current?.staffUrl,
    backup: current,
    diagnostics: current,
    check_update: current?.updatesEnabled,
    install_update: release,
    reveal_certificate: current?.certificate,
  };
  for (const button of buttons) button.disabled = busy || !enabled[button.dataset.action];
  buttons.find((button) => button.dataset.action === "install_update").hidden = !release;
  byId("lan-submit").disabled = busy || !current;
  if (!current) return;
  renderStaffHttps();
  const status = current.status;
  byId("host-status").dataset.state = status;
  text("host-status", status[0].toUpperCase() + status.slice(1));
  text("host-detail", current.detail);
  show("local-url", current.localUrl && `On this host: ${current.localUrl}`);
  text("staff-url", current.staffUrl || "No LAN HTTPS address configured.");
  text(
    "backup-time",
    current.lastBackup
      ? `Last backup: ${new Date(current.lastBackup.timestamp * 1000).toLocaleString()}`
      : "No backup recorded yet.",
  );
  show("backup-path", current.lastBackup?.path);
  text("installed-version", `Installed: ${current.version}`);
  text(
    "update-channel",
    current.updatesEnabled
      ? "Updates are installed only when you approve them."
      : "This pilot build has no signed update channel.",
  );
  show("release-version", release && `Version ${release.version} is available.`);
  show("release-notes", release?.notes);
}

function staffHost() {
  try {
    return current?.staffUrl ? new URL(current.staffUrl).hostname : "";
  } catch {
    return "";
  }
}

function renderStaffHttps() {
  const configured = staffHost();
  if (!lanEdited && document.activeElement !== lanAddress) {
    const value = configured || current.suggestedAddress || "";
    if (lanAddress.value !== value) lanAddress.value = value;
  }
  text("lan-submit", configured ? "Change address" : "Turn on staff HTTPS");
  byId("certificate").hidden = !current.certificate;
  text("certificate-fingerprint", current.certificate?.fingerprint || "");
}

// aria-invalid drives both the error styling and its announcement, so the
// client check and the launcher's own validation share one presentation.
function setFieldError(message, announce = false) {
  const ids = (lanAddress.getAttribute("aria-describedby") || "")
    .split(/\s+/)
    .filter((id) => id && id !== "lan-error");
  if (message) ids.push("lan-error");
  lanAddress.setAttribute("aria-describedby", ids.join(" "));
  lanAddress.setAttribute("aria-invalid", message ? "true" : "false");
  text("lan-error", message);
  const announcer = byId("field-announcer");
  clearTimeout(announceTimer);
  announcer.textContent = "";
  if (message && announce) {
    announceTimer = setTimeout(() => {
      announcer.textContent = `Clinic address: ${message}`;
    }, 500);
  }
}

function addressProblem() {
  const value = lanAddress.value.trim();
  if (!value) return "Enter the address staff devices will use, such as front-desk.local.";
  if (/^[\d.]+$/.test(value) || /^\[?[\da-f]*:[\da-f:]*\]?$/i.test(value)) {
    return "Use a DNS name such as front-desk.local, not an IP address.";
  }
  if (/[:/]/.test(value)) return "Enter only the name, without https:// or a port number.";
  if (value.length > 253 || !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+\.?$/.test(value)) {
    return "Use a full DNS name with letters, numbers, and hyphens, such as front-desk.local.";
  }
  return "";
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    current = (await invoke("status")) || current;
    render();
  } catch {
    text(
      "action-error",
      "The launcher status could not be read. Reopen Easy HMS Musha Console to retry.",
    );
  } finally {
    refreshing = false;
  }
}

async function perform(action, args = {}) {
  if (busy) return;
  busy = true;
  text("action-error", "");
  text("action-status", actions[action]);
  render();
  try {
    const output = await invoke(
      action,
      action === "install_update" ? { version: release.version } : args,
    );
    const messages = {
      start: "Clinic server started.",
      stop: "Clinic server stopped.",
      restart: "Clinic server restarted.",
      copy_staff_link: "HTTPS staff link copied.",
      test_staff_link:
        "HTTPS responded from this host. Test on a staff device before sharing the link.",
      backup: `SQLite backup created: ${output}`,
      diagnostics: `Diagnostics exported: ${output}`,
      configure_lan: `Staff HTTPS is set up. Share ${output} after trusting the clinic certificate on each staff device.`,
      reveal_certificate: "The clinic certificate is shown in the file manager.",
    };
    if (action === "configure_lan") lanEdited = false;
    if (action === "check_update") release = output;
    text(
      "action-status",
      action === "check_update"
        ? release
          ? `Version ${release.version} is available.`
          : "You are up to date."
        : messages[action] || "",
    );
  } catch (error) {
    text("action-status", "");
    const message =
      typeof error === "string" ? error : "The launcher could not complete this operation.";
    if (action === "configure_lan") {
      setFieldError(message);
      lanAddress.focus();
    } else {
      text("action-error", message);
    }
  } finally {
    busy = false;
    await refresh();
    render();
  }
}

function request(action, args = {}, confirm = Boolean(confirmations[action])) {
  if (!confirm) {
    void perform(action, args);
    return;
  }
  pending = action;
  pendingArgs = args;
  const [title, detail, label] = confirmations[action];
  text("confirmation-title", title);
  text("confirmation-detail", detail);
  text("confirmation-action", label);
  dialog.returnValue = "";
  dialog.showModal();
}

for (const button of buttons) {
  button.addEventListener("click", () => request(button.dataset.action));
}

lanForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const problem = addressProblem();
  if (problem) {
    setFieldError(problem);
    lanAddress.focus();
    return;
  }
  setFieldError("");
  // Only a running clinic restarts, so only then is there anything to confirm.
  request("configure_lan", { address: lanAddress.value.trim() }, Boolean(current?.running));
});

lanAddress.addEventListener("input", () => {
  lanEdited = true;
  if (lanAddress.getAttribute("aria-invalid") === "true" && !addressProblem()) setFieldError("");
});

lanAddress.addEventListener("blur", () => {
  if (lanEdited) setFieldError(addressProblem(), true);
});

dialog.addEventListener("close", () => {
  if (dialog.returnValue === "confirm" && pending) void perform(pending, pendingArgs);
  pending = undefined;
  pendingArgs = {};
});

setFieldError("");

void refresh();
window.setInterval(() => {
  if (!busy) void refresh();
}, 1300);
