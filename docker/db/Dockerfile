# PostGIS plus pgvector. The extension is copied from pgvector's official image
# instead of installed with apt, so the build needs no Debian package mirror.
FROM pgvector/pgvector:0.8.1-pg16-bookworm AS pgvector

FROM postgis/postgis:16-3.4
COPY --from=pgvector /usr/lib/postgresql/16/lib/vector.so /usr/lib/postgresql/16/lib/
COPY --from=pgvector /usr/share/postgresql/16/extension/vector* /usr/share/postgresql/16/extension/
