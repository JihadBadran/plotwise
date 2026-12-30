-- Task 2: delivery zones, orders, assumptions and saved plans.
CREATE TABLE depots (
  id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  geom geometry(Point, 4326) NOT NULL
);

CREATE TABLE delivery_zones (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code            text NOT NULL UNIQUE,
  name            text NOT NULL,
  km_per_drop     numeric(6, 2) NOT NULL CHECK (km_per_drop > 0),
  geom            geometry(Polygon, 4326) NOT NULL CHECK (ST_IsValid(geom))
);
CREATE INDEX delivery_zones_geom_gix ON delivery_zones USING gist (geom);

-- One representative day of orders. Zone membership is derived with a spatial
-- join, never stored, so it cannot drift when a zone is redrawn.
CREATE TABLE delivery_orders (
  id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  geom geometry(Point, 4326) NOT NULL
);
CREATE INDEX delivery_orders_geom_gix ON delivery_orders USING gist (geom);
CREATE INDEX delivery_orders_geog_gix ON delivery_orders USING gist ((geom::geography));

-- Default planning assumptions (single row). numeric, never float.
CREATE TABLE planning_assumptions (
  id               boolean PRIMARY KEY DEFAULT true CHECK (id),
  speed_kmh        numeric(6, 2) NOT NULL,
  handling_min     numeric(6, 2) NOT NULL,
  shift_hours      numeric(6, 2) NOT NULL,
  utilisation_pct  numeric(6, 2) NOT NULL,
  wage_per_hour    numeric(8, 2) NOT NULL,
  cost_per_km      numeric(8, 2) NOT NULL
);

-- A saved plan keeps its exact inputs and results, so it can be recomputed
-- later and compared.
CREATE TABLE plan_runs (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at     timestamptz NOT NULL DEFAULT now(),
  engine_version text NOT NULL,
  inputs         jsonb NOT NULL,
  result         jsonb NOT NULL
);
