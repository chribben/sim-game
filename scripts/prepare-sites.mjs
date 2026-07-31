import { access, cp, mkdir, rm } from "node:fs/promises";

const viteOutput = new URL("../.sites-static/", import.meta.url);
const sitesPublic = new URL("../sites-runtime/public/", import.meta.url);

await access(new URL("index.html", viteOutput));
await access(new URL("models/swimmer.glb", viteOutput));

await rm(sitesPublic, { recursive: true, force: true });
await mkdir(sitesPublic, { recursive: true });
await cp(viteOutput, sitesPublic, { recursive: true });
