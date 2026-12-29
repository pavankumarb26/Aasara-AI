import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, HeartHandshake, MapPin, Pause, Phone, Play, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, type CareCall, type CareDependent, type OmniDimensionStatus } from '../services/api';
import { LocationMap } from '../components/LocationMap';
import { formatCareTime } from '../utils/careTime.js';

const initial = {
  full_name: '', age: '', details: '', parent_phone: '', address: '', guardian_name: '', guardian_phone: '', relationship: 'child',
  asha_phone: '', schedule_frequency: 'weekly' as 'daily' | 'weekly', schedule_time: '09:00',
  language: 'Telugu' as 'Telugu' | 'English', consent_type: 'parent' as 'parent' | 'representative',
  consent_acknowledged: false, asha_sharing_authorized: false, custom_questions: '',
};

export function HealthcarePage() {
  const { isAuthenticated } = useApp();
  const [dependents, setDependents] = useState<CareDependent[]>([]);
  const [calls, setCalls] = useState<CareCall[]>([]);
  const [totals, setTotals] = useState({ active_schedules: 0, attempts: 0 });
  const [form, setForm] = useState(initial);
  const [point, setPoint] = useState<[number, number] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [omnidimStatus, setOmnidimStatus] = useState<OmniDimensionStatus | null>(null);
  const refreshStatus = useCallback(async () => {
    try {
      const res = await api.getHealthcareStatus();
      setOmnidimStatus(res.omnidimension);
    } catch {
      // Keep status null if backend status cannot be fetched; do not falsely claim mock mode.
    }
  }, []);
  const refresh = useCallback(async (silent = false) => {
    if (!isAuthenticated) { setLoading(false); return; }
    if (!silent) setLoading(true);
    try {
      const [d, c] = await Promise.all([api.getCareDependents(), api.getCareCalls()]);
      setDependents(d.dependents); setCalls(c.calls); setTotals(c.totals); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load care records.'); }
    finally { setLoading(false); }
  }, [isAuthenticated]);
  useEffect(() => {
    void refreshStatus();
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh, refreshStatus]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setNotice(''); setSaving(true);
    try {
      await api.createCareDependent({ ...form, age: Number(form.age), location_lat: point?.[0] ?? null, location_lng: point?.[1] ?? null,
        custom_questions: form.custom_questions.split('\n').map(q => q.trim()).filter(Boolean) });
      setForm(initial); setPoint(null); setShowForm(false); setNotice('Care profile saved. The preferred schedule is recorded; automatic recurring dispatch still needs a scheduler.'); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the care profile.'); }
    finally { setSaving(false); }
  };

  const setStatus = async (d: CareDependent, status: 'active' | 'paused' | 'cancelled') => {
    try { await api.updateCareSchedule(d.id, status); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update schedule.'); }
  };

  const runCheckin = async (d: CareDependent) => {
    setError(''); setNotice('');
    try {
      const result = await api.dispatchCareCheckin(d.id, crypto.randomUUID());
      if (!result.success) throw new Error(result.error || 'Could not dispatch check-in.');
      setNotice(result.call?.status === 'mocked'
        ? `Mock check-in recorded for ${d.full_name}. No telephone call was made.`
        : `Check-in dispatch accepted for ${d.full_name}.`);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not dispatch check-in.'); }
  };

  return <div className="space-y-6">
    <header className="rounded-3xl bg-gradient-to-br from-rose-800 to-teal-900 p-6 text-white sm:p-8">
      <div className="flex items-center gap-3"><HeartHandshake className="h-8 w-8"/><div><p className="text-sm font-semibold text-rose-100">Healthcare</p><h1 className="text-2xl font-extrabold sm:text-3xl">Elderly &amp; Physically Disabled Care</h1></div></div>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/85">Register a parent or dependent, record consent, and manage planned wellbeing check-ins and family follow-up.</p>
      <p className="mt-3 rounded-xl border border-white/20 bg-white/10 p-3 text-xs leading-relaxed">Routine check-ins are not emergency monitoring or medical care. For urgent concerns, contact emergency services (112/108) and the family directly.</p>
    </header>
    {omnidimStatus ? (
      omnidimStatus.enabled ? (
        omnidimStatus.live_ready ? (
          <div role="note" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
            Live OmniDimension call dispatch is enabled (Agent ID: {omnidimStatus.agent_id ?? 'configured'}). The check-in button places a real telephone call.
          </div>
        ) : (
          <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            Live OmniDimension dispatch is enabled (OMNIDIM_ENABLED=true), but required backend settings are incomplete (API key: {omnidimStatus.api_key_configured ? 'set' : 'missing'}, Agent ID: {omnidimStatus.agent_id_configured ? 'set' : 'missing'}, Webhook URL: {omnidimStatus.webhook_url_configured ? 'set' : 'missing'}, Webhook token: {omnidimStatus.webhook_token_configured ? 'set' : 'missing'}).
          </div>
        )
      ) : (
        <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          {omnidimStatus.mock_mode
            ? 'The check-in button creates a mock record while OMNIDIM_ENABLED=false. Live dispatch requires enabling the backend setting.'
            : 'OmniDimension calls are disabled (OMNIDIM_ENABLED=false) and mock mode is off (OMNIDIM_MOCK_MODE=false).'}
        </div>
      )
    ) : null}

    {!isAuthenticated ? <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Sign in to view or manage private care profiles.</section> : <>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</div>}
      <div className="grid gap-4 sm:grid-cols-3">
        {[['Registered dependents', dependents.length], ['Scheduled check-ins', totals.active_schedules], ['Reports / attempts', totals.attempts]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-sand-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 text-2xl font-extrabold text-ocean-900">{value}</p></div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-extrabold text-ocean-900">Registered dependents</h2><button onClick={() => setShowForm(v => !v)} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800"><Plus className="h-4 w-4"/>Register dependent</button></div>

      {showForm && <form onSubmit={submit} className="space-y-5 rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
        <h3 className="text-lg font-bold text-ocean-900">Parent / dependent details</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Full name *"><input required value={form.full_name} onChange={e => setForm({...form,full_name:e.target.value})}/></Field>
          <Field label="Age *"><input required type="number" min="1" max="120" value={form.age} onChange={e => setForm({...form,age:e.target.value})}/></Field>
          <Field label="Parent mobile *"><input required type="tel" pattern="(?:\+91)?[6-9][0-9]{9}" placeholder="10 digit Indian mobile" value={form.parent_phone} onChange={e => setForm({...form,parent_phone:e.target.value})}/></Field>
          <Field label="Guardian name *"><input required value={form.guardian_name} onChange={e => setForm({...form,guardian_name:e.target.value})}/></Field>
          <Field label="Guardian contact *"><input required type="tel" pattern="(?:\+91)?[6-9][0-9]{9}" value={form.guardian_phone} onChange={e => setForm({...form,guardian_phone:e.target.value})}/></Field>
          <Field label="Relationship to parent/dependent *"><input required maxLength={50} value={form.relationship} onChange={e => setForm({...form,relationship:e.target.value})}/></Field>
          <Field label="ASHA worker contact (optional)"><input type="tel" pattern="(?:\+91)?[6-9][0-9]{9}" value={form.asha_phone} onChange={e => setForm({...form,asha_phone:e.target.value})}/></Field>
        </div>
        <Field label="Relevant basic details (optional)"><textarea rows={2} value={form.details} onChange={e => setForm({...form,details:e.target.value})}/></Field>
        <Field label="Residential address *"><textarea required rows={2} value={form.address} onChange={e => setForm({...form,address:e.target.value})}/></Field>
        <div><p className="mb-2 text-sm font-bold text-slate-700"><MapPin className="mr-1 inline h-4 w-4"/>Optional map pin for assistance coordination</p><LocationMap markers={point ? [{id:'selected',lat:point[0],lng:point[1],title:'Selected location'}] : []} onMapClick={(lat,lng)=>setPoint([lat,lng])} heightClassName="h-56" defaultZoom={7}/><p className="mt-1 text-xs text-slate-500">Click the map to save an approximate pin. The address is stored separately and is not automatically geocoded or verified. {point ? `Pin: ${point[0].toFixed(4)}, ${point[1].toFixed(4)}` : 'No precise location saved.'}</p></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Check-in frequency"><select value={form.schedule_frequency} onChange={e=>setForm({...form,schedule_frequency:e.target.value as 'daily'|'weekly'})}><option value="weekly">Weekly</option><option value="daily">Daily</option></select></Field>
          <Field label="Preferred time (IST)"><input type="time" value={form.schedule_time} onChange={e=>setForm({...form,schedule_time:e.target.value})}/></Field>
          <Field label="Call language"><select value={form.language} onChange={e=>setForm({...form,language:e.target.value as 'Telugu'|'English'})}><option>Telugu</option><option>English</option></select></Field>
        </div>
        <Field label="Optional custom questions (one per line)"><textarea rows={3} placeholder="Keep questions short and respectful" value={form.custom_questions} onChange={e=>setForm({...form,custom_questions:e.target.value})}/></Field>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="mb-2 text-sm font-bold text-amber-950"><ShieldCheck className="mr-1 inline h-4 w-4"/>Consent and authorization *</p><p className="mb-3 text-xs leading-relaxed text-amber-900">The parent/dependent should be told that an AI assistant will make routine wellbeing calls, ask short questions, and share a summary with the named guardian. Calls can be paused or cancelled. This does not authorize sharing with an ASHA worker.</p><select aria-label="Consent recorded from" required value={form.consent_type} onChange={e=>setForm({...form,consent_type:e.target.value as 'parent'|'representative'})} className="mb-3"><option value="parent">Parent / dependent gave consent</option><option value="representative">Authorized representative approval recorded</option></select><label className="mb-3 flex items-start gap-2 text-xs text-amber-950"><input type="checkbox" required checked={form.consent_acknowledged} onChange={e=>setForm({...form,consent_acknowledged:e.target.checked})}/><span>I confirm the check-in purpose and guardian report sharing were explained and consent or representative approval was recorded.</span></label><label className="flex items-start gap-2 text-xs text-amber-950"><input type="checkbox" checked={form.asha_sharing_authorized} onChange={e=>setForm({...form,asha_sharing_authorized:e.target.checked})}/><span>Separately authorize sharing the minimum necessary assistance request with the listed ASHA worker. This does not confirm a visit.</span></label></div>
        <div className="flex gap-2"><button disabled={saving} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving?'Saving…':'Save care profile'}</button><button type="button" onClick={()=>setShowForm(false)} className="rounded-xl border border-sand-300 px-4 py-2.5 text-sm font-semibold">Cancel</button></div>
      </form>}

      {loading ? <p className="rounded-xl bg-white p-5 text-sm text-slate-500">Loading care records…</p> : dependents.length === 0 ? <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-8 text-center"><Activity className="mx-auto h-8 w-8 text-teal-700"/><p className="mt-2 font-bold text-ocean-900">No dependents registered yet</p><p className="mt-1 text-sm text-slate-500">Register a care profile to see its schedule and follow-up history here.</p></div> : <div className="grid gap-4 lg:grid-cols-2">{dependents.map(d=>{ const latest = calls.find(c=>c.dependent_id===d.id); return <article key={d.id} className="rounded-2xl border border-sand-200 bg-white p-5"><div className="flex justify-between gap-3"><div><h3 className="text-lg font-extrabold text-ocean-900">{d.full_name}, {d.age}</h3><p className="mt-1 text-sm text-slate-600"><Phone className="mr-1 inline h-3.5 w-3.5"/>{d.parent_phone} · Guardian: {d.guardian_name} ({d.relationship})</p></div><span className={`h-fit rounded-full px-2.5 py-1 text-xs font-bold ${d.schedule_status==='active'?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-700'}`}>{d.schedule_status}</span></div><p className="mt-3 text-sm text-slate-600">{d.address}</p><p className="mt-2 text-xs text-slate-500">{d.schedule_frequency} at {d.schedule_time} IST · {d.language} · consent: {d.consent_type}</p><p className="mt-1 text-xs text-slate-500">Latest scheduled time: {latest ? formatCareTime(latest.scheduled_for) : 'No executions yet'}</p>{latest&&<p className="mt-1 text-xs text-slate-500">Latest attempt: {formatCareTime(latest.executed_at || latest.created_at)} · {latest.status} · {latest.provider}</p>}<div className="mt-4 flex flex-wrap gap-2">{d.schedule_status==='active'&&<button onClick={()=>void runCheckin(d)} className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white">{omnidimStatus?.enabled ? 'Dispatch check-in' : 'Mock / dispatch check-in'}</button>}{d.schedule_status==='active'?<button onClick={()=>void setStatus(d,'paused')} className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold"><Pause className="h-3 w-3"/>Pause schedule</button>:d.schedule_status==='paused'?<button onClick={()=>void setStatus(d,'active')} className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold"><Play className="h-3 w-3"/>Resume schedule</button>:null}{d.schedule_status!=='cancelled'&&<button onClick={()=>void setStatus(d,'cancelled')} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700"><XCircle className="h-3 w-3"/>Cancel schedule</button>}</div></article>; })}</div>}
      <section className="rounded-2xl border border-sand-200 bg-white p-5"><h2 className="text-lg font-extrabold text-ocean-900">Check-ins &amp; reports</h2>{calls.length===0?<p className="mt-2 text-sm text-slate-500">{omnidimStatus?.enabled ? 'No call attempts yet. Use Dispatch check-in on an active dependent to place a live OmniDimension call.' : 'No call attempts yet. With live calls disabled, due schedules create mock attempts without contacting OmniDimension.'}</p>:<div className="mt-3 space-y-3">{calls.map(c=><div key={c.id} className="rounded-xl border border-sand-200 p-3"><p className="text-sm font-bold">{c.dependent_name}</p><p className="mt-1 text-xs text-slate-600">Scheduled: {formatCareTime(c.scheduled_for)}</p><p className="text-xs text-slate-600">Attempt executed: {formatCareTime(c.executed_at || c.created_at)}</p><p className="text-xs text-slate-500">{c.status} · provider: {c.provider}</p>{c.failure_reason&&<p className="mt-1 text-xs text-red-700">Failure: {c.failure_reason}</p>}{typeof c.report?.summary==='string'&&<p className="mt-2 text-sm">{c.report.summary}</p>}{c.report?.extracted_variables!==undefined&&<pre className="mt-2 whitespace-pre-wrap text-xs">{JSON.stringify(c.report.extracted_variables,null,2)}</pre>}</div>)}</div>}</section>
    </>}
  </div>;
}

function Field({label,children}:{label:string;children:ReactNode}) { return <label className="block text-sm font-semibold text-slate-700">{label}<span className="mt-1 block [&>input]:w-full [&>input]:rounded-lg [&>input]:border [&>input]:border-sand-300 [&>input]:bg-white [&>input]:px-3 [&>input]:py-2 [&>input]:text-sm [&>input]:text-slate-900 [&>textarea]:w-full [&>textarea]:rounded-lg [&>textarea]:border [&>textarea]:border-sand-300 [&>textarea]:bg-white [&>textarea]:px-3 [&>textarea]:py-2 [&>textarea]:text-sm [&>textarea]:text-slate-900 [&>select]:w-full [&>select]:rounded-lg [&>select]:border [&>select]:border-sand-300 [&>select]:bg-white [&>select]:px-3 [&>select]:py-2 [&>select]:text-sm">{children}</span></label>; }

