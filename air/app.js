(() => {
  "use strict";

  const CFG = window.APP_CONFIG;
  const ENRICH_CACHE = new Map();
  const NOT_FOUND_TTL_MS = 60000; // 1 minute cache for 404s
  const MAX_CONCURRENT_UPSTREAM = 3;
  const US_TAIL_REGEX = /^N[1-9][0-9A-Z]{0,4}$/;

  let activeUpstreamCount = 0;
  const upstreamWaitQueue = [];

  function withUpstreamLimit(fn) {
    return new Promise((resolve, reject) => {
      const run = () => {
        activeUpstreamCount++;
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            activeUpstreamCount--;
            if (upstreamWaitQueue.length > 0) {
              const next = upstreamWaitQueue.shift();
              next();
            }
          });
      };

      if (activeUpstreamCount < MAX_CONCURRENT_UPSTREAM) {
        run();
      } else {
        upstreamWaitQueue.push(run);
      }
    });
  }

  const CLASS_DEFAULTS = {
    "Narrowbody Commercial": { hullValue: 24000000, hourlyRate: 12500, cruiseKts: 450 },
    "Regional Jet": { hullValue: 13500000, hourlyRate: 7000, cruiseKts: 425 },
    "Heavy Business Jet": { hullValue: 22000000, hourlyRate: 10500, cruiseKts: 475 },
    "Midsize Business Jet": { hullValue: 11500000, hourlyRate: 6000, cruiseKts: 445 },
    "Light Business Jet": { hullValue: 5500000, hourlyRate: 4200, cruiseKts: 400 },
    "Turboprop": { hullValue: 3600000, hourlyRate: 2650, cruiseKts: 270 },
    "General Aviation Piston": { hullValue: 320000, hourlyRate: 275, cruiseKts: 150 },
    "Military Transport / Patrol": { hullValue: 85000000, hourlyRate: 14500, cruiseKts: 400 },
    "Military Tactical / Trainer": { hullValue: 28000000, hourlyRate: 9500, cruiseKts: 350 },
  };

  // Fallback city names & coordinates for IATA/ICAO codes when upstream route lookup omits them
  const AIRPORT_DIRECTORY = {
    AVL: ["Asheville", 35.4362, -82.5418],
    KAVL: ["Asheville", 35.4362, -82.5418],
    ATL: ["Atlanta", 33.6407, -84.4277],
    CLT: ["Charlotte", 35.214, -80.9431],
    ORD: ["Chicago O'Hare", 41.9742, -87.9073],
    MDW: ["Chicago Midway", 41.7868, -87.7522],
    DCA: ["Washington National", 38.8512, -77.0402],
    IAD: ["Washington Dulles", 38.9531, -77.4565],
    BWI: ["Baltimore", 39.1774, -76.6684],
    EWR: ["Newark", 40.6895, -74.1745],
    LGA: ["New York LaGuardia", 40.7769, -73.874],
    JFK: ["New York JFK", 40.6413, -73.7781],
    BOS: ["Boston", 42.3656, -71.0096],
    PHL: ["Philadelphia", 39.8744, -75.2424],
    PIT: ["Pittsburgh", 40.4915, -80.2329],
    DFW: ["Dallas / Fort Worth", 32.8998, -97.0403],
    DAL: ["Dallas Love", 32.8471, -96.8518],
    IAH: ["Houston", 29.9902, -95.3368],
    HOU: ["Houston Hobby", 29.6454, -95.2789],
    AUS: ["Austin", 30.1975, -97.6664],
    DEN: ["Denver", 39.8561, -104.6737],
    MSP: ["Minneapolis", 44.8848, -93.2223],
    DTW: ["Detroit", 42.2162, -83.3554],
    CVG: ["Cincinnati", 39.0488, -84.6678],
    IND: ["Indianapolis", 39.7173, -86.2944],
    STL: ["St. Louis", 38.7487, -90.37],
    MCI: ["Kansas City", 39.2976, -94.7139],
    BNA: ["Nashville", 36.1263, -86.6774],
    MEM: ["Memphis", 35.0421, -89.9792],
    TYS: ["Knoxville", 35.811, -83.994],
    BHM: ["Birmingham", 33.5629, -86.7535],
    MSY: ["New Orleans", 29.9934, -90.258],
    LAS: ["Las Vegas", 36.084, -115.1537],
    PHX: ["Phoenix", 33.4373, -112.0078],
    LAX: ["Los Angeles", 33.9416, -118.4085],
    SFO: ["San Francisco", 37.6213, -122.379],
    SEA: ["Seattle", 47.4502, -122.3088],
    FLL: ["Fort Lauderdale", 26.0726, -80.1527],
    MIA: ["Miami", 25.7959, -80.287],
    SFB: ["Orlando / Sanford", 28.7776, -81.2375],
    MCO: ["Orlando", 28.4312, -81.3081],
    PIE: ["St. Petersburg / Clearwater", 27.9102, -82.6874],
    TPA: ["Tampa", 27.9755, -82.5332],
    PGD: ["Punta Gorda", 26.9202, -81.9905],
    SRQ: ["Sarasota", 27.3954, -82.5544],
    PBI: ["West Palm Beach", 26.6832, -80.0956],
    JAX: ["Jacksonville", 30.4941, -81.6879],
    EYW: ["Key West", 24.5561, -81.7596],
    VPS: ["Destin / Fort Walton", 30.4832, -86.5254],
    SAV: ["Savannah", 32.1276, -81.2021],
    CHS: ["Charleston", 32.8986, -80.0405],
    MYR: ["Myrtle Beach", 33.6797, -78.9283],
    CAE: ["Columbia", 33.9388, -81.1195],
    GSP: ["Greenville-Spartanburg", 34.8957, -82.2189],
    RDU: ["Raleigh-Durham", 35.8801, -78.788],
    GSO: ["Greensboro", 36.0978, -79.9373],
    HKY: ["Hickory", 35.7411, -81.3895],
    RIC: ["Richmond", 37.5052, -77.3197],
    ORF: ["Norfolk", 36.8946, -76.2012],
    TUL: ["Tulsa", 36.1984, -95.8881],
    OKC: ["Oklahoma City", 35.3931, -97.6007],
    SDF: ["Louisville", 38.1741, -85.7365],
    LEX: ["Lexington", 38.0365, -84.6059],
    PDK: ["Atlanta Peachtree", 33.8756, -84.302],
    TEB: ["Teterboro", 40.8501, -74.0608],
    HPN: ["White Plains", 41.067, -73.7076],
    VNY: ["Van Nuys", 34.2098, -118.4899],
    SDL: ["Scottsdale", 33.6229, -111.9105],
    APF: ["Naples", 26.1526, -81.7753],
    BCT: ["Boca Raton", 26.3785, -80.1077],
    OPF: ["Miami Opa-locka", 25.907, -80.2784],
  };

  let sortState = {
    key: CFG.board.defaultSortKey || "status",
    asc: CFG.board.defaultSortAsc !== false,
  };
  let latestRows = [];

  function applyThemeFromConfig() {
    const t = CFG.theme || {};
    const root = document.documentElement.style;
    if (t.paperBg) root.setProperty("--paper-bg", t.paperBg);
    if (t.cardBg) root.setProperty("--card-bg", t.cardBg);
    if (t.ink) root.setProperty("--ink", t.ink);
    if (t.pine) root.setProperty("--pine", t.pine);
    if (t.ridgeBlue) root.setProperty("--ridge-blue", t.ridgeBlue);
    if (t.copper) root.setProperty("--copper", t.copper);
    if (t.labPlum) root.setProperty("--lab-plum", t.labPlum);
    if (t.militaryOlive) root.setProperty("--military-olive", t.militaryOlive);

    document.getElementById("station-code").textContent = CFG.airport.code;
    document.getElementById("station-coords").textContent =
      `${CFG.airport.lat.toFixed(4)}° N · ${Math.abs(CFG.airport.lon).toFixed(4)}° W · ${CFG.airport.elevationFt.toLocaleString()} FT MSL`;
    document.getElementById("station-title").textContent = `${CFG.airport.name} — Departure Ledger`;
    document.getElementById("station-region").textContent = CFG.airport.region;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeNum(val) {
    if (val === null || val === undefined || typeof val === "boolean") return null;
    if (typeof val === "number") return Number.isFinite(val) ? val : null;
    if (typeof val === "string") {
      const cleaned = val.trim().toLowerCase();
      if (!cleaned || ["ground", "nan", "none", "null"].includes(cleaned)) return null;
      const parsed = Number(cleaned);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  function haversineNm(lat1, lon1, lat2, lon2) {
    const R = 3440.065;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function bearingDeg(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const toDeg = (rad) => (rad * 180) / Math.PI;
    const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
    const x =
      Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
      Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function angleDiffDeg(a, b) {
    const diff = Math.abs(a - b) % 360;
    return diff > 180 ? 360 - diff : diff;
  }

  function formatCurrency(amount, compact = false) {
    if (compact) {
      if (amount >= 1e9) return `$${(amount / 1e9).toFixed(2)}B`;
      if (amount >= 1e6) return `$${(amount / 1e6).toFixed(1)}M`;
      if (amount >= 1e3) return `$${Math.round(amount / 1e3)}K`;
    }
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }

  function compassLabel(deg) {
    if (deg === null) return "—";
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const norm = ((Math.round(deg) % 360) + 360) % 360;
    const idx = Math.floor(((norm + 22.5) % 360) / 45);
    return `${String(norm).padStart(3, "0")}° ${dirs[idx]}`;
  }

  function isUsMilitaryHex(hex) {
    const h = (hex || "").trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(h)) return false;
    const val = parseInt(h, 16);
    return val >= 0xAE0000 && val <= 0xAFFFFF;
  }

  function isAvlCode(code) {
    const c = (code || "").trim().toUpperCase();
    return c === "AVL" || c === "KAVL";
  }

  function inferOperatorFromCallsign(callsign, flightClass, hex) {
    const cs = (callsign || "").trim().toUpperCase();
    const fallbacks = CFG.classification.operatorPrefixFallbacks || {};
    if (cs && !US_TAIL_REGEX.test(cs)) {
      const p3 = cs.slice(0, 3);
      if (fallbacks[p3]) return fallbacks[p3];
      for (const [pfx, name] of Object.entries(fallbacks)) {
        if (cs.startsWith(pfx)) return name;
      }
    }
    if (flightClass === "Military") {
      return isUsMilitaryHex(hex) ? "U.S. Military" : "Military Aviation";
    }
    if (flightClass === "Lab") return "Lab / Medical Aviation";
    if (flightClass === "Commercial") return "Commercial Carrier";
    return "Private / Unlisted";
  }

  function classifyFlight(callsign, owner, hex, dbFlags) {
    const cs = (callsign || "").trim().toUpperCase();
    const ownerUp = (owner || "").trim().toUpperCase();
    const isTail = US_TAIL_REGEX.test(cs);

    const isDbMil = typeof dbFlags === "number" && (dbFlags & 1) === 1;
    if (isDbMil || isUsMilitaryHex(hex)) return "Military";
    if (
      ownerUp &&
      (CFG.classification.militaryOwnerKeywords || []).some((kw) => ownerUp.includes(kw))
    ) {
      return "Military";
    }
    if (
      cs &&
      !isTail &&
      (CFG.classification.militaryPrefixes || []).some((pfx) => cs.startsWith(pfx))
    ) {
      return "Military";
    }

    if (
      ownerUp &&
      (CFG.classification.labOwnerKeywords || []).some((kw) => ownerUp.includes(kw))
    ) {
      return "Lab";
    }
    if (
      cs &&
      !isTail &&
      (CFG.classification.labPrefixes || []).some((pfx) => cs.startsWith(pfx))
    ) {
      return "Lab";
    }

    if (cs && !isTail) {
      const prefix = cs.slice(0, 3);
      if ((CFG.classification.commercialPrefixes || []).includes(prefix)) return "Commercial";
      if ((CFG.classification.fractionalPrefixes || []).includes(prefix)) return "Private";
    }
    if (
      ownerUp &&
      (CFG.classification.commercialOwnerKeywords || []).some((kw) => ownerUp.includes(kw))
    ) {
      return "Commercial";
    }

    return "Private";
  }

  function inferAircraftClass(typeCode, modelName, flightClass, gsKts) {
    const code = (typeCode || "").toUpperCase();
    const model = (modelName || "").toUpperCase();

    if (/^(P8|C17|C130|C30J|K35|KC46|C40|C37|E3|V22)/.test(code) || /POSEIDON|GLOBEMASTER|HERCULES|STRATOTANKER|PEGASUS|OSPREY/.test(model)) {
      return "Military Transport / Patrol";
    }
    if (/^(F15|F16|F18|F22|F35|T38|T6|T45|H60|H47|A10)/.test(code) || /HORNET|FALCON FIGHT|RAPTOR|BLACK HAWK|TEXAN/.test(model)) {
      return "Military Tactical / Trainer";
    }

    if (/B73|A31|A32|B75|B76|B77|B78|BCS/.test(code)) return "Narrowbody Commercial";
    if (/CRJ|E13|E14|E17|E75|E19/.test(code)) return "Regional Jet";
    if (/GLF|G55|G65|GLEX|GL5|FA7|FA8|F90/.test(code)) return "Heavy Business Jet";
    if (/ASTR|G100|G150|G200|CL3|CL6|C56|C68|C70|C75|LJ|H25|E54|E55/.test(code)) return "Midsize Business Jet";
    if (/C52|C25|C51|E50|PC24|HDJT|SF50|BE40/.test(code)) return "Light Business Jet";
    if (/PC12|TBM|BE2|B35|BE9|C208|PA46|DH8/.test(code)) return "Turboprop";
    if (/SR2|C172|C182|C206|PA2|DA4|DA6|BE3|BE5/.test(code)) return "General Aviation Piston";

    if (/BOEING 7|AIRBUS A3/.test(model)) return "Narrowbody Commercial";
    if (/CRJ|ERJ|E175|E170|REGIONAL/.test(model)) return "Regional Jet";
    if (/GULFSTREAM G[456]|GLOBAL|FALCON/.test(model)) return "Heavy Business Jet";
    if (/GULFSTREAM G1|GULFSTREAM G2|ASTRA|CHALLENGER|SOVEREIGN|LATITUDE|LONGITUDE|HAWKER|LEARJET/.test(model)) return "Midsize Business Jet";
    if (/CITATION|PHENOM|HONDAJET|VISION JET/.test(model)) return "Light Business Jet";
    if (/PILATUS|KING AIR|TBM|CARAVAN|TURBOPROP/.test(model)) return "Turboprop";

    if (flightClass === "Military") {
      return gsKts !== null && gsKts > 340 ? "Military Transport / Patrol" : "Military Tactical / Trainer";
    }
    if (flightClass === "Commercial") {
      return gsKts !== null && gsKts < 360 ? "Regional Jet" : "Narrowbody Commercial";
    }
    if (gsKts !== null) {
      if (gsKts >= 400) return "Midsize Business Jet";
      if (gsKts >= 260) return "Light Business Jet";
      if (gsKts >= 185) return "Turboprop";
    }
    return "General Aviation Piston";
  }

  function estimateValuationAndCost(typeCode, modelName, flightClass, gsKts, oLat, oLon, dLat, dLon) {
    const code = (typeCode || "").trim().toUpperCase();
    const table = CFG.aircraftValuations || {};
    const fallbacks = CFG.classFallbacks || CLASS_DEFAULTS;

    let displayModel, hullValue, hourlyRate, cruiseKts, aircraftClass;

    if (code && table[code]) {
      const entry = table[code];
      displayModel = modelName ? modelName : entry.model;
      hullValue = entry.hullValue;
      hourlyRate = entry.hourlyRate;
      cruiseKts = entry.cruiseKts;
      aircraftClass = entry.aircraftClass;
    } else {
      aircraftClass = inferAircraftClass(code, modelName, flightClass, gsKts);
      const fb = fallbacks[aircraftClass] || CLASS_DEFAULTS[aircraftClass];
      hullValue = fb.hullValue;
      hourlyRate = fb.hourlyRate;
      cruiseKts = fb.cruiseKts;
      displayModel = modelName || (code ? `${code} (${aircraftClass})` : aircraftClass);
    }

    let routeNm = CFG.pricing.defaultRouteNm;
    let routeEstimated = true;

    if (oLat !== null && oLon !== null && dLat !== null && dLon !== null) {
      const pairDist = haversineNm(oLat, oLon, dLat, dLon);
      if (pairDist > 5) {
        routeNm = Math.max(pairDist, 50);
        routeEstimated = false;
      }
    } else if (dLat !== null && dLon !== null) {
      const toDest = haversineNm(CFG.airport.lat, CFG.airport.lon, dLat, dLon);
      if (toDest > 5) {
        routeNm = Math.max(toDest, 50);
        routeEstimated = false;
      }
    } else if (oLat !== null && oLon !== null) {
      const fromOrigin = haversineNm(oLat, oLon, CFG.airport.lat, CFG.airport.lon);
      if (fromOrigin > 5) {
        routeNm = Math.max(fromOrigin, 50);
        routeEstimated = false;
      }
    }

    let estCost, costBasis;
    if (flightClass === "Commercial") {
      estCost = CFG.pricing.commercialBaseFareUsd + CFG.pricing.commercialPerNmUsd * routeNm;
      costBasis = "Est. Main-Cabin Ticket";
    } else {
      const isPiston = aircraftClass === "General Aviation Piston";
      const minHours = isPiston ? CFG.pricing.minPistonHours : CFG.pricing.minTurbineHours;
      const rawFlightHours = routeNm / Math.max(cruiseKts, 120) + CFG.pricing.taxiBufferHours;
      const billableHours = Math.max(rawFlightHours, minHours);

      const fees = (CFG.pricing.classTripFees && CFG.pricing.classTripFees[aircraftClass]) || {
        fboAndLanding: 1200,
        crewAndDispatch: 650,
      };

      const subtotal = billableHours * hourlyRate + fees.fboAndLanding + fees.crewAndDispatch;
      if (flightClass === "Military") {
        estCost = subtotal;
        costBasis = `All-In Sortie (${billableHours.toFixed(1)}h + ramp)`;
      } else if (flightClass === "Lab") {
        estCost = subtotal * (1 + CFG.pricing.federalExciseTaxRate);
        costBasis = `All-In Lab Ops (${billableHours.toFixed(1)}h + FBO/FET)`;
      } else {
        estCost = subtotal * (1 + CFG.pricing.federalExciseTaxRate);
        costBasis = `All-In Charter (${billableHours.toFixed(1)}h + FBO/FET)`;
      }
    }

    return {
      displayModel,
      aircraftClass,
      hullValue,
      routeNm: Math.round(routeNm),
      routeEstimated,
      estCost,
      costBasis,
    };
  }

  function evaluateKavlInvolvement({
    lat,
    lon,
    distNm,
    altFt,
    climbRate,
    gsKts,
    trackDeg,
    isGround,
    originCode,
    destCode,
  }) {
    const s = CFG.kavlScope;
    const filedFromAvl = isAvlCode(originCode);
    const filedToAvl = isAvlCode(destCode);
    const filedAvl = filedFromAvl || filedToAvl;
    const filedOtherPair = Boolean(originCode && destCode && !filedAvl);

    const onFieldGround =
      distNm !== null &&
      distNm <= s.onGroundMaxRadiusNm &&
      (isGround || (altFt !== null && altFt <= s.onGroundMaxAltFt));

    let headingAwayFromAvl = true;
    let headingTowardAvl = true;
    if (lat !== null && lon !== null && trackDeg !== null && distNm !== null && distNm > 3.5) {
      const radialOut = bearingDeg(CFG.airport.lat, CFG.airport.lon, lat, lon);
      const radialIn = (radialOut + 180) % 360;
      headingAwayFromAvl = angleDiffDeg(trackDeg, radialOut) <= s.maxTrackDeviationDeg;
      headingTowardAvl = angleDiffDeg(trackDeg, radialIn) <= s.maxTrackDeviationDeg;
    }

    if (onFieldGround) {
      const isMoving = gsKts !== null && gsKts >= 4;
      if (filedToAvl && !filedFromAvl) {
        return {
          include: true,
          status: isMoving ? "Taxiing In" : "Arrived · KAVL",
          isTakeoff: false,
          isLeavingSoon: false,
          isArrivingSoon: isMoving,
          priority: 2,
          role: "arrival",
          staleRoute: false,
        };
      }
      return {
        include: true,
        status: isMoving ? "Leaving Soon" : "On Ramp · KAVL",
        isTakeoff: false,
        isLeavingSoon: true,
        isArrivingSoon: false,
        priority: isMoving ? 1 : 2,
        role: "departure",
        staleRoute: filedOtherPair,
      };
    }

    const isClimbingLocal =
      distNm !== null &&
      distNm <= s.takeoffMaxRadiusNm &&
      altFt !== null &&
      altFt >= s.takeoffMinAltFt &&
      altFt <= s.takeoffMaxAltFt &&
      climbRate !== null &&
      climbRate > s.takeoffMinClimbFpm &&
      (filedFromAvl || (!filedOtherPair && headingAwayFromAvl) || (distNm <= 6 && headingAwayFromAvl));

    if (
      isClimbingLocal ||
      (filedFromAvl && !filedToAvl && !isGround && (climbRate === null || climbRate >= -400 || headingAwayFromAvl))
    ) {
      const activelyTakingOff =
        distNm !== null &&
        distNm <= s.takeoffMaxRadiusNm &&
        altFt !== null &&
        altFt >= s.takeoffMinAltFt &&
        altFt <= s.takeoffMaxAltFt &&
        climbRate !== null &&
        climbRate > s.takeoffMinClimbFpm;

      return {
        include: true,
        status: activelyTakingOff ? "Taking Off" : "Departing AVL",
        isTakeoff: activelyTakingOff,
        isLeavingSoon: true,
        isArrivingSoon: false,
        priority: activelyTakingOff ? 0 : 1,
        role: "departure",
        staleRoute: filedOtherPair,
      };
    }

    const isDescendingLocal =
      distNm !== null &&
      distNm <= s.arrivalMaxRadiusNm &&
      altFt !== null &&
      altFt <= s.arrivalMaxAltFt &&
      climbRate !== null &&
      climbRate < s.arrivalMaxClimbFpm &&
      (filedToAvl || (!filedOtherPair && (headingTowardAvl || distNm <= 5)));

    if (isDescendingLocal || filedToAvl) {
      return {
        include: true,
        status: "Arriving Soon",
        isTakeoff: false,
        isLeavingSoon: false,
        isArrivingSoon: true,
        priority: 1,
        role: "arrival",
        staleRoute: filedOtherPair,
      };
    }

    const isLocalPattern =
      !filedOtherPair &&
      distNm !== null &&
      distNm <= s.patternMaxRadiusNm &&
      altFt !== null &&
      altFt <= s.patternMaxAltFt;

    if (isLocalPattern) {
      return {
        include: true,
        status: climbRate !== null && climbRate < -200 ? "Arriving Soon" : "Leaving Soon",
        isTakeoff: false,
        isLeavingSoon: !(climbRate !== null && climbRate < -200),
        isArrivingSoon: climbRate !== null && climbRate < -200,
        priority: 2,
        role: climbRate !== null && climbRate < -200 ? "arrival" : "departure",
        staleRoute: false,
      };
    }

    return {
      include: Boolean(s.includeUnrelatedOverflights),
      status: "Overflight",
      isTakeoff: false,
      isLeavingSoon: false,
      isArrivingSoon: false,
      priority: 4,
      role: "overflight",
      staleRoute: false,
    };
  }

  function extractAirportInfo(apt) {
    if (!apt || typeof apt !== "object") return { city: "", code: "", lat: null, lon: null };
    return {
      city: String(apt.municipality || apt.city || apt.name || "").trim(),
      code: String(apt.iata_code || apt.icao_code || "").trim(),
      lat: safeNum(apt.latitude),
      lon: safeNum(apt.longitude),
    };
  }

  async function fallbackHexdbAircraft(hexCode) {
    try {
      const resp = await withUpstreamLimit(() =>
        fetch(`https://hexdb.io/api/v1/aircraft/${encodeURIComponent(hexCode)}`)
      );
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data || typeof data !== "object" || data.error) return null;
      return {
        manufacturer: String(data.Manufacturer || "").trim(),
        type: String(data.Type || "").trim(),
        icao_type: String(data.ICAOTypeCode || "").trim().toUpperCase(),
        registration: String(data.Registration || "").trim().toUpperCase(),
        registered_owner: String(data.RegisteredOwners || "").trim(),
      };
    } catch {
      return null;
    }
  }

  const ENRICH_STORAGE_KEY = "kavl_enrich_cache_v1";
  const ENRICH_CACHE_MAX_ENTRIES = 250;

  let resolvedProxyBase = undefined; // undefined = unknown, string = base URL ("" for same-origin), null = unavailable
  let lastWorkingCandidateKey = null;
  let lastFeedSource = "";
  let runtimeDemoOverride = false;
  let isRefreshing = false;
  let lastAttemptTs = 0;

  function hydrateEnrichCache() {
    try {
      const raw = window.localStorage.getItem(ENRICH_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      const now = Date.now();
      for (const [k, entry] of Object.entries(parsed)) {
        if (!entry || typeof entry !== "object") continue;
        const ttl = entry.notFound ? NOT_FOUND_TTL_MS : CFG.polling.enrichCacheTtlMs;
        if (now - entry.ts < ttl) {
          ENRICH_CACHE.set(k, entry);
        }
      }
    } catch {
      // Ignore storage access failures in private browsing or restricted contexts
    }
  }

  function persistEnrichCache() {
    try {
      const now = Date.now();
      for (const [k, entry] of ENRICH_CACHE.entries()) {
        const ttl = entry.notFound ? NOT_FOUND_TTL_MS : CFG.polling.enrichCacheTtlMs;
        if (now - entry.ts >= ttl) ENRICH_CACHE.delete(k);
      }
      while (ENRICH_CACHE.size > ENRICH_CACHE_MAX_ENTRIES) {
        const oldestKey = ENRICH_CACHE.keys().next().value;
        ENRICH_CACHE.delete(oldestKey);
      }
      window.localStorage.setItem(ENRICH_STORAGE_KEY, JSON.stringify(Object.fromEntries(ENRICH_CACHE)));
    } catch {
      // Ignore quota / storage errors
    }
  }

  hydrateEnrichCache();

  function isLocalHost() {
    const host = window.location.hostname || "";
    return (
      window.location.protocol === "file:" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host.endsWith(".local")
    );
  }

  function canUseSameOriginProxy() {
    return window.location.protocol === "http:" || window.location.protocol === "https:";
  }

  function buildProxyUrl(base, path, params) {
    return `${base}${path}?${params.toString()}`;
  }

  async function fetchWithTimeout(url, timeoutMs = CFG.polling.fetchTimeoutMs || 6500, externalSignal = null) {
    if (typeof AbortController === "undefined") {
      return fetch(url);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }
    try {
      return await fetch(url, { signal: controller.signal });
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  async function resolveProxyBase() {
    const configuredProxy = String(CFG.polling.proxyBaseUrl || "").trim().replace(/\/+$/, "");
    if (configuredProxy) {
      resolvedProxyBase = configuredProxy;
      return configuredProxy;
    }
    if (CFG.polling.useLocalProxy === false) {
      resolvedProxyBase = null;
      return null;
    }
    if (CFG.polling.useLocalProxy === true) {
      resolvedProxyBase = "";
      return "";
    }
    if (resolvedProxyBase !== undefined) {
      return resolvedProxyBase;
    }

    // Never probe local proxy ports from public HTTPS hosts like GitHub Pages
    if (!isLocalHost()) {
      resolvedProxyBase = null;
      return null;
    }

    const candidates = [];
    if (canUseSameOriginProxy()) {
      candidates.push("");
    }
    const localOrigin = (CFG.polling.localProxyOrigin || "").replace(/\/+$/, "");
    if (localOrigin && localOrigin !== window.location.origin) {
      candidates.push(localOrigin);
    }

    for (const base of candidates) {
      try {
        const resp = await fetchWithTimeout(`${base}/api/health`, 2000);
        if (resp.ok) {
          const data = await resp.json().catch(() => null);
          if (data && data.ok) {
            resolvedProxyBase = base;
            return base;
          }
        }
      } catch {
        // Try next candidate
      }
    }

    resolvedProxyBase = null;
    return null;
  }

  function setEnrichCacheEntry(cacheKey, entry) {
    ENRICH_CACHE.set(cacheKey, entry);
    persistEnrichCache();
  }

  async function enrichAircraft(hexCode, callsign, skipRoute = false) {
    const hex = (hexCode || "").trim().toUpperCase();
    const cs = (callsign || "").trim().toUpperCase();
    const empty = {
      manufacturer: "", modelType: "", icaoType: "", registration: "",
      owner: "", airlineName: "", originCity: "", originCode: "",
      originLat: null, originLon: null, destCity: "", destCode: "",
      destLat: null, destLon: null,
    };
    if (!hex) return empty;

    const cacheKey = `${hex}|${cs}`;
    const cached = ENRICH_CACHE.get(cacheKey);
    if (cached) {
      const ttl = cached.notFound ? NOT_FOUND_TTL_MS : CFG.polling.enrichCacheTtlMs;
      if (Date.now() - cached.ts < ttl) {
        return cached.data;
      }
    }

    try {
      let respObj = {};
      let lastStatus = 404;
      const proxyBase = await resolveProxyBase();

      if (proxyBase !== null) {
        const params = new URLSearchParams({
          hex,
          callsign: cs,
          lat: String(CFG.airport.lat),
          lon: String(CFG.airport.lon),
        });
        if (skipRoute) params.set("skipRoute", "1");
        const url = buildProxyUrl(proxyBase, CFG.polling.enrichProxyPath, params);
        const resp = await withUpstreamLimit(() => fetchWithTimeout(url));
        lastStatus = resp.status;
        if (!resp.ok) {
          if (resp.status === 404) {
            setEnrichCacheEntry(cacheKey, { ts: Date.now(), data: empty, notFound: true });
          }
          return empty;
        }
        const json = await resp.json();
        respObj = json.response || json || {};
      } else {
        const baseUrl = `https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(hex)}`;
        const targetUrl = cs ? `${baseUrl}?callsign=${encodeURIComponent(cs)}` : baseUrl;

        let resp = await withUpstreamLimit(() => fetchWithTimeout(targetUrl));
        if (resp.status === 404 && cs) {
          resp = await withUpstreamLimit(() => fetchWithTimeout(baseUrl));
        }
        lastStatus = resp.status;

        if (resp.ok) {
          const parsed = await resp.json();
          if (parsed && typeof parsed.response === "object") {
            respObj = parsed.response;
          }
        }

        // Fallback 1: hexdb.io aircraft metadata
        if (!respObj.aircraft) {
          const hexdbAc = await fallbackHexdbAircraft(hex);
          if (hexdbAc) {
            respObj.aircraft = hexdbAc;
          }
        }

        // Fallback 2: adsbdb callsign (CORS-enabled)
        if (cs && !respObj.flightroute && lastStatus !== 429) {
          try {
            const csUrl = `https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cs)}`;
            const csResp = await withUpstreamLimit(() => fetchWithTimeout(csUrl));
            if (csResp.ok) {
              const csJson = await csResp.json();
              const csRoute = csJson && csJson.response && csJson.response.flightroute;
              if (csRoute) {
                respObj.flightroute = csRoute;
              }
            }
          } catch {
            // Ignore enrichment route errors
          }
        }
      }

      const ac = respObj.aircraft || {};
      const route = respObj.flightroute || {};
      const origin = extractAirportInfo(route.origin);
      const dest = extractAirportInfo(route.destination);

      const data = {
        manufacturer: String(ac.manufacturer || "").trim(),
        modelType: String(ac.type || "").trim(),
        icaoType: String(ac.icao_type || "").trim().toUpperCase(),
        registration: String(ac.registration || "").trim().toUpperCase(),
        owner: String(ac.registered_owner || "").trim(),
        airlineName: String((route.airline && route.airline.name) || "").trim(),
        originCity: origin.city,
        originCode: origin.code,
        originLat: origin.lat,
        originLon: origin.lon,
        destCity: dest.city,
        destCode: dest.code,
        destLat: dest.lat,
        destLon: dest.lon,
      };

      if (data.owner || data.modelType || data.airlineName || data.originCode || data.destCode) {
        setEnrichCacheEntry(cacheKey, { ts: Date.now(), data, notFound: false });
      } else if (lastStatus === 404) {
        setEnrichCacheEntry(cacheKey, { ts: Date.now(), data: empty, notFound: true });
      }
      return data;
    } catch {
      return empty;
    }
  }

  function getDemoPayload() {
    const demoAc = [
      { hex: "a2be06", flight: "AAY1890 ", t: "A320", lat: 35.30, lon: -82.69, alt_baro: 9600, baro_rate: 1472, gs: 287, track: 227 },
      { hex: "a1bac2", flight: "AAY229  ", t: "A320", lat: 35.437, lon: -82.541, alt_baro: "ground", baro_rate: -64, gs: 87, track: 340 },
      { hex: "ae57cb", flight: "169006  ", t: "P8", lat: 35.55, lon: -82.59, alt_baro: 4050, baro_rate: -1024, gs: 160, track: 165, dbFlags: 1 },
      { hex: "a89f8c", flight: "VTE655  ", t: "E135", lat: 35.435, lon: -82.542, alt_baro: "ground", gs: 0, track: 350 },
      { hex: "a798b9", flight: "LBQ870  ", t: "PC12", lat: 35.436, lon: -82.540, alt_baro: "ground", gs: 14, track: 170 },
      { hex: "c013e1", flight: "CFHNS   ", t: "ASTR", lat: 35.695, lon: -82.785, alt_baro: 41000, baro_rate: 0, gs: 333, track: 157 },
    ];
    const demoEnrich = {
      A2BE06: { manufacturer: "Airbus", modelType: "A320-214", icaoType: "A320", registration: "N245NV", owner: "ALLEGIANT AIR LLC", airlineName: "Allegiant Air", originCity: "Asheville", originCode: "AVL", originLat: 35.4362, originLon: -82.5418, destCity: "Orlando / Sanford", destCode: "SFB", destLat: 28.7776, destLon: -81.2375 },
      A1BAC2: { manufacturer: "Airbus", modelType: "A320-214", icaoType: "A320", registration: "N229NV", owner: "", airlineName: "", originCity: "", originCode: "", originLat: null, originLon: null, destCity: "", destCode: "", destLat: null, destLon: null },
      AE57CB: { manufacturer: "Boeing", modelType: "P-8A Poseidon", icaoType: "P8", registration: "169006", owner: "", airlineName: "", originCity: "", originCode: "", originLat: null, originLon: null, destCity: "", destCode: "", destLat: null, destLon: null },
      A89F8C: { manufacturer: "", modelType: "", icaoType: "", registration: "", owner: "", airlineName: "", originCity: "", originCode: "", originLat: null, originLon: null, destCity: "", destCode: "", destLat: null, destLon: null },
      A798B9: { manufacturer: "Pilatus", modelType: "PC-XII 45", icaoType: "PC12", registration: "N870LB", owner: "Quest Diagnostics Clinical Laboratories Inc", airlineName: "", originCity: "Newark", originCode: "EWR", originLat: 40.6895, originLon: -74.1745, destCity: "Norfolk", destCode: "ORF", destLat: 36.8946, destLon: -76.2012 },
      C013E1: { manufacturer: "Gulfstream Aerospace", modelType: "G100", icaoType: "ASTR", registration: "C-FHNS", owner: "Jetport Inc", airlineName: "", originCity: "Newark", originCode: "EWR", originLat: 40.6895, originLon: -74.1745, destCity: "Norfolk", destCode: "ORF", destLat: 36.8946, destLon: -76.2012 },
    };
    return { demoAc, demoEnrich };
  }

  function expandFeedUrl(template) {
    return template
      .replace("{lat}", String(CFG.airport.lat))
      .replace("{lon}", String(CFG.airport.lon))
      .replace("{radius}", String(CFG.polling.radiusNm));
  }

  function buildStaticFeedCandidates() {
    const upstreams = [];
    if (CFG.polling.directAdsbUrl) {
      upstreams.push({ label: "adsb.lol", url: expandFeedUrl(CFG.polling.directAdsbUrl) });
    }
    if (CFG.polling.fallbackAdsbUrl) {
      upstreams.push({ label: "adsb.fi", url: expandFeedUrl(CFG.polling.fallbackAdsbUrl) });
    }

    const candidates = [];
    for (const up of upstreams) {
      candidates.push({
        key: `direct:${up.label}`,
        source: up.label,
        url: up.url,
      });
    }

    const relays = Array.isArray(CFG.polling.corsRelayUrls) ? CFG.polling.corsRelayUrls : [];
    for (let i = 0; i < relays.length; i++) {
      const relayTpl = relays[i];
      for (const up of upstreams) {
        const relayUrl = relayTpl
          .replace("{encodedUrl}", encodeURIComponent(up.url))
          .replace("{url}", up.url);
        candidates.push({
          key: `relay-${i}:${up.label}`,
          source: `${up.label} via relay`,
          url: relayUrl,
        });
      }
    }

    if (lastWorkingCandidateKey) {
      candidates.sort((a, b) => (a.key === lastWorkingCandidateKey ? -1 : b.key === lastWorkingCandidateKey ? 1 : 0));
    }
    return candidates;
  }

  async function fetchAdsbPayload(url, signal = null) {
    const resp = await fetchWithTimeout(url, CFG.polling.fetchTimeoutMs || 6500, signal);
    if (!resp.ok) {
      const errBody = await resp.json().catch(() => null);
      const detail = errBody && errBody.error ? errBody.error : `HTTP ${resp.status}`;
      throw new Error(`Telemetry API returned ${detail}`);
    }
    const payload = await resp.json();
    const list = Array.isArray(payload && payload.ac)
      ? payload.ac
      : Array.isArray(payload && payload.aircraft)
      ? payload.aircraft
      : null;
    if (!list) {
      throw new Error("Unexpected response payload from ADS-B feed.");
    }
    return { list, source: payload.source || "" };
  }

  function raceFirstValidCandidate(candidates) {
    return new Promise((resolve, reject) => {
      if (!candidates.length) {
        reject(new Error("No telemetry endpoints configured."));
        return;
      }
      const groupController = typeof AbortController !== "undefined" ? new AbortController() : null;
      let pending = candidates.length;
      let settled = false;
      let lastErr = new Error("All telemetry relays failed or timed out");

      for (const candidate of candidates) {
        fetchAdsbPayload(candidate.url, groupController ? groupController.signal : null)
          .then((res) => {
            if (settled) return;
            settled = true;
            if (groupController) groupController.abort();
            resolve({ candidate, res });
          })
          .catch((err) => {
            if (settled) return;
            if (err && !String(err.message || "").includes("Timed out")) {
              lastErr = err;
            } else if (!lastErr || String(lastErr.message || "").includes("Timed out")) {
              lastErr = err;
            }
            pending--;
            if (pending === 0) {
              reject(lastErr);
            }
          });
      }
    });
  }

  async function fetchLiveAdsb() {
    const proxyBase = await resolveProxyBase();

    if (proxyBase !== null) {
      const params = new URLSearchParams({
        lat: String(CFG.airport.lat),
        lon: String(CFG.airport.lon),
        radius: String(CFG.polling.radiusNm),
      });
      const url = buildProxyUrl(proxyBase, CFG.polling.adsbProxyPath, params);
      try {
        const res = await fetchAdsbPayload(url);
        lastFeedSource = res.source || (CFG.polling.proxyBaseUrl ? "worker relay" : "local proxy");
        return res.list;
      } catch (err) {
        if (CFG.polling.useLocalProxy === "auto" && !CFG.polling.proxyBaseUrl) {
          resolvedProxyBase = undefined;
        }
        throw err;
      }
    }

    const candidates = buildStaticFeedCandidates();
    if (lastWorkingCandidateKey) {
      const cached = candidates.find((c) => c.key === lastWorkingCandidateKey);
      if (cached) {
        try {
          const res = await fetchAdsbPayload(cached.url);
          lastFeedSource = cached.source;
          return res.list;
        } catch {
          lastWorkingCandidateKey = null;
        }
      }
    }

    const { candidate, res } = await raceFirstValidCandidate(candidates);
    lastWorkingCandidateKey = candidate.key;
    lastFeedSource = candidate.source;
    return res.list;
  }

  function lookupAirportDirectory(code) {
    const key = String(code || "").trim().toUpperCase();
    const entry = AIRPORT_DIRECTORY[key];
    if (!entry) return null;
    return { city: entry[0], lat: entry[1], lon: entry[2] };
  }

  async function processAircraft(rawList, demoEnrichMap = null) {
    const processed = await Promise.all(
      rawList.map(async (ac) => {
        const lat = safeNum(ac.lat);
        const lon = safeNum(ac.lon);
        const distNm =
          lat !== null && lon !== null
            ? haversineNm(CFG.airport.lat, CFG.airport.lon, lat, lon)
            : safeNum(ac.dst);

        const rawAltBaro = ac.alt_baro;
        const isGround =
          typeof rawAltBaro === "string" && rawAltBaro.trim().toLowerCase() === "ground";
        let altFt = safeNum(rawAltBaro);
        if (altFt === null && !isGround) {
          altFt = safeNum(ac.alt_geom);
        }

        let climbRate = safeNum(ac.baro_rate);
        if (climbRate === null) {
          climbRate = safeNum(ac.geom_rate);
        }

        const gsKts = safeNum(ac.gs);
        const trackDeg = safeNum(ac.track);

        const hex = String(ac.hex || "").trim().toUpperCase();
        const callsign = String(ac.flight || "").trim().toUpperCase();
        let typeCode = String(ac.t || "").trim().toUpperCase();

        const feedOriginCode = String(ac.originCode || "").trim().toUpperCase();
        const feedDestCode = String(ac.destCode || "").trim().toUpperCase();
        const feedHasBothOtherAirports =
          Boolean(feedOriginCode && feedDestCode) &&
          !isAvlCode(feedOriginCode) &&
          !isAvlCode(feedDestCode);
        const nearFieldGround =
          distNm !== null && distNm <= CFG.kavlScope.onGroundMaxRadiusNm &&
          (isGround || (altFt !== null && altFt <= CFG.kavlScope.onGroundMaxAltFt));

        if (!demoEnrichMap && !CFG.kavlScope.includeUnrelatedOverflights && feedHasBothOtherAirports && !nearFieldGround) {
          return null;
        }

        const skipRoute = Boolean(feedOriginCode && feedDestCode);
        const enriched =
          demoEnrichMap && demoEnrichMap[hex]
            ? demoEnrichMap[hex]
            : await enrichAircraft(hex, callsign, skipRoute);

        const effectiveOriginCode = enriched.originCode || feedOriginCode;
        const effectiveDestCode = enriched.destCode || feedDestCode;

        if (!typeCode && enriched.icaoType) {
          typeCode = enriched.icaoType;
        }

        const kavl = evaluateKavlInvolvement({
          lat,
          lon,
          distNm,
          altFt,
          climbRate,
          gsKts,
          trackDeg,
          isGround,
          originCode: effectiveOriginCode,
          destCode: effectiveDestCode,
        });

        if (!kavl.include) {
          return null;
        }

        const lolReg = String(ac.r || "").trim().toUpperCase();
        const lolDesc = String(ac.desc || "").trim();
        const lolOwner = String(ac.ownOp || "").trim();

        const displayCallsign = callsign || enriched.registration || lolReg || hex || "UNKNOWN";
        const rawOwner = enriched.owner || enriched.airlineName || lolOwner || "";
        const flightClass = classifyFlight(displayCallsign, rawOwner, hex, ac.dbFlags);
        const owner = rawOwner || inferOperatorFromCallsign(displayCallsign, flightClass, hex);

        const modelParts = [enriched.manufacturer, enriched.modelType].filter(Boolean);
        const rawModel = modelParts.length ? modelParts.join(" ") : lolDesc;

        let originCity = enriched.originCity;
        let originCode = effectiveOriginCode;
        let originLat = enriched.originLat;
        let originLon = enriched.originLon;
        let destCity = enriched.destCity;
        let destCode = effectiveDestCode;
        let destLat = enriched.destLat;
        let destLon = enriched.destLon;

        const originDir = lookupAirportDirectory(originCode);
        if (originDir) {
          if (!originCity) originCity = originDir.city;
          if (originLat === null) originLat = originDir.lat;
          if (originLon === null) originLon = originDir.lon;
        }
        const destDir = lookupAirportDirectory(destCode);
        if (destDir) {
          if (!destCity) destCity = destDir.city;
          if (destLat === null) destLat = destDir.lat;
          if (destLon === null) destLon = destDir.lon;
        }

        if (!originCity && isAvlCode(originCode)) originCity = "Asheville";
        if (!destCity && isAvlCode(destCode)) destCity = "Asheville";

        if (kavl.staleRoute) {
          originCity = "";
          originCode = "";
          originLat = null;
          originLon = null;
          destCity = "";
          destCode = "";
          destLat = null;
          destLon = null;
        }

        if (kavl.role === "departure") {
          if (!originCity && !originCode) {
            originCity = "Asheville";
            originCode = "AVL";
            originLat = null;
            originLon = null;
          }
          if (!destCity && !destCode) {
            destCity = "Destination Unfiled";
            destCode = "";
          }
        } else if (kavl.role === "arrival") {
          if (!originCity && !originCode) {
            originCity = "Origin Unfiled";
            originCode = "";
          }
          if (!destCity && !destCode) {
            destCity = "Asheville";
            destCode = "AVL";
            destLat = null;
            destLon = null;
          }
        } else {
          if (!originCity && !originCode) originCity = "Origin Unfiled";
          if (!destCity && !destCode) destCity = "Destination Unfiled";
        }

        const val = estimateValuationAndCost(
          typeCode,
          rawModel,
          flightClass,
          gsKts,
          originLat,
          originLon,
          destLat,
          destLon
        );

        return {
          hex,
          distNm: distNm !== null ? Number(distNm.toFixed(1)) : null,
          status: kavl.status,
          isTakeoff: kavl.isTakeoff,
          isLeavingSoon: kavl.isLeavingSoon,
          isArrivingSoon: kavl.isArrivingSoon,
          statusPriority: kavl.priority,
          callsign: displayCallsign,
          owner,
          flightClass,
          typeCode,
          model: val.displayModel,
          aircraftClass: val.aircraftClass,
          originCity,
          originCode,
          destCity,
          destCode,
          route: `${originCity || originCode} ${destCity || destCode}`,
          routeNm: val.routeNm,
          routeEstimated: val.routeEstimated,
          hullValue: val.hullValue,
          estCost: val.estCost,
          costBasis: val.costBasis,
          altFt,
          isGround,
          climbRate,
          gsKts,
          heading: compassLabel(trackDeg),
        };
      })
    );

    return processed.filter(Boolean);
  }

  function sortRows(rows) {
    const dir = sortState.asc ? 1 : -1;
    const key = sortState.key;

    return [...rows].sort((a, b) => {
      if (key === "status") {
        if (a.statusPriority !== b.statusPriority) {
          return (a.statusPriority - b.statusPriority) * dir;
        }
        const da = a.distNm ?? 9999;
        const db = b.distNm ?? 9999;
        return da - db;
      }

      const va = a[key];
      const vb = b[key];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;

      if (typeof va === "number" && typeof vb === "number") {
        return (va - vb) * dir;
      }
      return String(va).localeCompare(String(vb)) * dir;
    });
  }

  function statusStampHtml(status) {
    const map = {
      "Taking Off": ["🛫 Taking Off", "stamp-takeoff"],
      "Leaving Soon": ["↗ Leaving Soon", "stamp-takeoff"],
      "Departing AVL": ["▲ Departing AVL", "stamp-climb"],
      "On Ramp · KAVL": ["■ On Ramp", "stamp-ground"],
      "Arriving Soon": ["▼ Arriving Soon", "stamp-desc"],
      "Taxiing In": ["■ Taxiing In", "stamp-ground"],
      "Arrived · KAVL": ["■ Arrived", "stamp-ground"],
      "Overflight": ["→ Overflight", "stamp-cruise"],
    };
    const [label, cls] = map[status] || [status, "stamp-cruise"];
    return `<span class="stamp ${cls}">${escapeHtml(label)}</span>`;
  }

  function categoryStampHtml(flightClass) {
    const map = {
      Commercial: "stamp-com",
      Private: "stamp-priv",
      Lab: "stamp-lab",
      Military: "stamp-mil",
    };
    const cls = map[flightClass] || "stamp-priv";
    return `<span class="stamp ${cls}">${escapeHtml(flightClass)}</span>`;
  }

  function airportLabelHtml(city, code) {
    const cityEsc = escapeHtml(city);
    if (!code) return `<span>${cityEsc}</span>`;
    if (!city) return `<span class="apt-code">${escapeHtml(code)}</span>`;
    return `<span>${cityEsc} <span class="apt-code">${escapeHtml(code)}</span></span>`;
  }

  function renderBoard(rows) {
    latestRows = rows;
    const sorted = sortRows(rows);

    const total = sorted.length;
    const leavingCount = sorted.filter((r) => r.isLeavingSoon).length;
    const arrivingCount = sorted.filter((r) => r.isArrivingSoon).length;
    const comm = sorted.filter((r) => r.flightClass === "Commercial").length;
    const priv = sorted.filter((r) => r.flightClass === "Private").length;
    const lab = sorted.filter((r) => r.flightClass === "Lab").length;
    const mil = sorted.filter((r) => r.flightClass === "Military").length;
    const fleetVal = sorted.reduce((acc, r) => acc + r.hullValue, 0);

    document.getElementById("kpi-takeoffs").textContent = String(leavingCount);
    document.getElementById("kpi-total").textContent = `${arrivingCount} / ${total}`;
    document.getElementById("kpi-split").textContent = `${comm} / ${priv} / ${lab} / ${mil}`;
    document.getElementById("kpi-fleet-value").textContent = formatCurrency(fleetVal, true);

    const pct = (n) => (total > 0 ? (n / total) * 100 : 25);
    document.getElementById("split-bar-com").style.width = `${pct(comm).toFixed(1)}%`;
    document.getElementById("split-bar-priv").style.width = `${pct(priv).toFixed(1)}%`;
    document.getElementById("split-bar-lab").style.width = `${pct(lab).toFixed(1)}%`;
    document.getElementById("split-bar-mil").style.width = `${pct(mil).toFixed(1)}%`;

    const container = document.getElementById("departure-rows");
    if (!sorted.length) {
      container.innerHTML = `<div class="empty-ledger">No aircraft currently departing, on-field, or arriving at ${escapeHtml(CFG.airport.code)}.</div>`;
      return;
    }

    const ridgeCeiling = Math.max(CFG.airport.ridgePeakFt, 6000);

    container.innerHTML = sorted
      .map((r) => {
        const classRowMap = {
          Commercial: "row-commercial",
          Private: "row-private",
          Lab: "row-lab",
          Military: "row-military",
        };
        const rowCls = r.isTakeoff ? "row-takeoff" : (classRowMap[r.flightClass] || "row-private");

        const distText = r.distNm !== null ? `${r.distNm.toFixed(1)} NM from ${CFG.airport.code}` : "Distance pending";
        const typePrefix = r.typeCode && !r.model.toUpperCase().includes(r.typeCode) ? `${r.typeCode} · ` : "";
        const routeNote = r.routeEstimated ? `~${r.routeNm} NM (est. unfiled)` : `${r.routeNm} NM direct`;

        let altText = "—";
        let ridgeSub = `${r.gsKts !== null ? `${Math.round(r.gsKts)} kts` : "— kts"} · ${r.heading}`;
        let altGaugePct = 0;
        let altGaugeColor = "#2A546A";

        if (r.isGround) {
          altText = "Ground";
          ridgeSub = `${r.gsKts !== null ? `${Math.round(r.gsKts)} kts` : "Parked"} · Elev ${CFG.airport.elevationFt.toLocaleString()} ft`;
        } else if (r.altFt !== null) {
          altText = `${Math.round(r.altFt).toLocaleString()} ft`;
          const aglRidge = Math.round(r.altFt - CFG.airport.ridgePeakFt);
          const ridgeTag =
            aglRidge >= 0
              ? `+${aglRidge.toLocaleString()} ft above ridge`
              : `${Math.abs(aglRidge).toLocaleString()} ft below Pisgah`;
          ridgeSub = `${ridgeTag} · ${r.gsKts !== null ? `${Math.round(r.gsKts)} kts` : "—"}`;
          altGaugePct = Math.min(Math.max((r.altFt / (ridgeCeiling * 2.5)) * 100, 6), 100);
          altGaugeColor = r.altFt >= CFG.airport.ridgePeakFt ? "#1F6444" : "#A44D12";
        }

        const climbText =
          r.climbRate !== null
            ? `${r.climbRate >= 0 ? "+" : ""}${Math.round(r.climbRate).toLocaleString()} fpm`
            : "—";
        const vsiPct =
          r.climbRate !== null ? Math.min(Math.max((Math.abs(r.climbRate) / 3200) * 100, 8), 100) : 0;
        const vsiColor =
          r.climbRate === null
            ? "#B8B09E"
            : r.climbRate > CFG.kavlScope.takeoffMinClimbFpm
            ? "#1F6444"
            : r.climbRate < -250
            ? "#9E3434"
            : "#5A6960";

        return `
          <div class="ledger-row ${rowCls}" role="row">
            <div>
              ${statusStampHtml(r.status)}
              <div class="sub-line">${escapeHtml(distText)}</div>
            </div>
            <div>
              <div class="callsign-main">${escapeHtml(r.callsign)}</div>
              <div class="sub-line" title="${escapeHtml(r.owner)}">${escapeHtml(r.owner)} · ${escapeHtml(r.hex)}</div>
            </div>
            <div>${categoryStampHtml(r.flightClass)}</div>
            <div>
              <div class="primary-line" title="${escapeHtml(typePrefix + r.model)}">${escapeHtml(typePrefix + r.model)}</div>
              <div class="sub-line">${escapeHtml(r.aircraftClass)}</div>
            </div>
            <div>
              <div class="route-line">
                ${airportLabelHtml(r.originCity, r.originCode)}
                <span class="route-arrow">➔</span>
                ${airportLabelHtml(r.destCity, r.destCode)}
              </div>
              <div class="sub-line">${escapeHtml(routeNote)}</div>
            </div>
            <div>
              <div class="mono-num">${escapeHtml(formatCurrency(r.hullValue, true))}</div>
              <div class="sub-line">Hull value</div>
            </div>
            <div>
              <div class="mono-num">${escapeHtml(formatCurrency(r.estCost))}</div>
              <div class="sub-line" title="${escapeHtml(r.costBasis)}">${escapeHtml(r.costBasis)}</div>
            </div>
            <div>
              <div class="mono-num">${escapeHtml(altText)}</div>
              <div class="sub-line" title="${escapeHtml(ridgeSub)}">${escapeHtml(ridgeSub)}</div>
              <div class="gauge-track"><div class="gauge-fill" style="width:${altGaugePct.toFixed(0)}%;background:${altGaugeColor};"></div></div>
            </div>
            <div>
              <div class="mono-num">${escapeHtml(climbText)}</div>
              <div class="sub-line">${escapeHtml(r.heading)}</div>
              <div class="gauge-track"><div class="gauge-fill" style="width:${vsiPct.toFixed(0)}%;background:${vsiColor};"></div></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function updateSortHeaders() {
    document.querySelectorAll(".col-sort").forEach((btn) => {
      const isCurrent = btn.dataset.sort === sortState.key;
      btn.classList.toggle("active", isCurrent);
      btn.querySelector(".sort-ind").textContent = isCurrent ? (sortState.asc ? "▲" : "▼") : "";
    });
  }

  function bindSortHandlers() {
    document.querySelectorAll(".col-sort").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.sort;
        if (sortState.key === key) {
          sortState.asc = !sortState.asc;
        } else {
          sortState.key = key;
          sortState.asc = key === "status" || key === "callsign";
        }
        updateSortHeaders();
        renderBoard(latestRows);
      });
    });
  }

  function renderNotice(message, actions = []) {
    const noticeEl = document.getElementById("feed-notice");
    noticeEl.innerHTML = "";
    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    noticeEl.appendChild(textSpan);

    if (actions.length) {
      const btnWrap = document.createElement("div");
      btnWrap.className = "notice-actions";
      for (const act of actions) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = act.primary ? "notice-btn primary" : "notice-btn";
        btn.textContent = act.label;
        btn.addEventListener("click", act.onClick);
        btnWrap.appendChild(btn);
      }
      noticeEl.appendChild(btnWrap);
    }
    noticeEl.hidden = false;
  }

  async function refreshFeed() {
    if (isRefreshing) return;
    isRefreshing = true;
    lastAttemptTs = Date.now();

    const tagEl = document.getElementById("feed-status-tag");
    const statusTextEl = document.getElementById("feed-status-text");
    const updatedEl = document.getElementById("feed-updated");
    const noticeEl = document.getElementById("feed-notice");

    const nowText = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    try {
      if (CFG.board.demoMode || runtimeDemoOverride) {
        const { demoAc, demoEnrich } = getDemoPayload();
        const rows = await processAircraft(demoAc, demoEnrich);
        tagEl.classList.remove("offline");
        statusTextEl.textContent = "SAMPLE KAVL TRAFFIC";
        updatedEl.textContent = CFG.board.demoMode
          ? `Demo dataset active (edit config.js) · ${nowText}`
          : `Sample preview active · ${nowText}`;

        if (runtimeDemoOverride && !CFG.board.demoMode) {
          renderNotice("Showing sample KAVL traffic preview while live feed is offline.", [
            {
              label: "Retry Live Feed",
              primary: true,
              onClick: () => {
                runtimeDemoOverride = false;
                refreshFeed();
              },
            },
          ]);
        } else {
          noticeEl.hidden = true;
        }
        renderBoard(rows);
        return;
      }

      const rawAc = await fetchLiveAdsb();
      const rows = await processAircraft(rawAc);
      tagEl.classList.remove("offline");
      statusTextEl.textContent = `LIVE · ${Math.round(CFG.polling.intervalMs / 1000)}S POLL`;
      const sourceTag = lastFeedSource ? ` via ${lastFeedSource}` : "";
      updatedEl.textContent = `${rows.length} AVL active (${rawAc.length} in ${CFG.polling.radiusNm} NM${sourceTag}) · Updated ${nowText}`;
      noticeEl.hidden = true;
      renderBoard(rows);
    } catch (err) {
      tagEl.classList.add("offline");
      statusTextEl.textContent = "FEED UNAVAILABLE";
      updatedEl.textContent = `Last attempt ${nowText}`;
      const isStaticHost = !isLocalHost() && !CFG.polling.proxyBaseUrl;
      const msg = isStaticHost
        ? `Could not reach live ADS-B feed (${err.message}). Public relays may be rate-limited; set polling.proxyBaseUrl (cloudflare-worker.js) in config.js or preview sample KAVL traffic.`
        : `Could not reach telemetry feed (${err.message}). Check connectivity, start server.py for local proxy, or preview sample KAVL traffic.`;

      renderNotice(msg, [
        {
          label: "Retry Live",
          onClick: () => refreshFeed(),
        },
        {
          label: "Preview Sample Data",
          primary: true,
          onClick: () => {
            runtimeDemoOverride = true;
            refreshFeed();
          },
        },
      ]);
    } finally {
      isRefreshing = false;
    }
  }

  applyThemeFromConfig();
  bindSortHandlers();
  updateSortHeaders();
  refreshFeed();
  if (!CFG.board.demoMode) {
    setInterval(() => {
      if (CFG.polling.pauseWhenHidden !== false && document.hidden) return;
      if (runtimeDemoOverride) return;
      refreshFeed();
    }, CFG.polling.intervalMs);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !runtimeDemoOverride) {
        if (Date.now() - lastAttemptTs >= CFG.polling.intervalMs) {
          refreshFeed();
        }
      }
    });
  }
})();
