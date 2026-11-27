#!/usr/bin/env python3
"""
Local static file server and CORS-free ADS-B telemetry proxy for KAVL Departure Ledger.

Usage:
  python3 server.py [--host 127.0.0.1] [--port 8787]
"""

from __future__ import annotations

import argparse
import functools
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = int(os.environ.get("PORT", "8787"))

ENRICH_TTL_SEC = 600
NOT_FOUND_TTL_SEC = 60
ADSB_CACHE_TTL_SEC = 3
UPSTREAM_TIMEOUT_SEC = 8
USER_AGENT = "KAVL-Departure-Ledger/1.0"

_cache_lock = threading.Lock()
_enrich_cache: dict[str, tuple[float, int, dict]] = {}
_adsb_cache: dict[str, tuple[float, dict]] = {}


def fetch_json(url: str, method: str = "GET", body: dict | None = None) -> tuple[int, dict | list | None]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
    }
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT_SEC) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw)
    except urllib.error.HTTPError as err:
        return err.code, None
    except Exception:
        return 0, None


def query_adsb_upstream(lat: float, lon: float, radius: float) -> tuple[int, dict]:
    cache_key = f"{lat:.4f},{lon:.4f},{radius:.1f}"
    now = time.time()
    with _cache_lock:
        cached = _adsb_cache.get(cache_key)
        if cached and now - cached[0] < ADSB_CACHE_TTL_SEC:
            return 200, cached[1]

    lol_url = f"https://api.adsb.lol/v2/point/{lat}/{lon}/{radius}"
    status, payload = fetch_json(lol_url)
    if status == 200 and isinstance(payload, dict) and isinstance(payload.get("ac"), list):
        with _cache_lock:
            _adsb_cache[cache_key] = (now, payload)
        return 200, payload

    fi_url = f"https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{radius}"
    fi_status, fi_payload = fetch_json(fi_url)
    if fi_status == 200 and isinstance(fi_payload, dict):
        ac_list = fi_payload.get("ac") or fi_payload.get("aircraft")
        if isinstance(ac_list, list):
            normalized = {"ac": ac_list, "now": fi_payload.get("now"), "source": "adsb.fi"}
            with _cache_lock:
                _adsb_cache[cache_key] = (now, normalized)
            return 200, normalized

    return 502, {
        "error": f"Upstream telemetry unavailable (adsb.lol HTTP {status or 'ERR'}, adsb.fi HTTP {fi_status or 'ERR'})"
    }


def query_enrich_upstream(
    hex_code: str, callsign: str, lat: float = 35.4362, lon: float = -82.5418
) -> tuple[int, dict]:
    hex_clean = hex_code.strip().upper()
    cs_clean = callsign.strip().upper()
    cache_key = f"{hex_clean}|{cs_clean}"
    now = time.time()

    with _cache_lock:
        cached = _enrich_cache.get(cache_key)
        if cached:
            ts, ttl, data = cached
            if now - ts < ttl:
                return 200, data

    resp_obj: dict = {}
    last_status = 404

    base_url = f"https://api.adsbdb.com/v0/aircraft/{urllib.parse.quote(hex_clean)}"
    target_url = f"{base_url}?callsign={urllib.parse.quote(cs_clean)}" if cs_clean else base_url
    status, parsed = fetch_json(target_url)
    if status == 404 and cs_clean:
        status, parsed = fetch_json(base_url)
    last_status = status

    if status == 200 and isinstance(parsed, dict) and isinstance(parsed.get("response"), dict):
        resp_obj = parsed["response"]

    if not resp_obj.get("aircraft"):
        hex_status, hex_data = fetch_json(f"https://hexdb.io/api/v1/aircraft/{urllib.parse.quote(hex_clean)}")
        if hex_status == 200 and isinstance(hex_data, dict) and not hex_data.get("error"):
            resp_obj["aircraft"] = {
                "manufacturer": str(hex_data.get("Manufacturer") or "").strip(),
                "type": str(hex_data.get("Type") or "").strip(),
                "icao_type": str(hex_data.get("ICAOTypeCode") or "").strip().upper(),
                "registration": str(hex_data.get("Registration") or "").strip().upper(),
                "registered_owner": str(hex_data.get("RegisteredOwners") or "").strip(),
            }

    if cs_clean and not resp_obj.get("flightroute"):
        if last_status != 429:
            cs_status, cs_data = fetch_json(f"https://api.adsbdb.com/v0/callsign/{urllib.parse.quote(cs_clean)}")
            if cs_status == 200 and isinstance(cs_data, dict):
                cs_route = (cs_data.get("response") or {}).get("flightroute")
                if cs_route:
                    resp_obj["flightroute"] = cs_route

        if not resp_obj.get("flightroute"):
            rs_status, rs_data = fetch_json(
                "https://api.adsb.lol/api/0/routeset",
                method="POST",
                body={"planes": [{"callsign": cs_clean, "lat": lat, "lng": lon}]},
            )
            if rs_status in (200, 201) and rs_data:
                item = rs_data[0] if isinstance(rs_data, list) and rs_data else rs_data
                if isinstance(item, dict):
                    airports = item.get("_airports")
                    if isinstance(airports, list) and len(airports) >= 2:
                        orig, dest = airports[0], airports[-1]
                        resp_obj["flightroute"] = {
                            "origin": {
                                "municipality": orig.get("location") or orig.get("name") or "",
                                "iata_code": orig.get("iata") or "",
                                "icao_code": orig.get("icao") or "",
                                "latitude": orig.get("lat"),
                                "longitude": orig.get("lon"),
                            },
                            "destination": {
                                "municipality": dest.get("location") or dest.get("name") or "",
                                "iata_code": dest.get("iata") or "",
                                "icao_code": dest.get("icao") or "",
                                "latitude": dest.get("lat"),
                                "longitude": dest.get("lon"),
                            },
                        }

    result = {"response": resp_obj}
    has_data = bool(resp_obj.get("aircraft") or resp_obj.get("flightroute"))
    if has_data or last_status == 404:
        ttl = ENRICH_TTL_SEC if has_data else NOT_FOUND_TTL_SEC
        with _cache_lock:
            _enrich_cache[cache_key] = (now, ttl, result)

    return 200, result


class LedgerHandler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/adsb":
            qs = urllib.parse.parse_qs(parsed.query)
            try:
                lat = float(qs.get("lat", ["35.4362"])[0])
                lon = float(qs.get("lon", ["-82.5418"])[0])
                radius = float(qs.get("radius", ["25"])[0])
            except (ValueError, IndexError):
                self.send_json(400, {"error": "Invalid lat/lon/radius parameters"})
                return
            radius = max(1.0, min(radius, 250.0))
            status, payload = query_adsb_upstream(lat, lon, radius)
            self.send_json(status, payload)
            return

        if parsed.path == "/api/enrich":
            qs = urllib.parse.parse_qs(parsed.query)
            hex_code = (qs.get("hex", [""])[0] or "").strip()
            callsign = (qs.get("callsign", [""])[0] or "").strip()
            if not hex_code:
                self.send_json(400, {"error": "Missing hex parameter"})
                return
            try:
                lat = float(qs.get("lat", ["35.4362"])[0])
                lon = float(qs.get("lon", ["-82.5418"])[0])
            except (ValueError, IndexError):
                lat, lon = 35.4362, -82.5418
            status, payload = query_enrich_upstream(hex_code, callsign, lat, lon)
            self.send_json(status, payload)
            return

        if parsed.path == "/api/health":
            self.send_json(200, {"ok": True})
            return

        super().do_GET()

    def log_message(self, format: str, *args) -> None:
        # Keep console output concise
        pass


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    parser = argparse.ArgumentParser(description="KAVL Departure Ledger local server & telemetry proxy")
    parser.add_argument("--host", default=DEFAULT_HOST)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    args = parser.parse_args()

    handler = functools.partial(LedgerHandler, directory=BASE_DIR)
    server = ReusableThreadingHTTPServer((args.host, args.port), handler)
    print(f"KAVL Departure Ledger running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
