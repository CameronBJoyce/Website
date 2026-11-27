/**
 * Cloudflare Worker CORS relay for GitHub Pages deployment.
 * Deploy for free at https://dash.cloudflare.com -> Workers & Pages -> Create Worker,
 * paste this file, deploy, and set polling.proxyBaseUrl in config.js to your worker URL.
 */
const ALLOWED_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

const EDGE_CACHE_TTL_SEC = 10;
const UPSTREAM_TIMEOUT_MS = 4500;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...ALLOWED_HEADERS },
  });
}

async function fetchJson(url, init = {}, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        ...init,
        ...(controller ? { signal: controller.signal } : {}),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; KAVL-Departure-Ledger/1.0)",
          Accept: "application/json, text/javascript, */*; q=0.01",
          ...(init.headers || {}),
        },
      });
      if (!resp.ok) return { status: resp.status, data: null };
      return { status: resp.status, data: await resp.json().catch(() => null) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return { status: 0, data: null };
  }
}

function boundingBox(lat, lon, radiusNm) {
  const dLat = radiusNm / 60;
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.1);
  const dLon = radiusNm / (60 * cosLat);
  return {
    north: Number((lat + dLat).toFixed(4)),
    south: Number((lat - dLat).toFixed(4)),
    east: Number((lon + dLon).toFixed(4)),
    west: Number((lon - dLon).toFixed(4)),
  };
}

function normalizeOpenSky(data) {
  if (!data || !Array.isArray(data.states)) return null;
  const ac = [];
  for (const s of data.states) {
    if (!Array.isArray(s) || s.length < 12) continue;
    const lon = s[5];
    const lat = s[6];
    if (typeof lat !== "number" || typeof lon !== "number") continue;
    const onGround = Boolean(s[8]);
    const baroM = s[7];
    const geoM = s[13];
    const velMps = s[9];
    const vRateMps = s[11];
    ac.push({
      hex: String(s[0] || "").trim().toLowerCase(),
      flight: String(s[1] || "").trim(),
      lat,
      lon,
      alt_baro: onGround ? "ground" : typeof baroM === "number" ? Math.round(baroM * 3.28084) : null,
      alt_geom: typeof geoM === "number" ? Math.round(geoM * 3.28084) : null,
      gs: typeof velMps === "number" ? Number((velMps * 1.94384).toFixed(1)) : null,
      track: typeof s[10] === "number" ? s[10] : null,
      baro_rate: typeof vRateMps === "number" ? Math.round(vRateMps * 196.8504) : null,
      squawk: s[14] ? String(s[14]) : "",
    });
  }
  return { ac, now: data.time || Math.floor(Date.now() / 1000), source: "opensky" };
}

function normalizeFr24(data) {
  if (!data || typeof data !== "object") return null;
  const ac = [];
  for (const [key, v] of Object.entries(data)) {
    if (!Array.isArray(v) || v.length < 17) continue;
    const lat = Number(v[1]);
    const lon = Number(v[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const onGround = Number(v[14]) === 1;
    const altFt = Number(v[4]);
    const gsKts = Number(v[5]);
    const vsFpm = Number(v[15]);
    const track = Number(v[3]);
    ac.push({
      hex: String(v[0] || key || "").trim().toLowerCase(),
      flight: String(v[16] || v[13] || v[9] || "").trim(),
      r: String(v[9] || "").trim(),
      t: String(v[8] || "").trim(),
      lat,
      lon,
      track: Number.isFinite(track) ? track : null,
      alt_baro: onGround ? "ground" : Number.isFinite(altFt) ? altFt : null,
      gs: Number.isFinite(gsKts) ? gsKts : null,
      baro_rate: Number.isFinite(vsFpm) ? vsFpm : null,
      squawk: String(v[6] || ""),
      originCode: String(v[11] || "").trim().toUpperCase(),
      destCode: String(v[12] || "").trim().toUpperCase(),
    });
  }
  return { ac, now: Math.floor(Date.now() / 1000), source: "flightradar24" };
}

async function queryUpstream(up) {
  const res = await fetchJson(up.url, up.init);
  if (res.status === 200) {
    const normalized = up.parse(res.data);
    if (normalized && Array.isArray(normalized.ac)) {
      return { ok: true, data: normalized, status: `${up.name} 200` };
    }
  }
  return { ok: false, status: `${up.name} ${res.status || "ERR"}` };
}

function raceUpstreams(upstreams) {
  return new Promise((resolve) => {
    let pending = upstreams.length;
    let settled = false;
    const statuses = [];
    for (const up of upstreams) {
      queryUpstream(up).then((outcome) => {
        if (settled) return;
        if (outcome.ok) {
          settled = true;
          resolve({ ok: true, data: outcome.data });
          return;
        }
        statuses.push(outcome.status);
        pending--;
        if (pending === 0) {
          resolve({ ok: false, statuses });
        }
      });
    }
  });
}

export default {
  async fetch(request, env, ctx) {
    try {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: ALLOWED_HEADERS });
      }

      const url = new URL(request.url);

      if (url.pathname === "/" || url.pathname === "/api/health") {
        return jsonResponse({
          ok: true,
          service: "kavl-adsb-proxy",
          endpoints: ["/api/health", "/api/adsb", "/api/enrich"],
        });
      }

      if (url.pathname === "/api/adsb") {
        const lat = Number(url.searchParams.get("lat") ?? 35.4362);
        const lon = Number(url.searchParams.get("lon") ?? -82.5418);
        const rawRadius = Number(url.searchParams.get("radius") ?? 25);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(rawRadius)) {
          return jsonResponse({ error: "Invalid lat/lon/radius parameters" }, 400);
        }
        const radius = Math.min(Math.max(rawRadius, 1), 250);

        const cache = typeof caches !== "undefined" ? caches.default : null;
        const cacheKey = new Request(
          `${url.origin}/api/adsb?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&radius=${radius.toFixed(1)}`
        );
        if (cache) {
          try {
            const cachedResp = await cache.match(cacheKey);
            if (cachedResp) {
              const data = await cachedResp.json().catch(() => null);
              if (data && Array.isArray(data.ac)) return jsonResponse(data);
            }
          } catch {
            // Ignore cache read failures
          }
        }

        const box = boundingBox(lat, lon, radius);
        const lolHeaders = env && env.ADSB_LOL_API_KEY ? { "x-api-key": env.ADSB_LOL_API_KEY } : {};

        // Race independent upstreams in parallel so blocked/slow providers never delay response
        const primaryRace = await raceUpstreams([
          {
            name: "adsb.lol",
            url: `https://api.adsb.lol/v2/point/${lat}/${lon}/${radius}`,
            init: { headers: lolHeaders },
            parse: (d) => (d && Array.isArray(d.ac) ? { ac: d.ac, now: d.now, source: "adsb.lol" } : null),
          },
          {
            name: "adsb.fi",
            url: `https://opendata.adsb.fi/api/v3/lat/${lat}/lon/${lon}/dist/${radius}`,
            init: {},
            parse: (d) => {
              const list = d && (d.ac || d.aircraft);
              return Array.isArray(list) ? { ac: list, now: d.now, source: "adsb.fi" } : null;
            },
          },
          {
            name: "opensky",
            url: `https://opensky-network.org/api/states/all?lamin=${box.south}&lomin=${box.west}&lamax=${box.north}&lomax=${box.east}`,
            init: {},
            parse: normalizeOpenSky,
          },
          {
            name: "flightradar24",
            url: `https://data-cloud.flightradar24.com/zones/fcgi/feed.js?faa=1&satellite=1&mlat=1&flarm=1&adsb=1&gnd=1&air=1&estimated=1&gliders=1&bounds=${box.north},${box.south},${box.west},${box.east}`,
            init: {
              headers: {
                Referer: "https://www.flightradar24.com/",
                Origin: "https://www.flightradar24.com",
              },
            },
            parse: normalizeFr24,
          },
        ]);

        let winner = primaryRace.ok ? primaryRace.data : null;
        const statuses = primaryRace.ok ? [] : primaryRace.statuses;

        if (!winner) {
          const fallback = await queryUpstream({
            name: "airplanes.live",
            url: `https://api.airplanes.live/v2/point/${lat}/${lon}/${radius}`,
            init: {},
            parse: (d) => (d && Array.isArray(d.ac) ? { ac: d.ac, now: d.now, source: "airplanes.live" } : null),
          });
          if (fallback.ok) {
            winner = fallback.data;
          } else {
            statuses.push(fallback.status);
          }
        }

        if (winner) {
          if (cache && ctx && ctx.waitUntil) {
            try {
              const cacheBody = new Response(JSON.stringify(winner), {
                headers: {
                  "Content-Type": "application/json; charset=utf-8",
                  "Cache-Control": `public, max-age=${EDGE_CACHE_TTL_SEC}`,
                },
              });
              ctx.waitUntil(cache.put(cacheKey, cacheBody));
            } catch {
              // Ignore cache write failures
            }
          }
          return jsonResponse(winner);
        }

        return jsonResponse({ error: `Upstream unavailable (${statuses.join(", ")})` }, 502);
      }

      if (url.pathname === "/api/enrich") {
        const hex = (url.searchParams.get("hex") || "").trim().toUpperCase();
        const cs = (url.searchParams.get("callsign") || "").trim().toUpperCase();
        const lat = Number(url.searchParams.get("lat") || 35.4362);
        const lon = Number(url.searchParams.get("lon") || -82.5418);
        if (!hex) return jsonResponse({ error: "Missing hex parameter" }, 400);

        let respObj = {};
        const base = `https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(hex)}`;
        let adsbdb = await fetchJson(cs ? `${base}?callsign=${encodeURIComponent(cs)}` : base);
        if (adsbdb.status === 404 && cs) adsbdb = await fetchJson(base);
        if (adsbdb.status === 200 && adsbdb.data && typeof adsbdb.data.response === "object") {
          respObj = adsbdb.data.response;
        }

        if (!respObj.aircraft) {
          const hexdb = await fetchJson(`https://hexdb.io/api/v1/aircraft/${encodeURIComponent(hex)}`);
          if (hexdb.status === 200 && hexdb.data && !hexdb.data.error) {
            respObj.aircraft = {
              manufacturer: String(hexdb.data.Manufacturer || "").trim(),
              type: String(hexdb.data.Type || "").trim(),
              icao_type: String(hexdb.data.ICAOTypeCode || "").trim().toUpperCase(),
              registration: String(hexdb.data.Registration || "").trim().toUpperCase(),
              registered_owner: String(hexdb.data.RegisteredOwners || "").trim(),
            };
          }
        }

        const skipRoute = url.searchParams.get("skipRoute") === "1";
        if (cs && !respObj.flightroute && !skipRoute) {
          const rs = await fetchJson("https://api.adsb.lol/api/0/routeset", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planes: [{ callsign: cs, lat, lng: lon }] }),
          });
          const item = Array.isArray(rs.data) ? rs.data[0] : rs.data;
          const apts = item && item._airports;
          if (Array.isArray(apts) && apts.length >= 2) {
            const o = apts[0];
            const d = apts[apts.length - 1];
            respObj.flightroute = {
              origin: { municipality: o.location || o.name || "", iata_code: o.iata || "", icao_code: o.icao || "", latitude: o.lat, longitude: o.lon },
              destination: { municipality: d.location || d.name || "", iata_code: d.iata || "", icao_code: d.icao || "", latitude: d.lat, longitude: d.lon },
            };
          }
        }

        return jsonResponse({ response: respObj });
      }

      return jsonResponse({ error: "Not found" }, 404);
    } catch (err) {
      return jsonResponse({ error: err && err.message ? err.message : "Internal worker error" }, 500);
    }
  },
};
