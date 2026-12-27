export type Mode = 'demo' | 'live' | 'snapshot';
export type Observation = {id: string; latitude: number; longitude: number; acquired_at: string; frp: number; confidence: string; satellite: string; country: string; h3: string; mode: Mode};
export type Zone = {id: string; country: string; latitude: number; longitude: number; count: number; max_frp: number; mean_frp: number; activity: number; priority: number | null; population: number | null; population_source: string | null; population_year: number | null; population_coverage: number | null; high_confidence: number; latest: string; area_km2: number; geometry: {type: 'Polygon'; coordinates: number[][][]}};
export type Snapshot = {
  summary: {detections: number; zones: number; high_confidence: number; max_frp: number; mean_frp: number; population_in_cells: number | null; population_coverage_pct: number; elevated_zones: number};
  ranked_by: 'priority' | 'activity'; zones: Zone[]; observations: Observation[];
  trend: {date: string; count: number}[]; countries: {country: string; count: number}[];
  meta: {mode: Mode; start: string; end: string; anchor: string; complete: boolean; h3_resolution: number};
};
export type Meta = {mode: Mode; anchor: string; latest_observation: string | null; countries: string[]; h3_resolution: number; stale: boolean; notice: string};
export const number = (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat('en-US').format(value);
export const compact = (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(value);
export const dayLabel = (value: string) => new Date(value).toLocaleDateString('en-GB', {day: '2-digit', month: 'short', timeZone: 'UTC'});
export const scoreFor = (zone: Zone, metric: 'priority' | 'activity') => zone[metric] ?? zone.activity;
// "Unassigned" points lie outside the listed countries or off the coast. The stored value is unchanged.
export const placeName = (country: string) => country === 'Unassigned' ? 'Outside SEA / offshore' : country;
