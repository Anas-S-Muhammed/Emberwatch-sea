# Measurement and scoring

## Unit of analysis

An observation is one VIIRS detection at a UTC acquisition time and geographic point. An analysis zone is an occupied H3 resolution 5 cell. The application does not detect unique fire events, infer fire perimeters, estimate burned area, or calculate smoke exposure.

The query filters observations before aggregation. Each zone reports count, maximum and mean FRP, newest observation, high-confidence count, actual H3 cell area and population provenance.

## Activity score

Let `n` be the number of filtered detections, `f` the maximum FRP in MW, and `t` the age of the newest detection in hours relative to the analysis anchor:

```text
C = min(n / 20, 1)
F = min(ln(1 + f) / ln(101), 1)
R = exp(-max(t, 0) / 48)
Activity = 100 × (0.45 C + 0.35 F + 0.20 R)
```

The logarithm reduces the influence of extreme FRP. Clipping bounds the score. Recency uses a 48-hour exponential decay constant. Demo analyses use a fixed scenario anchor; live analyses use current UTC time, including when a historical date range is selected. Historical observations therefore receive low recency scores in live mode. This is deliberate, but it is not a historical-as-of replay.

These weights are transparent heuristics. They were not trained, calibrated, or validated against losses, fire perimeters or emergency priorities. Nominal/high confidence values are filters, not probabilities used in the formula.

## Population-weighted priority

For resident count `p` with at least 95% raster coverage:

```text
P = min(ln(1 + p) / ln(25,001), 1)
Priority = 0.70 × Activity + 30 × P
```

If population or adequate coverage is missing, priority is `null`. If all visible cells have valid priority, ranking uses priority. Otherwise **every** visible cell is ranked by activity. This avoids silently mixing two scoring scales. The map legend, watchlist, table and inspector identify the active metric.

Scores at least 65 receive the label “Elevated”; other occupied cells receive “Watch”. This label expresses a UI screening threshold only. It is not a validated danger category.

## Potential sources of misleading comparisons

1. **Repeated observation:** one event may be detected in multiple overpasses and by multiple satellites. Summed counts are observation counts.
2. **Sampling:** cloud, smoke, overpass timing, sensor differences and retrieval windows alter coverage.
3. **Spatial support:** resolution 5 cells can cover roughly hundreds of square kilometres. Co-location does not imply a resident is near the point detection.
4. **Population vintage:** census/modelled estimates may predate the detections by years.
5. **Country boundaries:** generalized polygons and dominant-country labels in boundary cells can misclassify or omit small territories.
6. **Window sensitivity:** changing the window changes count terms and can change ranks without a new event occurring.
7. **No ground truth:** the demo proves software behaviour, not predictive or decision-making validity.

## A defensible portfolio analysis

Record a real dataset snapshot and product version. Ask a narrow question such as: “Within the same VIIRS product and observation window, where are repeated high-confidence detections spatially concentrated?” Show counts and confidence distributions, compare countries with explicit sampling caveats, investigate the leading cells, and run a score-weight sensitivity analysis. Keep the README's synthetic-demo metrics out of empirical conclusions.
