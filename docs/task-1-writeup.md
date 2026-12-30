# Task 1 write-up: coverage explorer

**Distances in metres.** Points are stored as longitude and latitude, where one unit is a degree. Every radius and buffer is therefore computed on `geography`. Doing it on `geometry` would run without errors and give wrong answers.

**Stations outside the area count.** A station just over the boundary still covers part of the study area, so buffers come from every station within the radius of the area, not only those inside it.

**Turf for feedback, PostGIS for the answer.** The browser downloads the merged buffers once per radius, so Turf can estimate coverage on every mouse move without a server call. When drawing ends, PostGIS returns the final figures and the gap shapes. Turf assumes a sphere and PostGIS an ellipsoid, so areas differ by about 0.4%. The estimate is labelled, and replaced as soon as the exact figure arrives.

**Checked independently.** For an area of central London, the API reported 98.91% covered at 400 m. Of 40,000 random points in the same area, 98.94% had a station within 400 m.

**Libraries.** MapLibre has no drawing tool, so terra-draw handles drawing and editing. Buttons, tabs, sliders and inputs are beUI components, kept in the repo as source. Its files needed a few small type assertions for this project's stricter TypeScript settings.

**Map style.** The basemap is black with roads in white, brighter and wider for more important ones, so the data colours stand out.

## Trade-offs and limits

- A "short ride" is a straight line. Rivers and railways make real rides longer, so coverage is optimistic, most of all along the Thames.
- Buffers are merged on every request. That takes well under a second for 742 stations; a much larger network would need them stored per radius.
- Study areas are not saved.

## With more time

Travel-time areas from a street network instead of circles, a ranking of gaps by population to suggest new sites, and automated browser tests in CI.
