// node demo/playground.mjs   builds the playground and serves it at http://localhost:4173, to this computer only
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { basename, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dist = fileURLToPath(new URL("playground/dist", import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const stats = await new Promise((done, fail) =>
  require("webpack")(require("./playground/webpack.config.js"), (error, result) =>
    error ? fail(error) : done(result),
  ),
);
if (stats.hasErrors()) {
  console.error(stats.toString({ all: false, errors: true }));
  process.exit(1);
}

createServer((request, response) => {
  // The site is flat: only a file name counts, so nothing outside the folder can be asked for.
  const name = basename(new URL(request.url, "http://localhost").pathname) || "index.html";
  const file = join(dist, name);
  if (!existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": TYPES[extname(name)] ?? "application/octet-stream" });
  createReadStream(file).pipe(response);
}).listen(port, "localhost", () => console.log(`Dastarqan playground: http://localhost:${port}`));
