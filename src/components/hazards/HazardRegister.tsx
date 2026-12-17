"use client";

import React, { useState } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { HazardObservation, RouteServiceType } from '@/types/route';
import { getRiskLevel, calculateRouteBottleneckLimits } from '@/lib/calculations';
import RiskMatrix5x5 from './RiskMatrix5x5';
import { 
  AlertTriangle, 
  MapPin, 
  ShieldCheck, 
  Gauge, 
  Search, 
  Filter, 
  Plus, 
  ExternalLink,
  Trash2,
  CheckCircle2,
  Ruler
} from 'lucide-react';

export default function HazardRegister() {
  const { 
    currentRoute, 
    setSelectedHazardForModal, 
    setIsAddHazardModalOpen, 
    setPendingCoords,
    updateCurrentRoute,
    showConfirmModal,
    showToast
  } = useRouteContext();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterDirection, setFilterDirection] = useState<string>('ALL');

  if (!currentRoute) return null;

  const hazards = currentRoute.hazards;

  const filteredHazards = hazards.filter((h) => {
    const matchesSearch =
      h.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      h.locationName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      h.controlMeasures.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'ALL' || h.category === filterCategory;
    const hDir = h.direction || 'both';
    const matchesDirection = filterDirection === 'ALL' || hDir === filterDirection;
    return matchesSearch && matchesCategory && matchesDirection;
  });

  const categories = Array.from(new Set(hazards.map((h) => h.category)));
  const alarpConfirmedCount = hazards.filter((h) => h.alarpConfirmed).length;
  const bottleneck = calculateRouteBottleneckLimits(hazards, currentRoute.escapeRoutes || []);

  const toggleHazardAlarp = (hazardId: string) => {
    const target = hazards.find((h) => h.id === hazardId);
    if (!target) return;
    const nextVal = !target.alarpConfirmed;
    updateCurrentRoute((prev) => ({
      ...prev,
      hazards: prev.hazards.map((h) =>
        h.id === hazardId ? { ...h, alarpConfirmed: nextVal } : h
      ),
    }));
    showToast(
      nextVal
        ? `Confirmed ALARP for "${target.title}"`
        : `Marked "${target.title}" as ALARP Pending`
    );
  };

  const handleAddManualHazard = () => {
    // Default coordinate to center of route or first stop
    const defaultCoord: [number, number] = currentRoute.pathCoordinates[0] || [57.3295, -3.6062];
    setPendingCoords(defaultCoord);
    setIsAddHazardModalOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24 md:pb-12">
      
      {/* Header Banner */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-black uppercase">
              Route {currentRoute.routeNumber}
            </span>
            <span className="text-xs text-slate-500 font-semibold">Hazard Register</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            {currentRoute.routeTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Depot: {currentRoute.depot} • Total Logged Risks: <strong>{hazards.length}</strong>
          </p>
        </div>

        <button
          onClick={handleAddManualHazard}
          className="inline-flex items-center px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-red-600/20 transition-all"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Log New Hazard</span>
        </button>
      </div>

      {/* Route Classification & Operational Summary (HS4) */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 block mb-1.5">
            Route Classification (HS4)
          </label>
          <select
            value={currentRoute.routeServiceType || 'Service Route'}
            onChange={(e) => {
              const val = e.target.value as RouteServiceType;
              updateCurrentRoute((prev) => ({ ...prev, routeServiceType: val }));
              showToast(`Route classification set to ${val}`);
            }}
            className="w-full px-3 py-2 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          >
            <option value="Service Route">Service Route</option>
            <option value="School Contract">School Contract</option>
            <option value="Other Contract Route">Other Contract Route</option>
            <option value="Engineering Test Route">Engineering Test Route</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 block mb-1.5">
            Route Summary &amp; Operational Context (Printed on A4 Pictorial RRA)
          </label>
          <textarea
            rows={2}
            value={currentRoute.routeSummary || ''}
            onChange={(e) =>
              updateCurrentRoute((prev) => ({ ...prev, routeSummary: e.target.value }))
            }
            placeholder="e.g. Rural & school contract route via Glenmore and Feshiebridge; narrow single-track bridges, seasonal tourist/cyclist traffic, winter gradients..."
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
        </div>
      </div>

      {/* ALARP & Route-Wide Bottleneck Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
          hazards.length > 0 && alarpConfirmedCount === hazards.length
            ? 'bg-emerald-50 border-emerald-200'
            : 'bg-amber-50 border-amber-200'
        }`}>
          <div>
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              ALARP Verification (As Low As Reasonably Practicable)
            </div>
            <div className="text-sm sm:text-base font-black text-slate-900 mt-0.5">
              {alarpConfirmedCount} / {hazards.length} Hazards ALARP Confirmed
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Every hazard must show Risk With No Controls → Risk After Controls and be ALARP confirmed.
            </p>
          </div>
          <CheckCircle2 className={`w-8 h-8 shrink-0 ${
            hazards.length > 0 && alarpConfirmedCount === hazards.length
              ? 'text-emerald-600'
              : 'text-amber-500'
          }`} />
        </div>

        <div className={`p-4 rounded-2xl border flex items-start space-x-3 ${
          bottleneck.hasBottleneck
            ? 'bg-slate-900 text-white border-slate-800'
            : 'bg-white border-slate-200 text-slate-800'
        }`}>
          <Ruler className={`w-6 h-6 shrink-0 mt-0.5 ${bottleneck.hasBottleneck ? 'text-stagecoach-amber' : 'text-slate-400'}`} />
          <div className="min-w-0">
            <div className={`text-[11px] font-black uppercase tracking-wider ${bottleneck.hasBottleneck ? 'text-stagecoach-amber' : 'text-slate-500'}`}>
              Fixed-Route Bottleneck Ceiling (Includes Alternative Routes)
            </div>
            {bottleneck.hasBottleneck ? (
              <ul className="text-xs space-y-0.5 mt-1 text-slate-200 font-semibold">
                {bottleneck.summaryItems.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 mt-1">
                No per-hazard or Alternative Route dimensional bottleneck limits set yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 5x5 Matrix Card */}
      <RiskMatrix5x5 hazards={hazards} totalDistanceKm={currentRoute.totalDistanceKm} />

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search hazard title, location, or controls..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs sm:text-sm pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
        </div>

        <div className="flex items-center space-x-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-xs sm:text-sm px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-medium focus:outline-none"
          >
            <option value="ALL">All Categories ({hazards.length})</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterDirection}
            onChange={(e) => setFilterDirection(e.target.value)}
            className="text-xs sm:text-sm px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-medium focus:outline-none"
          >
            <option value="ALL">All Directions</option>
            <option value="both">Both Ways</option>
            <option value="outbound">➡️ Outbound Only</option>
            <option value="inbound">⬅️ Inbound Only</option>
          </select>
        </div>
      </div>

      {/* Hazards Grid */}
      {filteredHazards.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 text-slate-500">
          <AlertTriangle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-base font-bold text-slate-800">No hazards match your filter</p>
          <p className="text-xs text-slate-400 mt-1">Use the GIS Map or button above to log a new hazard.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredHazards.map((h) => {
            const residualRisk = getRiskLevel(h.residualScore);
            return (
              <div
                key={h.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {h.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleHazardAlarp(h.id)}
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full cursor-pointer transition ${
                        h.alarpConfirmed
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                      }`}
                    >
                      {h.alarpConfirmed ? '✓ ALARP Confirmed' : 'Confirm ALARP'}
                    </button>
                  </div>

                  {/* Two-Stage Risk Comparison Strip */}
                  <div className="grid grid-cols-2 gap-2 mb-2.5 text-[11px]">
                    <div className="bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                      <span className="text-[9px] font-bold uppercase text-red-700 block">No Controls</span>
                      <strong className="text-red-900 font-black">{h.initialScore}/25</strong>
                    </div>
                    <div className={`border rounded-lg px-2.5 py-1.5 ${residualRisk.bgClass} ${residualRisk.borderClass}`}>
                      <span className="text-[9px] font-bold uppercase text-slate-600 block">After Controls</span>
                      <strong className="text-slate-900 font-black">{h.residualScore}/25 ({residualRisk.level})</strong>
                    </div>
                  </div>

                  <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                    {h.title}
                  </h4>

                  {(h.coverageType === 'stretch' || h.coverageType === 'entire_route' || (h.direction && h.direction !== 'both') || (h.seasonality && h.seasonality !== 'all_year')) && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {h.direction === 'outbound' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                          ➡️ Outbound Only
                        </span>
                      )}
                      {h.direction === 'inbound' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200">
                          ⬅️ Inbound Only
                        </span>
                      )}
                      {h.coverageType === 'stretch' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-200">
                          ↔️ Road Stretch
                        </span>
                      )}
                      {h.coverageType === 'entire_route' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                          🛣️ Entire Route
                        </span>
                      )}
                      {h.seasonality === 'winter_critical' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-200">
                          ❄️ Winter Risk: {h.winterScore || h.initialScore}
                        </span>
                      )}
                      {h.seasonality === 'summer_foliage' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                          🌿 Summer Foliage
                        </span>
                      )}
                      {h.seasonality === 'wet_weather' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                          🌧️ Wet / Flood
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center space-x-1.5 text-xs text-slate-500 mt-1.5">
                    <MapPin className="w-3.5 h-3.5 text-stagecoach-blue flex-shrink-0" />
                    <span className="truncate">
                      {h.locationName}
                      {h.endLocationName ? ` → ${h.endLocationName}` : ''}
                    </span>
                  </div>

                  {(h.maxVehicleLengthM || h.maxVehicleWidthM || h.maxVehicleHeightM || h.weightLimitTonnes) && (
                    <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-black">
                      {h.maxVehicleLengthM && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                          Max Len: {h.maxVehicleLengthM}m
                        </span>
                      )}
                      {h.maxVehicleWidthM && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                          Max Wid: {h.maxVehicleWidthM}m
                        </span>
                      )}
                      {h.maxVehicleHeightM && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                          Max Hgt: {h.maxVehicleHeightM}m
                        </span>
                      )}
                      {h.weightLimitTonnes && (
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-900 border border-red-300">
                          Max Wt: {h.weightLimitTonnes}t
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-3 bg-emerald-50/60 p-2.5 rounded-xl border border-emerald-100 text-xs text-slate-700">
                    <div className="flex items-center space-x-1 text-[10px] font-bold text-emerald-800 uppercase mb-0.5">
                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                      <span>Mitigation Controls</span>
                    </div>
                    <p className="line-clamp-2">{h.controlMeasures}</p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div className="text-[11px] text-slate-400 font-mono">
                    GPS: {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                  </div>
                  <button
                    onClick={() => setSelectedHazardForModal(h)}
                    className="inline-flex items-center text-xs font-bold text-stagecoach-blue hover:text-blue-800 cursor-pointer"
                  >
                    <span>Edit / View Dossier</span>
                    <ExternalLink className="w-3.5 h-3.5 ml-1" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
