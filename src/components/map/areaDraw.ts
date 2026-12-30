import type { Polygon } from "geojson";
import type { Map as MlMap } from "maplibre-gl";
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { MAP_COLOURS } from "./darkStyle";

export interface AreaDraw {
  /** Discard any area and wait for a new one to be drawn. */
  begin(): void;
  /** Discard any area and hand clicks back to the map. */
  cancel(): void;
  current(): Polygon | null;
  destroy(): void;
}

/** Draw, reshape and delete one polygon. terra-draw handles the pointer work. */
export function createAreaDraw(
  map: MlMap,
  on: { change(area: Polygon | null): void; finish(area: Polygon): void },
): AreaDraw {
  const draw = new TerraDraw({
    adapter: new TerraDrawMapLibreGLAdapter({ map }),
    modes: [
      // Almost clear, so results drawn under the area stay readable.
      new TerraDrawPolygonMode({ styles: { fillColor: "#ffffff", fillOpacity: 0.05, outlineColor: "#ffffff", outlineWidth: 2 } }),
      new TerraDrawSelectMode({
        styles: {
          selectedPolygonColor: "#ffffff",
          selectedPolygonFillOpacity: 0.05,
          selectedPolygonOutlineColor: "#ffffff",
          selectionPointColor: MAP_COLOURS.highlight,
          midPointColor: MAP_COLOURS.highlight,
        },
        flags: {
          polygon: {
            feature: {
              draggable: true,
              coordinates: { midpoints: true, draggable: true, deletable: true },
            },
          },
        },
      }),
    ],
  });
  draw.start();
  draw.setMode("static");

  // Ignores terra-draw's own vertex and midpoint handles.
  const current = (): Polygon | null => {
    const found = draw
      .getSnapshot()
      .find((f) => f.geometry.type === "Polygon" && f.properties.mode === "polygon");
    const area = found?.geometry as Polygon | undefined;
    return area && (area.coordinates[0]?.length ?? 0) >= 4 ? area : null;
  };

  draw.on("change", () => on.change(current()));
  // Fires when a polygon is closed and again after every edit.
  draw.on("finish", (id) => {
    const area = current();
    if (!area) return;
    if (draw.getMode() === "polygon") {
      draw.setMode("select");
      draw.selectFeature(id);
    }
    on.finish(area);
  });

  const reset = (mode: string) => {
    draw.clear();
    draw.setMode(mode);
  };
  return {
    begin: () => reset("polygon"),
    cancel: () => reset("static"),
    current,
    destroy: () => draw.stop(),
  };
}
