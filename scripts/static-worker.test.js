import assert from "node:assert/strict";
import test from "node:test";

import worker from "./static-worker.js";

function createAssets() {
  const requests = [];

  return {
    requests,
    binding: {
      async fetch(request) {
        requests.push(new URL(request.url).pathname);
        return new Response("asset ok");
      },
    },
  };
}

test("the Sites worker serves the Vite document at the site root", async () => {
  const assets = createAssets();
  const response = await worker.fetch(new Request("https://example.test/"), {
    ASSETS: assets.binding,
  });

  assert.equal(response.status, 200);
  assert.deepEqual(assets.requests, ["/index.html"]);
});

test("the Sites worker passes asset requests through unchanged", async () => {
  const assets = createAssets();
  await worker.fetch(
    new Request("https://example.test/assets/app.js"),
    { ASSETS: assets.binding },
  );

  assert.deepEqual(assets.requests, ["/assets/app.js"]);
});

test("the Sites worker fails quickly without the asset binding", async () => {
  const response = await worker.fetch(new Request("https://example.test/"), {});

  assert.equal(response.status, 503);
});
