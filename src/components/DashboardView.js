import React, { useEffect, useState } from 'react';

export default function DashboardView() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch('/api/stats').then(async response => {
      if (!response.ok) throw Error();
      setStats(await response.json());
    }).catch(() => setError(true));
  }, []);
  if (error) return <p role="alert">Tableau de bord indisponible. Reconnectez-vous.</p>;
  if (!stats) return <p>Chargement…</p>;
  const {students, active, suspended, theses, upcoming, past, today} = stats;
  return <section>
    <p className="text-sm font-semibold tracking-widest text-teal-700">SUIVI DOCTORAL</p>
    <h1 className="mt-2 mb-6 text-3xl font-bold">Tableau de bord</h1>
    <div className="grid gap-4 lg:grid-cols-3">
      {[[students,'Doctorants inscrits'],[theses,'Thèses enregistrées'],[upcoming,'Soutenances à venir']].map(([n,label]) =>
        <article key={label} className="rounded-xl p-6 bg-white shadow-sm">
          <h2 className="text-slate-600">{label}</h2>
          <p className="mt-2 text-4xl font-bold text-teal-800">{n}</p>
        </article>)}
    </div>
    <div className="mt-6 rounded-xl p-6 bg-white shadow-sm">
      <h2 className="text-xl font-semibold">Statut des doctorants</h2>
      {[[active,'Actifs'],[suspended,'Suspendus'],[students-active-suspended,'Autres']].map(([n,label]) =>
        <div key={label} className="mt-4">
          <div className="flex justify-between"><span>{label}</span><strong>{n}</strong></div>
          <div className="mt-2 h-2 rounded bg-slate-100"><div className="h-full rounded bg-teal-600" style={{width:(students ? n/students*100 : 0)+'%'}} /></div>
        </div>)}
    </div>
    <div className="mt-6 rounded-xl p-6 bg-white shadow-sm">
      <h2 className="text-xl font-semibold">Calendrier des soutenances</h2>
      <p className="mt-2">Aujourd’hui <strong>{today}</strong> · Dates passées <strong>{past}</strong> · Sans date <strong>{theses-past-today-upcoming}</strong></p>
      <p className="mt-2 text-sm text-slate-500">Une date passée ne confirme pas que la soutenance a eu lieu.</p>
    </div>
  </section>;
}
