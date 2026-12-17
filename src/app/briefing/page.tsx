"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getRouteById, saveRoute } from '@/lib/firestore';
import { useFleetContext, VEHICLE_TYPE_LABELS } from '@/context/FleetContext';
import { getRiskLevel, detectAnyClearanceConflicts } from '@/lib/calculations';
import { RouteAssessment, StopType } from '@/types/route';
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Ruler,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

function getStopMeta(stopType: StopType): { icon: string; label: string } {
  switch (stopType) {
    case 'main_stop_time_point':
      return { icon: '⏱️', label: 'Main Stop (Time Point)' };
    case 'bus_stop_regular':
    case 'bus_stop':
      return { icon: '🚏', label: 'Bus Stop' };
    case 'popup_stop':
      return { icon: '🚧', label: 'Pop-up Stop (Temp)' };
    case 'junction':
      return { icon: '🚦', label: 'Critical Junction' };
    case 'roadworks_long_term':
    case 'roadworks':
      return { icon: '🏗️', label: 'Roadworks' };
    case 'other':
    default:
      return { icon: '📍', label: 'Operational Point' };
  }
}

function DriverBriefingContent() {
  const searchParams = useSearchParams();
  const routeId = searchParams.get('routeId') || '';
  const officeNote = searchParams.get('note') || '';
  const { buses } = useFleetContext();

  const [route, setRoute] = useState<RouteAssessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [driverName, setDriverName] = useState('');
  const [driverNumber, setDriverNumber] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [lastSignedDriver, setLastSignedDriver] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!routeId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const fetched = await getRouteById(routeId);
      if (active) {
        setRoute(fetched);
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [routeId]);

  const handleAcknowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!route || !driverName.trim() || !driverNumber.trim() || isSaving) return;

    setIsSaving(true);
    setErrorMsg(null);
    const entry = {
      id: 'drv_' + Date.now().toString(36),
      driverName: driverName.trim(),
      driverNumber: driverNumber.trim(),
      acknowledgedAt: new Date().toISOString(),
    };

    const updatedRoute: RouteAssessment = {
      ...route,
      driverAcknowledgements: [entry, ...(route.driverAcknowledgements || [])],
      updatedAt: new Date().toISOString(),
    };

    try {
      await saveRoute(updatedRoute);
      setRoute(updatedRoute);
      setLastSignedDriver(`${entry.driverName} (#${entry.driverNumber})`);
      setDriverName('');
      setDriverNumber('');
    } catch (err) {
      console.error(err);
      setErrorMsg('Unable to save acknowledgement right now. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 border-4 border-stagecoach-amber border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-300">Loading Driver Route Briefing...</p>
      </div>
    );
  }

  if (!route) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-3">
        <AlertTriangle className="w-12 h-12 text-stagecoach-amber" />
        <h1 className="text-xl font-black">Route Briefing Not Found</h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md">
          This QR code does not match an active Route Risk Assessment. Please ask your Depot Supervisor for an updated QR notice.
        </p>
      </div>
    );
  }

  const stops = route.stops || [];
  const hazards = [...(route.hazards || [])].sort((a, b) => b.residualScore - a.residualScore);
  const escapeRoutes = route.escapeRoutes || [];
  const vr = route.vehicleRestrictions;
  const anyConflicts = detectAnyClearanceConflicts(hazards);
  const recommendedBuses = buses.filter((b) => vr?.recommendedVehicleIds?.includes(b.id));
  const backupBuses = buses.filter((b) => vr?.backupVehicleIds?.includes(b.id));
  const recommendedTypes = vr?.recommendedVehicleTypes || [];
  const backupTypes = vr?.backupVehicleTypes || [];
  const statusText = (route.governance?.status || route.status || 'DRAFT')
    .toString()
    .replace(/_/g, ' ')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-950 text-white py-6 px-4 sm:px-6 pb-16">
      <div className="max-w-3xl mx-auto space-y-5">

        {/* Route Header */}
        <div className="bg-slate-900 border-2 border-stagecoach-amber rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3.5">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-stagecoach-amber text-slate-950 flex items-center justify-center font-black text-2xl shadow-lg px-2 shrink-0">
                {route.routeNumber}
              </div>
              <div>
                <span className="text-[10px] uppercase font-black tracking-widest text-stagecoach-amber block">
                  Stagecoach Driver Route Briefing (No Login Required)
                </span>
                <h1 className="text-lg sm:text-2xl font-black text-white leading-tight">
                  {route.routeTitle}
                </h1>
                <p className="text-xs text-slate-400 font-semibold mt-0.5">
                  Depot: {route.depot} • {route.totalDistanceKm} km • Est. {route.estimatedRunningTimeMin} min
                </p>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 px-3.5 py-2 rounded-xl text-right">
              <div className="text-[10px] text-slate-400 uppercase font-bold">RRA Status</div>
              <div className={`text-sm font-black ${statusText === 'APPROVED' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {statusText}
              </div>
              <div className="text-[10px] text-slate-400">Review: {route.reviewDate}</div>
            </div>
          </div>

          {officeNote && (
            <div className="bg-sky-950/70 border border-sky-500/40 rounded-2xl p-3.5 text-xs sm:text-sm text-sky-100">
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 block mb-0.5">
                Depot / Office Briefing Note
              </span>
              <p className="font-semibold">{officeNote}</p>
            </div>
          )}

          <div className="bg-amber-500 text-slate-950 p-3.5 rounded-2xl font-bold flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-extrabold leading-snug">
              Review all hazards, cleared vehicles, and alternative routes below before signing &quot;Read &amp; Understood&quot;.
            </p>
          </div>

          {route.routeControlMeasures && (
            <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-2xl p-3.5 text-xs sm:text-sm text-emerald-100">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block mb-0.5">
                Entire-Route Control Measures
              </span>
              <p className="font-semibold whitespace-pre-line">{route.routeControlMeasures}</p>
            </div>
          )}
        </div>

        {/* Driver Read & Understood Sign-Off Form */}
        <div className="bg-white text-slate-900 rounded-3xl border-2 border-emerald-500 shadow-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                Driver Briefing Acknowledgement (&quot;Read &amp; Understood&quot;)
              </h2>
              <p className="text-xs text-slate-600">
                Enter your full name and employee number below to confirm you have read and understood the risks for Route {route.routeNumber}.
              </p>
            </div>
          </div>

          {lastSignedDriver && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-3.5 text-xs sm:text-sm text-emerald-900 font-bold flex items-center space-x-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>
                Thank you, <strong>{lastSignedDriver}</strong> — your acknowledgement has been recorded. Another driver can sign below.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-300 rounded-xl p-3 text-xs text-red-800 font-bold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleAcknowledge} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Driver Full Name *"
              className="px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <input
              type="text"
              required
              value={driverNumber}
              onChange={(e) => setDriverNumber(e.target.value)}
              placeholder="Employee Number *"
              className="px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-sm rounded-xl shadow transition cursor-pointer"
            >
              {isSaving ? 'Saving...' : 'Confirm Read & Understood'}
            </button>
          </form>

          {route.driverAcknowledgements && route.driverAcknowledgements.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-[11px] font-black uppercase text-slate-500">
                Signed Drivers ({route.driverAcknowledgements.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {route.driverAcknowledgements.map((ack) => (
                  <div
                    key={ack.id}
                    className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs flex items-center justify-between gap-2"
                  >
                    <div className="truncate">
                      <strong className="text-slate-900">{ack.driverName}</strong>
                      {ack.driverNumber && <span className="text-slate-600 ml-1">(#{ack.driverNumber})</span>}
                    </div>
                    <span className="text-[10px] font-mono text-emerald-800 shrink-0">
                      {new Date(ack.acknowledgedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Road Clearance & Cleared Fleet */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-stagecoach-amber flex items-center space-x-1.5">
            <Ruler className="w-4 h-4" />
            <span>Route Clearance &amp; Cleared Vehicles</span>
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Max Height</span>
              <strong className="font-black text-white">
                {vr.unlimitedClearance ? (anyConflicts.hasConflict ? 'ANY*' : 'ANY') : `${vr.maxVehicleHeightM ?? 4.4} m`}
              </strong>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Max Width</span>
              <strong className="font-black text-amber-300">
                {vr.unlimitedClearance ? (anyConflicts.hasConflict ? 'ANY*' : 'ANY') : `${vr.maxVehicleWidthM ?? 2.55} m`}
              </strong>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Max Length</span>
              <strong className="font-black text-sky-300">
                {vr.unlimitedClearance ? (anyConflicts.hasConflict ? 'ANY*' : 'ANY') : `${vr.maxVehicleLengthM ?? 15.0} m`}
              </strong>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Min Turning</span>
              <strong className="font-black text-white">
                {vr.unlimitedClearance ? (anyConflicts.hasConflict ? 'ANY*' : 'ANY') : `${vr.minTurningRadiusM ?? 12.5} m`}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 space-y-2">
              <div className="flex items-center space-x-1.5 text-xs font-black text-emerald-400 uppercase">
                <Bus className="w-4 h-4" />
                <span>Recommended (Primary)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recommendedTypes.map((t) => (
                  <span key={t} className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-500/30">
                    {VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t}
                  </span>
                ))}
                {recommendedBuses.map((b) => (
                  <span key={b.id} className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-600 text-white">
                    #{b.fleetNumber} ({b.registration})
                  </span>
                ))}
                {recommendedTypes.length === 0 && recommendedBuses.length === 0 && (
                  <span className="text-xs text-slate-400">See depot allocation</span>
                )}
              </div>
              {vr?.recommendedReason && <p className="text-xs text-slate-300">{vr.recommendedReason}</p>}
            </div>

            {(backupBuses.length > 0 || backupTypes.length > 0 || vr?.backupReason) && (
              <div className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-4 space-y-2">
                <div className="flex items-center space-x-1.5 text-xs font-black text-amber-400 uppercase">
                  <RefreshCw className="w-4 h-4" />
                  <span>Backup (2nd Option)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {backupTypes.map((t) => (
                    <span key={t} className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/30">
                      {VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t}
                    </span>
                  ))}
                  {backupBuses.map((b) => (
                    <span key={b.id} className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500 text-slate-950">
                      #{b.fleetNumber} ({b.registration})
                    </span>
                  ))}
                </div>
                {vr?.backupReason && <p className="text-xs text-slate-300">{vr.backupReason}</p>}
              </div>
            )}
          </div>
        </div>

        {/* Route Hazards */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-red-400 flex items-center space-x-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Route Hazards &amp; Driver Control Measures ({hazards.length})</span>
          </h3>

          {hazards.length === 0 ? (
            <p className="text-xs text-slate-400 italic">No hazards logged for this route.</p>
          ) : (
            <div className="space-y-3">
              {hazards.map((h, i) => {
                const risk = getRiskLevel(h.residualScore);
                return (
                  <div key={h.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          #{i + 1} • {h.category}
                        </span>
                        <h4 className="text-sm font-black text-white">{h.title}</h4>
                        <p className="text-[11px] text-slate-400 flex items-center space-x-1">
                          <MapPin className="w-3 h-3 text-stagecoach-amber" />
                          <span>{h.locationName}</span>
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase shrink-0 ${risk.badgeClass}`}
                      >
                        {risk.label} ({h.residualScore})
                      </span>
                    </div>

                    {(h.speedLimitMph || h.weightLimitTonnes || (h.vehicleRestrictions && h.vehicleRestrictions.length > 0)) && (
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-black">
                        {h.speedLimitMph && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            Max {h.speedLimitMph} mph
                          </span>
                        )}
                        {h.weightLimitTonnes && (
                          <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40">
                            Weight Limit {h.weightLimitTonnes}t
                          </span>
                        )}
                        {h.vehicleRestrictions?.map((r, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-red-600/30 text-red-200 border border-red-500/40">
                            {r}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200">
                      <strong className="text-emerald-400">Control: </strong>
                      {h.controlMeasures}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Stops & Escape Routes */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-sky-400">
            Key Stops &amp; Time Points ({stops.length})
          </h3>
          {stops.length === 0 ? (
            <p className="text-xs text-slate-400 italic">No stops recorded.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {stops.map((s, idx) => {
                const meta = getStopMeta(s.stopType);
                return (
                  <div key={s.id} className="bg-slate-950 border border-slate-800 p-3 rounded-xl flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-2 min-w-0">
                      <span>{meta.icon}</span>
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{idx + 1}. {s.name}</p>
                        <p className="text-[10px] text-slate-400">{meta.label}</p>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-stagecoach-amber shrink-0">{s.dwellMinutes ?? 1} min</span>
                  </div>
                );
              })}
            </div>
          )}

          {escapeRoutes.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-yellow-400">
                Approved Alternative / Diversion Routes ({escapeRoutes.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {escapeRoutes.map((esc) => (
                  <div key={esc.id} className="bg-yellow-500/10 border border-yellow-400/40 p-3 rounded-xl flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-yellow-300 truncate">{esc.name}</p>
                      <p className="text-[10px] text-slate-400">{esc.reason || 'Road Closure Diversion'}</p>
                    </div>
                    <span className="font-mono font-bold text-yellow-300 shrink-0">{esc.distanceKm} km</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default function DriverBriefingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <p className="text-sm font-bold text-slate-300">Loading Route Briefing...</p>
        </div>
      }
    >
      <DriverBriefingContent />
    </Suspense>
  );
}
