"""Orbstat: one NVML sampler shared by all local dashboard clients."""
import argparse
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import logging
import mimetypes
from pathlib import Path
import pwd
import socket
import threading
import time
from urllib.parse import parse_qs, urlsplit

import pynvml as nv

ROOT = Path(__file__).resolve().parent
ASSETS = {"index.html", "style.css", "app.js", "orbs.js", "orb.svg", "dist/Orbstat.html"}
ASSETS.update(p.relative_to(ROOT).as_posix() for p in (ROOT / "fonts").glob("*.woff2"))
GIB = 1024**3


def optional(func, *args):
    try:
        return func(*args)
    except nv.NVMLError:
        return None


def identity(pid):
    proc = Path("/proc") / str(pid)
    try:
        uid = proc.stat().st_uid
        try:
            user = pwd.getpwuid(uid).pw_name
        except KeyError:
            user = str(uid)
    except OSError:
        user = "—"
    try:
        name = (proc / "comm").read_text(errors="replace").strip()
    except OSError:
        name = "—"
    return user, name


def processes(handle, identities):
    seen = {}
    incomplete = False
    for query in (nv.nvmlDeviceGetComputeRunningProcesses, nv.nvmlDeviceGetGraphicsRunningProcesses):
        rows = optional(query, handle)
        if rows is None:
            incomplete = True
            continue
        for row in rows:
            used = row.usedGpuMemory
            if used is None or used == 2**64 - 1:
                seen.setdefault(row.pid, None)
            else:
                seen[row.pid] = max(seen.get(row.pid) or 0, used)
    tasks = []
    for pid, used in sorted(seen.items(), key=lambda pair: pair[1] or 0, reverse=True):
        if pid not in identities:
            identities[pid] = identity(pid)
        tasks.append([pid, *identities[pid], used / GIB if used is not None else None])
    return tasks, incomplete


def collect():
    devices, identities = [], {}
    for index in range(nv.nvmlDeviceGetCount()):
        h = nv.nvmlDeviceGetHandleByIndex(index)
        util = optional(nv.nvmlDeviceGetUtilizationRates, h)
        power = optional(nv.nvmlDeviceGetPowerUsage, h)
        memory = optional(nv.nvmlDeviceGetMemoryInfo, h, nv.nvmlMemory_v2)
        if memory is None:
            memory = optional(nv.nvmlDeviceGetMemoryInfo, h)
        tasks, incomplete = processes(h, identities)
        devices.append(dict(
            id=index, model=nv.nvmlDeviceGetName(h), uuid=nv.nvmlDeviceGetUUID(h),
            target=util.gpu if util else None,
            temp=optional(nv.nvmlDeviceGetTemperature, h, nv.NVML_TEMPERATURE_GPU),
            watts=round(power / 1000) if power is not None else None,
            mem=memory.used / GIB if memory else None,
            capacity=memory.total / GIB if memory else None,
            tasks=tasks, incomplete=incomplete,
        ))
    return devices


class Monitor:
    def __init__(self):
        self.lock = threading.Lock()
        self.history = deque(maxlen=3601)
        self.devices = []
        self.error = "starting"
        self.generation = 0
        self.updated = 0

    def publish(self, devices):
        now = time.time_ns() // 1_000_000
        with self.lock:
            if [d["uuid"] for d in devices] != [d["uuid"] for d in self.devices]:
                self.history.clear()
                self.generation = now
            self.history.append({"time": now, "loads": [d["target"] for d in devices]})
            while self.history[0]["time"] < now - 3600000:
                self.history.popleft()
            self.devices = devices
            self.updated = time.monotonic()
            self.error = None if devices else "empty"

    def sample(self):
        initialized = False
        while True:
            start = time.monotonic()
            try:
                if not initialized:
                    nv.nvmlInit()
                    initialized = True
                self.publish(collect())
            except Exception as exc:
                logging.exception("GPU sampling failed")
                with self.lock:
                    self.error = str(exc)
                if initialized:
                    optional(nv.nvmlShutdown)
                    initialized = False
                time.sleep(4)
            time.sleep(max(0, 1 - (time.monotonic() - start)))

    def snapshot(self, since, generation):
        with self.lock:
            if self.error:
                return {"error": self.error}
            if time.monotonic() - self.updated > 5:
                return {"error": "timeout"}
            if generation != self.generation or since > self.history[-1]["time"]:
                since = 0
            points = []
            for point in reversed(self.history):
                if point["time"] <= since:
                    break
                points.append(point)
            return dict(host=socket.gethostname(), generation=self.generation,
                        devices=self.devices, history=points[::-1], time=self.history[-1]["time"])


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.headers.get("Host", "").split(":")[0] not in ("localhost", "127.0.0.1"):
            return self.send_error(403)
        url = urlsplit(self.path)
        path = url.path[1:] or "index.html"
        if path == "api/status":
            if self.headers.get("X-Orbstat") != "1":
                return self.send_error(403)
            params = parse_qs(url.query)
            try:
                data = self.server.monitor.snapshot(int(params.get("since", ["0"])[0]),
                                                    int(params.get("generation", ["0"])[0]))
            except ValueError:
                return self.send_error(400)
            body = json.dumps(data, separators=(",", ":")).encode()
            mime = "application/json"
            status = 503 if "error" in data else 200
        elif path in ASSETS:
            body = (ROOT / path).read_bytes()
            mime = mimetypes.guess_type(path)[0] or "application/octet-stream"
            status = 200
        else:
            return self.send_error(404)
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.monitor = Monitor()
        threading.Thread(target=server.monitor.sample, daemon=True).start()
        print(f"Orbstat listening on http://127.0.0.1:{args.port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
