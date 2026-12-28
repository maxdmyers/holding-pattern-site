// Serves the static site. Sends www to the bare domain, and http to https.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "www.playholdingpattern.com" || url.protocol === "http:") {
      url.hostname = "playholdingpattern.com";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
