import { nearest } from "./areas";
import { km } from "./distance";
import type { Light } from "./light";
import { closest } from "./outlines";
import { towns, type Town } from "./places";
import { geoContains } from "d3-geo";

const HOUR = 36e5, DAY = 24 * HOUR;
/** Somewhere someone stopped. `shift` turns its times into local ones. */
type Stop = { from: number; to: number; shift: number; lat: number; lon: number };
export type History = {
  stops: Stop[];
  /** The middle of each flight. */
  flights: number[];
  /** Everywhere the phone was seen: time, latitude and longitude, one after another. */
  seen: number[];
};

const spot = (s: unknown) => {
  const m = typeof s === "string" && s.match(/(-?[\d.]+)°?,\s*(-?[\d.]+)/);
  return m ? { lat: +m[1], lon: +m[2] } : null;
};
/** How far a time written like 2024-05-01T09:00:00+10:00 is from UTC. */
function offsetOf(time: string) {
  const m = time.match(/([+-])(\d\d):?(\d\d)$/);
  return m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0;
}
function note(text: string, into: History) {
  // Most of the file is neither, and isn't worth reading properly.
  if (!/"(visit|timelinePath)"|FLYING/.test(text)) return;
  const { startTime, endTime, startTimeTimezoneUtcOffsetMinutes: shift, visit, activity, timelinePath } = JSON.parse(text), from = Date.parse(startTime), to = Date.parse(endTime);
  if (visit) {
    const at = spot(visit.topCandidate?.placeLocation?.latLng);
    if (at && !visit.hierarchyLevel && to > from) into.stops.push({ from, to, shift: (shift ?? offsetOf(startTime)) * 6e4, ...at });
  } else if (activity?.topCandidate?.type === "FLYING") into.flights.push((from + to) / 2);
  for (const p of timelinePath ?? []) {
    const at = spot(p.point);
    if (at) into.seen.push(Date.parse(p.time), at.lat, at.lon);
  }
}

/**
 * Reads the Timeline.json that Android exports, a piece at a time because it can be bigger than the page could hold.
 * Null if it isn't one. `along` hears how much is read, 0 to 1, and stops it by returning false.
 */
export async function readTimeline(file: Blob, along: (share: number) => boolean): Promise<History | null> {
  const all: History = { stops: [], flights: [], seen: [] }, reader = file.stream().getReader(), decode = new TextDecoder();
  let text = "", at = 0, start = -1, depth = 0, inside = false, quoted = false, read = 0, paused = performance.now();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return null;
      read += value.length;
      text += decode.decode(value, { stream: true });
      if (!inside) {
        const list = /"semanticSegments"\s*:\s*\[/.exec(text);
        if (list) {
          inside = true;
          at = list.index + list[0].length;
        } else text = text.slice(-200);
      }
      if (inside) {
        for (; at < text.length; at++) {
          const c = text.charCodeAt(at);
          if (quoted) {
            if (c === 92) at++;
            else if (c === 34) quoted = false;
          } else if (c === 34) quoted = true;
          else if (c === 123 || c === 91) {
            if (!depth++) start = at;
          } else if (c === 125 || c === 93) {
            if (!depth) return all;
            if (--depth) continue;
            note(text.slice(start, at + 1), all);
            start = -1;
          }
        }
        const cut = start < 0 ? Math.min(at, text.length) : start;
        text = text.slice(cut);
        at -= cut;
        if (start > 0) start = 0;
      }
      if (performance.now() - paused > 40) {
        if (!along(read / file.size)) return null;
        await new Promise((go) => setTimeout(go));
        paused = performance.now();
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

const cell = (lat: number, lon: number) => `${Math.floor(lat)},${Math.floor(((lon % 360) + 540) % 360)}`;
/** Finds the area a spot is in, or nothing if it is far from any town. */
function finder() {
  const grid = new Map<string, Town[]>(), known = new Map<string, Town | undefined>();
  for (const t of towns()) {
    const key = cell(t.lat, t.lon), had = grid.get(key);
    if (had) had.push(t);
    else grid.set(key, [t]);
  }
  const around = (lat: number, lon: number, r: number) => {
    const all: Town[] = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) all.push(...(grid.get(cell(lat + i, lon + j)) ?? []));
    return all;
  };
  const find = (lat: number, lon: number) => {
    for (const r of [1, 3]) {
      const by = around(lat, lon, r).map((t) => ({ t, d: km(lat, lon, t.lat, t.lon) })), first = by.reduce((a, b) => (b.d < a.d ? b : a), { t: undefined as Town | undefined, d: 200 });
      if (!first.t) continue;
      // Near a border the nearest town can be across it.
      const codes = new Set(by.filter((x) => x.d < first.d + 25).map((x) => x.t.country));
      const country = (codes.size > 1 && [...codes].find((c) => geoContains(closest(c), [lon, lat]))) || first.t.country;
      const near = by.map((x) => x.t), town = nearest({ country, lat, lon }, near), area = town && nearest(town, near.filter((t) => t.area));
      if (area) return area;
    }
  };
  return (lat: number, lon: number) => {
    const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    if (!known.has(key)) known.set(key, find(lat, lon));
    return known.get(key);
  };
}

/** Where a stop really was. Timeline can guess a place far from anywhere the phone was during it. */
function placed(s: Stop, seen: number[]): Stop {
  let low = 0, high = seen.length / 3;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (seen[mid * 3] < s.from) low = mid + 1;
    else high = mid;
  }
  const first = low * 3;
  for (let k = first; k < seen.length && seen[k] <= s.to; k += 3) if (km(seen[k + 1], seen[k + 2], s.lat, s.lon) < 20) return s;
  return seen[first] <= s.to ? { ...s, lat: seen[first + 1], lon: seen[first + 2] } : s;
}

/** A light for the longest stay in each area. The rules are in docs/reference/timeline-import.md. */
export function staysIn({ stops: every, flights, seen }: History): Light[] {
  const areaAt = finder(), stops = every.flatMap((stop) => {
    const s = placed(stop, seen), town = areaAt(s.lat, s.lon);
    return town ? [{ ...s, town }] : [];
  }).sort((a, b) => a.from - b.from);
  const far = stops.map((s, i) => (i ? km(stops[i - 1].lat, stops[i - 1].lon, s.lat, s.lon) : 0));
  /** Which stops were reached by air. */
  const flown = new Set<number>();
  for (const f of flights) {
    // Each flight led to one stop, the one whose journey it falls in or is closest to.
    let best = -1, off = HOUR;
    stops.forEach((s, i) => {
      const d = far[i] < 100 ? Infinity : Math.max(stops[i - 1].to - f, f - s.from, 0);
      if (d < off) [best, off] = [i, d];
    });
    if (best > 0) flown.add(best);
  }
  let landed = 0;
  stops.forEach((s, i) => {
    const gone = stops[i - 1]?.to ?? 0;
    // Too far to have come in the time, so Timeline missed the flight and counted it as part of this stop.
    if (far[i] > 300 && ((s.from - gone) / HOUR) * 900 < far[i] - 100) {
      flown.add(i);
      landed = gone + (far[i] / 800) * HOUR;
      // The phone may have been off for days, so being seen much later says nothing.
      for (let k = 0; k < seen.length; k += 3)
        if (seen[k] > s.from && seen[k] < landed + DAY / 2 && km(seen[k + 1], seen[k + 2], s.lat, s.lon) < 30) { landed = seen[k]; break; }
    }
    s.from = Math.min(s.to, Math.max(s.from, landed));
  });

  const areas = new Map<Town, { nights: Set<number>; hours: Map<number, number>; most: number }>();
  stops.forEach((s, i) => {
    let a = areas.get(s.town);
    if (!a) areas.set(s.town, (a = { nights: new Set(), hours: new Map(), most: 0 }));
    a.most = Math.max(a.most, (s.to - s.from) / HOUR);
    // The only stop between two flights is an airport.
    if (flown.has(i) && flown.has(i + 1) && s.to - s.from < DAY) return;
    const from = s.from + s.shift, to = s.to + s.shift;
    for (let d = Math.floor(from / DAY); d * DAY < to; d++) {
      a.hours.set(d, (a.hours.get(d) ?? 0) + (Math.min(to, (d + 1) * DAY) - Math.max(from, d * DAY)) / HOUR);
      const four = d * DAY + 4 * HOUR;
      if (from <= four && to >= four) a.nights.add(d);
    }
  });
  return [...areas].flatMap(([{ name, country, lat, lon }, { nights, hours, most }], i) => {
    const stay = lengthOf([...nights].sort((a, b) => a - b), Math.max(0, ...hours.values()));
    return stay || most >= 1 ? [{ id: String(i), name, country, lat, lon, stay }] : [];
  });
}
/** Which of `STAYS` some nights come to, or the most hours there in one day if there are none. */
function lengthOf(nights: number[], hours: number) {
  const within = (days: number) => {
    let most = 0, i = 0;
    nights.forEach((n, k) => {
      while (n - nights[i] >= days) i++;
      most = Math.max(most, k - i + 1);
    });
    return most;
  };
  let row = 0, longest = 0;
  nights.forEach((n, k) => { longest = Math.max(longest, (row = k && n - nights[k - 1] <= 3 ? row + 1 : 1)); });
  if (within(365) >= 150) return 5;
  if (within(120) >= 45) return 4;
  if (longest >= 10) return 3;
  if (longest >= 2) return 2;
  return longest || hours >= 4 ? 1 : 0;
}
