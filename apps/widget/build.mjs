import { copyFileSync, mkdirSync, watch } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("./src/widget.js", import.meta.url));
const destination = fileURLToPath(new URL("../dashboard/public/widget.js", import.meta.url));

function build() {
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  console.log("Built dashboard public/widget.js");
}

build();

if (process.argv.includes("--watch")) {
  watch(fileURLToPath(new URL("./src", import.meta.url)), build);
}
