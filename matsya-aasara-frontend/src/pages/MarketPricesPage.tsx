import {
  ArrowLeftRight,
  Calculator,
  Database,
  ExternalLink,
  IndianRupee,
  LocateFixed,
  RefreshCw,
  Search,
  Store,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useApp } from '../context/AppContext';
import { AP_COASTAL_DISTRICTS } from '../i18n/translations';
import { api, ApiError } from '../services/api';
import type {
  FishSpeciesOption,
  MarketEstimateItem,
  MarketHistoryPoint,
  MarketPriceItem,
  MarketProviderStatus,
} from '../types/api';

type TabId = 'prices' | 'compare' | 'estimate' | 'sources';

export function MarketPricesPage() {
  const { t, language } = useApp();
  const isTe = language === 'Telugu';

  const [tab, setTab] = useState<TabId>('prices');
  const [speciesList, setSpeciesList] = useState<FishSpeciesOption[]>([]);
  const [providerStatus, setProviderStatus] = useState<MarketProviderStatus | null>(null);
  const [referenceMarkets, setReferenceMarkets] = useState<
    { name: string; district: string; lat: number; lng: number }[]
  >([]);

  // Prices tab filters
  const [searchQ, setSearchQ] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [records, setRecords] = useState<MarketPriceItem[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Compare tab
  const [compareSpecies, setCompareSpecies] = useState('prawns');
  const [compareDistrict, setCompareDistrict] = useState('');
  const [compareResult, setCompareResult] = useState<{
    markets: MarketPriceItem[];
    highest: MarketPriceItem | null;
    lowest: MarketPriceItem | null;
    price_difference: number | null;
    disclaimer: string;
  } | null>(null);
  const [historyPoints, setHistoryPoints] = useState<MarketHistoryPoint[]>([]);

  // Estimate tab
  const [estSpecies, setEstSpecies] = useState('prawns');
  const [estQty, setEstQty] = useState('10');
  const [estUnit, setEstUnit] = useState('kg');
  const [estDistrict, setEstDistrict] = useState('');
  const [estCoords, setEstCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [estLoading, setEstLoading] = useState(false);
  const [estResult, setEstResult] = useState<{
    estimates: MarketEstimateItem[];
    quantity_kg: number;
    message: string | null;
    disclaimer: string;
  } | null>(null);

  useEffect(() => {
    api
      .getMarketFishSpecies()
      .then((res) => setSpeciesList(res.species || []))
      .catch(() => {});
    api
      .getMarketList()
      .then((res) => setReferenceMarkets(res.reference_markets || []))
      .catch(() => {});
  }, []);

  const loadPrices = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getMarketPrices({
          fish: searchQ.trim() || undefined,
          district: districtFilter || undefined,
          price_type: typeFilter || undefined,
          date: dateFilter || undefined,
          min_price: minPrice || undefined,
          max_price: maxPrice || undefined,
          refresh,
        });
        setRecords(res.records || []);
        setProviderStatus(res.provider_status);
        setDisclaimer(res.disclaimer || '');
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Could not load market prices.');
      } finally {
        setLoading(false);
      }
    },
    [searchQ, districtFilter, typeFilter, dateFilter, minPrice, maxPrice]
  );

  useEffect(() => {
    void loadPrices(false);
  }, [loadPrices]);

  const handleCompare = useCallback(async () => {
    setError(null);
    try {
      const [cmp, hist] = await Promise.all([
        api.compareMarketPrices({
          fish: compareSpecies,
          district: compareDistrict || undefined,
        }),
        api.getMarketHistory(compareSpecies),
      ]);
      setCompareResult({
        markets: cmp.markets || [],
        highest: cmp.highest,
        lowest: cmp.lowest,
        price_difference: cmp.price_difference,
        disclaimer: cmp.disclaimer,
      });
      setHistoryPoints(hist.points || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not compare market prices.');
    }
  }, [compareSpecies, compareDistrict]);

  useEffect(() => {
    if (tab === 'compare') {
      void handleCompare();
    }
  }, [tab, handleCompare]);

  const handleEstimate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const numQty = Number(estQty);
    if (!Number.isFinite(numQty) || numQty <= 0) {
      setError('Quantity must be a positive number.');
      return;
    }
    setEstLoading(true);
    try {
      const res = await api.estimateMarketValue({
        fish: estSpecies,
        quantity: numQty,
        unit: estUnit,
        district: estDistrict || undefined,
        lat: estCoords?.lat,
        lng: estCoords?.lng,
      });
      setEstResult({
        estimates: res.estimates || [],
        quantity_kg: res.quantity_kg,
        message: res.message,
        disclaimer: res.disclaimer,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not calculate estimate.');
    } finally {
      setEstLoading(false);
    }
  };

  const handleGps = () => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setEstCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const freshnessBadge = (f: string) => {
    if (f === 'current') {
      return { label: t.market.freshnessCurrent, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
    if (f === 'recent') {
      return { label: t.market.freshnessRecent, cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    return { label: t.market.freshnessHistorical, cls: 'bg-slate-100 text-slate-700 border-slate-300' };
  };

  const maxHistoryVal = Math.max(
    1,
    ...historyPoints.map((p) => p.reported_price || 0)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ocean-900 sm:text-3xl">
            <IndianRupee className="h-7 w-7 text-teal-600" aria-hidden="true" />
            {t.market.title}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
            {t.market.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPrices(true)}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-sand-200 bg-white px-4 py-2.5 text-xs font-bold text-ocean-900 shadow-xs hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t.market.refresh}
        </button>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-sand-200 bg-white p-1.5 shadow-xs">
        {[
          { id: 'prices' as TabId, label: t.market.tabPrices, Icon: Store },
          { id: 'compare' as TabId, label: t.market.tabCompare, Icon: ArrowLeftRight },
          { id: 'estimate' as TabId, label: t.market.tabEstimate, Icon: Calculator },
          { id: 'sources' as TabId, label: t.market.tabSources, Icon: Database },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold whitespace-nowrap transition sm:text-sm ${
              tab === id
                ? 'bg-ocean-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-sand-100 hover:text-ocean-900'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Market Prices Dashboard */}
      {tab === 'prices' && (
        <div className="space-y-5">
          {/* Filters */}
          <section className="grid grid-cols-1 gap-2.5 rounded-2xl border border-sand-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t.market.searchPlaceholder}
                className="w-full rounded-xl border border-sand-200 bg-sand-50/70 py-2.5 pl-9 pr-3 text-xs text-ocean-900 focus:border-teal-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="rounded-xl border border-sand-200 bg-sand-50/70 px-3 py-2.5 text-xs font-semibold text-ocean-900"
            >
              <option value="">{t.market.allDistricts}</option>
              {AP_COASTAL_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-sand-200 bg-sand-50/70 px-3 py-2.5 text-xs font-semibold text-ocean-900"
            >
              <option value="">{t.market.allTypes}</option>
              <option value="wholesale">Wholesale</option>
              <option value="retail">Retail</option>
              <option value="auction">Auction</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-xl border border-sand-200 bg-sand-50/70 px-3 py-2.5 text-xs text-ocean-900"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={t.market.minPrice}
                className="w-1/2 rounded-xl border border-sand-200 bg-sand-50/70 px-2.5 py-2.5 text-xs"
              />
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={t.market.maxPrice}
                className="w-1/2 rounded-xl border border-sand-200 bg-sand-50/70 px-2.5 py-2.5 text-xs"
              />
            </div>
          </section>

          {loading ? (
            <div className="rounded-2xl border border-sand-200 bg-white py-14 shadow-xs">
              <LoadingSpinner size="lg" />
            </div>
          ) : records.length === 0 ? (
            <section className="space-y-4 rounded-2xl border border-amber-200 bg-white p-6 shadow-xs">
              <AlertBanner variant="warning" title={t.market.unavailableTitle}>
                <p>{t.market.unavailableBody}</p>
                {providerStatus && !providerStatus.data_gov_in_configured && (
                  <p className="mt-1.5 font-semibold">{t.market.apiKeyMissingNote}</p>
                )}
              </AlertBanner>

              {providerStatus?.official_sources && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {providerStatus.official_sources.slice(0, 2).map((src) => (
                    <a
                      key={src.id}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col justify-between rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-xs hover:border-sky-400"
                    >
                      <div>
                        <p className="font-bold text-ocean-900">{src.name}</p>
                        <p className="mt-1 text-slate-600">{src.description}</p>
                      </div>
                      <span className="mt-2 inline-flex items-center gap-1 font-bold text-sky-700">
                        {t.market.openSource} <ExternalLink className="h-3 w-3" />
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {records.map((r) => {
                  const fb = freshnessBadge(r.freshness);
                  return (
                    <article
                      key={r.id}
                      className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-extrabold text-ocean-900">
                            {isTe && r.fish_name_te ? r.fish_name_te : r.fish_name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {r.market} · {r.district}
                          </p>
                        </div>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${fb.cls}`}>
                          {fb.label}
                        </span>
                      </div>

                      <div className="rounded-xl bg-teal-50/60 border border-teal-100 p-3">
                        <p className="text-[11px] font-semibold text-teal-800">
                          {t.market.modalPrice} ({r.price_type})
                        </p>
                        <p className="text-2xl font-extrabold text-ocean-900">
                          ₹{r.reported_price ?? '—'}{' '}
                          <span className="text-xs font-semibold text-slate-600">
                            / {r.price_unit.replace('INR/', '')}
                          </span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
                        <p>
                          {t.market.minPrice}: <strong>₹{r.min_price ?? '—'}</strong>
                        </p>
                        <p>
                          {t.market.maxPrice}: <strong>₹{r.max_price ?? '—'}</strong>
                        </p>
                      </div>

                      <p className="border-t border-sand-100 pt-2 text-[10px] text-slate-500">
                        {t.market.priceDate}: <strong>{r.price_date}</strong> · {t.market.source}:{' '}
                        {r.source_name}
                      </p>
                    </article>
                  );
                })}
              </div>
              {disclaimer && <AlertBanner variant="info">{disclaimer}</AlertBanner>}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Compare Markets & History */}
      {tab === 'compare' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-base font-extrabold text-ocean-900">{t.market.compareTitle}</h2>
            <p className="text-xs text-slate-600">{t.market.compareHint}</p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={compareSpecies}
                onChange={(e) => setCompareSpecies(e.target.value)}
                className="flex-1 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm font-semibold text-ocean-900"
              >
                {speciesList.map((s) => (
                  <option key={s.key} value={s.key}>
                    {isTe && s.name_te ? `${s.name_te} (${s.name})` : s.name}
                  </option>
                ))}
              </select>
              <select
                value={compareDistrict}
                onChange={(e) => setCompareDistrict(e.target.value)}
                className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm font-semibold text-ocean-900"
              >
                <option value="">{t.market.allDistricts}</option>
                {AP_COASTAL_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleCompare()}
                className="rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-500"
              >
                {t.market.compareButton}
              </button>
            </div>

            {compareResult && compareResult.markets.length > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                    <p className="font-semibold text-emerald-800">{t.market.highestPrice}</p>
                    <p className="mt-1 text-xl font-extrabold text-ocean-900">
                      ₹{compareResult.highest?.reported_price} / kg
                    </p>
                    <p className="text-slate-600">{compareResult.highest?.market}</p>
                  </div>
                  <div className="rounded-xl border border-sand-200 bg-sand-50 p-3.5">
                    <p className="font-semibold text-slate-600">{t.market.lowestPrice}</p>
                    <p className="mt-1 text-xl font-extrabold text-ocean-900">
                      ₹{compareResult.lowest?.reported_price} / kg
                    </p>
                    <p className="text-slate-600">{compareResult.lowest?.market}</p>
                  </div>
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5">
                    <p className="font-semibold text-sky-800">{t.market.difference}</p>
                    <p className="mt-1 text-xl font-extrabold text-ocean-900">
                      {compareResult.price_difference != null
                        ? `₹${compareResult.price_difference} / kg`
                        : '—'}
                    </p>
                  </div>
                </div>
                <AlertBanner variant="warning">{compareResult.disclaimer}</AlertBanner>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-sand-200 bg-sand-50 p-6 text-center text-xs text-slate-500">
                {t.market.noComparable}
              </p>
            )}
          </section>

          {/* Price History Chart (only when >= 2 dated points exist!) */}
          <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ocean-900">
              <TrendingUp className="h-5 w-5 text-teal-600" />
              {t.market.historyTitle}
            </h3>
            {historyPoints.length < 2 ? (
              <p className="text-xs text-slate-500">{t.market.historyInsufficient}</p>
            ) : (
              <div className="space-y-2">
                {historyPoints.map((pt, i) => {
                  const pct = Math.max(4, Math.round(((pt.reported_price || 0) / maxHistoryVal) * 100));
                  return (
                    <div key={`${pt.date}-${pt.market}-${i}`} className="flex items-center gap-3 text-xs">
                      <span className="w-24 shrink-0 font-mono text-slate-600">{pt.date}</span>
                      <div className="flex-1 overflow-hidden rounded-full bg-sand-100 h-5">
                        <div
                          className="flex h-full items-center rounded-full bg-teal-600 px-2 text-[10px] font-bold text-white"
                          style={{ width: `${pct}%` }}
                        >
                          ₹{pt.reported_price}
                        </div>
                      </div>
                      <span className="hidden sm:inline max-w-[140px] truncate text-slate-500">
                        {pt.market}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Selling Assistance Calculator */}
      {tab === 'estimate' && (
        <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs space-y-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-ocean-900">{t.market.estimateTitle}</h2>
            <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
              {t.market.estimateOnlyBadge}
            </span>
          </div>

          <form onSubmit={(e) => void handleEstimate(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={estSpecies}
              onChange={(e) => setEstSpecies(e.target.value)}
              className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm font-semibold"
            >
              {speciesList.map((s) => (
                <option key={s.key} value={s.key}>
                  {isTe && s.name_te ? `${s.name_te} (${s.name})` : s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0.1"
              step="any"
              required
              value={estQty}
              onChange={(e) => setEstQty(e.target.value)}
              placeholder={t.market.estimateQuantity}
              className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm"
            />
            <select
              value={estUnit}
              onChange={(e) => setEstUnit(e.target.value)}
              className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm font-semibold"
            >
              <option value="kg">kg</option>
              <option value="quintal">quintal (100 kg)</option>
              <option value="ton">ton (1000 kg)</option>
              <option value="gram">gram</option>
            </select>
            <select
              value={estDistrict}
              onChange={(e) => setEstDistrict(e.target.value)}
              className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm"
            >
              <option value="">{t.market.allDistricts}</option>
              {AP_COASTAL_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={estLoading}
              className="rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {estLoading ? t.common.loading : t.market.estimateButton}
            </button>
          </form>

          <button
            type="button"
            onClick={handleGps}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {estCoords
              ? `${estCoords.lat.toFixed(2)}°N, ${estCoords.lng.toFixed(2)}°E`
              : t.market.useGpsDistance}
          </button>

          {estResult && (
            <div className="space-y-3">
              {estResult.estimates.length === 0 ? (
                <AlertBanner variant="warning">{t.market.noEstimateData}</AlertBanner>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {estResult.estimates.map((item) => (
                    <div
                      key={`${item.market}-${item.price_date}`}
                      className="rounded-xl border border-sand-200 bg-sand-50 p-4 text-xs"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-sm font-extrabold text-ocean-900">{item.market}</p>
                          <p className="text-slate-600">
                            {item.district}
                            {item.distance_km != null ? ` · ${item.distance_km} km` : ''}
                          </p>
                        </div>
                        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold border border-sand-200">
                          {item.price_date}
                        </span>
                      </div>
                      <p className="mt-2 text-slate-700">
                        ₹{item.reported_price_per_kg} / kg × {estResult.quantity_kg} kg
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-teal-800">
                        {t.market.estimatedGrossValue}: ₹
                        {item.estimated_gross_value_inr.toLocaleString('en-IN')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              <AlertBanner variant="info">{estResult.disclaimer}</AlertBanner>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Official Data Sources & Reference Markets */}
      {tab === 'sources' && (
        <div className="space-y-5">
          <section className="space-y-3 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-extrabold text-ocean-900">
              {t.market.officialSourcesTitle}
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {(providerStatus?.official_sources || []).map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col justify-between rounded-xl border border-sky-200 bg-sky-50/50 p-4 text-xs hover:border-sky-400"
                >
                  <div>
                    <p className="font-bold text-ocean-900">{src.name}</p>
                    <p className="mt-1 text-slate-600">{src.description}</p>
                  </div>
                  <span className="mt-2 inline-flex items-center gap-1 font-bold text-sky-700">
                    {t.market.openSource} <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-extrabold text-ocean-900">
              {t.market.referenceMarketsTitle}
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {referenceMarkets.map((m) => (
                <div key={m.name} className="rounded-xl border border-sand-200 bg-sand-50 p-3">
                  <p className="font-bold text-ocean-900">{m.name}</p>
                  <p className="text-slate-600">{m.district}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
