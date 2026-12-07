import { fetchJson, compare, pickYesNo } from "./util.mjs";

// Weather resolver — Open-Meteo (free, NO API key). Resolves binary yes/no
// weather questions ("ירד גשם מחר בתל אביב?") from structured resolution_meta:
//   { type:"weather", location:"Tel Aviv", date:"2026-06-15",
//     metric:"precipitation"|"temp_max"|"temp_min"|"wind", op:">"|">="|"<"|"<="|"=="|"!=", value:number }
// Returns a RESOLVE decision, or null to fall through to the LLM (no meta, place
// not found, data not published yet, or not a clean yes/no question).

const METRIC = {
  precipitation: "precipitation_sum",
  rain: "precipitation_sum",
  temp_max: "temperature_2m_max",
  temp_min: "temperature_2m_min",
  temperature: "temperature_2m_max",
  wind: "wind_speed_10m_max",
};

// Open-Meteo splits recent/forecast (api.open-meteo.com) from the reanalysis
// archive (archive-api.open-meteo.com). Try the likely one first by date, then
// the other, so we get a value whether the day is just past or weeks old.
async function dailyValue(lat, lon, date, daily) {
  const today = new Date().toISOString().slice(0, 10);
  const forecast = "https://api.open-meteo.com/v1/forecast";
  const archive = "https://archive-api.open-meteo.com/v1/archive";
  const bases = date < today ? [archive, forecast] : [forecast, archive];
  for (const base of bases) {
    const url = `${base}?latitude=${lat}&longitude=${lon}&daily=${daily}&start_date=${date}&end_date=${date}&timezone=auto`;
    const data = await fetchJson(url);
    const v = data?.daily?.[daily]?.[0];
    if (v != null) return v;
  }
  return null;
}

export async function weatherResolver(q) {
  const m = q.resolution_meta;
  if (!m || m.type !== "weather" || !m.location || !m.date || m.op == null || m.value == null) return null;
  const daily = METRIC[m.metric] ?? "precipitation_sum";
  const date = String(m.date).slice(0, 10);

  const geo = await fetchJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(m.location)}&count=1&language=en&format=json`,
  );
  const place = geo?.results?.[0];
  if (!place) return null;

  const val = await dailyValue(place.latitude, place.longitude, date, daily);
  if (val == null) return null; // not published yet → let it back off via the LLM path

  const outcome = compare(val, m.op, m.value);
  const opt = pickYesNo(q.options, outcome);
  if (!opt) return null;
  return {
    action: "RESOLVE",
    correctOptionId: opt.id,
    evidence: `Open-Meteo · ${place.name} ${date}: ${m.metric}=${val} (${m.op}${m.value} → ${outcome ? "כן" : "לא"})`,
  };
}
