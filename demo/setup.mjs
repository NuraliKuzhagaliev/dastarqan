// node demo/setup.mjs
//
// Windows x64: takes the wallet engine and the mixnet proxy out of the official Zingo PC release that this fork is based
// on, so Rust is not needed. Nothing is installed. Elsewhere compile them, which needs Rust and CMake:
// npx --yes yarn@1.22.22 neon && npx --yes yarn@1.22.22 mixnet
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const URL_OF_RELEASE =
  "https://github.com/zingolabs/zingo-pc/releases/download/zingo-pc-3.1.1-210/Zingo.PC-3.1.1-210-x64.zip";
const SHA256 = "53f6405afa4edb3824f54deb08df4299217e71b9b639af9e14811fe270addcc1";
const FILES = {
  "resources/app.asar.unpacked/build/native.node": "src/native.node",
  "resources/nym-proxy.exe": "resources/nym-proxy.exe",
  "vcruntime140.dll": "src/vcruntime140.dll",
  "vcruntime140_1.dll": "src/vcruntime140_1.dll",
};

const app = fileURLToPath(new URL("..", import.meta.url));
const cache = join(app, "demo", "data", "engine");
const archive = process.argv[2] ?? join(cache, "zingo-pc.zip"); // a path given by hand skips the download

const stop = (reason) => {
  console.error(reason);
  process.exit(1);
};
const sha256 = async (file) => {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
};

if (process.platform !== "win32" || process.arch !== "x64")
  stop("There is a ready engine for Windows x64 only. Compile it here: see Installation in README.md");

mkdirSync(cache, { recursive: true });
if (!existsSync(archive)) {
  console.log("Downloading the official Zingo PC release, 287 MB...");
  const response = await fetch(URL_OF_RELEASE);
  if (!response.ok) stop(`GitHub answered ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(archive));
}
if ((await sha256(archive)) !== SHA256) stop(`The checksum is wrong. Delete ${archive} and try again.`);

// The full path: the tar of Git Bash, which may come first, cannot read a zip.
const tar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const { status } = spawnSync(tar, ["-xf", archive, "-C", cache, ...Object.keys(FILES)], { stdio: "inherit" });
if (status !== 0) stop("The archive could not be unpacked.");
for (const [from, to] of Object.entries(FILES)) copyFileSync(join(cache, from), join(app, to));
if (!process.argv[2]) rmSync(archive);
console.log("The engine is in src/native.node. Start the wallet: node demo/run.mjs");
