-- Sensors and readings.
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE sensors (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code         text NOT NULL UNIQUE,
  name         text NOT NULL,
  model        text NOT NULL,
  status       text NOT NULL CHECK (status IN ('active', 'maintenance', 'offline')),
  installed_on date NOT NULL,
  -- WGS84 lon/lat. Stored as geometry so it round-trips to GeoJSON unchanged;
  -- distance queries cast to geography so radii are in metres, not degrees.
  geom         geometry(Point, 4326) NOT NULL
);

CREATE INDEX sensors_geom_gix ON sensors USING gist (geom);
-- Expression index that ST_DWithin(geom::geography, ...) can use.
CREATE INDEX sensors_geog_gix ON sensors USING gist ((geom::geography));

CREATE TABLE readings (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sensor_id   integer NOT NULL REFERENCES sensors (id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL,
  pm25        numeric(6, 1) NOT NULL CHECK (pm25 >= 0),  -- µg/m³
  pm10        numeric(6, 1) NOT NULL CHECK (pm10 >= 0),  -- µg/m³
  no2         numeric(6, 1) NOT NULL CHECK (no2 >= 0),   -- µg/m³
  UNIQUE (sensor_id, recorded_at)
);

CREATE INDEX readings_sensor_time_idx ON readings (sensor_id, recorded_at DESC);
