import {
  AlertTriangle,
  CloudRain,
  Compass,
  Droplets,
  ExternalLink,
  LocateFixed,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { api, ApiError } from '../services/api';
import type {
  CoastalLocation,
  ForecastAlertItem,
  OfficialWarningSource,
  WeatherCurrentResponse,
  WeatherForecastResponse,
} from '../types/api';

function formatShortTime(iso: string, isTe: boolean) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString(isTe ? 'te-IN' : 'en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDay(isoDate: string, isTe: boolean) {
  const d = new Date(isoDate + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(isTe ? 'te-IN' : 'en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function formatTimestamp(iso: string, isTe: boolean) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(isTe ? 'te-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function WeatherPage() {
  const { t, language } = useApp();
  const isTe = language === 'Telugu';

  const [locations, setLocations] = useState<CoastalLocation[]>([]);
  const [selectedLocId, setSelectedLocId] = useState<string>('visakhapatnam');
  const [customCoords, setCustomCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const [currentData, setCurrentData] = useState<WeatherCurrentResponse | null>(null);
  const [forecastData, setForecastData] = useState<WeatherForecastResponse | null>(null);
  const [alerts, setAlerts] = useState<ForecastAlertItem[]>([]);
  const [officialSources, setOfficialSources] = useState<OfficialWarningSource[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getWeatherLocations()
      .then((res) => {
        setLocations(res.locations || []);
        setOfficialSources(res.official_warning_sources || []);
      })
      .catch(() => {
        // non-blocking
      });
  }, []);

  const loadWeather = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(null);
      const params = customCoords
        ? { lat: customCoords.lat, lng: customCoords.lng, refresh }
        : { location: selectedLocId, refresh };
      try {
        const [curRes, fcRes, alRes] = await Promise.all([
          api.getCurrentWeather(params),
          api.getWeatherForecast(params),
          api.getWeatherAlerts(params),
        ]);
        setCurrentData(curRes);
        setForecastData(fcRes);
        setAlerts(alRes.alerts || []);
        if (curRes.official_warning_sources?.length) {
          setOfficialSources(curRes.official_warning_sources);
        }
      } catch (err) {
        setCurrentData(null);
        setForecastData(null);
        setAlerts([]);
        setError(err instanceof ApiError ? err.message : t.weather.errorLoad);
      } finally {
        setLoading(false);
      }
    },
    [customCoords, selectedLocId, t.weather.errorLoad]
  );

  useEffect(() => {
    void loadWeather(false);
  }, [loadWeather]);

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsMessage(t.weather.gpsUnsupported);
      return;
    }
    setGpsMessage(t.common.loading);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGpsMessage(
          `${t.weather.customGpsNote}: ${pos.coords.latitude.toFixed(2)}°N, ${pos.coords.longitude.toFixed(2)}°E`
        );
      },
      () => {
        setGpsMessage(t.weather.gpsDenied);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const safety = currentData?.safety;
  const safetyStyle =
    safety?.level === 'dangerous'
      ? {
          wrap: 'border-red-400 bg-red-50 text-red-950',
          badge: 'bg-red-600 text-white',
          Icon: ShieldAlert,
          title: t.weather.safetyDangerous,
        }
      : safety?.level === 'caution'
      ? {
          wrap: 'border-amber-400 bg-amber-50 text-amber-950',
          badge: 'bg-amber-600 text-white',
          Icon: AlertTriangle,
          title: t.weather.safetyCaution,
        }
      : safety?.level === 'safe'
      ? {
          wrap: 'border-emerald-300 bg-emerald-50 text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          Icon: ShieldCheck,
          title: t.weather.safetySafe,
        }
      : {
          wrap: 'border-slate-300 bg-slate-50 text-slate-800',
          badge: 'bg-slate-600 text-white',
          Icon: AlertTriangle,
          title: t.weather.safetyUnknown,
        };

  const fmtVal = (val: number | null | undefined, unit: string) =>
    val === null || val === undefined ? t.weather.unavailable : `${val} ${unit}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
            <Waves className="h-7 w-7 text-teal-600" aria-hidden="true" />
            {t.weather.title}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
            {t.weather.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadWeather(true)}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-sand-200 bg-white px-4 py-2.5 text-xs font-bold text-ocean-900 shadow-xs hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t.weather.refresh}
        </button>
      </div>

      {/* Location Selector */}
      <section className="rounded-2xl border border-sand-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="weather-location"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              {t.weather.locationLabel}
            </label>
            <select
              id="weather-location"
              value={customCoords ? '__gps__' : selectedLocId}
              onChange={(e) => {
                if (e.target.value !== '__gps__') {
                  setCustomCoords(null);
                  setGpsMessage(null);
                  setSelectedLocId(e.target.value);
                }
              }}
              className="w-full rounded-xl border border-sand-200 bg-sand-50/70 px-3.5 py-2.5 text-sm font-semibold text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              {customCoords && (
                <option value="__gps__">
                  {t.weather.customGpsNote} ({customCoords.lat}°N, {customCoords.lng}°E)
                </option>
              )}
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {isTe ? loc.name_te : loc.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-500"
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            {t.weather.useGps}
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>{gpsMessage || ''}</span>
          {currentData && (
            <span className="inline-flex items-center gap-2">
              <span>
                {t.weather.lastUpdated}: {formatTimestamp(currentData.fetched_at, isTe)}
              </span>
              <span className="rounded-full border border-sand-200 bg-sand-50 px-2 py-0.5 font-semibold text-slate-600">
                {currentData.cached ? t.weather.cachedBadge : t.weather.liveBadge}
              </span>
            </span>
          )}
        </div>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-sand-200 bg-white py-16 shadow-xs">
          <LoadingSpinner size="lg" label={t.common.loading} />
        </div>
      ) : error ? (
        <AlertBanner variant="error">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadWeather(true)}
            className="mt-2 font-bold underline"
          >
            {t.common.retry}
          </button>
        </AlertBanner>
      ) : (
        currentData && (
          <div className="space-y-6">
            {/* Partial source warning */}
            {currentData.errors && currentData.errors.length > 0 && (
              <AlertBanner variant="warning" title={t.weather.partialWarning}>
                <ul className="list-disc pl-4 text-xs">
                  {currentData.errors.map((e, idx) => (
                    <li key={idx}>{e}</li>
                  ))}
                </ul>
              </AlertBanner>
            )}

            {/* Sea Safety Indicator */}
            <section className={`rounded-2xl border-2 p-5 shadow-xs sm:p-6 ${safetyStyle.wrap}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${safetyStyle.badge}`}
                  >
                    <safetyStyle.Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      {t.weather.safetyTitle}
                    </p>
                    <h2 className="text-lg font-extrabold sm:text-xl">{safetyStyle.title}</h2>
                  </div>
                </div>
                <span className="rounded-lg bg-white/80 px-3 py-1 text-xs font-bold">
                  {isTe ? currentData.location.name_te : currentData.location.name}
                </span>
              </div>

              {safety && (
                <div className="mt-4 space-y-2 text-xs">
                  <p className="font-bold">{t.weather.safetyReasons}:</p>
                  <ul className="list-disc space-y-1 pl-4">
                    {safety.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="mt-2 rounded-lg bg-white/70 p-2.5 font-semibold leading-relaxed">
                    {safety.disclaimer}
                  </p>
                </div>
              )}
            </section>

            {/* Current & Marine Conditions Cards */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-sand-100 pb-3">
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
                    <Thermometer className="h-5 w-5 text-teal-600" />
                    {t.weather.currentConditions}
                  </h2>
                  {currentData.current?.condition && (
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                      {currentData.current.condition}
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl bg-sand-50 p-3 border border-sand-100">
                    <p className="flex items-center gap-1 text-slate-500">
                      <Thermometer className="h-3.5 w-3.5" /> {t.weather.temperature}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-ocean-900">
                      {fmtVal(currentData.current?.temperature_c, '°C')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sand-50 p-3 border border-sand-100">
                    <p className="flex items-center gap-1 text-slate-500">
                      <Wind className="h-3.5 w-3.5" /> {t.weather.windSpeed}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-ocean-900">
                      {fmtVal(currentData.current?.wind_speed_kmh, 'km/h')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sand-50 p-3 border border-sand-100">
                    <p className="flex items-center gap-1 text-slate-500">
                      <Wind className="h-3.5 w-3.5" /> {t.weather.windGusts}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-ocean-900">
                      {fmtVal(currentData.current?.wind_gusts_kmh, 'km/h')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sand-50 p-3 border border-sand-100">
                    <p className="flex items-center gap-1 text-slate-500">
                      <Compass className="h-3.5 w-3.5" /> {t.weather.windDirection}
                    </p>
                    <p className="mt-1 text-base font-extrabold text-ocean-900">
                      {currentData.current?.wind_direction_compass
                        ? `${currentData.current.wind_direction_compass} (${currentData.current.wind_direction_deg}°)`
                        : t.weather.unavailable}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sand-50 p-3 border border-sand-100">
                    <p className="flex items-center gap-1 text-slate-500">
                      <CloudRain className="h-3.5 w-3.5" /> {t.weather.rainfall}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-ocean-900">
                      {fmtVal(currentData.current?.precipitation_mm, 'mm')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sand-50 p-3 border border-sand-100">
                    <p className="flex items-center gap-1 text-slate-500">
                      <Droplets className="h-3.5 w-3.5" /> {t.weather.humidity}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-ocean-900">
                      {fmtVal(currentData.current?.humidity_pct, '%')}
                    </p>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-sand-100 pb-3">
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
                    <Waves className="h-5 w-5 text-sky-600" />
                    {t.weather.marineConditions}
                  </h2>
                  <span className="text-[11px] font-medium text-slate-500">Open-Meteo Marine</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-sky-50/70 p-3.5 border border-sky-100">
                    <p className="text-slate-600">{t.weather.waveHeight}</p>
                    <p className="mt-1 text-2xl font-extrabold text-ocean-900">
                      {fmtVal(currentData.marine?.wave_height_m, 'm')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50/70 p-3.5 border border-sky-100">
                    <p className="text-slate-600">{t.weather.wavePeriod}</p>
                    <p className="mt-1 text-2xl font-extrabold text-ocean-900">
                      {fmtVal(currentData.marine?.wave_period_s, 's')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50/70 p-3.5 border border-sky-100">
                    <p className="text-slate-600">{t.weather.seaSurfaceTemp}</p>
                    <p className="mt-1 text-xl font-extrabold text-ocean-900">
                      {fmtVal(currentData.marine?.sea_surface_temp_c, '°C')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50/70 p-3.5 border border-sky-100">
                    <p className="text-slate-600">{t.weather.waveDirection}</p>
                    <p className="mt-1 text-base font-extrabold text-ocean-900">
                      {currentData.marine?.wave_direction_compass
                        ? `${currentData.marine.wave_direction_compass} (${currentData.marine.wave_direction_deg}°)`
                        : t.weather.unavailable}
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {/* Alerts Section */}
            <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  {t.weather.alertsTitle} ({alerts.length})
                </h2>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                  {t.weather.forecastAdvisoryTag}
                </span>
              </div>

              {alerts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-4 text-xs text-slate-600">
                  {t.weather.noForecastAlerts}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {alerts.map((al) => (
                    <article
                      key={al.id}
                      className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                        al.severity === 'high'
                          ? 'border-red-300 bg-red-50/60'
                          : 'border-amber-300 bg-amber-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-ocean-900">{al.title}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            al.severity === 'high'
                              ? 'bg-red-600 text-white'
                              : 'bg-amber-600 text-white'
                          }`}
                        >
                          {al.severity}
                        </span>
                      </div>
                      <p className="text-slate-700">{al.description}</p>
                      <p className="font-semibold text-ocean-900">
                        {t.weather.recommendedAction}: {al.recommended_action}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {al.source} · {t.weather.validUntil}: {formatTimestamp(al.valid_until, isTe)}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Next 24 Hours Forecast */}
            {forecastData && forecastData.hourly_24h.length > 0 && (
              <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-base font-extrabold text-ocean-900">
                  {t.weather.hourlyTitle}
                </h2>
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {forecastData.hourly_24h.map((h) => (
                    <div
                      key={h.time}
                      className="min-w-[116px] shrink-0 rounded-xl border border-sand-200 bg-sand-50/70 p-3 text-center text-xs"
                    >
                      <p className="font-bold text-ocean-900">{formatShortTime(h.time, isTe)}</p>
                      <p className="mt-1 text-base font-extrabold text-teal-800">
                        {h.temperature_c != null ? `${h.temperature_c}°C` : '—'}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600">
                        💨 {h.wind_speed_kmh != null ? `${h.wind_speed_kmh}` : '—'} km/h
                      </p>
                      <p className="text-[11px] text-sky-700 font-semibold">
                        🌊 {h.wave_height_m != null ? `${h.wave_height_m} m` : '—'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        🌧 {h.precipitation_mm != null ? `${h.precipitation_mm} mm` : '—'}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Next 7 Days Forecast */}
            {forecastData && forecastData.daily_7d.length > 0 && (
              <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-base font-extrabold text-ocean-900">
                  {t.weather.dailyTitle}
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-sand-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3 font-bold">Date</th>
                        <th className="py-2 pr-3 font-bold">Condition</th>
                        <th className="py-2 pr-3 font-bold">{t.weather.temperature}</th>
                        <th className="py-2 pr-3 font-bold">{t.weather.windSpeed}</th>
                        <th className="py-2 pr-3 font-bold">{t.weather.waveHeight}</th>
                        <th className="py-2 font-bold">{t.weather.rainfall}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand-100">
                      {forecastData.daily_7d.map((d) => (
                        <tr key={d.date}>
                          <td className="py-2.5 pr-3 font-bold text-ocean-900 whitespace-nowrap">
                            {formatDay(d.date, isTe)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">{d.condition}</td>
                          <td className="py-2.5 pr-3 font-semibold text-ocean-900 whitespace-nowrap">
                            {d.temp_min_c ?? '—'}° / {d.temp_max_c ?? '—'}°C
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {d.wind_speed_max_kmh != null ? `${d.wind_speed_max_kmh} km/h` : '—'}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-sky-700 whitespace-nowrap">
                            {d.wave_height_max_m != null ? `${d.wave_height_max_m} m` : '—'}
                          </td>
                          <td className="py-2.5 whitespace-nowrap">
                            {d.precipitation_sum_mm != null ? `${d.precipitation_sum_mm} mm` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Official Warning Sources & Limitation */}
            <section className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-5">
              <AlertBanner variant="info" title={t.weather.officialLimitationTitle}>
                {currentData.sources.official_warning_limitation}
              </AlertBanner>
              <h2 className="text-base font-extrabold text-ocean-900">
                {t.weather.officialSourcesTitle}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {officialSources.map((src) => (
                  <a
                    key={src.id}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col justify-between rounded-xl border border-sky-200 bg-white p-4 text-xs transition hover:border-sky-400"
                  >
                    <div>
                      <p className="font-bold text-ocean-900">{src.name}</p>
                      <p className="mt-1 text-slate-600">{src.description}</p>
                    </div>
                    <span className="mt-2.5 inline-flex items-center gap-1 font-bold text-sky-700">
                      {t.weather.openPortal} <ExternalLink className="h-3 w-3" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
          </div>
        )
      )}
    </div>
  );
}
