"use client";

import React, { useMemo, useState } from 'react';
import { useAuthContext } from '@/context/AuthContext';
import { useRouteContext } from '@/context/RouteContext';
import LoginPage from '@/components/auth/LoginPage';
import { Archive, Search, Printer, Calendar, MapPin, ShieldCheck, Building2 } from 'lucide-react';

export default function ArchivePage() {
  const { isAuthenticated, loading } = useAuthContext();
  const { archivedRoutes, selectRoute, setIsDossierModalOpen } = useRouteContext();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterYear, setFilterYear] = useState('ALL');
  const [filterRegion, setFilterRegion] = useState('ALL');
  const [filterDepot, setFilterDepot] = useState('ALL');

  const years = useMemo(() => {
    const yrs = archivedRoutes
      .map((r) => (r.assessmentDate || r.archivedAt || '').slice(0, 4))
      .filter(Boolean);
    return Array.from(new Set(yrs)).sort((a, b) => b.localeCompare(a));
  }, [archivedRoutes]);

  const regions = useMemo(() => {
    return Array.from(new Set(archivedRoutes.map((r) => r.region).filter(Boolean))).sort();
  }, [archivedRoutes]);

  const depots = useMemo(() => {
    return Array.from(new Set(archivedRoutes.map((r) => r.depot).filter(Boolean))).sort();
  }, [archivedRoutes]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return archivedRoutes.filter((r) => {
      const year = (r.assessmentDate || r.archivedAt || '').slice(0, 4);
      const matchQuery =
        !q ||
        r.routeNumber.toLowerCase().includes(q) ||
        r.routeTitle.toLowerCase().includes(q) ||
        r.assessorName.toLowerCase().includes(q) ||
        r.depot.toLowerCase().includes(q);
      const matchYear = filterYear === 'ALL' || year === filterYear;
      const matchRegion = filterRegion === 'ALL' || r.region === filterRegion;
      const matchDepot = filterDepot === 'ALL' || r.depot === filterDepot;
      return matchQuery && matchYear && matchRegion && matchDepot;
    });
  }, [archivedRoutes, searchQuery, filterYear, filterRegion, filterDepot]);

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center text-slate-700">
        <div className="w-10 h-10 border-4 border-stagecoach-amber border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="font-bold text-xs">Loading Archived Assessments...</p>
      </div>
    );
  }

  if (!isAuthenticated) return <LoginPage />;

  return (
    <div className="min-h-[calc(100vh-100px)] bg-slate-100 py-6 pb-24 md:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">

        {/* Header */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-wrap items-center justify-between gap-4 text-white">
          <div className="flex items-center space-x-3">
            <div className="w-11 h-11 rounded-xl bg-stagecoach-amber text-slate-950 flex items-center justify-center font-black shadow-md">
              <Archive className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                Archived Route Risk Assessments
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Historical annual assessments preserved for HSE / DVSA audit trail ({archivedRoutes.length} archived)
              </p>
            </div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search route number, title, assessor, depot..."
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
            />
          </div>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="text-xs sm:text-sm px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold"
          >
            <option value="ALL">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={filterRegion}
            onChange={(e) => setFilterRegion(e.target.value)}
            className="text-xs sm:text-sm px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold"
          >
            <option value="ALL">All Regions</option>
            {regions.map((reg) => (
              <option key={reg} value={reg}>{reg}</option>
            ))}
          </select>

          <select
            value={filterDepot}
            onChange={(e) => setFilterDepot(e.target.value)}
            className="text-xs sm:text-sm px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold"
          >
            <option value="ALL">All Depots</option>
            {depots.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        {/* Archived Cards */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 text-slate-500 space-y-2">
            <Archive className="w-12 h-12 text-slate-300 mx-auto" />
            <p className="text-base font-bold text-slate-800">No archived assessments found</p>
            <p className="text-xs text-slate-400">
              When you archive an approved route for annual renewal, previous years are stored here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-stagecoach-amber text-xs font-black">
                      Route {r.routeNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      Archived {r.archivedAt?.split('T')[0] || r.assessmentDate}
                    </span>
                  </div>

                  <h3 className="text-base font-black text-slate-900">{r.routeTitle}</h3>

                  <div className="text-xs text-slate-600 space-y-1">
                    <div className="flex items-center space-x-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{r.region} • {r.depot}</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>Assessed: {r.assessmentDate} • Assessor: {r.assessorName}</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{r.hazards.length} Hazards • {r.stops.length} Stops • {r.totalDistanceKm} km</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    selectRoute(r.id);
                    setIsDossierModalOpen(true);
                  }}
                  className="w-full py-2 px-4 bg-stagecoach-navy hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow flex items-center justify-center space-x-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-stagecoach-amber" />
                  <span>View / Print Archived A4 Dossier</span>
                </button>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
