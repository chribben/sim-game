import { copyFile, cp, mkdir, rm } from "node:fs/promises";

const sitesOutput = new URL("../sites-runtime/dist/", import.meta.url);
const productionOutput = new URL("../dist/", import.meta.url);
const outputConfigDirectory = new URL("../dist/.openai/", import.meta.url);
const serverDirectory = new URL("../dist/server/", import.meta.url);

await rm(productionOutput, { recursive: true, force: true });
await cp(sitesOutput, productionOutput, { recursive: true });

await Promise.all([
  mkdir(outputConfigDirectory, { recursive: true }),
  mkdir(serverDirectory, { recursive: true }),
]);

await Promise.all([
  copyFile(
    new URL("../.openai/hosting.json", import.meta.url),
    new URL("hosting.json", outputConfigDirectory),
  ),
  copyFile(
    new URL("static-worker.js", import.meta.url),
    new URL("index.js", serverDirectory),
  ),
]);
