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

function newDraw(map: MlMap): TerraDraw {
  return new TerraDraw({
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
}

/** Draw, reshape and delete one polygon. terra-draw handles the pointer work. */
export function createAreaDraw(
  map: MlMap,
  on: { change(area: Polygon | null): void; finish(area: Polygon): void },
): AreaDraw {
  const draw = newDraw(map);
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

export type AreaId = string | number;
export interface AreaItem {
  id: AreaId;
  area: Polygon;
}

export interface AreasDraw {
  /** Start drawing one more area. Finished areas stay. */
  add(): void;
  /** Drop an unfinished area and let finished ones be clicked and reshaped. */
  idle(): void;
  remove(id: AreaId): void;
  /** Discard every area and hand clicks back to the map. */
  clear(): void;
  destroy(): void;
}

/** Several polygons at once. Each can be reshaped, moved or deleted on its own. */
export function createAreasDraw(
  map: MlMap,
  on: {
    /** Fires on every pointer move: finished areas, and the one being drawn. */
    change(areas: AreaItem[], drawing: Polygon | null): void;
    /** An area was closed, reshaped or deleted. */
    finish(areas: AreaItem[]): void;
  },
): AreasDraw {
  const draw = newDraw(map);
  draw.start();
  draw.setMode("static");

  // Finished areas, in the order they were drawn. That order numbers them.
  const done = new Set<AreaId>();
  const polygons = () =>
    draw.getSnapshot().filter((f) => f.geometry.type === "Polygon" && f.properties.mode === "polygon");
  const areas = (): AreaItem[] => {
    const shapes = new Map(polygons().map((f) => [f.id as AreaId, f.geometry as Polygon]));
    return [...done].flatMap((id) => {
      const area = shapes.get(id);
      return area ? [{ id, area }] : [];
    });
  };
  const drawing = (): Polygon | null => {
    const area = polygons().find((f) => !done.has(f.id as AreaId))?.geometry as Polygon | undefined;
    return area && (area.coordinates[0]?.length ?? 0) >= 4 ? area : null;
  };

  draw.on("change", () => on.change(areas(), drawing()));
  // Fires when a polygon is closed and again after every edit.
  draw.on("finish", (id) => {
    if (draw.getMode() === "polygon") {
      done.add(id);
      draw.setMode("select");
      draw.selectFeature(id);
    }
    on.finish(areas());
  });

  return {
    add: () => {
      if (draw.getMode() !== "polygon") draw.setMode("polygon");
    },
    idle: () => draw.setMode("select"),
    remove(id) {
      if (!done.delete(id)) return;
      // Leaving the mode first deselects the area, which terra-draw needs
      // before it can be removed. An unfinished area is dropped with it.
      const wasDrawing = draw.getMode() === "polygon";
      draw.setMode("static");
      if (draw.hasFeature(id)) draw.removeFeatures([id]);
      draw.setMode(wasDrawing ? "polygon" : "select");
      on.finish(areas());
    },
    clear() {
      done.clear();
      draw.clear();
      draw.setMode("static");
    },
    destroy: () => draw.stop(),
  };
}
