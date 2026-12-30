/**
 * The user's map selection as passages for the model.
 *
 * Each drawn area, or the search circle, becomes one passage listing the
 * sensors found in it by PostGIS. They are labelled, cited and quote-checked
 * exactly like document passages, so an answer about "these sensors" is held
 * to the same standard as one about a manual.
 */
import { areaKm2, centre } from "../geo";
import { sensorsInArea, sensorsWithin } from "../sensors/repo";
import type { SensorProperties } from "../sensors/schema";
import type { RetrievedChunk } from "./retrieve";
import type { AskSelection } from "./schema";

export const MAP_SELECTION = { slug: "map-selection", title: "Map selection" } as const;

const place = ([lon, lat]: [number, number]) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? "E" : "W"}`;
const count = (n: number) => (n === 0 ? "no sensors" : n === 1 ? "1 sensor" : `${n} sensors`);

/** One sentence per sensor, so it can be quoted word for word. */
export function sensorLine(s: SensorProperties): string {
  const reading =
    s.pm25Mean24h === null
      ? "no recent readings"
      : `24-hour mean PM2.5 ${s.pm25Mean24h} µg/m³, latest reading ${s.latestAt}`;
  const distance = s.distanceM === undefined ? "" : `, ${s.distanceM} m from the point`;
  return `${s.code} ${s.name}: model ${s.model}, status ${s.status}, ${reading}${distance}.`;
}

export function selectionPassage(section: string, intro: string, sensors: SensorProperties[]): RetrievedChunk {
  return {
    chunkId: 0,
    documentSlug: MAP_SELECTION.slug,
    documentTitle: MAP_SELECTION.title,
    docType: "selection",
    section,
    content: [intro, ...sensors.map(sensorLine)].join("\n"),
    // Not ranked by retrieval: it is included because the user selected it.
    score: 0,
    similarity: null,
    keywordRank: null,
    vectorRank: null,
  };
}

/** Returns null when an area is not a valid polygon. */
export async function selectionPassages(selection: AskSelection | undefined): Promise<RetrievedChunk[] | null> {
  const passages: RetrievedChunk[] = [];
  for (const { label, area } of selection?.areas ?? []) {
    const found = await sensorsInArea(area);
    if (!found) return null;
    const sensors = found.features.map((f) => f.properties);
    passages.push(
      selectionPassage(
        label,
        `${label} is an area the user drew on the map: ${areaKm2(area).toFixed(2)} km², centred near ${place(centre(area))}. It contains ${count(sensors.length)}.`,
        sensors,
      ),
    );
  }
  if (selection?.near) {
    const { lng, lat, radiusM } = selection.near;
    const sensors = (await sensorsWithin(lng, lat, radiusM)).features.map((f) => f.properties);
    const km = radiusM / 1000;
    passages.push(
      selectionPassage(
        `Within ${km} km of a point`,
        `The user searched within ${km} km of ${place([lng, lat])} on the map, nearest first. The search found ${count(sensors.length)}.`,
        sensors,
      ),
    );
  }
  return passages;
}
