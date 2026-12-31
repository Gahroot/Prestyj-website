// Stands between people and a finished app, which itself has no way in or out.
//   port 8080: the private link. Who can reach it is decided by the address it is bound to.
//   port 8081: the public link's door. It starts LOCKED: every request, with or without the right
//              passcode, gets the same empty "Not open yet" page. While the file OPEN_FILE exists it
//              is open, and then nothing gets through without the passcode.
// It logs nothing about requests.
import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer, request } from "node:http";

const APP = { host: process.env.APP_HOST ?? "app", port: Number(process.env.APP_PORT ?? 8080) };
const PASSCODE = process.env.PASSCODE;
const COOKIE = "first_win_pass";
const OPEN_FILE = process.env.OPEN_FILE ?? "/tmp/open";
const isOpen = () => existsSync(OPEN_FILE);
if (!PASSCODE || PASSCODE.length < 16) process.exit(1);

const hash = (value) => createHash("sha256").update(`first-win:${value}`).digest();
const EXPECTED = hash(PASSCODE);
const isPasscode = (value) => timingSafeEqual(hash(String(value)), EXPECTED);
// The cookie holds a digest, so the passcode itself is not kept in the browser.
const TICKET = createHash("sha256").update(`ticket:${PASSCODE}`).digest("hex");

const cookies = (req) =>
  String(req.headers.cookie ?? "")
    .split(";")
    .map((c) => c.trim())
    .filter(Boolean);
const hasTicket = (req) =>
  cookies(req).some((c) => {
    const value = c.startsWith(`${COOKIE}=`) ? c.slice(COOKIE.length + 1) : "";
    return (
      value.length === TICKET.length && timingSafeEqual(Buffer.from(value), Buffer.from(TICKET))
    );
  });

function appHeaders(req, isPublic) {
  const headers = { ...req.headers, "x-forwarded-proto": isPublic ? "https" : "http" };
  const rest = cookies(req).filter((c) => !c.startsWith(`${COOKIE}=`));
  if (rest.length) headers.cookie = rest.join("; ");
  else delete headers.cookie;
  for (const name of Object.keys(headers))
    if (name.startsWith("cf-") || name === "x-forwarded-for") delete headers[name];
  return headers;
}

const page = (text, form) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Private preview</title><style>body{font:18px/1.5 system-ui;max-width:26rem;margin:18vh auto;padding:0 1.5rem;color:#1d1d1f}input,button{font:inherit;padding:.6rem .8rem;width:100%;box-sizing:border-box;margin-top:.8rem}</style><h1>Private preview</h1><p>${text}</p>${form ? '<form method="post" action="/__open"><label>Passcode<input name="code" autocomplete="off" required></label><button>Open</button></form>' : ""}</html>`;
const NOT_OPEN =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Not open yet</title><p style="font:18px system-ui;text-align:center;margin-top:30vh">Not open yet</p></html>';

function html(res, status, text, form = false) {
  send(res, status, page(text, form), "open");
}
function send(res, status, body, door) {
  res.writeHead(status, {
    // Lets the runner tell our door from an error page on the way to it.
    "x-door": door,
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex",
  });
  res.end(body);
}

function open(res) {
  res.writeHead(303, {
    location: "/",
    "set-cookie": `${COOKIE}=${TICKET}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`,
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
  });
  res.end();
}

async function door(req, res) {
  const url = new URL(req.url, "http://link");
  if (url.pathname.startsWith("/__open")) {
    let code = decodeURIComponent(url.pathname.slice("/__open/".length));
    if (req.method === "POST") {
      let body = "";
      for await (const chunk of req) if ((body += chunk).length > 1000) return res.destroy();
      code = new URLSearchParams(body).get("code")?.trim() ?? "";
    }
    if (isPasscode(code)) return open(res);
    await new Promise((resolve) => setTimeout(resolve, 500));
    return html(res, 401, "That passcode is not right.", true);
  }
  html(res, 401, "Enter the passcode you were given to open this preview.", true);
}

function forward(req, res, isPublic) {
  const upstream = request(
    { ...APP, method: req.method, path: req.url, headers: appHeaders(req, isPublic) },
    (reply) => {
      res.writeHead(reply.statusCode, { ...reply.headers, "x-robots-tag": "noindex" });
      reply.pipe(res);
    },
  );
  upstream.on("error", () =>
    res.headersSent
      ? res.destroy()
      : html(res, 502, "The app is not answering. Try again in a moment."),
  );
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
}

// Live connections opened through the door end when it is locked again.
const live = new Set();
setInterval(() => {
  if (live.size && !isOpen()) for (const socket of live) socket.destroy();
}, 500).unref();

function serve(port, isPublic) {
  const server = createServer((req, res) => {
    if (isPublic && !isOpen()) return send(res, 403, NOT_OPEN, "locked");
    if (isPublic && !hasTicket(req)) return void door(req, res).catch(() => res.destroy());
    forward(req, res, isPublic);
  });
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    if (isPublic && !isOpen()) return socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    if (isPublic && !hasTicket(req)) return socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
    if (isPublic) {
      live.add(socket);
      socket.on("close", () => live.delete(socket));
    }
    const upstream = request({
      ...APP,
      method: req.method,
      path: req.url,
      headers: appHeaders(req, isPublic),
    });
    upstream.on("upgrade", (reply, appSocket, appHead) => {
      const lines = [`HTTP/1.1 101 ${reply.statusMessage}`];
      for (let i = 0; i < reply.rawHeaders.length; i += 2)
        lines.push(`${reply.rawHeaders[i]}: ${reply.rawHeaders[i + 1]}`);
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (appHead.length) socket.write(appHead);
      if (head.length) appSocket.write(head);
      appSocket.on("error", () => socket.destroy());
      socket.on("close", () => appSocket.destroy());
      appSocket.pipe(socket).pipe(appSocket);
    });
    upstream.on("response", () => socket.destroy());
    upstream.on("error", () => socket.destroy());
    upstream.end();
  });
  server.listen(port);
}
serve(Number(process.env.PRIVATE_PORT ?? 8080), false);
serve(Number(process.env.PUBLIC_PORT ?? 8081), true);
process.on("SIGTERM", () => process.exit(0));
