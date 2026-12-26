<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:050807,50:0a2e22,100:2dffb3&height=220&section=header&text=2%20HTTP%20SERVER%20%E2%80%94%20ADVANCED&fontSize=52&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=HTTP%20server%20simulator%20with%20router%20and%20middleware&descAlignY=60&descSize=16" width="100%"/>

[![Typing SVG](https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=20&duration=2200&pause=600&color=2DFFB3&center=true&vCenter=true&width=760&lines=Middleware%20chain%20with%20toggles;Logging%20%E2%80%94%20records%20every%20request%20into%20the%20log%20table%20%28persiste;Auth%20%E2%80%94%20POST%2FPUT%2FDELETE%20on%20%2Fusers%20require%20Authorization%3A%20Bear)](https://github.com/mithaighar-toufiq/002-http-server)

![Language](https://img.shields.io/badge/Web-2dffb3?style=for-the-badge)
![Stars](https://img.shields.io/github/stars/mithaighar-toufiq/002-http-server?style=for-the-badge&color=ffd700)
![Built by](https://img.shields.io/badge/Built%20by-MITHAIGHAR%20TOUFIQ-black?style=for-the-badge)

</div>

---

HTTP server simulator with router and middleware

## Features

| Feature | Details |
|---|---|
| **Feature** | Middleware chain with toggles |
| **Feature** | Logging — records every request into the log table (persisted). |
| **Feature** | Auth — POST/PUT/DELETE on /users require Authorization: Bearer demo-token, otherwise 401 + WWW-Authenticate. |
| **Feature** | CORS — adds Access-Control-Allow-Origin and answers OPTIONS preflight with 204. |
| **Feature** | Stats and log — total / 2xx / 4xx / 5xx counters and a request log table. Users, log and middleware settings persist in localStorage only. |

## How It Works

```mermaid
flowchart LR
    A[User] --> B[2 HTTP Server — Advanced]
    B --> C[Core Features]
    C --> D[Result]
```

---

## Project Details

# #2 HTTP Server — Advanced

An in-browser HTTP server **simulator** with a real request parser, router and middleware chain. You type (or pick) a raw HTTP request, and the page runs it through the same pipeline a real server would: parse -> middleware -> route -> handler -> response, with a full trace of every step.

## Features

- **Real raw-request parser** — parses the request line (`METHOD /path HTTP/1.1`), headers (`Name: value`), query string and body. Rejects malformed input with a `400` and a specific reason: bad request line, lowercase method, path not starting with `/`, unsupported HTTP version, header line without a colon, `Content-Length` that does not match the body, invalid percent-encoding.
- **Router with route params** — patterns like `/users/:id` match and extract params. Unknown path -> `404`; known path with wrong method -> `405` with an `Allow` header listing valid methods.
- **Middleware chain with toggles**
  - *Logging* — records every request into the log table (persisted).
  - *Auth* — `POST`/`PUT`/`DELETE` on `/users` require `Authorization: Bearer demo-token`, otherwise `401` + `WWW-Authenticate`.
  - *CORS* — adds `Access-Control-Allow-Origin` and answers `OPTIONS` preflight with `204`.
- **Working REST resource** — `GET /`, `GET /health`, `GET /users` (supports `?role=` filter), `GET /users/:id`, `POST /users` (`201` + `Location`, `409` on duplicate name, `422` on invalid JSON/missing name), `PUT /users/:id`, `DELETE /users/:id`, `POST /echo`, `GET /teapot` (`418`), `GET /boom` (deliberate handler crash -> caught -> `500`, server stays up).
- **Full response view** — status line, response headers (`Content-Type`, `Content-Length`, `Server`, `X-Response-Time`, `Date`, plus route/middleware headers), JSON body, the parsed request object, and a step-by-step pipeline trace.
- **Presets + custom editor + quick builder** — 12 one-click presets covering success and every error case, an editable raw-request textarea, and a method/path builder that generates the raw text.
- **Stats and log** — total / 2xx / 4xx / 5xx counters and a request log table. Users, log and middleware settings persist in `localStorage` only.

## Architecture

One self-contained `index.html` (inline CSS/JS, no CDN, no external fonts/images/APIs, works from `file://` offline).

```
raw text --> parseRaw() --> middleware (CORS preflight -> auth) --> router (pattern match, params)
                                                                      |
response <-- finish() (headers, logging, stats) <-- handler (may throw -> 500)
```

- `parseRaw(raw)` returns `{method, path, query, headers, body, version}` or `{error}`.
- `routes` is an array of `{method, pattern, desc, handler(req, params)}`; `matchRoute()` does segment-by-segment matching with `:param` extraction.
- `handleRequest(raw)` runs the pipeline and returns `{status, headers, body, raw, parsed, trace, ms}` — the UI only renders that result, so the core is testable without the DOM (`window.HTTPServerLab` exposes it).

## How to run

Open `index.html` in any browser (double-click works — no server, no internet needed). Pick a preset, press **Send request**, read the response and trace. Edit the raw text to break things on purpose: delete the auth header, mistype the method, or send `GET /boom`.

## Equivalent real server (Python, stdlib only)

The same routing idea as a real, runnable server using Python's built-in `http.server`. Save as `server.py` and run `python3 server.py`, then visit the printed address in a browser or use `curl`.

```python
from http.server import BaseHTTPRequestHandler, HTTPServer
import json, re

USERS = [{"id": 1, "name": "Asha Rao", "role": "admin"},
         {"id": 2, "name": "Vikram Mehta", "role": "developer"}]

class Handler(BaseHTTPRequestHandler):
    def _send(self, status, obj):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/users":
            self._send(200, {"count": len(USERS), "users": USERS})
        elif m := re.fullmatch(r"/users/(\d+)", self.path):   # route param
            user = next((u for u in USERS if u["id"] == int(m.group(1))), None)
            self._send(200, user) if user else self._send(404, {"error": "not found"})
        else:
            self._send(404, {"error": "no route for " + self.path})

    def do_POST(self):
        if self.path != "/users":
            return self._send(404, {"error": "no route for " + self.path})
        if self.headers.get("Authorization") != "Bearer demo-token":
            return self._send(401, {"error": "Unauthorized"})
        length = int(self.headers.get("Content-Length", 0))
        try:
            data = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError as e:
            return self._send(422, {"error": "invalid JSON: " + str(e)})
        if not str(data.get("name", "")).strip():
            return self._send(422, {"error": "name is required"})
        user = {"id": max(u["id"] for u in USERS) + 1,
                "name": data["name"].strip(), "role": data.get("role", "member")}
        USERS.append(user)
        self._send(201, user)

if __name__ == "__main__":
    print("Listening on port 8000 — Ctrl+C to stop")
    HTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
```

## Tech

Vanilla HTML/CSS/JavaScript. No frameworks, no build step, no network calls. Data lives in `localStorage` under `tousi002.*` keys.

## Honest limits

- **A browser page cannot listen on a real port.** This simulates the server pipeline (parsing, middleware, routing, status codes) inside one page — nothing is reachable from `curl`, another tab, or another device. Use the Python version above for a real socket.
- One request at a time, no keep-alive, no chunked transfer encoding, no TLS, no concurrency — those are socket/transport concerns this simulation deliberately skips.
- `Content-Length` is compared against character count, not UTF-8 byte count.
- Auth is a single hardcoded demo token to demonstrate the middleware pattern; it is not security.
- Response time is the in-page handler time (sub-millisecond, shown as at least 1 ms), not network latency.

Built by MITHAIGHAR TOUFIQ

---

<div align="center">

### Built by MITHAIGHAR TOUFIQ

Founder, TOUSI — Agentic AI Ecosystem

[GitHub](https://github.com/mithaighar-toufiq) · [X](https://x.com/Toufiq_ts)

</div>
