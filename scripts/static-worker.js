const APP_DOCUMENT = "/index.html";

export default {
  async fetch(request, env) {
    if (!env?.ASSETS?.fetch) {
      return new Response("Static assets are unavailable.", { status: 503 });
    }

    const url = new URL(request.url);
    if (url.pathname === "/") {
      url.pathname = APP_DOCUMENT;
      return env.ASSETS.fetch(new Request(url.toString(), request));
    }

    return env.ASSETS.fetch(request);
  },
};
