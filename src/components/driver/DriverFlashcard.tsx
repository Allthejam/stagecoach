"use client";

import React, { useState } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { useFleetContext, VEHICLE_TYPE_LABELS } from '@/context/FleetContext';
import { StopType } from '@/types/route';
import { 
  AlertTriangle, 
  Printer, 
  MapPin, 
  ShieldCheck, 
  Bus, 
  CheckCircle2,
  RefreshCw,
  QrCode,
  X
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

export default function DriverFlashcard() {
  const { currentRoute, addDriverAcknowledgement } = useRouteContext();
  const { buses } = useFleetContext();
  const [driverName, setDriverName] = useState('');
  const [driverNumber, setDriverNumber] = useState('');
  const [lastSignedDriver, setLastSignedDriver] = useState<string | null>(null);
  const [showQrPosterModal, setShowQrPosterModal] = useState(false);
  const [posterNote, setPosterNote] = useState('');

  if (!currentRoute) return null;

  const trimmedNote = posterNote.trim();
  const qrTargetUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/briefing?routeId=${encodeURIComponent(currentRoute.id)}${
          trimmedNote ? `&note=${encodeURIComponent(trimmedNote)}` : ''
        }`
      : `/briefing?routeId=${encodeURIComponent(currentRoute.id)}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(qrTargetUrl)}`;
  const qrPosterImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrTargetUrl)}`;

  const handleAcknowledge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverName.trim()) return;
    addDriverAcknowledgement(driverName, driverNumber);
    setLastSignedDriver(
      driverNumber.trim() ? `${driverName.trim()} (#${driverNumber.trim()})` : driverName.trim()
    );
    setDriverName('');
    setDriverNumber('');
  };

  const stops = currentRoute.stops || [];
  const hazards = currentRoute.hazards || [];
  const vr = currentRoute.vehicleRestrictions;

  const recommendedBuses = buses.filter((b) => vr?.recommendedVehicleIds?.includes(b.id));
  const backupBuses = buses.filter((b) => vr?.backupVehicleIds?.includes(b.id));
  const recommendedTypes = vr?.recommendedVehicleTypes || [];
  const backupTypes = vr?.backupVehicleTypes || [];

  const statusText = (currentRoute.governance?.status || currentRoute.status || 'DRAFT')
    .toString()
    .replace(/_/g, ' ')
    .toUpperCase();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24 md:pb-12">
      
      {/* Top Action Bar */}
      <div className={`flex items-center justify-between gap-3 flex-wrap no-print ${showQrPosterModal ? 'hidden' : ''}`}>
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">Driver Cab Safety Flashcard</h2>
          <p className="text-xs sm:text-sm text-slate-500">Official Stagecoach Pre-Service Route Briefing Notice</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQrPosterModal(true)}
            className="inline-flex items-center px-4 py-2 bg-stagecoach-amber hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow-md transition-colors cursor-pointer"
          >
            <QrCode className="w-4 h-4 mr-1.5" />
            <span>Print Office QR Poster</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center px-4 py-2 bg-stagecoach-navy hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-md transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 mr-1.5" />
            <span>Print / Export Cab Notice</span>
          </button>
        </div>
      </div>

      {/* High-Contrast Driver Flashcard Card */}
      <div className={`bg-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-stagecoach-amber space-y-6 print:border-2 print:border-slate-900 print:rounded-xl print:p-4 print:shadow-none print:space-y-4 print:text-slate-900 print:bg-white ${showQrPosterModal ? 'no-print' : ''}`}>
        
        {/* Route Header */}
        <div className="print-avoid-break flex flex-wrap items-center justify-between gap-4 pb-5 border-b-2 border-slate-800 print:border-slate-300 print:pb-3">
          <div className="flex items-center space-x-4">
            <div className="w-16 h-16 rounded-2xl bg-stagecoach-amber text-slate-950 flex items-center justify-center font-black text-2xl sm:text-3xl shadow-xl px-2 print:shadow-none print:border print:border-slate-900">
              {currentRoute.routeNumber}
            </div>
            <div>
              <span className="text-xs uppercase font-extrabold tracking-widest text-stagecoach-amber print:text-slate-700">
                Stagecoach Safety Directorate
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-white print:text-slate-950 mt-0.5">
                {currentRoute.routeTitle}
              </h1>
              <p className="text-xs text-slate-400 print:text-slate-700 font-semibold mt-0.5">
                Depot: {currentRoute.depot} • Total Distance: {currentRoute.totalDistanceKm} km • Est. Time: {currentRoute.estimatedRunningTimeMin} min
              </p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-700 px-4 py-2.5 rounded-xl text-right print:bg-slate-100 print:border-slate-300">
            <div className="text-[10px] text-slate-400 print:text-slate-600 uppercase font-bold">RRA Status</div>
            <div className={`text-sm font-black ${
              statusText === 'APPROVED' ? 'text-emerald-400 print:text-emerald-800' : 'text-amber-400 print:text-amber-800'
            }`}>
              {statusText}
            </div>
            <div className="text-[10px] text-slate-400 print:text-slate-600">Review: {currentRoute.reviewDate}</div>
          </div>
        </div>

        {/* Critical Safety Rules Banner */}
        <div className="print-avoid-break bg-amber-500 text-slate-950 p-4 rounded-2xl font-bold flex items-start space-x-3 shadow-lg print:bg-amber-100 print:border-2 print:border-amber-500 print:shadow-none print:p-3">
          <AlertTriangle className="w-6 h-6 flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-xs uppercase tracking-wider font-black">Mandatory Driver Compliance</div>
            <p className="text-xs sm:text-sm mt-0.5 font-extrabold leading-snug">
              Strict adherence to advisory speed limits, center arch clearance markers, and mirrors at pedestrian pinch points.
            </p>
          </div>
        </div>

        {/* Entire-Route Control Measures (if set) */}
        {currentRoute.routeControlMeasures && (
          <div className="print-avoid-break bg-emerald-950/50 border border-emerald-500/40 rounded-2xl p-4 space-y-1 print:bg-emerald-50 print:border-emerald-400 print:text-slate-900">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400 print:text-emerald-800 flex items-center space-x-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Entire-Route Control Measures</span>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100 print:text-slate-900 font-semibold leading-relaxed whitespace-pre-line">
              {currentRoute.routeControlMeasures}
            </p>
          </div>
        )}

        {/* Cleared Fleet Vehicles & Allocation */}
        {(recommendedBuses.length > 0 || backupBuses.length > 0 || recommendedTypes.length > 0 || backupTypes.length > 0 || vr?.recommendedReason || vr?.backupReason) && (
          <div className="print-avoid-break space-y-3 pt-2">
            <h3 className="print-keep-with-next text-xs font-black uppercase tracking-wider text-slate-400 print:text-slate-800 flex items-center space-x-1.5">
              <Bus className="w-3.5 h-3.5 text-stagecoach-amber print:text-slate-800" />
              <span>Cleared Fleet & Vehicle Allocation</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Recommended Primary */}
              <div className="print-avoid-break bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 space-y-2 print:bg-emerald-50 print:border-emerald-400 print:text-slate-900">
                <div className="flex items-center space-x-1.5 text-xs font-black text-emerald-400 print:text-emerald-800 uppercase">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Recommended (Primary)</span>
                </div>
                {(recommendedTypes.length > 0 || recommendedBuses.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {recommendedTypes.map((t) => (
                      <span key={t} className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-500/30 print:bg-white print:text-emerald-900 print:border-emerald-400">
                        {VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t}
                      </span>
                    ))}
                    {recommendedBuses.map((b) => (
                      <span key={b.id} className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-600 text-white print:bg-emerald-700">
                        #{b.fleetNumber} ({b.registration})
                      </span>
                    ))}
                  </div>
                )}
                {vr?.recommendedReason && (
                  <p className="text-xs text-slate-300 print:text-slate-800 leading-relaxed">{vr.recommendedReason}</p>
                )}
              </div>

              {/* Backup 2nd Option */}
              {(backupBuses.length > 0 || backupTypes.length > 0 || vr?.backupReason) && (
                <div className="print-avoid-break bg-amber-950/30 border border-amber-500/40 rounded-2xl p-4 space-y-2 print:bg-amber-50 print:border-amber-400 print:text-slate-900">
                  <div className="flex items-center space-x-1.5 text-xs font-black text-amber-400 print:text-amber-800 uppercase">
                    <RefreshCw className="w-4 h-4" />
                    <span>Backup (2nd Option)</span>
                  </div>
                  {(backupTypes.length > 0 || backupBuses.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {backupTypes.map((t) => (
                        <span key={t} className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/30 print:bg-white print:text-amber-900 print:border-amber-400">
                          {VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t}
                        </span>
                      ))}
                      {backupBuses.map((b) => (
                        <span key={b.id} className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500 text-slate-950 print:bg-amber-200 print:border print:border-amber-500">
                          #{b.fleetNumber} ({b.registration})
                        </span>
                      ))}
                    </div>
                  )}
                  {vr?.backupReason && (
                    <p className="text-xs text-slate-300 print:text-slate-800 leading-relaxed">{vr.backupReason}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Top Route Hazards & Critical Action Points */}
        <div className="space-y-3">
          <h3 className="print-keep-with-next text-xs font-black uppercase tracking-wider text-slate-400 print:text-slate-900">
            Critical Corridor Hazards & Advisory Actions ({hazards.length})
          </h3>

          {hazards.length === 0 ? (
            <div className="print-avoid-break bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-xs text-slate-400 print:bg-slate-50 print:border-slate-300 print:text-slate-700 flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 print:text-emerald-700 shrink-0" />
              <span>No hazards logged on this route yet.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 print:gap-2.5">
              {hazards.map((hazard, idx) => (
                <div
                  key={hazard.id}
                  className="print-avoid-break bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 print:bg-slate-50 print:border-slate-300 print:text-slate-900 print:p-3 print:rounded-xl"
                >
                  <div className="flex items-start space-x-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-red-600/20 text-red-400 border border-red-500/30 flex items-center justify-center font-black text-sm flex-shrink-0 mt-0.5 print:bg-red-100 print:text-red-800 print:border-red-300">
                      {idx + 1}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-stagecoach-amber print:text-slate-800 uppercase">
                          {hazard.category}
                        </span>
                        <span className="text-[10px] font-black px-1.5 py-0.2 bg-red-500/20 text-red-300 border border-red-500/30 rounded print:bg-red-100 print:text-red-900 print:border-red-300">
                          Risk {hazard.residualScore || hazard.initialScore}
                        </span>
                        {hazard.direction === 'outbound' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded print:bg-blue-50 print:text-blue-900 print:border-blue-300">
                            ➡️ Outbound Only
                          </span>
                        )}
                        {hazard.direction === 'inbound' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded print:bg-indigo-50 print:text-indigo-900 print:border-indigo-300">
                            ⬅️ Inbound Only
                          </span>
                        )}
                        {hazard.coverageType === 'stretch' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-orange-500/20 text-orange-300 border border-orange-500/30 rounded print:bg-orange-50 print:text-orange-900 print:border-orange-300">
                            ↔️ Road Stretch
                          </span>
                        )}
                        {hazard.coverageType === 'entire_route' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded print:bg-purple-50 print:text-purple-900 print:border-purple-300">
                            🛣️ Entire Route
                          </span>
                        )}
                        {hazard.seasonality === 'winter_critical' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-sky-500/20 text-sky-300 border border-sky-500/30 rounded print:bg-sky-50 print:text-sky-900 print:border-sky-300">
                            ❄️ Winter Risk {hazard.winterScore || hazard.initialScore}
                          </span>
                        )}
                        {hazard.seasonality === 'summer_foliage' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded print:bg-emerald-50 print:text-emerald-900 print:border-emerald-300">
                            🌿 Summer Foliage
                          </span>
                        )}
                        {hazard.seasonality === 'wet_weather' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded print:bg-blue-50 print:text-blue-900 print:border-blue-300">
                            🌧️ Wet / Flood
                          </span>
                        )}
                        {hazard.weightLimitTonnes && (
                          <span className="text-[10px] font-black px-1.5 py-0.2 bg-amber-400 text-slate-950 rounded font-mono print:border print:border-amber-600">
                            MAX {hazard.weightLimitTonnes}T
                          </span>
                        )}
                        {hazard.speedLimitMph && (
                          <span className="text-[10px] font-black px-1.5 py-0.2 bg-white text-slate-900 rounded font-mono print:border print:border-slate-400">
                            MAX {hazard.speedLimitMph} MPH
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-white print:text-slate-950 mt-0.5">{hazard.title}</div>
                      <div className="text-xs text-slate-400 print:text-slate-700 flex items-center space-x-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-slate-500" />
                        <span>
                          {hazard.locationName}
                          {hazard.endLocationName ? ` → ${hazard.endLocationName}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="sm:max-w-xs w-full bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-xs text-slate-300 print:bg-white print:border-slate-300 print:text-slate-900">
                    <div className="text-[10px] font-bold text-emerald-400 print:text-emerald-800 uppercase mb-0.5">Action / Control:</div>
                    <p>{hazard.controlMeasures || hazard.controlMeasure || 'Proceed with caution.'}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Route Stops & Operational Timings */}
        <div className="space-y-3 pt-4 border-t border-slate-800 print:border-slate-300">
          <h3 className="print-keep-with-next text-xs font-black uppercase tracking-wider text-slate-400 print:text-slate-900">
            Route Stops, Temporary Works & Dwell Baselines ({stops.length})
          </h3>

          {stops.length === 0 ? (
            <div className="print-avoid-break bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-xs text-slate-400 print:bg-slate-50 print:border-slate-300 print:text-slate-700">
              No stops logged on this route yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 print:gap-2">
              {stops.map((stop, idx) => {
                const meta = getStopMeta(stop.stopType);
                const displayStopName = (stop.name || 'Route Stop').replace(/auto-detected\s*/gi, '').trim() || 'Route Stop';
                const displayStopNotes =
                  stop.notes && !/auto-detected vehicle stop during live drive/i.test(stop.notes)
                    ? stop.notes.replace(/auto-detected\s*/gi, '').trim()
                    : '';
                return (
                  <div
                    key={stop.id}
                    className="print-avoid-break bg-slate-900/60 border border-slate-800 p-3 rounded-xl flex items-center justify-between text-xs gap-2 print:bg-slate-50 print:border-slate-300 print:text-slate-900 print:p-2.5"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <span className="text-lg shrink-0">{meta.icon}</span>
                      <div className="min-w-0">
                        <p className="font-bold text-white print:text-slate-950 truncate">
                          {idx + 1}. {displayStopName}
                        </p>
                        <p className="text-[10px] text-slate-400 print:text-slate-600">{meta.label}</p>
                        {displayStopNotes && (
                          <p className="text-[10px] text-slate-500 print:text-slate-600 truncate italic">{displayStopNotes}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className="font-mono font-bold text-stagecoach-amber print:text-slate-900">{stop.dwellMinutes ?? 1} min</span>
                      <p className="text-[9px] text-slate-500 print:text-slate-600">Dwell</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Yellow Alternative / Diversion Routes (Road Closures) */}
        {(currentRoute.escapeRoutes && currentRoute.escapeRoutes.length > 0) && (
          <div className="print-avoid-break space-y-3 pt-4 border-t border-slate-800 print:border-slate-300">
            <h3 className="print-keep-with-next text-xs font-black uppercase tracking-wider text-yellow-400 print:text-amber-800">
              🟨 Approved Alternative / Diversion Routes ({currentRoute.escapeRoutes.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 print:gap-2">
              {currentRoute.escapeRoutes.map((esc) => (
                <div
                  key={esc.id}
                  className="print-avoid-break bg-yellow-500/10 border border-yellow-400/40 p-3.5 rounded-xl flex items-center justify-between text-xs gap-2 print:bg-amber-50 print:border-amber-400 print:text-slate-900"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-yellow-300 print:text-slate-950 truncate">{esc.name}</p>
                    <p className="text-[10px] text-slate-400 print:text-slate-700">{esc.reason || 'Road Closure Diversion'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-bold text-yellow-300 print:text-slate-950">{esc.distanceKm} km</span>
                    <p className="text-[10px] text-slate-400 print:text-slate-700">~{esc.estimatedExtraMinutes} min</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Flashcard Footer & Live QR Code */}
        <div className="print-avoid-break pt-4 border-t border-slate-800 print:border-slate-300 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400 print:text-slate-700">
          <div className="space-y-1">
            <div className="text-slate-300 print:text-slate-950 font-bold">Stagecoach Operational Safety Standard Operating Procedure (SOP-401)</div>
            <div>Report new roadworks or hazards immediately to Depot Controller.</div>
            <div>Scan QR code for live mobile route briefing & alternative routes.</div>
          </div>
          <div className="bg-white p-1.5 rounded-xl border border-slate-700 print:border-slate-900 shrink-0 flex flex-col items-center">
            <img src={qrImageUrl} alt="Route Flashcard QR" className="w-20 h-20" />
            <span className="text-[9px] font-black text-slate-900 mt-0.5">LIVE ROUTE QR</span>
          </div>
        </div>

      </div>

      {/* Driver Read & Understood Sign-Off Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 no-print">
        <div>
          <h3 className="text-sm font-black text-slate-900">Driver Briefing Acknowledgement ("Read & Understood")</h3>
          <p className="text-xs text-slate-500">
            Log driver sign-off confirming they have reviewed this Route Risk Assessment & Driver Cab Flashcard.
          </p>
        </div>

        <form onSubmit={handleAcknowledge} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            required
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            placeholder="Driver Full Name *"
            className="flex-1 min-w-[180px] px-3.5 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
          <input
            type="text"
            value={driverNumber}
            onChange={(e) => setDriverNumber(e.target.value)}
            placeholder="Employee / Licence # (Optional)"
            className="w-48 px-3.5 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow transition cursor-pointer"
          >
            ✅ Confirm Read & Understood
          </button>
        </form>

        {lastSignedDriver && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3 text-xs text-emerald-900 font-bold flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Recorded sign-off for <strong>{lastSignedDriver}</strong>. Next driver can sign above or scan the QR code.
            </span>
          </div>
        )}

        {(currentRoute.driverAcknowledgements && currentRoute.driverAcknowledgements.length > 0) && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">
              Signed Driver Briefings ({currentRoute.driverAcknowledgements.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
              {currentRoute.driverAcknowledgements.map((ack) => (
                <div key={ack.id} className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs flex items-center justify-between">
                  <div>
                    <strong className="text-slate-900">{ack.driverName}</strong>
                    {ack.driverNumber && <span className="text-slate-500 ml-1">(#{ack.driverNumber})</span>}
                  </div>
                  <span className="text-[10px] font-mono text-emerald-800">
                    {new Date(ack.acknowledgedAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Printable Office QR Poster Modal */}
      {showQrPosterModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden my-4 print:shadow-none print:border-none print:my-0">
            {/* Modal Controls (hidden on print) */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 no-print">
              <div className="flex items-center space-x-2.5">
                <QrCode className="w-5 h-5 text-stagecoach-amber" />
                <div>
                  <h3 className="text-sm font-black">Printable Office QR Briefing Poster</h3>
                  <p className="text-[11px] text-slate-400">Drivers scan without logging in to view RRA &amp; sign Read &amp; Understood</p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-stagecoach-amber hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Poster</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrPosterModal(false)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Additional Driver Info Input (hidden on print) */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-1.5 no-print">
              <label className="text-[11px] font-black uppercase text-slate-600 block">
                Additional Driver Info / Office Briefing Note (Optional — shown on poster &amp; scan page)
              </label>
              <textarea
                rows={2}
                value={posterNote}
                onChange={(e) => setPosterNote(e.target.value)}
                placeholder="e.g. All drivers on Route X99 must scan before departure. Watch for low bridge & temporary roadworks diversion."
                className="w-full text-xs p-2.5 border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
              />
            </div>

            {/* Printable A4 Poster Content */}
            <div className="p-6 sm:p-8 space-y-5 text-slate-900 bg-white">
              <div className="border-b-4 border-stagecoach-amber pb-4 flex items-center justify-between gap-4">
                <div className="flex items-center space-x-4">
                  <div className="w-20 h-20 rounded-2xl bg-slate-950 text-stagecoach-amber flex items-center justify-center font-black text-3xl px-2 shrink-0">
                    {currentRoute.routeNumber}
                  </div>
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 block">
                      Stagecoach Driver Route Briefing
                    </span>
                    <h2 className="text-2xl font-black text-slate-950 leading-tight">
                      {currentRoute.routeTitle}
                    </h2>
                    <p className="text-xs font-bold text-slate-600 mt-1">
                      Depot: {currentRoute.depot} • {currentRoute.totalDistanceKm} km • Est. {currentRoute.estimatedRunningTimeMin} min
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 border border-slate-300 rounded-xl px-3 py-2 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">RRA Status</div>
                  <div className="text-sm font-black text-slate-900">{statusText}</div>
                  <div className="text-[10px] text-slate-600">Review: {currentRoute.reviewDate}</div>
                </div>
              </div>

              {trimmedNote && (
                <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4">
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-900 mb-1">
                    Important Driver Notice
                  </div>
                  <p className="text-sm font-bold text-slate-900">{trimmedNote}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-slate-50 border border-slate-200 rounded-2xl p-5">
                <div className="flex flex-col items-center justify-center bg-white p-3 rounded-2xl border-2 border-slate-900 mx-auto">
                  <img src={qrPosterImageUrl} alt="Scan for Driver RRA Briefing" className="w-52 h-52" />
                  <span className="text-[11px] font-black text-slate-900 mt-1.5 tracking-wide">
                    SCAN FOR ROUTE {currentRoute.routeNumber} RRA
                  </span>
                </div>

                <div className="space-y-3 text-xs sm:text-sm">
                  <h3 className="text-base font-black text-slate-950">How to Acknowledge This Route:</h3>
                  <ol className="space-y-2 list-decimal list-inside font-semibold text-slate-800">
                    <li>Open your phone camera and scan this QR code.</li>
                    <li>No login or password is required — it opens Route {currentRoute.routeNumber} directly.</li>
                    <li>Read the hazards, vehicle clearance &amp; alternative routes.</li>
                    <li>Enter your <strong>Full Name</strong> and <strong>Employee Number</strong> to sign &quot;Read &amp; Understood&quot;.</li>
                  </ol>
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-1">
                    <div>
                      <strong>Logged Hazards:</strong> {hazards.length} • <strong>Stops:</strong> {stops.length} • <strong>Alternative Routes:</strong> {(currentRoute.escapeRoutes || []).length}
                    </div>
                    {vr?.notes && (
                      <div>
                        <strong>Depot Directive:</strong> {vr.notes}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
