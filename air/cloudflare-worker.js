/**
 * Optional Cloudflare Worker CORS relay for GitHub Pages deployment.
 * Deploy for free at https://dash.cloudflare.com -> Workers & Pages -> Create Worker,
 * paste this file, deploy, and set polling.proxyBaseUrl in config.js to your worker URL.
 */
const ALLOWED_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...ALLOWED_HEADERS },
  });
}

async function fetchJson(url, init = {}) {
  const resp = await fetch(url, {
    ...init,
    headers: {
      "User-Agent": "KAVL-Departure-Ledger/1.0",
      Accept: "application/json",
      ...(init.headers || {}),
    },
  });
  if (!resp.ok) return { status: resp.status, data: null };
  return { status: resp.status, data: await resp.json().catch(() => null) };
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: ALLOWED_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return jsonResponse({ ok: true });
    }

    if (url.pathname === "/api/adsb") {
      const lat = Number(url.searchParams.get("lat") || 35.4362);
      const lon = Number(url.searchParams.get("lon") || -82.5418);
      const radius = Math.min(Math.max(Number(url.searchParams.get("radius") || 25), 1), 250);

      const lol = await fetchJson(`https://api.adsb.lol/v2/point/${lat}/${lon}/${radius}`);
      if (lol.status === 200 && lol.data && Array.isArray(lol.data.ac)) {
        return jsonResponse(lol.data);
      }

      const fi = await fetchJson(`https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${radius}`);
      const list = fi.data && (fi.data.ac || fi.data.aircraft);
      if (fi.status === 200 && Array.isArray(list)) {
        return jsonResponse({ ac: list, now: fi.data.now, source: "adsb.fi" });
      }

      return jsonResponse({ error: `Upstream unavailable (adsb.lol ${lol.status}, adsb.fi ${fi.status})` }, 502);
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

      if (cs && !respObj.flightroute) {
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
  },
};
