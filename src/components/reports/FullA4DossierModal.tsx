"use client";

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouteContext } from '@/context/RouteContext';
import { useFleetContext, VEHICLE_TYPE_LABELS } from '@/context/FleetContext';
import { getRiskLevel, calculateRouteOverallRisk, detectAnyClearanceConflicts, calculateRouteBottleneckLimits } from '@/lib/calculations';
import { computeFiveYearRenewal } from '@/components/routes/RouteOverviewPanel';
import { StopType } from '@/types/route';
import RiskMatrix5x5 from '@/components/hazards/RiskMatrix5x5';
import {
  Printer,
  X,
  MapPin,
  AlertTriangle,
  ShieldCheck,
  Bus,
  CheckCircle2,
  RefreshCw,
  FileSignature,
} from 'lucide-react';

const DossierMapSnapshot = dynamic(() => import('./DossierMapSnapshot'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[640px] rounded-xl border-2 border-slate-300 bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-500">
      Preparing Route Map Snapshot...
    </div>
  ),
});

function cleanStopName(name: string): string {
  return (name || 'Route Stop')
    .replace(/auto-detected\s*/gi, '')
    .trim() || 'Route Stop';
}

function cleanStopNotes(notes?: string): string {
  if (!notes) return '';
  if (/auto-detected vehicle stop during live drive/i.test(notes)) {
    return '';
  }
  return notes.replace(/auto-detected\s*/gi, '').trim();
}

function getStopLabel(stopType: StopType): string {
  switch (stopType) {
    case 'main_stop_time_point':
      return 'Main Stop (Time Point)';
    case 'bus_stop_regular':
    case 'bus_stop':
      return 'Bus Stop';
    case 'popup_stop':
      return 'Pop-up Stop (Temp)';
    case 'junction':
      return 'Critical Junction';
    case 'roadworks_long_term':
    case 'roadworks':
      return 'Roadworks';
    case 'other':
    default:
      return 'Operational Stop';
  }
}

export default function FullA4DossierModal() {
  const { currentRoute, isDossierModalOpen, setIsDossierModalOpen } = useRouteContext();
  const { buses } = useFleetContext();

  useEffect(() => {
    if (isDossierModalOpen) {
      document.body.classList.add('dossier-print-mode');
    } else {
      document.body.classList.remove('dossier-print-mode');
    }
    return () => {
      document.body.classList.remove('dossier-print-mode');
    };
  }, [isDossierModalOpen]);

  if (!isDossierModalOpen || !currentRoute) return null;

  const stops = currentRoute.stops || [];
  const hazards = currentRoute.hazards || [];
  const escapeRoutes = currentRoute.escapeRoutes || [];
  const vr = currentRoute.vehicleRestrictions;
  const gov = currentRoute.governance;

  const totalDwellMin = stops.reduce((sum, s) => sum + (s.dwellMinutes ?? 1), 0);
  const totalDriveMin = Math.max(0, (currentRoute.estimatedRunningTimeMin || 0) - totalDwellMin);

  const recommendedBuses = buses.filter((b) => vr.recommendedVehicleIds?.includes(b.id));
  const backupBuses = buses.filter((b) => vr.backupVehicleIds?.includes(b.id));
  const recommendedTypes = vr.recommendedVehicleTypes || [];
  const backupTypes = vr.backupVehicleTypes || [];
  const routeOverallRisk = calculateRouteOverallRisk(hazards, currentRoute.totalDistanceKm);
  const anyConflicts = detectAnyClearanceConflicts(hazards, escapeRoutes);
  const bottleneck = calculateRouteBottleneckLimits(hazards, escapeRoutes);
  const anyLabel = vr.unlimitedClearance && anyConflicts.hasConflict ? 'ANY*' : 'ANY';
  const fiveYearRenewal = currentRoute.hs4RenewalDate || computeFiveYearRenewal(currentRoute.assessmentDate);
  const tt = currentRoute.indicativeTimetable;
  const hasTimetable = Boolean(
    tt && (tt.monday || tt.tuesday || tt.wednesday || tt.thursday || tt.friday || tt.saturday || tt.sunday || tt.notes)
  );

  const handlePrintNow = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[10055] bg-slate-900/95 overflow-y-auto print:static print:bg-white print:overflow-visible">
      {/* Top Floating Print Toolbar (hidden during actual print) */}
      <div className="no-print sticky top-0 z-50 bg-slate-950 border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-white shadow-xl">
        <div>
          <h2 className="text-sm sm:text-base font-black text-stagecoach-amber">
            Official A4 Compliance Dossier — Route {currentRoute.routeNumber}
          </h2>
          <p className="text-[11px] text-slate-400">
            Wait for both map snapshots to finish loading, then click Print / Save PDF (A4 Portrait, Background Graphics ON).
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handlePrintNow}
            className="inline-flex items-center space-x-2 px-5 py-2 bg-stagecoach-amber hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setIsDossierModalOpen(false)}
            className="inline-flex items-center space-x-1 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Printable A4 Document Container */}
      <div
        id="printable-a4-dossier"
        className="max-w-[900px] mx-auto my-6 bg-white text-slate-900 shadow-2xl print:shadow-none print:my-0 print:max-w-none print:w-full"
      >
        {/* ================= PAGE 0A: OFFICIAL HS4 ROUTE RISK ASSESSMENT CHECKLIST COVER ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-4 dossier-page-break">
          <div className="border-b-4 border-stagecoach-navy pb-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-black uppercase tracking-widest text-stagecoach-blue">
                HS4 (18a) • Mandatory Legal Compliance Cover
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight mt-0.5">
                ROUTE RISK ASSESSMENT CHECKLIST
              </h1>
            </div>
            <div className="text-right text-xs font-bold text-slate-700 bg-slate-100 px-3.5 py-2 rounded-xl border border-slate-300">
              <div>Route {currentRoute.routeNumber}</div>
              <div className="text-[11px] text-slate-500">{currentRoute.routeServiceType || 'Service Route'}</div>
            </div>
          </div>

          <div className="text-[11px] leading-relaxed text-slate-800 space-y-2.5 bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5">
            <p>
              This checklist is designed to be a guide to indicate the areas you should look at when trying to identify the hazards associated with routes, and to assist in assessing whether existing precautions are adequate or need to be improved. The checklist is not exhaustive but provides an outline of the sort of things you should be looking for and the arrangements which need to be put in place to ensure the safety of both drivers, passengers and other road users.
            </p>
            <p className="font-bold text-slate-900">
              Every route must be risk assessed prior to a route being allocated for service. Route Risk Assessments are required for each of the following –
            </p>
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-bold text-slate-900">
              {(['Service Route', 'School Contract', 'Other Contract Route', 'Engineering Test Route'] as const).map((rt) => {
                const isSelected = (currentRoute.routeServiceType || 'Service Route') === rt;
                return (
                  <li
                    key={rt}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                      isSelected
                        ? 'bg-stagecoach-navy text-stagecoach-amber border-stagecoach-navy font-black'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {isSelected ? '✓ ' : '➢ '}
                    {rt}
                  </li>
                );
              })}
            </ul>
            <p>
              HS4 (route risk assessment checklist) must be completed within a maximum of one week of the commencement of the service. It is acceptable to carry out a desktop assessment or have a car drive around the route to identify potential hazards if the route is undertaken at very short notice. The HS4 will still need to be completed within the first week of operation.
            </p>
            <p>
              By the end of the following period a pictorial route risk assessment must be completed. This pictorial assessment should clearly identify the significant risks on the route and provide the driver with details of the risks and the actions required to reduce these risks. An example of the minimum requirement for the pictorial format route assessment (Route Risk Assessment Example EX1) and guidance on the route risk assessment procedure are available on the H&amp;S Intranet site.
            </p>
            <p>
              Route Risk Assessments are to be made available to all members of staff who are to drive or manage/supervise the service/route.
            </p>
            <p>
              This route risk assessment checklist and its associated Pictorial Route Risk Assessment must be reviewed during the quarterly H&amp;S meetings until all issues have been resolved/completed. Once all actions have been completed the Route Risk Assessment Checklist and Pictorial Route Risk Assessment must be reviewed every <strong>12 months</strong>, or sooner if any significant changes to the route or following a serious accident that identifies the potential previous hazards that need to be included within the route assessment. All route risk assessment reviews must be recorded on the route&apos;s Risk Assessment review sheet – <strong>HS43</strong>.
            </p>
            <p className="font-semibold text-slate-900">
              Every <strong>5 years</strong> a new Route Risk Assessment Checklist (HS4) must be completed for each route. Any actions required must be listed in the &apos;actions required&apos; column, together with the target date for completion.
            </p>
          </div>
        </section>

        {/* ================= PAGE 0B: HS4 ROUTE & VEHICLE ALLOCATION TABLE ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-5 dossier-page-break">
          <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-stagecoach-blue">
                HS4 (18a) • Route Identification &amp; Vehicle Allocation Schedule
              </div>
              <h2 className="text-xl font-black text-slate-950">
                Route {currentRoute.routeNumber} — {currentRoute.routeTitle}
              </h2>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-lg bg-slate-100 border border-slate-300">
              {currentRoute.routeServiceType || 'Service Route'}
            </span>
          </div>

          <div className="border-2 border-slate-900 rounded-xl overflow-hidden text-xs dossier-avoid-break">
            <div className="grid grid-cols-2 border-b border-slate-900 bg-slate-100">
              <div className="p-2.5 border-r border-slate-900 font-black">
                Company – {currentRoute.operatingCompany || 'Stagecoach'}
              </div>
              <div className="p-2.5 font-black">
                Date – {currentRoute.assessmentDate}
              </div>
            </div>
            <div className="grid grid-cols-2 border-b border-slate-900">
              <div className="p-2.5 border-r border-slate-900 font-bold">
                Depot – {currentRoute.depot}
              </div>
              <div className="p-2.5 font-bold">
                Route Type – {currentRoute.routeServiceType || 'Service Route'}
              </div>
            </div>
            <div className="grid grid-cols-2 border-b border-slate-900 bg-slate-50">
              <div className="p-2.5 border-r border-slate-900 font-bold">
                Route Number – {currentRoute.routeNumber} ({currentRoute.routeTitle})
              </div>
              <div className="p-2.5 font-bold">
                12-Month Review (HS43): {currentRoute.reviewDate} • 5-Year HS4 Renewal: {fiveYearRenewal || '—'}
              </div>
            </div>
            <div className="p-3 border-b border-slate-900 space-y-1">
              <div className="font-black text-slate-900">
                Vehicles to be allocated to this route –{' '}
                {vr.unlimitedClearance && !bottleneck.hasBottleneck
                  ? 'Any (Unrestricted Road Corridor)'
                  : recommendedBuses.length > 0 || recommendedTypes.length > 0
                  ? [
                      ...recommendedTypes.map((t) => VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t),
                      ...recommendedBuses.map((b) => `#${b.fleetNumber} (${b.makeModel})`),
                    ].join(', ')
                  : `Vehicles within Max H: ${vr.maxVehicleHeightM ?? 4.4}m, W: ${vr.maxVehicleWidthM ?? 2.55}m, L: ${vr.maxVehicleLengthM ?? 15.0}m`}
              </div>
              {bottleneck.hasBottleneck && (
                <div className="text-[11px] font-bold text-red-700">
                  Note (Bottleneck / Alternative Route Ceiling): {bottleneck.summaryItems.join(' • ')}
                </div>
              )}
            </div>
            <div className="p-3 space-y-1 bg-red-50/40">
              <div className="font-black text-slate-900">
                Vehicles NOT to be allocated to this route –{' '}
                {anyConflicts.hasConflict
                  ? anyConflicts.conflictReasons.join('; ')
                  : vr.unlimitedClearance
                  ? 'Nil (No logged vehicle prohibitions)'
                  : `Any vehicle exceeding H: ${vr.maxVehicleHeightM ?? 4.4}m, W: ${vr.maxVehicleWidthM ?? 2.55}m, L: ${vr.maxVehicleLengthM ?? 15.0}m`}
              </div>
            </div>
          </div>
        </section>

        {/* ================= PAGE 1: COVER & EXECUTIVE SUMMARY ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-4 dossier-page-break">
          <div className="border-b-4 border-stagecoach-amber pb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-black uppercase tracking-widest text-stagecoach-blue">
                Stagecoach Operations • Health & Safety Compliance Dossier
              </div>
              <h1 className="text-3xl font-black text-slate-900 mt-1">
                Route {currentRoute.routeNumber}: {currentRoute.routeTitle}
              </h1>
              <p className="text-sm text-slate-600 font-semibold mt-1">
                Operating Region: {currentRoute.region} • Depot: {currentRoute.depot} •{' '}
                <span className="text-stagecoach-blue font-black">
                  {currentRoute.routeServiceType || 'Service Route'}
                </span>
              </p>
            </div>
            <div className="bg-slate-900 text-white px-5 py-3 rounded-2xl text-right space-y-1">
              <div className="text-[10px] uppercase font-bold text-slate-400">Assessment Status</div>
              <div className="text-lg font-black text-stagecoach-amber">
                {(gov?.status || currentRoute.status || 'DRAFT').toString().replace(/_/g, ' ').toUpperCase()}
              </div>
              {hazards.length > 0 && (
                <div className="text-xs font-black text-white">
                  Route Risk: {routeOverallRisk.overallScore}/25 ({routeOverallRisk.riskInfo.level})
                </div>
              )}
              <div className="text-[11px] text-slate-300">ID: {currentRoute.id}</div>
            </div>
          </div>

          {/* Assessment Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Lead Assessor</span>
              <strong className="text-sm text-slate-900">{currentRoute.assessorName}</strong>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Assessment Date</span>
              <strong className="text-sm text-slate-900">{currentRoute.assessmentDate}</strong>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Annual Review Due</span>
              <strong className="text-sm text-slate-900">{currentRoute.reviewDate}</strong>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Last Updated</span>
              <strong className="text-sm text-slate-900">{currentRoute.updatedAt?.split('T')[0]}</strong>
            </div>
          </div>

          {/* Route Summary / Operational Purpose (HS4) */}
          {currentRoute.routeSummary && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-stagecoach-blue block mb-1">
                Route Summary &amp; Operational Context ({currentRoute.routeServiceType || 'Service Route'})
              </span>
              <p className="text-slate-800 font-medium leading-relaxed whitespace-pre-line">{currentRoute.routeSummary}</p>
            </div>
          )}

          {/* Entire-Route Control Measures */}
          {currentRoute.routeControlMeasures && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 block mb-1">
                Mandatory Entire-Route Control Measures
              </span>
              <p className="text-slate-800 font-semibold leading-relaxed whitespace-pre-line">
                {currentRoute.routeControlMeasures}
              </p>
            </div>
          )}

          {/* Notes From RRA Assessor */}
          {currentRoute.assessorOverviewNotes && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 block mb-1">
                Notes From RRA Assessor
              </span>
              <p className="text-slate-800 font-medium leading-relaxed whitespace-pre-line">
                {currentRoute.assessorOverviewNotes}
              </p>
            </div>
          )}

          {/* 7-Day Indicative Timetable Guide */}
          {hasTimetable && tt && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                  Indicative Start Times From 1st Time Point (7-Day Guide)
                </span>
                {tt.notes && <span className="text-[10px] font-semibold text-slate-500">{tt.notes}</span>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  ['Mon', tt.monday],
                  ['Tue', tt.tuesday],
                  ['Wed', tt.wednesday],
                  ['Thu', tt.thursday],
                  ['Fri', tt.friday],
                  ['Sat', tt.saturday],
                  ['Sun', tt.sunday],
                ] as [string, string | undefined][]).map(([dayLabel, times]) => (
                  <div key={dayLabel} className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="text-[9px] font-black uppercase text-slate-500 block">{dayLabel}</span>
                    <span className="font-semibold text-slate-900">{times?.trim() || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Operational Metrics */}
          <div>
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
              Route Operational Metrics & Timings
            </h2>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] text-slate-500 block">Distance</span>
                <strong className="text-base font-black text-stagecoach-navy">{currentRoute.totalDistanceKm} km</strong>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] text-slate-500 block">Driving Time</span>
                <strong className="text-base font-black text-stagecoach-blue">{totalDriveMin} min</strong>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <span className="text-[10px] text-amber-800 block">Dwell Time</span>
                <strong className="text-base font-black text-amber-700">{totalDwellMin} min</strong>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <span className="text-[10px] text-emerald-800 block">Total Cycle</span>
                <strong className="text-base font-black text-emerald-700">{currentRoute.estimatedRunningTimeMin} min</strong>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] text-slate-500 block">Stops / Points</span>
                <strong className="text-base font-black text-slate-900">{stops.length}</strong>
              </div>
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                <span className="text-[10px] text-red-700 block">Logged Hazards</span>
                <strong className="text-base font-black text-red-700">{hazards.length}</strong>
              </div>
            </div>
          </div>

          {/* Dimensional Clearance Limits Summary */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl space-y-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-stagecoach-amber">
              Route Dimensional Clearance Limits
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Max Height</span>
                <strong className="text-base font-black text-white">
                  {vr.unlimitedClearance ? anyLabel : `${vr.maxVehicleHeightM ?? 4.4} m`}
                </strong>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Max Width</span>
                <strong className="text-base font-black text-amber-300">
                  {vr.unlimitedClearance ? anyLabel : `${vr.maxVehicleWidthM ?? 2.55} m`}
                </strong>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Max Length</span>
                <strong className="text-base font-black text-sky-300">
                  {vr.unlimitedClearance ? anyLabel : `${vr.maxVehicleLengthM ?? 15.0} m`}
                </strong>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Min Turning Radius</span>
                <strong className="text-base font-black text-white">
                  {vr.unlimitedClearance ? anyLabel : `${vr.minTurningRadiusM ?? 12.5} m`}
                </strong>
              </div>
            </div>
            {vr.unlimitedClearance && anyConflicts.hasConflict && (
              <p className="text-[11px] text-amber-300 font-semibold">
                * Unrestricted road corridor except for specific hazard prohibitions / bridge weight limits logged in Section 3.
              </p>
            )}
          </div>

          {/* Dossier Contents Index */}
          <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50 text-xs space-y-1.5">
            <div className="font-black uppercase text-slate-700 mb-2">Dossier Sections Included</div>
            <div>1. Map View 1 — Primary Route & Alternative / Diversion Corridor</div>
            <div>2. Map View 2 — Full Operational Map (Route, Stops & Geotagged Hazards)</div>
            <div>3. 5×5 HSE Risk Matrix & Complete Hazard Register ({hazards.length} Hazards)</div>
            <div>3B. HS4 Pictorial Route Risk Assessment (Image • Location • Hazard • Action Required)</div>
            <div>4. Approved Fleet Vehicles, Classes & Dimensional Clearances</div>
            <div>5. Route Stops, Timing Points & Dwell Baselines ({stops.length} Points)</div>
            <div>6. Driver Cab Safety Flashcard & Approved Alternative Routes ({escapeRoutes.length})</div>
            <div>7. Formal Governance Sign-Off & Legal Audit Signatures</div>
          </div>
        </section>

        {/* ================= PAGE 2: MAP 1 — ROUTE & ESCAPE ROUTE ONLY ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-3 dossier-page-break">
          <div className="flex items-center justify-between border-b-2 border-slate-200 pb-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-stagecoach-blue">
                Map Exhibit 1 of 2
              </span>
              <h2 className="text-xl font-black text-slate-900">
                Primary Route & Alternative / Diversion Corridor
              </h2>
            </div>
            <div className="text-xs font-bold text-slate-600">
              Route {currentRoute.routeNumber} • {currentRoute.totalDistanceKm} km
            </div>
          </div>

          <DossierMapSnapshot route={currentRoute} mode="route_only" />

          <div className="flex flex-wrap items-center gap-4 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
            <span className="flex items-center space-x-1.5 font-bold">
              <span className="w-5 h-1.5 bg-[#002D62] inline-block rounded"></span>
              <span>Main Route Corridor</span>
            </span>
            <span className="flex items-center space-x-1.5 font-bold">
              <span className="w-5 h-1.5 bg-yellow-400 border border-slate-900 inline-block rounded"></span>
              <span>Alternative / Diversion Route ({escapeRoutes.length})</span>
            </span>
            <span className="flex items-center space-x-1.5 font-bold">
              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
              <span>Route Start</span>
            </span>
            <span className="flex items-center space-x-1.5 font-bold">
              <span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span>
              <span>Route End</span>
            </span>
          </div>
        </section>

        {/* ================= PAGE 3: MAP 2 — FULL OPERATIONAL (STOPS & HAZARDS) ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-3 dossier-page-break">
          <div className="flex items-center justify-between border-b-2 border-slate-200 pb-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-red-700">
                Map Exhibit 2 of 2
              </span>
              <h2 className="text-xl font-black text-slate-900">
                Full Operational Map — Route, Stops & Hazards
              </h2>
            </div>
            <div className="text-xs font-bold text-slate-600">
              {stops.length} Stops • {hazards.length} Hazards
            </div>
          </div>

          <DossierMapSnapshot route={currentRoute} mode="full_operational" />

          <div className="flex flex-wrap items-center gap-4 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
            <span className="font-bold">⏱️ Time Point</span>
            <span className="font-bold">🚏 Bus Stop</span>
            <span className="font-bold">🚦 Junction</span>
            <span className="font-bold">🚧 Roadworks</span>
            <span className="font-bold">📍 Operational Stop</span>
            <span className="font-bold text-red-700">🔴 Numbered Hazard (!1, !2...)</span>
          </div>
        </section>

        {/* ================= PAGES 4+: 5x5 MATRIX & HAZARD REGISTER ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-6 dossier-page-break">
          <div className="border-b-2 border-slate-200 pb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-red-700">
              Section 3 • HSE Risk Assessment
            </span>
            <h2 className="text-xl font-black text-slate-900">
              5×5 Risk Matrix & Complete Hazard Register ({hazards.length})
            </h2>
          </div>

          <div className="dossier-avoid-break">
            <RiskMatrix5x5 hazards={hazards} totalDistanceKm={currentRoute.totalDistanceKm} />
          </div>

          {hazards.length === 0 ? (
            <div className="p-6 border border-slate-200 rounded-xl text-xs text-slate-500">
              No hazards logged on this route.
            </div>
          ) : (
            <div className="space-y-4">
              {hazards.map((h, idx) => {
                const resRisk = getRiskLevel(h.residualScore);
                return (
                  <div
                    key={h.id}
                    className="dossier-avoid-break border-2 border-slate-200 rounded-2xl p-4 space-y-3 bg-white"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-stagecoach-amber text-[10px] font-black">
                            HAZARD #{idx + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-bold">
                            {h.category}
                          </span>
                          {h.direction === 'outbound' && (
                            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                              ➡️ Outbound Only
                            </span>
                          )}
                          {h.direction === 'inbound' && (
                            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                              ⬅️ Inbound Only
                            </span>
                          )}
                          {h.coverageType === 'stretch' && (
                            <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
                              ↔️ Road Stretch
                            </span>
                          )}
                          {h.coverageType === 'entire_route' && (
                            <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                              🛣️ Entire Route
                            </span>
                          )}
                          {h.seasonality === 'winter_critical' && (
                            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold">
                              ❄️ Winter Risk: {h.winterScore || h.initialScore}
                            </span>
                          )}
                          {h.weightLimitTonnes && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                              ⚖️ Max {h.weightLimitTonnes}t
                            </span>
                          )}
                          {h.speedLimitMph && (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-black">
                              MAX {h.speedLimitMph} MPH
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-black text-slate-900 mt-1">{h.title}</h3>
                        <p className="text-xs text-slate-600">
                          📍 {h.locationName}{h.endLocationName ? ` → ${h.endLocationName}` : ''} ({h.lat.toFixed(5)}, {h.lng.toFixed(5)})
                        </p>
                      </div>

                      <div className="text-right text-xs space-y-1">
                        <div className="text-[10px] text-red-700 font-bold">No Controls: {h.initialScore}/25 ({h.severity}×{h.likelihood})</div>
                        <span className={`inline-block px-2.5 py-0.5 rounded font-black text-[11px] ${resRisk.badgeClass}`}>
                          After Controls: {h.residualScore}/25 ({resRisk.level})
                        </span>
                        <div className={`text-[10px] font-black ${h.alarpConfirmed ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {h.alarpConfirmed ? '✓ ALARP Confirmed' : 'ALARP Pending'}
                        </div>
                      </div>
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs">
                      <strong className="text-emerald-900 uppercase text-[10px] block mb-0.5">
                        Mandatory Control Measures:
                      </strong>
                      <span className="text-slate-800 font-medium whitespace-pre-line">{h.controlMeasures || h.controlMeasure}</span>
                    </div>

                    {h.vehicleRestrictions && h.vehicleRestrictions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {h.vehicleRestrictions.map((r, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold">
                            ⚠️ {r}
                          </span>
                        ))}
                      </div>
                    )}

                    {h.assessorNotes && (
                      <div className="text-[11px] text-slate-600 italic">
                        <strong>Assessor Notes:</strong> {h.assessorNotes}
                      </div>
                    )}

                    {h.photos && h.photos.length > 0 && (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {h.photos.map((src, pIdx) => (
                          <img
                            key={pIdx}
                            src={src}
                            alt={`Hazard ${idx + 1} Photo ${pIdx + 1}`}
                            className="w-full h-28 object-cover rounded-lg border border-slate-200"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ================= SECTION 3B: HS4 PICTORIAL ROUTE RISK ASSESSMENT ================= */}
        {hazards.length > 0 && (
          <section className="p-6 sm:p-8 print:p-4 space-y-4 dossier-page-break">
            <div className="border-b-2 border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-stagecoach-blue">
                  Section 3B • Pictorial Route Risk Assessment (HS4 Format)
                </span>
                <h2 className="text-xl font-black text-slate-900">
                  Route {currentRoute.routeNumber} — Pictorial Hazard &amp; Control Schedule
                </h2>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                {currentRoute.routeServiceType || 'Service Route'}
              </span>
            </div>

            {escapeRoutes.some(
              (alt) => alt.maxVehicleLengthM || alt.maxVehicleWidthM || alt.maxVehicleHeightM || alt.weightLimitTonnes
            ) && (
              <div className="bg-red-50 border-2 border-red-300 rounded-xl p-3 text-xs text-red-900 font-bold">
                ⚠️ ALTERNATIVE / DIVERSION ROUTE RESTRICTIONS:{' '}
                {escapeRoutes
                  .filter(
                    (alt) =>
                      alt.maxVehicleLengthM || alt.maxVehicleWidthM || alt.maxVehicleHeightM || alt.weightLimitTonnes
                  )
                  .map(
                    (alt) =>
                      `${alt.name} (${[
                        alt.maxVehicleHeightM ? `Max H: ${alt.maxVehicleHeightM}m` : '',
                        alt.maxVehicleWidthM ? `Max W: ${alt.maxVehicleWidthM}m` : '',
                        alt.maxVehicleLengthM ? `Max L: ${alt.maxVehicleLengthM}m` : '',
                        alt.weightLimitTonnes ? `Max Wt: ${alt.weightLimitTonnes}t` : '',
                      ]
                        .filter(Boolean)
                        .join(', ')})`
                  )
                  .join(' • ')}
              </div>
            )}

            <div className="border border-slate-300 rounded-xl overflow-hidden">
              {/* Table Header */}
              <div className="grid grid-cols-12 bg-slate-900 text-white text-[11px] font-black uppercase tracking-wider">
                <div className="col-span-3 p-2.5 border-r border-slate-700">Image</div>
                <div className="col-span-2 p-2.5 border-r border-slate-700">Location</div>
                <div className="col-span-3 p-2.5 border-r border-slate-700">Hazard &amp; Risk</div>
                <div className="col-span-4 p-2.5">Action Required (Controls)</div>
              </div>

              {/* Rows — each row locked with dossier-avoid-break so photos/text never split across pages */}
              {hazards.map((h, idx) => {
                const resRisk = getRiskLevel(h.residualScore);
                return (
                  <div
                    key={`pic-${h.id}`}
                    className="grid grid-cols-12 border-t border-slate-300 text-xs dossier-avoid-break bg-white"
                  >
                    <div className="col-span-3 p-2.5 border-r border-slate-200 space-y-1.5">
                      {h.photos && h.photos.length > 0 ? (
                        h.photos.slice(0, 2).map((src, pIdx) => (
                          <img
                            key={pIdx}
                            src={src}
                            alt={`${h.title} Photo ${pIdx + 1}`}
                            className="w-full h-24 object-cover rounded border border-slate-200"
                          />
                        ))
                      ) : (
                        <div className="w-full h-20 rounded border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[10px] text-slate-400 text-center p-2">
                          <span>No survey photo</span>
                          <span className="font-mono text-[9px]">
                            {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="col-span-2 p-2.5 border-r border-slate-200 font-bold text-slate-900 space-y-1">
                      <div>
                        #{idx + 1} {h.locationName}
                        {h.endLocationName ? ` → ${h.endLocationName}` : ''}
                      </div>
                      {h.direction && h.direction !== 'both' && (
                        <div className="text-[10px] text-blue-700 font-semibold uppercase">
                          {h.direction} only
                        </div>
                      )}
                    </div>

                    <div className="col-span-3 p-2.5 border-r border-slate-200 space-y-1">
                      <div className="text-[10px] font-black uppercase text-slate-500">{h.category}</div>
                      <div className="font-bold text-slate-900">{h.title}</div>
                      <div className="text-[10px] font-bold text-slate-700">
                        No Controls: <span className="text-red-700">{h.initialScore}</span> → After Controls:{' '}
                        <span className={`px-1 rounded ${resRisk.badgeClass}`}>{h.residualScore}</span>
                      </div>
                      <div className={`text-[10px] font-black ${h.alarpConfirmed ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {h.alarpConfirmed ? '✓ ALARP Confirmed' : 'ALARP Pending'}
                      </div>
                    </div>

                    <div className="col-span-4 p-2.5 text-slate-800 space-y-1">
                      <p className="font-medium leading-snug whitespace-pre-line">{h.controlMeasures || h.controlMeasure}</p>
                      {(h.speedLimitMph || h.weightLimitTonnes || h.maxVehicleLengthM || h.maxVehicleWidthM) && (
                        <div className="text-[10px] font-black text-red-700 pt-1">
                          {[
                            h.speedLimitMph ? `MAX ${h.speedLimitMph} MPH` : '',
                            h.weightLimitTonnes ? `MAX ${h.weightLimitTonnes}t` : '',
                            h.maxVehicleLengthM ? `MAX ${h.maxVehicleLengthM}m LEN` : '',
                            h.maxVehicleWidthM ? `MAX ${h.maxVehicleWidthM}m WID` : '',
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= APPROVED FLEET ONLY ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-5 dossier-page-break">
          <div className="border-b-2 border-slate-200 pb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-stagecoach-blue">
              Section 4 • Approved Fleet Allocation & Dimensional Clearances
            </span>
            <h2 className="text-xl font-black text-slate-900">
              Approved Buses & Vehicle Classes Only
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs bg-slate-900 text-white p-3.5 rounded-xl">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Max Height</span>
              <strong className="font-black text-white">
                {vr.unlimitedClearance ? anyLabel : `${vr.maxVehicleHeightM ?? 4.4} m`}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Max Width</span>
              <strong className="font-black text-amber-300">
                {vr.unlimitedClearance ? anyLabel : `${vr.maxVehicleWidthM ?? 2.55} m`}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Max Length</span>
              <strong className="font-black text-sky-300">
                {vr.unlimitedClearance ? anyLabel : `${vr.maxVehicleLengthM ?? 15.0} m`}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Min Turning Radius</span>
              <strong className="font-black text-white">
                {vr.unlimitedClearance ? anyLabel : `${vr.minTurningRadiusM ?? 12.5} m`}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Recommended Primary */}
            <div className="border-2 border-emerald-300 bg-emerald-50/40 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center space-x-2 text-xs font-black uppercase text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Recommended (Primary Approved)</span>
              </div>

              {recommendedTypes.length === 0 && recommendedBuses.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No primary vehicle classes or buses selected yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {recommendedTypes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {recommendedTypes.map((t) => (
                        <span key={t} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold">
                          {VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t}
                        </span>
                      ))}
                    </div>
                  )}
                  {recommendedBuses.map((b) => (
                    <div key={b.id} className="p-2 bg-white border border-emerald-200 rounded-lg text-xs flex justify-between">
                      <strong>#{b.fleetNumber} ({b.registration}) — {b.makeModel}</strong>
                      <span className="font-mono text-slate-600">H:{b.heightM}m W:{b.widthM}m L:{b.lengthM}m</span>
                    </div>
                  ))}
                </div>
              )}

              {vr.recommendedReason && (
                <div className="text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-emerald-200">
                  <strong className="block text-[10px] uppercase text-emerald-800">Justification:</strong>
                  {vr.recommendedReason}
                </div>
              )}
            </div>

            {/* Backup 2nd Option */}
            <div className="border-2 border-amber-300 bg-amber-50/40 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center space-x-2 text-xs font-black uppercase text-amber-900">
                <RefreshCw className="w-4 h-4 text-amber-600" />
                <span>Backup (2nd Option Permitted)</span>
              </div>

              {backupTypes.length === 0 && backupBuses.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No backup vehicles selected.</p>
              ) : (
                <div className="space-y-1.5">
                  {backupTypes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {backupTypes.map((t) => (
                        <span key={t} className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-xs font-bold">
                          {VEHICLE_TYPE_LABELS[t as keyof typeof VEHICLE_TYPE_LABELS]?.label || t}
                        </span>
                      ))}
                    </div>
                  )}
                  {backupBuses.map((b) => (
                    <div key={b.id} className="p-2 bg-white border border-amber-200 rounded-lg text-xs flex justify-between">
                      <strong>#{b.fleetNumber} ({b.registration}) — {b.makeModel}</strong>
                      <span className="font-mono text-slate-600">H:{b.heightM}m W:{b.widthM}m L:{b.lengthM}m</span>
                    </div>
                  ))}
                </div>
              )}

              {vr.backupReason && (
                <div className="text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-amber-200">
                  <strong className="block text-[10px] uppercase text-amber-800">Backup Conditions:</strong>
                  {vr.backupReason}
                </div>
              )}
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <strong className="uppercase text-[10px] text-slate-500 block mb-1">
              Depot Engineering Allocation Directive
            </strong>
            <p className="text-slate-800 font-medium">
              {vr.notes || 'All approved depot vehicles permitted pending regular maintenance checks.'}
            </p>
          </div>
        </section>

        {/* ================= ROUTE STOPS & DETECTED POINTS (CLEANED LABELS) ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-4 dossier-page-break">
          <div className="border-b-2 border-slate-200 pb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-stagecoach-blue">
              Section 5 • Route Timing Points & Stops
            </span>
            <h2 className="text-xl font-black text-slate-900">
              Route Stops, Junctions & Dwell Baselines ({stops.length})
            </h2>
          </div>

          {stops.length === 0 ? (
            <p className="text-xs text-slate-500">No stops recorded on this route.</p>
          ) : (
            <div className="space-y-2">
              {stops.map((stop, idx) => {
                const cleanedName = cleanStopName(stop.name);
                const cleanedNotes = cleanStopNotes(stop.notes);
                return (
                  <div
                    key={stop.id}
                    className="dossier-avoid-break flex items-center justify-between gap-3 p-3 border border-slate-200 rounded-xl bg-slate-50 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">
                        {idx + 1}. {cleanedName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {getStopLabel(stop.stopType)} • GPS: {stop.lat.toFixed(5)}, {stop.lng.toFixed(5)}
                      </div>
                      {cleanedNotes && (
                        <div className="text-[11px] text-slate-600 italic mt-0.5">{cleanedNotes}</div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-stagecoach-amber font-mono font-bold">
                        {stop.dwellMinutes ?? 1} min
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ================= SECTION 3B: HS4 PICTORIAL ROUTE RISK ASSESSMENT ================= */}
        {hazards.length > 0 && (
          <section className="p-6 sm:p-8 print:p-4 space-y-4 dossier-page-break">
            <div className="border-b-2 border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-stagecoach-blue">
                  Section 3B • Pictorial Route Risk Assessment (HS4 Format)
                </span>
                <h2 className="text-xl font-black text-slate-900">
                  Route {currentRoute.routeNumber} — Pictorial Hazard &amp; Control Schedule
                </h2>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                {currentRoute.routeServiceType || 'Service Route'}
              </span>
            </div>

            {escapeRoutes.some(
              (alt) => alt.maxVehicleLengthM || alt.maxVehicleWidthM || alt.maxVehicleHeightM || alt.weightLimitTonnes
            ) && (
              <div className="bg-red-50 border-2 border-red-300 rounded-xl p-3 text-xs text-red-900 font-bold">
                ⚠️ ALTERNATIVE / DIVERSION ROUTE RESTRICTIONS:{' '}
                {escapeRoutes
                  .filter(
                    (alt) =>
                      alt.maxVehicleLengthM || alt.maxVehicleWidthM || alt.maxVehicleHeightM || alt.weightLimitTonnes
                  )
                  .map(
                    (alt) =>
                      `${alt.name} (${[
                        alt.maxVehicleHeightM ? `Max H: ${alt.maxVehicleHeightM}m` : '',
                        alt.maxVehicleWidthM ? `Max W: ${alt.maxVehicleWidthM}m` : '',
                        alt.maxVehicleLengthM ? `Max L: ${alt.maxVehicleLengthM}m` : '',
                        alt.weightLimitTonnes ? `Max Wt: ${alt.weightLimitTonnes}t` : '',
                      ]
                        .filter(Boolean)
                        .join(', ')})`
                  )
                  .join(' • ')}
              </div>
            )}

            <div className="border border-slate-300 rounded-xl overflow-hidden">
              {/* Table Header */}
              <div className="grid grid-cols-12 bg-slate-900 text-white text-[11px] font-black uppercase tracking-wider">
                <div className="col-span-3 p-2.5 border-r border-slate-700">Image</div>
                <div className="col-span-2 p-2.5 border-r border-slate-700">Location</div>
                <div className="col-span-3 p-2.5 border-r border-slate-700">Hazard &amp; Risk</div>
                <div className="col-span-4 p-2.5">Action Required (Controls)</div>
              </div>

              {/* Rows — each row locked with dossier-avoid-break so photos/text never split across pages */}
              {hazards.map((h, idx) => {
                const resRisk = getRiskLevel(h.residualScore);
                return (
                  <div
                    key={`pic-${h.id}`}
                    className="grid grid-cols-12 border-t border-slate-300 text-xs dossier-avoid-break bg-white"
                  >
                    <div className="col-span-3 p-2.5 border-r border-slate-200 space-y-1.5">
                      {h.photos && h.photos.length > 0 ? (
                        h.photos.slice(0, 2).map((src, pIdx) => (
                          <img
                            key={pIdx}
                            src={src}
                            alt={`${h.title} Photo ${pIdx + 1}`}
                            className="w-full h-24 object-cover rounded border border-slate-200"
                          />
                        ))
                      ) : (
                        <div className="w-full h-20 rounded border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[10px] text-slate-400 text-center p-2">
                          <span>No survey photo</span>
                          <span className="font-mono text-[9px]">
                            {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="col-span-2 p-2.5 border-r border-slate-200 font-bold text-slate-900 space-y-1">
                      <div>
                        #{idx + 1} {h.locationName}
                        {h.endLocationName ? ` → ${h.endLocationName}` : ''}
                      </div>
                      {h.direction && h.direction !== 'both' && (
                        <div className="text-[10px] text-blue-700 font-semibold uppercase">
                          {h.direction} only
                        </div>
                      )}
                    </div>

                    <div className="col-span-3 p-2.5 border-r border-slate-200 space-y-1">
                      <div className="text-[10px] font-black uppercase text-slate-500">{h.category}</div>
                      <div className="font-bold text-slate-900">{h.title}</div>
                      <div className="text-[10px] font-bold text-slate-700">
                        No Controls: <span className="text-red-700">{h.initialScore}</span> → After Controls:{' '}
                        <span className={`px-1 rounded ${resRisk.badgeClass}`}>{h.residualScore}</span>
                      </div>
                      <div className={`text-[10px] font-black ${h.alarpConfirmed ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {h.alarpConfirmed ? '✓ ALARP Confirmed' : 'ALARP Pending'}
                      </div>
                    </div>

                    <div className="col-span-4 p-2.5 text-slate-800 space-y-1">
                      <p className="font-medium leading-snug whitespace-pre-line">{h.controlMeasures || h.controlMeasure}</p>
                      {(h.speedLimitMph || h.weightLimitTonnes || h.maxVehicleLengthM || h.maxVehicleWidthM) && (
                        <div className="text-[10px] font-black text-red-700 pt-1">
                          {[
                            h.speedLimitMph ? `MAX ${h.speedLimitMph} MPH` : '',
                            h.weightLimitTonnes ? `MAX ${h.weightLimitTonnes}t` : '',
                            h.maxVehicleLengthM ? `MAX ${h.maxVehicleLengthM}m LEN` : '',
                            h.maxVehicleWidthM ? `MAX ${h.maxVehicleWidthM}m WID` : '',
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= DRIVER CAB FLASHCARD & ESCAPE ROUTES ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-5 dossier-page-break">
          <div className="border-b-2 border-slate-200 pb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
              Section 6 • Driver Cab Briefing Notice
            </span>
            <h2 className="text-xl font-black text-slate-900">
              Driver Cab Safety Flashcard & Alternative Routes
            </h2>
          </div>

          <div className="bg-amber-400 text-slate-950 p-4 rounded-2xl font-bold text-xs sm:text-sm">
            MANDATORY DRIVER COMPLIANCE: Strict adherence to advisory speed limits, bridge weight limits, center arch clearances, and mirror discipline at narrow passing bays.
          </div>

          {escapeRoutes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase text-slate-700">
                🟨 Approved Road-Closure Alternative / Diversion Routes ({escapeRoutes.length})
              </h3>
              {escapeRoutes.map((esc) => (
                <div key={esc.id} className="p-3 border-2 border-yellow-400 bg-yellow-50 rounded-xl flex justify-between text-xs">
                  <div>
                    <strong className="text-slate-900">{esc.name}</strong>
                    <div className="text-slate-600">{esc.reason || 'Road Closure Diversion'}</div>
                  </div>
                  <div className="text-right font-mono font-bold text-slate-900">
                    {esc.distanceKm} km (~{esc.estimatedExtraMinutes} min)
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase text-slate-700">
              Key Corridor Hazards Summary ({hazards.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {hazards.map((h, i) => (
                <div key={h.id} className="p-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50">
                  <div className="font-bold text-slate-900">
                    {i + 1}. {h.title} {h.speedLimitMph ? `(MAX ${h.speedLimitMph} MPH)` : ''} {h.weightLimitTonnes ? `(MAX ${h.weightLimitTonnes}t)` : ''}
                  </div>
                  <div className="text-[11px] text-slate-600">{h.locationName}</div>
                  <div className="text-[11px] text-emerald-800 font-medium mt-0.5">
                    {h.controlMeasures || h.controlMeasure}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================= FINAL PAGE: GOVERNANCE SIGN-OFF & SIGNATURES ================= */}
        <section className="p-6 sm:p-8 print:p-4 space-y-6">
          <div className="border-b-2 border-slate-200 pb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
              Section 7 • Legal Audit & Governance Sign-Off
            </span>
            <h2 className="text-xl font-black text-slate-900 flex items-center space-x-2">
              <FileSignature className="w-5 h-5 text-stagecoach-blue" />
              <span>Formal RRA Sign-Off & Authorisation</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Assessor Sign-Off */}
            <div className="border-2 border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-black uppercase text-stagecoach-blue">
                1. Route Risk Assessor
              </div>
              <div className="text-xs space-y-1">
                <div><strong>Name:</strong> {gov?.assessorName || currentRoute.assessorName}</div>
                <div><strong>Role:</strong> {gov?.assessorRole || 'Route Risk Assessor'}</div>
                <div><strong>Date:</strong> {gov?.assessorDate || currentRoute.assessmentDate}</div>
              </div>
              <div className="border border-slate-200 rounded-xl bg-slate-50 h-28 flex items-center justify-center overflow-hidden">
                {gov?.assessorSignature ? (
                  <img src={gov.assessorSignature} alt="Assessor Signature" className="max-h-24 object-contain" />
                ) : (
                  <span className="text-[11px] text-slate-400 italic">No signature captured</span>
                )}
              </div>
            </div>

            {/* Operations Manager Sign-Off */}
            <div className="border-2 border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-black uppercase text-emerald-700">
                2. Operations Manager Approval
              </div>
              <div className="text-xs space-y-1">
                <div><strong>Name:</strong> {gov?.managerName || 'Operations Safety Manager'}</div>
                <div><strong>Role:</strong> {gov?.managerRole || 'Head of Operations'}</div>
                <div><strong>Date:</strong> {gov?.managerDate || 'Pending'}</div>
              </div>
              <div className="border border-slate-200 rounded-xl bg-slate-50 h-28 flex items-center justify-center overflow-hidden">
                {gov?.managerSignature ? (
                  <img src={gov.managerSignature} alt="Manager Signature" className="max-h-24 object-contain" />
                ) : (
                  <span className="text-[11px] text-slate-400 italic">Pending manager signature</span>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
            <div>
              <strong>Final Authorisation Status:</strong>{' '}
              <span className="font-black">{(gov?.status || 'DRAFT').replace(/_/g, ' ')}</span>
            </div>
            {gov?.reviewComments && (
              <div>
                <strong>Manager Review Comments:</strong> {gov.reviewComments}
              </div>
            )}
            {currentRoute.expiresAt && (
              <div>
                <strong>1-Year Approval Expiry:</strong> {currentRoute.expiresAt.split('T')[0]}
              </div>
            )}
            <div className="text-[10px] text-slate-500 pt-2">
              Generated under Health & Safety at Work Act 1974 & DVSA Public Transport Compliance Standards.
            </div>
          </div>

          {/* Revision & Audit History */}
          {currentRoute.revisionHistory && currentRoute.revisionHistory.length > 0 && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <strong className="uppercase text-[10px] text-slate-500 block">
                Revision & Audit Trail ({currentRoute.revisionHistory.length})
              </strong>
              <div className="space-y-1">
                {currentRoute.revisionHistory.map((rev) => (
                  <div key={rev.id} className="flex justify-between gap-2 text-[11px] border-b border-slate-100 pb-1">
                    <span><strong>{rev.author}:</strong> {rev.summary}</span>
                    <span className="font-mono text-slate-500 shrink-0">{rev.timestamp.split('T')[0]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Driver Briefing Acknowledgements */}
          {currentRoute.driverAcknowledgements && currentRoute.driverAcknowledgements.length > 0 && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <strong className="uppercase text-[10px] text-slate-500 block">
                Driver "Read & Understood" Briefings ({currentRoute.driverAcknowledgements.length})
              </strong>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {currentRoute.driverAcknowledgements.map((ack) => (
                  <div key={ack.id} className="bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200 flex justify-between">
                    <span><strong>{ack.driverName}</strong>{ack.driverNumber ? ` (#${ack.driverNumber})` : ''}</span>
                    <span className="font-mono text-slate-500">{ack.acknowledgedAt.split('T')[0]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
