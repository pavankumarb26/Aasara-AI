import { HelpCircle, Mic, PhoneCall, ShieldCheck } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function HelpPage() {
  const { language } = useApp();
  const isTe = language === 'Telugu';

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-sand-200 bg-white p-6 shadow-xs">
        <div className="inline-flex items-center gap-2 rounded-full bg-forest-50 px-3 py-1 text-xs font-bold text-forest-800">
          <HelpCircle className="h-3.5 w-3.5" />
          <span>{isTe ? 'సహాయం & మార్గదర్శకం' : 'Help & Citizen Guidance'}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-forest-950">
          {isTe ? 'ఆసరా AI ని ఎలా ఉపయోగించాలి?' : 'How to Use Aasara AI'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isTe
            ? 'ఆసరా AI తెలుగు, Tenglish మరియు English లో మీ సమస్యను అర్థం చేసుకుని సరైన ప్రభుత్వ మార్గాన్ని చూపిస్తుంది.'
            : 'Aasara AI helps Andhra Pradesh citizens understand government schemes, documents, and next steps in Telugu, Tenglish, or English.'}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
          <Mic className="h-6 w-6 text-teal-600" />
          <h2 className="mt-3 text-base font-bold text-forest-950">1. Speak or Type Naturally</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Use Telugu (&ldquo;నా కొడుకు B.Tech చదువుతున్నాడు&rdquo;), Tenglish (&ldquo;Maa nanna road accident lo chanipoyaru&rdquo;), or English. Switch between voice and text anytime in the same conversation.
          </p>
        </div>

        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
          <ShieldCheck className="h-6 w-6 text-forest-700" />
          <h2 className="mt-3 text-base font-bold text-forest-950">2. Verified Guidance Only</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Aasara AI never invents phone numbers, eligibility approvals, or compensation amounts. Always confirm final eligibility and deadlines on official portals or at your Village/Ward Secretariat.
          </p>
        </div>

        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-xs">
          <PhoneCall className="h-6 w-6 text-red-600" />
          <h2 className="mt-3 text-base font-bold text-forest-950">3. Emergency First</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            For missing persons or medical emergencies, report immediately to <strong>112</strong>, <strong>108</strong> (Ambulance), <strong>1554</strong> (Coast Guard), or <strong>1093</strong> (Marine Police) before collecting documents.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <NavLink
          to="/assistant"
          className="rounded-2xl bg-forest-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-forest-700"
        >
          Start New Conversation
        </NavLink>
        <NavLink
          to="/offices"
          className="rounded-2xl border border-sand-200 bg-white px-5 py-2.5 text-sm font-bold text-forest-900 hover:border-teal-500"
        >
          Find Government Offices
        </NavLink>
      </div>
    </div>
  );
}
