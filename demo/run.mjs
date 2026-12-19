// node demo/run.mjs              starts this wallet from source
// node demo/run.mjs aliya bolat  starts one window for each person, every one with wallets of its own
//
// Settings and wallets live in demo/data/<person>, never in an installed Zingo PC, and the page is served to this
// computer only. Stops when every window is closed, or on Ctrl+C.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = resolve(fileURLToPath(new URL("..", import.meta.url)));
const people = process.argv.slice(2).filter((arg) => /^[a-z0-9]+$/.test(arg));
const url = "http://localhost:3000";

if (!existsSync(join(app, "node_modules")) || !existsSync(join(app, "src", "native.node"))) {
  console.error("Not set up yet. See Installation in README.md.");
  process.exit(1);
}

const env = { ...process.env, HOST: "localhost", PORT: "3000", BROWSER: "none" };
delete env.ELECTRON_RUN_AS_NODE; // set by some editors' terminals; Electron would open no window
const isUp = async () => (await fetch(url).catch(() => null))?.ok ?? false;

let page;
if (!(await isUp())) {
  for (const script of ["generate-swapkit-secrets.js", "stage-ses.js"])
    spawnSync(process.execPath, [join("scripts", script)], { cwd: app, env, stdio: "inherit" });
  page = spawn(process.execPath, [join("scripts", "start.js")], {
    cwd: app,
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  page.on("exit", (code) => process.exit(code ?? 1));
  console.log("Building the page. The first time takes about a minute.");
  while (!(await isUp())) await new Promise((done) => setTimeout(done, 1000));
}

const electron = createRequire(join(app, "package.json"))("electron"); // the path of the program
const windows = (people.length ? people : ["me"]).map((person) => {
  const profile = join(app, "demo", "data", person);
  const settings = join(profile, "Zingo PC", "settings.json");
  if (!existsSync(settings)) {
    // Throwaway wallets with test coins: no need to ask Windows Hello each time. Settings can turn it back on.
    mkdirSync(join(profile, "Zingo PC"), { recursive: true });
    writeFileSync(settings, JSON.stringify({ all: { requireDeviceAuth: false } }));
  }
  const args = process.env.DEBUG_PORT ? [".", `--remote-debugging-port=${process.env.DEBUG_PORT++}`] : ["."];
  return spawn(electron, args, { cwd: app, env: { ...env, ZINGO_DEV_DIR: profile }, stdio: "inherit" });
});

const stop = () => {
  windows.forEach((window) => window.kill());
  page?.removeAllListeners("exit");
  page?.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await Promise.all(windows.map((window) => new Promise((done) => window.on("exit", done))));
stop();
