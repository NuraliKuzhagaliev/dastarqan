import React from "react";
import { createRoot } from "react-dom/client";
import "../../src/theme/tokens.css";
import "../../src/index.css";
import "../../src/components/common/Global.css";
import "./page.css";
import { createWorld } from "./world.mjs";

type World = ReturnType<typeof createWorld>;
declare global {
  interface Window {
    dastarqanWorld: World;
  }
}

const query = new URLSearchParams(window.location.search);
const root = createRoot(document.getElementById("root")!);

// The page holds the world; every wallet is the same page in a frame, which talks to its parent.
if (query.has("wallet")) {
  import("./Wallet").then(({ default: Wallet }) =>
    root.render(<Wallet language={query.get("lang") === "ru" ? "ru" : "en"} />),
  );
} else {
  window.dastarqanWorld = createWorld();
  import("./Stage").then(({ default: Stage }) => root.render(<Stage />));
}
