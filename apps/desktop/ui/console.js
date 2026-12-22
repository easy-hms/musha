const invoke = window.__TAURI__.core.invoke;
const byId = (id) => document.getElementById(id);
const buttons = [...document.querySelectorAll("[data-action]")];
const dialog = byId("confirmation");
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
    "Quit Lara LAN Console?",
    "This stops the clinic server. Staff cannot connect until you reopen the console.",
    "Quit launcher",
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
};
let current;
let release;
let pending;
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
  };
  for (const button of buttons) button.disabled = busy || !enabled[button.dataset.action];
  buttons.find((button) => button.dataset.action === "install_update").hidden = !release;
  if (!current) return;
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

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    current = (await invoke("status")) || current;
    render();
  } catch {
    text(
      "action-error",
      "The launcher status could not be read. Reopen Lara LAN Console to retry.",
    );
  } finally {
    refreshing = false;
  }
}

async function perform(action) {
  if (busy) return;
  busy = true;
  text("action-error", "");
  text("action-status", actions[action]);
  render();
  try {
    const output = await invoke(
      action,
      action === "install_update" ? { version: release.version } : {},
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
    };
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
    text(
      "action-error",
      typeof error === "string" ? error : "The launcher could not complete this operation.",
    );
  } finally {
    busy = false;
    await refresh();
    render();
  }
}

for (const button of buttons) {
  button.addEventListener("click", () => {
    const action = button.dataset.action;
    if (!confirmations[action]) {
      void perform(action);
      return;
    }
    pending = action;
    const [title, detail, label] = confirmations[action];
    text("confirmation-title", title);
    text("confirmation-detail", detail);
    text("confirmation-action", label);
    dialog.returnValue = "";
    dialog.showModal();
  });
}

dialog.addEventListener("close", () => {
  if (dialog.returnValue === "confirm" && pending) void perform(pending);
  pending = undefined;
});

void refresh();
window.setInterval(() => {
  if (!busy) void refresh();
}, 1300);
