-- Task 1: bike-share docking stations.
CREATE TABLE stations (
  id    integer PRIMARY KEY,              -- id from the source dataset
  name  text NOT NULL,
  area  text NOT NULL,
  docks integer NOT NULL CHECK (docks >= 0),
  -- WGS84 lon/lat. Queries in metres cast to geography.
  geom  geometry(Point, 4326) NOT NULL
);

CREATE INDEX stations_geom_gix ON stations USING gist (geom);               -- ST_Intersects
CREATE INDEX stations_geog_gix ON stations USING gist ((geom::geography));  -- ST_DWithin in metres
