import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const web = join(root, "apps", "web");
const payload = join(root, "apps", "desktop", "src-tauri", "generated", "payload");
const executable = process.platform === "win32" ? "clinic.exe" : "clinic";
const goOS = { darwin: "darwin", linux: "linux", win32: "windows" }[process.platform];
const goArch = { arm64: "arm64", x64: "amd64" }[process.arch];
if (!goOS || !goArch) throw new Error("Build the pilot natively on an ARM64 or x64 desktop host.");

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: "inherit",
    shell: command === "npm.cmd",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], web);
rmSync(payload, { recursive: true, force: true });
mkdirSync(join(payload, "public"), { recursive: true });
run("go", ["build", "-trimpath", "-o", join(payload, executable), "."], web, {
  ...process.env,
  GOOS: goOS,
  GOARCH: goArch,
  CGO_ENABLED: "0",
});
for (const asset of ["build", "clinic-sign-in.svg", "favicon.ico"]) {
  cpSync(join(web, "public", asset), join(payload, "public", asset), { recursive: true });
}
cpSync(join(web, "release", "install.env"), join(payload, "install.env"));
