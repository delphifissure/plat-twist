// Terrain maths: elevation sampling, ring metrics, viewshed and line of sight.
// A "dem" is any object with sample(lat, lon) that returns metres above sea level, or NaN.

const R_EARTH = 6371000;
const REFRACTION = 0.13;
const D2R = Math.PI / 180;
export const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const M2FT = 3.28084;

export function offset(lat, lon, azDeg, meters) {
  const dLat = (meters * Math.cos(azDeg * D2R)) / 111320;
  const dLon = (meters * Math.sin(azDeg * D2R)) / (111320 * Math.cos(lat * D2R));
  return [lat + dLat, lon + dLon];
}

export function distMeters(lat1, lon1, lat2, lon2) {
  const x = (lon2 - lon1) * D2R * Math.cos(((lat1 + lat2) / 2) * D2R);
  const y = (lat2 - lat1) * D2R;
  return Math.sqrt(x * x + y * y) * R_EARTH;
}

export function bearing(lat1, lon1, lat2, lon2) {
  const x = (lon2 - lon1) * Math.cos(((lat1 + lat2) / 2) * D2R);
  const y = lat2 - lat1;
  return (Math.atan2(x, y) / D2R + 360) % 360;
}

export const dirName = az => DIRS[Math.round(az / 22.5) % 16];

// Slope and downhill direction at a point, from elevations 30 m away on each side.
export function slopeAt(dem, lat, lon, step = 30) {
  const n = dem.sample(...offset(lat, lon, 0, step));
  const s = dem.sample(...offset(lat, lon, 180, step));
  const e = dem.sample(...offset(lat, lon, 90, step));
  const w = dem.sample(...offset(lat, lon, 270, step));
  const dzdx = (e - w) / (2 * step);
  const dzdy = (n - s) / (2 * step);
  const slopePct = Math.sqrt(dzdx * dzdx + dzdy * dzdy) * 100;
  const faces = (Math.atan2(-dzdx, -dzdy) / D2R + 360) % 360;
  return { slopePct, faces };
}

// Metrics on a ring around the house site.
export function ringMetrics(dem, lat, lon, ringM, steepPct) {
  const site = dem.sample(lat, lon);
  let ringSum = 0, ringN = 0;
  let best = { drop: -Infinity, az: 0, endElev: site };
  for (let az = 0; az < 360; az += 22.5) {
    let minAlong = site;
    for (let d = 30; d <= ringM; d += 30) {
      const e = dem.sample(...offset(lat, lon, az, d));
      if (e < minAlong) minAlong = e;
    }
    const end = dem.sample(...offset(lat, lon, az, ringM));
    ringSum += end; ringN++;
    const drop = site - minAlong;
    if (drop > best.drop) best = { drop, az, endElev: end };
  }
  // Share of the ground inside the ring that is steeper than the steep-slope setting.
  let steep = 0, cells = 0;
  for (let dx = -ringM; dx <= ringM; dx += 30) {
    for (let dy = -ringM; dy <= ringM; dy += 30) {
      if (dx * dx + dy * dy > ringM * ringM) continue;
      const [la, lo] = [lat + dy / 111320, lon + dx / (111320 * Math.cos(lat * D2R))];
      cells++;
      if (slopeAt(dem, la, lo).slopePct > steepPct) steep++;
    }
  }
  return {
    siteM: site,
    heightAboveM: site - ringSum / ringN,
    dropM: Math.max(0, best.drop),
    dropAz: best.az,
    gradePct: Math.max(0, ((site - best.endElev) / ringM) * 100),
    steepShare: cells ? steep / cells : 0,
  };
}

// Viewshed on bare ground. Trees and buildings are not in the elevation data.
// onVisible(lat, lon, d) is called for every visible sample so callers can test land layers.
export function viewshed(dem, lat, lon, eyeM, radiusM, onVisible) {
  const eye = dem.sample(lat, lon) + eyeM;
  const sectors = new Array(16).fill(0), sectorTotals = new Array(16).fill(0), sectorFar = new Array(16).fill(0);
  let vis = 0, total = 0;
  const step = 30;
  for (let az = 0; az < 360; az += 1) {
    const s = Math.round(az / 22.5) % 16;
    let maxAngle = -Infinity;
    for (let d = 60; d <= radiusM; d += step) {
      const [la, lo] = offset(lat, lon, az, d);
      const e = dem.sample(la, lo);
      if (Number.isNaN(e)) break;
      const curve = ((d * d) / (2 * R_EARTH)) * (1 - REFRACTION);
      const angle = (e - curve - eye) / d;
      total += d; sectorTotals[s] += d;
      if (angle >= maxAngle) {
        maxAngle = angle;
        vis += d; sectors[s] += d;
        if (d > sectorFar[s]) sectorFar[s] = d;
        if (onVisible) onVisible(la, lo, d);
      }
    }
  }
  return {
    openShare: total ? vis / total : 0,
    sectorShare: sectors.map((v, i) => (sectorTotals[i] ? v / sectorTotals[i] : 0)),
    sectorFarM: sectorFar,
  };
}

// Skyline seen from the eye point, as the highest angle above level in each compass direction.
// Returns one array per distance band (near, middle, far) so the drawing can show depth.
export function horizon(dem, lat, lon, eyeM, bands = [1000, 5000, 25000], stepDeg = 2) {
  const eye = dem.sample(lat, lon) + eyeM;
  const out = bands.map(() => []);
  for (let az = 0; az < 360; az += stepDeg) {
    const maxes = bands.map(() => -90);
    for (let d = 60; d <= bands[bands.length - 1]; d += d < 3000 ? 30 : 90) {
      const e = dem.sample(...offset(lat, lon, az, d));
      if (Number.isNaN(e)) break;
      const curve = ((d * d) / (2 * R_EARTH)) * (1 - REFRACTION);
      const ang = Math.atan2(e - curve - eye, d) / D2R;
      const b = bands.findIndex(x => d <= x);
      if (ang > maxes[b]) maxes[b] = ang;
    }
    maxes.forEach((m, i) => out[i].push(Math.round(m * 10) / 10));
  }
  return out;
}

// Is the target visible from the eye point? Samples the ground between them.
export function lineOfSight(dem, lat, lon, eyeM, tLat, tLon, targetAboveGroundM = 0) {
  const d = distMeters(lat, lon, tLat, tLon);
  if (d < 60) return true;
  const eye = dem.sample(lat, lon) + eyeM;
  const target = dem.sample(tLat, tLon) + targetAboveGroundM;
  const curveT = ((d * d) / (2 * R_EARTH)) * (1 - REFRACTION);
  const targetAngle = (target - curveT - eye) / d;
  const n = Math.max(2, Math.floor(d / 60));
  for (let i = 1; i < n; i++) {
    const f = i / n, di = d * f;
    const e = dem.sample(lat + (tLat - lat) * f, lon + (tLon - lon) * f);
    const curve = ((di * di) / (2 * R_EARTH)) * (1 - REFRACTION);
    if ((e - curve - eye) / di > targetAngle) return false;
  }
  return true;
}

// Highest ground within a short distance of a rough coordinate. Used to pin landmarks to their real summit.
export function localMax(dem, lat, lon, radiusM = 600) {
  let best = { e: dem.sample(lat, lon), lat, lon };
  for (let dx = -radiusM; dx <= radiusM; dx += 60) {
    for (let dy = -radiusM; dy <= radiusM; dy += 60) {
      const la = lat + dy / 111320, lo = lon + dx / (111320 * Math.cos(lat * D2R));
      const e = dem.sample(la, lo);
      if (e > best.e) best = { e, lat: la, lon: lo };
    }
  }
  return best;
}

// Elevation from AWS Terrain Tiles (Mapzen "terrarium" PNG tiles, built from USGS 3DEP in the US).
export class TileDem {
  constructor(zoom, decodePng, fetchBuffer) {
    this.z = zoom; this.tiles = new Map(); this.decodePng = decodePng; this.fetchBuffer = fetchBuffer;
    this.n = 2 ** zoom; this.loaded = 0; this.failed = 0;
  }
  px(lat, lon) {
    const x = ((lon + 180) / 360) * this.n * 256;
    const y = ((1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2) * this.n * 256;
    return [x, y];
  }
  async preload(minLat, minLon, maxLat, maxLon) {
    const [x0, y1] = this.px(minLat, minLon), [x1, y0] = this.px(maxLat, maxLon);
    const jobs = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++)
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) jobs.push([tx, ty]);
    let i = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const [tx, ty] = jobs[i++];
        const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${this.z}/${tx}/${ty}.png`;
        try {
          const buf = await this.fetchBuffer(url);
          const { data, width } = this.decodePng(buf);
          const el = new Float32Array(256 * 256);
          const ch = data.length / (width * width);
          for (let p = 0; p < 256 * 256; p++) el[p] = data[p * ch] * 256 + data[p * ch + 1] + data[p * ch + 2] / 256 - 32768;
          this.tiles.set(tx + '/' + ty, el); this.loaded++;
        } catch (e) { this.failed++; this.lastError = String(e); }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    return { tiles: jobs.length, loaded: this.loaded, failed: this.failed, lastError: this.lastError };
  }
  at(gx, gy) {
    const t = this.tiles.get(Math.floor(gx / 256) + '/' + Math.floor(gy / 256));
    if (!t) return NaN;
    return t[(gy & 255) * 256 + (gx & 255)];
  }
  sample(lat, lon) {
    const [x, y] = this.px(lat, lon);
    const fx = x - 0.5, fy = y - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    const a = this.at(x0, y0), b = this.at(x0 + 1, y0), c = this.at(x0, y0 + 1), d = this.at(x0 + 1, y0 + 1);
    return a * (1 - ax) * (1 - ay) + b * ax * (1 - ay) + c * (1 - ax) * ay + d * ax * ay;
  }
}

// A yes/no grid over the region, filled from polygons. Used for protected land.
export class Mask {
  constructor(minLat, minLon, maxLat, maxLon, cellDeg = 0.0005) {
    Object.assign(this, { minLat, minLon, maxLat, maxLon, cellDeg });
    this.w = Math.ceil((maxLon - minLon) / cellDeg); this.h = Math.ceil((maxLat - minLat) / cellDeg);
    this.data = new Uint8Array(this.w * this.h); this.polygons = 0;
  }
  // rings: array of rings, each an array of [lon, lat]. Even-odd fill, so holes work.
  fill(rings) {
    let lo = Infinity, hi = -Infinity;
    for (const r of rings) for (const p of r) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
    const r0 = Math.max(0, Math.floor((lo - this.minLat) / this.cellDeg)), r1 = Math.min(this.h - 1, Math.ceil((hi - this.minLat) / this.cellDeg));
    for (let row = r0; row <= r1; row++) {
      const y = this.minLat + (row + 0.5) * this.cellDeg; const xs = [];
      for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [x1, y1] = r[i], [x2, y2] = r[j];
        if ((y1 > y) !== (y2 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - this.minLon) / this.cellDeg - 0.5)), c1 = Math.min(this.w - 1, Math.floor((xs[k + 1] - this.minLon) / this.cellDeg - 0.5));
        for (let c = c0; c <= c1; c++) this.data[row * this.w + c] = 1;
      }
    }
    this.polygons++;
  }
  has(lat, lon) {
    const c = Math.floor((lon - this.minLon) / this.cellDeg), r = Math.floor((lat - this.minLat) / this.cellDeg);
    if (c < 0 || r < 0 || c >= this.w || r >= this.h) return false;
    return this.data[r * this.w + c] === 1;
  }
}

// Sharper data comes from a web service that answers a list of points, not one point at a time.
// recordPoints runs a measurement once to learn which points it reads. replayDem then serves the fetched values to the same measurement.
const pointKey = (lat, lon) => lat.toFixed(6) + ',' + lon.toFixed(6);
export function recordPoints(measure) {
  const pts = new Map();
  measure({ sample: (lat, lon) => { pts.set(pointKey(lat, lon), [lat, lon]); return 0; } });
  return [...pts.values()];
}
export function replayDem(points, values) {
  const m = new Map(points.map((p, i) => [pointKey(p[0], p[1]), values[i]]));
  return { sample: (lat, lon) => m.get(pointKey(lat, lon)) ?? NaN };
}
