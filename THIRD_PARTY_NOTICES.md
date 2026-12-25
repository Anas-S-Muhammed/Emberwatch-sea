# Third-party notices

## Geographic boundaries

- Dataset: Natural Earth, 1:110m admin-0 countries.
- Bundled source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
- License: public domain. https://www.naturalearthdata.com/about/terms-of-use/
- The browser asset keeps the original geometry and only the country-name attribute.
- Boundaries are generalized and do not express a position on sovereignty or disputed territories.

## Satellite data

One NASA FIRMS export is bundled for snapshot mode (`data/snapshot/`: NOAA-20 VIIRS 375 m near real-time, 18 to 25 December 2026, clipped to the pipeline bounding box). Live observations come from the user's chosen NASA API/CSV retrieval. Cite the specific VIIRS product, dates and NASA FIRMS when publishing findings. Follow NASA's current data-use and citation guidance: https://firms.modaps.eosdis.nasa.gov/

## Population

WorldPop rasters are not bundled. Product licensing, reference year, model and attribution must be checked for the exact dataset downloaded. WorldPop commonly uses CC BY 4.0; retain the required attribution. https://hub.worldpop.org/

## Fonts and software

DM Sans and IBM Plex Mono are delivered through their Fontsource packages with their bundled open-font licenses. Other software dependencies retain their respective licenses and notices in installed packages. The MIT license of this repository covers authored application code, not third-party datasets or package copyrights.

## Synthetic fixtures

The deterministic demonstration observations and resident counts are authored software fixtures. They are not NASA or WorldPop data and must not be cited as empirical findings.
