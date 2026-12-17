"use client";

import React, { useRef, useState, useEffect } from 'react';
import { useRouteContext, ActiveTab } from '@/context/RouteContext';
import { GovernanceSignOff as IGovernanceSignOff } from '@/types/route';
import { calculateRouteBottleneckLimits, evaluateFleetCompatibility } from '@/lib/calculations';
import { useFleetContext } from '@/context/FleetContext';
import { ShieldCheck, CheckCircle2, FileSignature, Printer, RotateCcw, AlertTriangle, ShieldAlert, ArrowRight } from 'lucide-react';

export default function GovernanceSignOff() {
  const {
    currentRoute,
    updateCurrentRoute,
    showToast,
    setIsDossierModalOpen,
    archiveAndRenewRoute,
    showConfirmModal,
    setActiveTab,
  } = useRouteContext();
  const { buses } = useFleetContext();

  const assessorCanvasRef = useRef<HTMLCanvasElement>(null);
  const managerCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isAssessorDrawing, setIsAssessorDrawing] = useState(false);
  const [isManagerDrawing, setIsManagerDrawing] = useState(false);
  const [showSafeguardModal, setShowSafeguardModal] = useState(false);

  const [formData, setFormData] = useState<IGovernanceSignOff>({
    assessorName: '',
    assessorRole: '',
    assessorDate: '',
    managerName: '',
    managerRole: '',
    managerDate: '',
    status: 'DRAFT',
    reviewComments: '',
  });

  useEffect(() => {
    if (currentRoute?.governance) {
      setFormData(currentRoute.governance);
    }
  }, [currentRoute]);

  if (!currentRoute) return null;

  // Compute all Governance Safeguards
  const hazards = currentRoute.hazards || [];
  const unconfirmedAlarpHazards = hazards.filter((h) => !h.alarpConfirmed);
  const highRiskNoJustification = hazards.filter(
    (h) => h.residualScore >= 15 && !h.alarpJustification?.trim()
  );
  const hasMappedLine = (currentRoute.pathCoordinates?.length || 0) >= 2;
  const vr = currentRoute.vehicleRestrictions;
  const hasFleetSelection =
    (vr?.recommendedVehicleIds?.length || 0) + (vr?.recommendedVehicleTypes?.length || 0) > 0;
  const hasRouteSummary = Boolean(currentRoute.routeSummary?.trim());

  const bottleneck = calculateRouteBottleneckLimits(hazards, currentRoute.escapeRoutes || []);
  const compat = evaluateFleetCompatibility(hazards, vr);
  const conflictingRecommendedBuses = buses.filter((b) => {
    if (!vr?.recommendedVehicleIds?.includes(b.id)) return false;
    if (!compat.doubleDeckerSafe && b.vehicleType === 'double_decker') return true;
    if (!compat.coachSafe && (b.vehicleType === 'coach_tri_axle' || b.lengthM >= 13.5)) return true;
    if (bottleneck.maxLengthM && b.lengthM > bottleneck.maxLengthM) return true;
    if (bottleneck.maxWidthM && b.widthM > bottleneck.maxWidthM) return true;
    if (bottleneck.maxHeightM && b.heightM > bottleneck.maxHeightM) return true;
    const wt = b.weightTonnes ?? 18;
    if (compat.minBridgeWeightTonnes !== null && wt > compat.minBridgeWeightTonnes) return true;
    if (bottleneck.maxWeightTonnes !== null && wt > bottleneck.maxWeightTonnes) return true;
    return false;
  });

  interface SafeguardCheck {
    id: string;
    label: string;
    passed: boolean;
    detail: string;
    targetTab: ActiveTab;
    actionLabel: string;
    blocking: boolean;
  }

  const safeguardChecks: SafeguardCheck[] = [
    {
      id: 'alarp',
      label: 'ALARP Confirmed on All Hazards',
      passed: unconfirmedAlarpHazards.length === 0,
      detail:
        unconfirmedAlarpHazards.length === 0
          ? `All ${hazards.length} hazard(s) have ALARP confirmed.`
          : `${unconfirmedAlarpHazards.length} hazard(s) still missing ALARP confirmation: ${unconfirmedAlarpHazards
              .map((h) => h.title)
              .slice(0, 3)
              .join(', ')}${unconfirmedAlarpHazards.length > 3 ? '...' : ''}`,
      targetTab: 'hazards',
      actionLabel: 'Go to Hazard Register',
      blocking: true,
    },
    {
      id: 'high_risk_alarp_note',
      label: 'High / Extreme Residual Risk Justification',
      passed: highRiskNoJustification.length === 0,
      detail:
        highRiskNoJustification.length === 0
          ? 'All High/Extreme residual risks have ALARP justification (or none ≥ 15).'
          : `${highRiskNoJustification.length} hazard(s) have Residual Risk ≥ 15 without an ALARP justification note.`,
      targetTab: 'hazards',
      actionLabel: 'Add ALARP Justification',
      blocking: true,
    },
    {
      id: 'route_line',
      label: 'Mapped Route Line Present',
      passed: hasMappedLine,
      detail: hasMappedLine
        ? `Route path recorded (${currentRoute.pathCoordinates.length} GPS/road points).`
        : 'No highlighted route line recorded yet (use Live GPS or Trace Road Line).',
      targetTab: 'map',
      actionLabel: 'Go to Route Map',
      blocking: true,
    },
    {
      id: 'fleet_allocated',
      label: 'Cleared Fleet Allocated',
      passed: hasFleetSelection,
      detail: hasFleetSelection
        ? 'Primary recommended vehicle(s) / class(es) selected.'
        : 'No Recommended vehicle or bus class selected in Fleet Clearance.',
      targetTab: 'fleet',
      actionLabel: 'Go to Fleet Clearance',
      blocking: true,
    },
    {
      id: 'fleet_bottleneck_clean',
      label: 'No Fleet vs. Bottleneck / Hazard Conflicts',
      passed: conflictingRecommendedBuses.length === 0,
      detail:
        conflictingRecommendedBuses.length === 0
          ? 'All recommended buses comply with route bottleneck & hazard limits.'
          : `${conflictingRecommendedBuses.length} recommended bus(es) exceed route bottleneck/hazard limits (#${conflictingRecommendedBuses
              .map((b) => b.fleetNumber)
              .join(', #')}).`,
      targetTab: 'fleet',
      actionLabel: 'Resolve Fleet Conflict',
      blocking: true,
    },
    {
      id: 'route_summary',
      label: 'HS4 Route Summary & Context Completed',
      passed: hasRouteSummary,
      detail: hasRouteSummary
        ? 'Route Summary & Operational Context filled in for HS4 printout.'
        : 'Route Summary is blank — fill it in under the Map page.',
      targetTab: 'map',
      actionLabel: 'Fill In Route Summary',
      blocking: true,
    },
  ];

  const blockingFailures = safeguardChecks.filter((c) => c.blocking && !c.passed);
  const firstFailure = blockingFailures[0] || null;

  // Canvas drawing handlers for Assessor
  const startAssessorDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = assessorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = '#002D62';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    setIsAssessorDrawing(true);
  };

  const drawAssessor = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isAssessorDrawing) return;
    const canvas = assessorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopAssessorDraw = () => {
    setIsAssessorDrawing(false);
  };

  const clearAssessorCanvas = () => {
    const canvas = assessorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Canvas drawing handlers for Manager
  const startManagerDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = managerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = '#002D62';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    setIsManagerDrawing(true);
  };

  const drawManager = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isManagerDrawing) return;
    const canvas = managerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopManagerDraw = () => {
    setIsManagerDrawing(false);
  };

  const clearManagerCanvas = () => {
    const canvas = managerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSaveSignOff = (e: React.FormEvent) => {
    e.preventDefault();

    const isCompletingSignOff = formData.status === 'APPROVED' || formData.status === 'PENDING_REVIEW';
    if (isCompletingSignOff && blockingFailures.length > 0) {
      setShowSafeguardModal(true);
      showToast(`Safeguard blocked sign-off: ${blockingFailures.length} required check(s) incomplete`);
      return;
    }

    let assessorSig = formData.assessorSignature;
    if (assessorCanvasRef.current) {
      assessorSig = assessorCanvasRef.current.toDataURL();
    }

    let managerSig = formData.managerSignature;
    if (managerCanvasRef.current) {
      managerSig = managerCanvasRef.current.toDataURL();
    }

    const updatedGov: IGovernanceSignOff = {
      ...formData,
      assessorSignature: assessorSig,
      managerSignature: managerSig,
    };

    const now = new Date();
    const oneYearLater = new Date(now.getTime() + 365 * 86400000);
    const isApproving = updatedGov.status === 'APPROVED';

    updateCurrentRoute((prev) => ({
      ...prev,
      governance: updatedGov,
      status: isApproving ? 'Approved' : 'Requires Review',
      approvedAt: isApproving ? (prev.approvedAt || now.toISOString()) : prev.approvedAt,
      expiresAt: isApproving ? (prev.expiresAt || oneYearLater.toISOString()) : prev.expiresAt,
      reviewDate: isApproving ? oneYearLater.toISOString().split('T')[0] : prev.reviewDate,
      revisionHistory: [
        ...(prev.revisionHistory || []),
        {
          id: 'rev_' + Date.now(),
          timestamp: now.toISOString(),
          author: isApproving ? updatedGov.managerName : updatedGov.assessorName,
          summary: isApproving
            ? `Approved for 1 year (Expires ${oneYearLater.toISOString().split('T')[0]})`
            : `Governance status updated to ${updatedGov.status.replace(/_/g, ' ')}`,
        },
      ],
    }));

    showToast(`Governance sign-off recorded for Route ${currentRoute.routeNumber}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24 md:pb-12">
      
      {/* Header Banner */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black uppercase">
              Route {currentRoute.routeNumber}
            </span>
            <span className="text-xs text-slate-500 font-semibold">Governance & Legal Audit</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            Formal RRA Sign-off & Audit Trail
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Health and Safety at Work Act 1974 & DVSA Public Transport Compliance Certification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!currentRoute.isArchived && (
            <button
              type="button"
              onClick={() => {
                showConfirmModal({
                  title: `Archive & Renew Route ${currentRoute.routeNumber}?`,
                  message: 'This moves the current assessment into the Archived Assessments history and creates a fresh Draft copy for the new annual review.',
                  confirmText: 'Archive & Renew',
                  isDestructive: false,
                  onConfirm: () => archiveAndRenewRoute(currentRoute.id),
                });
              }}
              className="inline-flex items-center px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow transition-colors cursor-pointer"
            >
              <span>Archive & Start New Year</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsDossierModalOpen(true)}
            className="inline-flex items-center px-4 py-2 bg-stagecoach-navy hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 mr-1.5" />
            <span>Generate Signed Dossier</span>
          </button>
        </div>
      </div>

      {/* 1-Year Approval Expiry Status Banner */}
      {currentRoute.expiresAt && (
        <div className={`p-4 rounded-2xl border-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
          new Date(currentRoute.expiresAt).getTime() < Date.now()
            ? 'bg-red-50 border-red-300 text-red-900'
            : new Date(currentRoute.expiresAt).getTime() - Date.now() < 30 * 86400000
            ? 'bg-amber-50 border-amber-300 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div>
            <strong>1-Year Approval Validity:</strong> Approved {currentRoute.approvedAt?.split('T')[0]} • Expires{' '}
            <strong>{currentRoute.expiresAt.split('T')[0]}</strong>
            {new Date(currentRoute.expiresAt).getTime() < Date.now() && ' (EXPIRED — Annual Re-Assessment Required)'}
          </div>
        </div>
      )}

      {/* Safeguard Readiness Gate */}
      <div className={`rounded-2xl border p-5 space-y-3 ${
        blockingFailures.length === 0
          ? 'bg-emerald-50 border-emerald-200'
          : 'bg-red-50 border-red-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            {blockingFailures.length === 0 ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <div>
              <h3 className={`text-sm font-black ${blockingFailures.length === 0 ? 'text-emerald-950' : 'text-red-950'}`}>
                {blockingFailures.length === 0
                  ? 'All Governance Safeguards Met — Ready for Formal Sign-Off'
                  : `Safeguard Gate: ${blockingFailures.length} Required Check(s) Must Be Completed Before Sign-Off`}
              </h3>
              <p className="text-xs text-slate-600">
                Sign-off (Pending Review or Approved) is locked until ALARP and route/fleet safeguards pass.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {safeguardChecks.map((chk) => (
            <div
              key={chk.id}
              className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 bg-white ${
                chk.passed ? 'border-emerald-200' : chk.blocking ? 'border-red-300' : 'border-amber-300'
              }`}
            >
              <div className="space-y-0.5">
                <div className="font-black text-slate-900 flex items-center space-x-1.5">
                  <span>{chk.passed ? '✅' : chk.blocking ? '⛔' : '⚠️'}</span>
                  <span>{chk.label}</span>
                </div>
                <p className="text-[11px] text-slate-600">{chk.detail}</p>
              </div>
              {!chk.passed && (
                <button
                  type="button"
                  onClick={() => setActiveTab(chk.targetTab)}
                  className="px-2.5 py-1 rounded-lg bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber font-bold text-[10px] shrink-0 cursor-pointer flex items-center space-x-1"
                >
                  <span>{chk.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSaveSignOff} className="space-y-6">
        
        {/* Assessor Sign-Off Section */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center space-x-2.5 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center text-stagecoach-blue">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">1. Route Risk Assessor Sign-off</h3>
              <p className="text-xs text-slate-500">I confirm the route has been surveyed and hazards mitigated.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Assessor Full Name *
              </label>
              <input
                type="text"
                required
                value={formData.assessorName}
                onChange={(e) => setFormData({ ...formData, assessorName: e.target.value })}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Role / Title *
              </label>
              <input
                type="text"
                required
                value={formData.assessorRole}
                onChange={(e) => setFormData({ ...formData, assessorRole: e.target.value })}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Date of Survey *
              </label>
              <input
                type="date"
                required
                value={formData.assessorDate || new Date().toISOString().split('T')[0]}
                onChange={(e) => setFormData({ ...formData, assessorDate: e.target.value })}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none"
              />
            </div>
          </div>

          {/* Assessor Signature Pad */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Assessor Digital Signature (Draw / Touch)
              </label>
              <button
                type="button"
                onClick={clearAssessorCanvas}
                className="inline-flex items-center text-[11px] text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Clear Pad
              </button>
            </div>
            <div className="border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 overflow-hidden touch-none h-28 relative">
              <canvas
                ref={assessorCanvasRef}
                width={700}
                height={120}
                onMouseDown={startAssessorDraw}
                onMouseMove={drawAssessor}
                onMouseUp={stopAssessorDraw}
                onMouseLeave={stopAssessorDraw}
                onTouchStart={startAssessorDraw}
                onTouchMove={drawAssessor}
                onTouchEnd={stopAssessorDraw}
                className="w-full h-full cursor-crosshair"
              />
              <span className="absolute bottom-2 right-3 text-[10px] text-slate-400 font-mono pointer-events-none">
                Sign above line
              </span>
            </div>
          </div>
        </div>

        {/* Operations Safety Manager Sign-Off Section */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center space-x-2.5 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">2. Operations Safety Manager Approval</h3>
              <p className="text-xs text-slate-500">Official management authorization for commercial service operation.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Manager Full Name *
              </label>
              <input
                type="text"
                required
                value={formData.managerName}
                onChange={(e) => setFormData({ ...formData, managerName: e.target.value })}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Manager Role / Title *
              </label>
              <input
                type="text"
                required
                value={formData.managerRole}
                onChange={(e) => setFormData({ ...formData, managerRole: e.target.value })}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Approval Status *
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl bg-slate-50 font-bold focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
              >
                <option value="DRAFT">DRAFT - In Progress</option>
                <option value="PENDING_REVIEW">PENDING REVIEW</option>
                <option value="APPROVED">APPROVED - Cleared for Service</option>
                <option value="REJECTED">REJECTED - Further Mitigation Needed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Manager Review & Audit Comments
            </label>
            <textarea
              rows={2}
              value={formData.reviewComments || ''}
              onChange={(e) => setFormData({ ...formData, reviewComments: e.target.value })}
              placeholder="e.g. Cleared for double deckers with strict bridge speed enforcement. Annual review logged."
              className="w-full text-xs sm:text-sm px-3.5 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none resize-none"
            />
          </div>

          {/* Manager Signature Pad */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Manager Digital Signature (Draw / Touch)
              </label>
              <button
                type="button"
                onClick={clearManagerCanvas}
                className="inline-flex items-center text-[11px] text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Clear Pad
              </button>
            </div>
            <div className="border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 overflow-hidden touch-none h-28 relative">
              <canvas
                ref={managerCanvasRef}
                width={700}
                height={120}
                onMouseDown={startManagerDraw}
                onMouseMove={drawManager}
                onMouseUp={stopManagerDraw}
                onMouseLeave={stopManagerDraw}
                onTouchStart={startManagerDraw}
                onTouchMove={drawManager}
                onTouchEnd={stopManagerDraw}
                className="w-full h-full cursor-crosshair"
              />
              <span className="absolute bottom-2 right-3 text-[10px] text-slate-400 font-mono pointer-events-none">
                Sign above line
              </span>
            </div>
          </div>
        </div>

        {/* Legal Disclaimer Box */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-slate-500 text-xs leading-relaxed flex items-start space-x-2.5">
          <ShieldCheck className="w-5 h-5 text-stagecoach-blue flex-shrink-0 mt-0.5" />
          <p>
            By submitting this digital sign-off, you certify under Stagecoach Safety Directorate policies that this Route Risk Assessment has been performed accurately, with all severe physical constraints, turning radiuses, foliage corridors, and speed hazards logged and mitigated.
          </p>
        </div>

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {firstFailure ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab(firstFailure.targetTab)}
                className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-black rounded-xl shadow-lg transition-all cursor-pointer inline-flex items-center space-x-2"
              >
                <span>{firstFailure.actionLabel} to Complete</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled
                title={`Blocked until all ${blockingFailures.length} safeguard(s) are completed`}
                className="px-6 py-3 bg-slate-200 text-slate-500 text-sm font-extrabold rounded-xl cursor-not-allowed"
              >
                Save &amp; Certify Route Governance (Locked)
              </button>
            </>
          ) : (
            <button
              type="submit"
              className="px-8 py-3 bg-stagecoach-blue hover:bg-blue-800 text-white text-sm font-extrabold rounded-xl shadow-lg transition-all cursor-pointer"
            >
              Save &amp; Certify Route Governance
            </button>
          )}
        </div>

      </form>

      {/* Safeguard Blocker Prompt Modal */}
      {showSafeguardModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="bg-red-600 text-white px-5 py-4 flex items-center space-x-3">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="text-base font-black">Governance Sign-Off Blocked by Safeguard</h3>
                <p className="text-xs text-red-100">
                  ALARP and required safety checks must be completed before signing off this RRA.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 font-medium">
                Please resolve the following missed item(s) before submitting for review or approval:
              </p>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {blockingFailures.map((chk) => (
                  <div key={chk.id} className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                    <div>
                      <strong className="text-red-900 block">{chk.label}</strong>
                      <span className="text-red-800">{chk.detail}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSafeguardModal(false);
                        setActiveTab(chk.targetTab);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber font-black text-[11px] shrink-0 cursor-pointer"
                    >
                      {chk.actionLabel}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowSafeguardModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
