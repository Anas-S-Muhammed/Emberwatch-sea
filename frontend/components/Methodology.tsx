import {ArrowUpRight, Database, ScanLine, Sigma, TriangleAlert} from 'lucide-react';

export default function Methodology() {
  return <article className="methodology">
    <div className="eyebrow">THE MEASUREMENT, NOT THE MYTH</div>
    <h1>Know what the map is telling you.</h1>
    <p className="method-intro">EmberWatch brings thermal detections and population grids into the same spatial frame. It helps you explore patterns. It does not predict fire spread or confirm people are in danger.</p>
    <div className="method-grid">
      <section><ScanLine/><h2>01 / Observations</h2><p>NASA FIRMS VIIRS detections are thermal anomalies: potential fire activity, industrial sources, or other hot surfaces. A detection is not a unique fire. Several satellites and overpasses may observe the same event.</p><p>Low, nominal and high confidence are categorical flags, not numeric probabilities. Dates and filtering use UTC.</p></section>
      <section><Database/><h2>02 / Spatial aggregation</h2><p>Detections are assigned to H3 resolution 5 cells. Cells are non-overlapping; their actual surface areas are shown in the inspector. Country assignment uses coarse Natural Earth boundaries. Coastal and small-island points can remain unassigned.</p><p>Population is the estimated resident count within a cell containing detections. It is not the number affected, evacuated, or exposed to smoke.</p></section>
      <section><Sigma/><h2>03 / Transparent scoring</h2><p>Activity = 100 × (0.45 × count term + 0.35 × FRP term + 0.20 × recency term).</p><code>count = min(detections / 20, 1)<br/>FRP = min(log(1 + max FRP) / log(101), 1)<br/>recency = exp(−age in hours / 48)</code><p>Priority = 0.70 × activity + 30 × min(log(1 + residents) / log(25,001), 1). Missing or under-95% raster coverage makes priority unavailable. If any cell lacks population, the entire ranking uses activity so unlike scores are never compared.</p></section>
      <section><TriangleAlert/><h2>04 / Limits that matter</h2><p>Weights and the 65-point “elevated” threshold are explicit design choices, not validated scientific thresholds. Cloud cover, overpass timing, sensor differences and repeated observations affect counts. An absence of detections does not demonstrate safety.</p><p>No wind, fuel, smoke dispersion, fire perimeter or vulnerability model is included. WorldPop is modelled and may be years older than the observations. Do not use this project for operational emergency decisions.</p></section>
    </div>
    <div className="source-links"><a href="https://firms.modaps.eosdis.nasa.gov/" target="_blank" rel="noreferrer">NASA FIRMS <ArrowUpRight size={16}/></a><a href="https://hub.worldpop.org/" target="_blank" rel="noreferrer">WorldPop <ArrowUpRight size={16}/></a><a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Natural Earth <ArrowUpRight size={16}/></a><a href="https://h3geo.org/" target="_blank" rel="noreferrer">H3 spatial index <ArrowUpRight size={16}/></a></div>
    <p className="method-footnote">The mode badge in the header shows which data you are looking at. A FIRMS snapshot is a saved export of real detections, not current conditions, and has no population layer. Local demo mode uses seeded, synthetic observations and population counts as a reproducible software fixture.</p>
  </article>;
}
