#!/usr/bin/env python3
"""Orbit helper: connects the Orbit visualizer to Spotify.

Standard library only. It
  * logs in to Spotify (Authorization Code + PKCE, no client secret needed),
  * keeps the token fresh and reports what is playing (/api/now),
  * forwards play / pause / next / previous / seek (/api/control),
  * finds synced lyrics on lrclib.net (/api/lyrics),
  * proxies Spotify cover art so the page can read its colours (/api/cover),
  * serves the Orbit page itself at http://127.0.0.1:8765/.

It listens on 127.0.0.1 only. Tokens are stored in .orbit-data/ next to this file.
"""
import base64
import hashlib
import http.client as httpclient
import json
import os
import re
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Packaged without a console window there is no stdout/stderr: send prints nowhere instead of crashing.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w")

HOST = "127.0.0.1"
PORT = int(os.environ.get("ORBIT_PORT", "8765"))
# When packaged as orbit-helper.exe (PyInstaller), bundled files live in sys._MEIPASS.
ROOT = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
# Spotify login data: ORBIT_DATA_DIR (set by the desktop app to the user's profile), else next to this file.
DATA = os.environ.get("ORBIT_DATA_DIR") or os.path.join(os.path.dirname(os.path.abspath(__file__)), ".orbit-data")
CFG_FILE = os.path.join(DATA, "config.json")
TOK_FILE = os.path.join(DATA, "tokens.json")
REDIRECT_URI = f"http://{HOST}:{PORT}/callback"
SCOPES = "user-read-currently-playing user-read-playback-state user-modify-playback-state"
# Pages allowed to call the API: the page served here, and local files (the desktop widget) whose origin is "null" or "file://".
ALLOWED_ORIGINS = {"null", "file://", f"http://{HOST}:{PORT}"}
UA = "Orbit-Visualizer/1.0 (local desktop visualizer)"

os.makedirs(DATA, exist_ok=True)
token_lock = threading.Lock()
pending_logins = {}  # state -> (code_verifier, created_at)
lyrics_cache = {}
cover_cache = {}
queue_cache = {"track_id": None, "items": [], "at": 0}


# ---------------------------------------------------------------- helpers
def load_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f)
    os.replace(tmp, path)


def http(method, url, data=None, headers=None, timeout=10):
    """Returns (status, body_bytes, headers). Status 0 means the network failed."""
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), dict(e.headers)
    except (urllib.error.URLError, TimeoutError, OSError):
        return 0, b"", {}


def client_id():
    return load_json(CFG_FILE, {}).get("client_id", "")


def access_token():
    """A valid access token, refreshing it when needed. None when not logged in."""
    with token_lock:
        tok = load_json(TOK_FILE, None)
        if not tok:
            return None
        if tok.get("expires_at", 0) - 60 > time.time():
            return tok["access_token"]
        body = urllib.parse.urlencode({
            "grant_type": "refresh_token",
            "refresh_token": tok["refresh_token"],
            "client_id": client_id(),
        }).encode()
        status, raw, _ = http("POST", "https://accounts.spotify.com/api/token", body,
                              {"Content-Type": "application/x-www-form-urlencoded"})
        if status != 200:
            if status in (400, 401):  # refresh token revoked or app changed: log out
                try:
                    os.remove(TOK_FILE)
                except OSError:
                    pass
            return None
        j = json.loads(raw)
        tok["access_token"] = j["access_token"]
        tok["expires_at"] = time.time() + j.get("expires_in", 3600)
        if j.get("refresh_token"):
            tok["refresh_token"] = j["refresh_token"]
        save_json(TOK_FILE, tok)
        return tok["access_token"]


# One kept-open HTTPS connection to the Spotify API (a new TLS handshake per request cost 0.3-5 s).
api_conn = None
api_lock = threading.Lock()


def spotify(method, path, params=None):
    tok = access_token()
    if not tok:
        return 401, b"", {}
    url = "/v1" + path + ("?" + urllib.parse.urlencode(params) if params else "")
    headers = {"Authorization": "Bearer " + tok, "User-Agent": UA}
    body = b"" if method in ("PUT", "POST") else None
    if body is not None:
        headers["Content-Length"] = "0"
    global api_conn
    with api_lock:
        for attempt in (1, 2):   # retry once on a dropped connection
            try:
                if api_conn is None:
                    api_conn = httpclient.HTTPSConnection("api.spotify.com", timeout=8)
                api_conn.request(method, url, body=body, headers=headers)
                r = api_conn.getresponse()
                raw = r.read()
                return r.status, raw, dict(r.getheaders())
            except (OSError, httpclient.HTTPException):
                try:
                    api_conn.close()
                except Exception:
                    pass
                api_conn = None
                if attempt == 2:
                    return 0, b"", {}


def item_info(it):
    if not it:
        return None
    album = it.get("album") or {}
    images = album.get("images") or it.get("images") or []
    artists = ", ".join(a.get("name", "") for a in it.get("artists") or [])
    if not artists and it.get("show"):
        artists = it["show"].get("name", "")
    # a smaller image for lists: the smallest one that is still at least 160 px wide
    thumb = None
    if images:
        big_enough = [i for i in images if (i.get("width") or 0) >= 160]
        thumb = (min(big_enough, key=lambda i: i.get("width") or 0) if big_enough else images[0])["url"]
    return {
        "id": it.get("id") or it.get("uri") or it.get("name"),
        "title": it.get("name", ""),
        "artist": artists,
        "album": album.get("name", ""),
        "image": images[0]["url"] if images else None,
        "thumb": thumb,
        "duration_ms": it.get("duration_ms", 0),
    }


# ---------------------------------------------------------------- API handlers
# The watcher thread asks Spotify about once a second, keeps the latest state here, and wakes up
# everyone listening on /api/events when something changes. /api/now answers from this state at once.
state = {"configured": False, "connected": False, "item": None, "is_playing": False, "progress_ms": 0,
         "device": None, "shuffle": None, "repeat": None, "queue": []}
state_measured = time.monotonic()   # when state["progress_ms"] was true
state_version = 0
state_cond = threading.Condition()
wake = threading.Event()            # set to poll right away (after a control, a new listener, …)
fast_until = 0.0                    # poll every 0.25 s until then
last_client = 0.0                   # last time any page asked for something


def progress_now():
    p = state["progress_ms"]
    if state["is_playing"] and state["item"]:
        p += (time.monotonic() - state_measured) * 1000
        p = min(p, state["item"].get("duration_ms") or p)
    return int(p)


def snapshot():
    with state_cond:
        out = dict(state)
        out["progress_ms"] = progress_now()
        out["version"] = state_version
        return out


def publish(changes, progress=None, measured=None):
    """Update the shared state; wake listeners if anything a page would show has changed."""
    global state_measured, state_version
    with state_cond:
        predicted = progress_now()
        before = json.dumps({k: state.get(k) for k in ("configured", "connected", "item", "is_playing", "device", "shuffle", "repeat", "queue")}, sort_keys=True)
        state.update(changes)
        if progress is not None:
            state["progress_ms"] = progress
            state_measured = measured or time.monotonic()
        after = json.dumps({k: state.get(k) for k in ("configured", "connected", "item", "is_playing", "device", "shuffle", "repeat", "queue")}, sort_keys=True)
        # a seek, or our clock drifting from Spotify's by more than ~0.8 s, also counts as a change
        jumped = progress is not None and state["is_playing"] and abs(progress_now() - predicted) > 800
        if before != after or jumped:
            state_version += 1
            state_cond.notify_all()


def poll_once():
    """Ask Spotify what is playing. Returns seconds to wait before asking again."""
    global fast_until
    if not client_id():
        publish({"configured": False, "connected": False, "item": None, "is_playing": False, "queue": []})
        return 3
    if not access_token():
        publish({"configured": True, "connected": False, "item": None, "is_playing": False, "queue": []})
        return 3
    t0 = time.monotonic()
    status, raw, headers = spotify("GET", "/me/player", {"additional_types": "episode"})
    t1 = time.monotonic()
    if status == 429:
        return max(1, int(headers.get("Retry-After", "5") or 5))
    if status == 401:
        publish({"configured": True, "connected": False})
        return 2
    if status == 204 or (status == 200 and not raw):
        publish({"configured": True, "connected": True, "item": None, "is_playing": False, "queue": []}, 0, t1)
        return 2
    if status != 200:
        return 2   # network hiccup: keep the last state, try again soon
    j = json.loads(raw)
    item = item_info(j.get("item"))
    new_track = item and (not state["item"] or state["item"]["id"] != item["id"])
    # Spotify measured the position somewhere during the request: take the middle of it
    publish({"configured": True, "connected": True, "item": item,
             "is_playing": bool(j.get("is_playing")) and item is not None,
             "device": (j.get("device") or {}).get("name"),
             "shuffle": j.get("shuffle_state"), "repeat": j.get("repeat_state"),
             **({"queue": []} if not item else {})},
            j.get("progress_ms") or 0, (t0 + t1) / 2)
    if item and (new_track or time.time() - queue_cache["at"] > 20):
        queue_cache.update(track_id=item["id"], at=time.time())
        publish({"queue": fetch_queue()})
    # how long until we look again
    busy = time.monotonic() - last_client < 15
    wait = 1.0 if busy else 4.0
    if time.monotonic() < fast_until:
        wait = .25
    if item and state["is_playing"]:
        left = ((item.get("duration_ms") or 0) - progress_now()) / 1000
        if left < wait + .4:
            # the song is ending: look right at the end, then every 0.25 s until Spotify reports the next one
            fast_until = max(fast_until, time.monotonic() + max(0, left) + 3)
            wait = max(.15, min(wait, left + .1)) if left > .25 else .25
    return wait


def watcher():
    while True:
        try:
            wait = poll_once()
        except Exception as e:  # never let the watcher die
            sys.stderr.write(f"[orbit] watcher error: {e}\n")
            wait = 3
        wake.wait(wait)
        wake.clear()


def hurry(seconds=2.0):
    """Poll quickly for a moment (after a control, or when a page starts listening)."""
    global fast_until
    fast_until = time.monotonic() + seconds
    wake.set()


def api_now():
    global last_client
    if time.monotonic() - last_client > 15:
        last_client = time.monotonic()
        hurry(.5)   # first request after a quiet spell: refresh right away
    last_client = time.monotonic()
    return snapshot()


def fetch_queue():
    status, raw, _ = spotify("GET", "/me/player/queue")
    if status != 200:
        return []
    out = []
    for it in (json.loads(raw).get("queue") or [])[:20]:   # Spotify returns at most about 20
        info = item_info(it)
        if info:
            out.append({"id": info["id"], "title": info["title"], "artist": info["artist"], "image": info["thumb"]})
    return out


def api_control(body):
    action = body.get("action")
    routes = {
        "play": ("PUT", "/me/player/play", None),
        "pause": ("PUT", "/me/player/pause", None),
        "next": ("POST", "/me/player/next", None),
        "previous": ("POST", "/me/player/previous", None),
        "seek": ("PUT", "/me/player/seek", {"position_ms": int(max(0, float(body.get("position_ms", 0))))}),
    }
    if action == "skipto":
        # Spotify has no "play the Nth song of the queue": skip forward N times, which keeps the queue and playlist.
        try:
            count = max(1, min(10, int(body.get("count", 1))))
        except (TypeError, ValueError):
            count = 1
        status = 0
        for i in range(count):
            status, _, _ = spotify("POST", "/me/player/next")
            if status not in (200, 202, 204):
                break
            if i < count - 1:
                time.sleep(.15)   # give Spotify a moment between skips
        queue_cache["at"] = 0
        hurry(3)
        ok = status in (200, 202, 204)
        msg = "Spotify only allows remote control with a Premium account." if status == 403 else None
        return 200, {"ok": ok, "status": status, "message": msg}
    if action not in routes:
        return 400, {"ok": False, "error": "unknown action"}
    method, path, params = routes[action]
    status, raw, _ = spotify(method, path, params)
    queue_cache["at"] = 0  # refresh the queue on the next poll
    if status in (200, 202, 204):
        # show it straight away, then confirm with Spotify a few times quickly
        if action in ("play", "pause"):
            publish({"is_playing": action == "play"}, progress_now(), time.monotonic())
        elif action == "seek":
            publish({}, params["position_ms"], time.monotonic())
        hurry(2.5)
    msg = None
    if status == 403:
        msg = "Spotify only allows remote control with a Premium account."
    elif status == 404:
        msg = "No active Spotify device. Start playing something in Spotify first."
    return 200, {"ok": status in (200, 202, 204), "status": status, "message": msg}


def api_lyrics(q):
    title = (q.get("title") or [""])[0].strip()
    artist = (q.get("artist") or [""])[0].strip()
    album = (q.get("album") or [""])[0].strip()
    try:
        duration = float((q.get("duration") or ["0"])[0])
    except ValueError:
        duration = 0
    if not title:
        return {"synced": None}
    key = (title.lower(), artist.lower(), round(duration))
    if key in lyrics_cache:
        return lyrics_cache[key]
    result = {"synced": None, "plain": None}
    hdr = {"User-Agent": UA}
    if artist and duration:
        params = {"track_name": title, "artist_name": artist, "duration": round(duration)}
        if album:
            params["album_name"] = album
        status, raw, _ = http("GET", "https://lrclib.net/api/get?" + urllib.parse.urlencode(params), headers=hdr)
        if status == 200:
            j = json.loads(raw)
            result = {"synced": j.get("syncedLyrics"), "plain": j.get("plainLyrics")}
    if not result["synced"]:
        params = {"track_name": title}
        if artist:
            params["artist_name"] = artist
        status, raw, _ = http("GET", "https://lrclib.net/api/search?" + urllib.parse.urlencode(params), headers=hdr)
        if status == 200:
            hits = [h for h in json.loads(raw) if h.get("syncedLyrics")]
            if duration:
                hits.sort(key=lambda h: abs((h.get("duration") or 0) - duration))
            if hits:
                result = {"synced": hits[0]["syncedLyrics"], "plain": hits[0].get("plainLyrics")}
        elif status == 0:
            return {"synced": None, "plain": None}  # offline: don't cache
    lyrics_cache[key] = result
    return result


def cover(url):
    parts = urllib.parse.urlparse(url)
    if parts.scheme != "https" or not (parts.hostname or "").endswith(".scdn.co"):
        return None
    if url in cover_cache:
        return cover_cache[url]
    status, raw, headers = http("GET", url, headers={"User-Agent": UA})
    if status != 200:
        return None
    if len(cover_cache) > 120:
        cover_cache.clear()
    cover_cache[url] = (raw, headers.get("Content-Type", "image/jpeg"))
    return cover_cache[url]


# ---------------------------------------------------------------- login
def b64url(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def login_url():
    verifier = b64url(secrets.token_bytes(64))
    challenge = b64url(hashlib.sha256(verifier.encode()).digest())
    state = secrets.token_urlsafe(16)
    now = time.time()
    for s, (_, t) in list(pending_logins.items()):
        if now - t > 600:
            pending_logins.pop(s, None)
    pending_logins[state] = (verifier, now)
    return "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode({
        "client_id": client_id(),
        "response_type": "code",
        "redirect_uri": REDIRECT_URI,
        "code_challenge_method": "S256",
        "code_challenge": challenge,
        "scope": SCOPES,
        "state": state,
    })


def finish_login(q):
    if "error" in q:
        return False, "Spotify said: " + q["error"][0]
    state = (q.get("state") or [""])[0]
    code = (q.get("code") or [""])[0]
    entry = pending_logins.pop(state, None)
    if not entry or not code:
        return False, "This login link expired. Go back to Orbit and press Connect again."
    body = urllib.parse.urlencode({
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": REDIRECT_URI,
        "client_id": client_id(),
        "code_verifier": entry[0],
    }).encode()
    status, raw, _ = http("POST", "https://accounts.spotify.com/api/token", body,
                          {"Content-Type": "application/x-www-form-urlencoded"})
    if status != 200:
        return False, f"Spotify refused the login ({status}): {raw[:200].decode(errors='replace')}"
    j = json.loads(raw)
    save_json(TOK_FILE, {
        "access_token": j["access_token"],
        "refresh_token": j["refresh_token"],
        "expires_at": time.time() + j.get("expires_in", 3600),
    })
    return True, "Spotify is connected."


def page(title, text, ok=True):
    color = "#1ed760" if ok else "#ff6b6b"
    return f"""<!doctype html><meta charset="utf-8"><title>{title}</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#05070c;color:#eef;font-family:system-ui,Segoe UI,sans-serif">
<div style="text-align:center;max-width:520px;padding:16px"><div style="font-size:44px;color:{color}">{'&#10003;' if ok else '&#10005;'}</div>
<h1 style="font-weight:600;font-size:24px">{title}</h1><p style="opacity:.7;line-height:1.5">{text}</p>
<p><a style="color:#9cf" href="/">Open Orbit</a></p></div>
<script>try{{window.opener&&window.opener.postMessage('orbit-spotify-connected','*');setTimeout(()=>window.close(),1500)}}catch(e){{}}</script>"""


# ---------------------------------------------------------------- HTTP server
class Handler(BaseHTTPRequestHandler):
    server_version = "OrbitHelper/1.0"

    def log_message(self, fmt, *args):
        if "/api/now" in (args[0] if args else ""):
            return
        sys.stderr.write("[orbit] " + (fmt % args) + "\n")

    # --- CORS: only this page and local files may call the API
    def origin_ok(self):
        origin = self.headers.get("Origin")
        return origin is None or origin in ALLOWED_ORIGINS

    def cors(self):
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def send(self, status, body, ctype="application/json", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.cors()
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if not self.origin_ok():
            return self.send(403, {"error": "origin not allowed"})
        self.send_response(204)
        self.cors()
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def read_body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > 10000:
            return {}
        try:
            return json.loads(self.rfile.read(n))
        except ValueError:
            return {}

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(url.query)
        path = url.path
        if path.startswith("/api/") and not self.origin_ok():
            return self.send(403, {"error": "origin not allowed"})
        if path in ("/", "/index.html"):
            with open(os.path.join(ROOT, "index.html"), "rb") as f:
                return self.send(200, f.read(), "text/html; charset=utf-8")
        if path == "/api/now":
            return self.send(200, api_now())
        if path == "/api/events":
            return self.events()
        if path == "/api/config":
            return self.send(200, {"client_id_set": bool(client_id()), "redirect_uri": REDIRECT_URI})
        if path == "/api/lyrics":
            return self.send(200, api_lyrics(q))
        if path == "/api/cover":
            got = cover((q.get("u") or [""])[0])
            if not got:
                return self.send(404, {"error": "cover unavailable"})
            return self.send(200, got[0], got[1], {"Cache-Control": "max-age=86400"})
        if path == "/login":
            if not client_id():
                return self.send(400, page("Add your Client ID first", "Open Orbit's settings and paste your Spotify app's Client ID.", False), "text/html; charset=utf-8")
            self.send_response(302)
            self.send_header("Location", login_url())
            self.end_headers()
            return
        if path == "/callback":
            ok, msg = finish_login(q)
            hurry(1)
            return self.send(200 if ok else 400, page("Connected" if ok else "Login failed", msg, ok), "text/html; charset=utf-8")
        self.send(404, {"error": "not found"})

    def events(self):
        """Server-Sent Events: push the state to the page the moment it changes (no polling needed)."""
        global last_client
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "keep-alive")
        self.cors()
        self.end_headers()
        hurry(.5)
        seen = -1
        try:
            while True:
                with state_cond:
                    if state_version == seen:
                        state_cond.wait(timeout=10)
                    changed = state_version != seen
                last_client = time.monotonic()
                if changed:
                    snap = snapshot(); seen = snap["version"]
                    self.wfile.write(b"data: " + json.dumps(snap).encode() + b"\n\n")
                else:
                    self.wfile.write(b": keep-alive\n\n")   # also tells us when the page went away
                self.wfile.flush()
        except (OSError, ValueError):
            return

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if not self.origin_ok():
            return self.send(403, {"error": "origin not allowed"})
        body = self.read_body()
        if path == "/api/control":
            status, res = api_control(body)
            return self.send(status, res)
        if path == "/api/config":
            cid = str(body.get("client_id", "")).strip()
            if not re.fullmatch(r"[0-9a-fA-F]{32}", cid):
                return self.send(400, {"ok": False, "error": "A Spotify Client ID is 32 letters and numbers."})
            if cid != client_id():
                try:
                    os.remove(TOK_FILE)
                except OSError:
                    pass
            save_json(CFG_FILE, {"client_id": cid})
            hurry(1)
            return self.send(200, {"ok": True})
        if path == "/api/logout":
            try:
                os.remove(TOK_FILE)
            except OSError:
                pass
            hurry(1)
            return self.send(200, {"ok": True})
        self.send(404, {"error": "not found"})


def main():
    try:
        srv = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError:
        print(f"Port {PORT} is busy. Orbit's helper may already be running: open http://{HOST}:{PORT}/")
        return
    srv.daemon_threads = True
    threading.Thread(target=watcher, name="spotify-watcher", daemon=True).start()
    url = f"http://{HOST}:{PORT}/"
    print(f"Orbit helper running at {url}")
    if not client_id():
        print("\nFirst time? Connect Spotify in 3 steps:")
        print("  1. Go to https://developer.spotify.com/dashboard and create an app (choose 'Web API').")
        print(f"  2. Add this Redirect URI to the app exactly:  {REDIRECT_URI}")
        print("  3. Copy the app's Client ID into Orbit's settings (gear button) and press Connect.\n")
    print("Leave this window open while you use Orbit. Press Ctrl+C to stop.")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
