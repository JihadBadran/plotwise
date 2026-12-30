import type { ExpressionSpecification, LineLayerSpecification, StyleSpecification } from "maplibre-gl";

/** Colours for data drawn on the dark map. Shared with the page legends. */
export const MAP_COLOURS = {
  point: "#f58a1f",
  highlight: "#3b9ddd",
  danger: "#f43f5e",
  muted: "#6b7280",
  halo: "#000000",
} as const;

const TILES = "https://tiles.openfreemap.org";

/** Line width in pixels that grows smoothly between zoom levels. */
const width = (...stops: number[]): ExpressionSpecification =>
  ["interpolate", ["exponential", 1.4], ["zoom"], ...stops] as unknown as ExpressionSpecification;

const road = (
  id: string,
  classes: string[],
  colour: string,
  lineWidth: ExpressionSpecification,
  minzoom = 0,
): LineLayerSpecification => ({
  id,
  type: "line",
  source: "osm",
  "source-layer": "transportation",
  minzoom,
  filter: ["in", ["get", "class"], ["literal", classes]],
  layout: { "line-cap": "round", "line-join": "round" },
  paint: { "line-color": colour, "line-width": lineWidth },
});

/**
 * Black basemap where the road network carries the shape of the city: the more
 * important the road, the whiter and wider the line. Place names are kept, but
 * dim, so data points stay the brightest thing on the map.
 */
export const DARK_STYLE: StyleSpecification = {
  version: 8,
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  sources: { osm: { type: "vector", url: `${TILES}/planet` } },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#000000" } },
    { id: "water", type: "fill", source: "osm", "source-layer": "water", paint: { "fill-color": "#0b0d11" } },
    { id: "aeroway-area", type: "fill", source: "osm", "source-layer": "aeroway", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#101012" } },
    { id: "aeroway-line", type: "line", source: "osm", "source-layer": "aeroway", minzoom: 10, filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": "#1c1c1f", "line-width": width(10, 1, 15, 12) } },
    road("road-path", ["path", "track"], "#262626", width(13, 0.3, 17, 1.2), 13),
    road("road-minor", ["minor", "service"], "#4a4a4a", width(11, 0.25, 14, 0.8, 18, 5), 11),
    road("road-tertiary", ["tertiary"], "#7a7a7a", width(9, 0.3, 13, 1, 18, 7), 9),
    road("road-secondary", ["secondary"], "#a3a3a3", width(8, 0.3, 13, 1.5, 18, 9), 8),
    road("road-primary", ["primary"], "#cfcfcf", width(7, 0.4, 13, 2, 18, 11)),
    road("road-major", ["trunk", "motorway"], "#f5f5f5", width(5, 0.5, 13, 2.8, 18, 14)),
    {
      id: "place",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["city", "town", "suburb"]]],
      layout: {
        "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["match", ["get", "class"], "city", 14, "town", 12, 10.5],
        "text-max-width": 8,
        "text-padding": 12,
      },
      paint: { "text-color": "#9a9a9a", "text-halo-color": "#000000", "text-halo-width": 1.5 },
    },
  ],
};
