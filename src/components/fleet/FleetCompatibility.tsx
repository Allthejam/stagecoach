"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { useFleetContext, BusVehicle, VehicleType, VEHICLE_TYPE_LABELS } from '@/context/FleetContext';
import { evaluateFleetCompatibility } from '@/lib/calculations';
import {
  Bus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldAlert,
  Search,
  Save,
  RefreshCw,
  FileText,
  Sparkles,
} from 'lucide-react';

type AllocationTier = 'none' | 'recommended' | 'backup';

const VEHICLE_CLASSES: { type: VehicleType; label: string; typicalHeight: string }[] = [
  { type: 'single_decker', label: 'Single Decker', typicalHeight: '~3.0m' },
  { type: 'midi_bus', label: 'Midi Bus', typicalHeight: '~2.9m' },
  { type: 'double_decker', label: 'Double Decker', typicalHeight: '~4.3m' },
  { type: 'electric_ev', label: 'Electric EV', typicalHeight: '~3.2m' },
  { type: 'coach', label: 'Intercity Coach', typicalHeight: '~3.6m' },
  { type: 'articulated', label: 'Articulated / Bendy', typicalHeight: '~3.2m' },
];

export default function FleetCompatibility() {
  const { currentRoute, updateCurrentRoute, showToast } = useRouteContext();
  const { buses } = useFleetContext();

  const restrictions = currentRoute?.vehicleRestrictions;

  const [recommendedIds, setRecommendedIds] = useState<string[]>([]);
  const [backupIds, setBackupIds] = useState<string[]>([]);
  const [recommendedTypes, setRecommendedTypes] = useState<string[]>([]);
  const [backupTypes, setBackupTypes] = useState<string[]>([]);
  const [recommendedReason, setRecommendedReason] = useState('');
  const [backupReason, setBackupReason] = useState('');
  const [engineeringNotes, setEngineeringNotes] = useState('');
  const [fleetSearch, setFleetSearch] = useState('');
  const [depotOnlyFilter, setDepotOnlyFilter] = useState(true);

  useEffect(() => {
    if (!currentRoute) return;
    const vr = currentRoute.vehicleRestrictions;
    setRecommendedIds(vr.recommendedVehicleIds || []);
    setBackupIds(vr.backupVehicleIds || []);
    setRecommendedTypes(vr.recommendedVehicleTypes || []);
    setBackupTypes(vr.backupVehicleTypes || []);
    setRecommendedReason(vr.recommendedReason || '');
    setBackupReason(vr.backupReason || '');
    setEngineeringNotes(vr.notes || '');
  }, [currentRoute?.id]);

  const filteredBuses = useMemo(() => {
    if (!currentRoute) return [];
    const q = fleetSearch.toLowerCase().trim();
    return buses.filter((b) => {
      const matchesDepot =
        !depotOnlyFilter ||
        b.depot.toLowerCase().trim() === currentRoute.depot.toLowerCase().trim() ||
        b.region.toLowerCase().trim() === currentRoute.region.toLowerCase().trim();
      const matchesQuery =
        !q ||
        b.fleetNumber.toLowerCase().includes(q) ||
        b.registration.toLowerCase().includes(q) ||
        b.makeModel.toLowerCase().includes(q) ||
        b.depot.toLowerCase().includes(q);
      return matchesDepot && matchesQuery;
    });
  }, [buses, currentRoute, depotOnlyFilter, fleetSearch]);

  if (!currentRoute || !restrictions) return null;

  const compatibility = evaluateFleetCompatibility(currentRoute.hazards, restrictions);

  const getBusTier = (busId: string): AllocationTier => {
    if (recommendedIds.includes(busId)) return 'recommended';
    if (backupIds.includes(busId)) return 'backup';
    return 'none';
  };

  const setBusTier = (busId: string, tier: AllocationTier) => {
    setRecommendedIds((prev) =>
      tier === 'recommended'
        ? Array.from(new Set([...prev, busId]))
        : prev.filter((id) => id !== busId)
    );
    setBackupIds((prev) =>
      tier === 'backup'
        ? Array.from(new Set([...prev, busId]))
        : prev.filter((id) => id !== busId)
    );
  };

  const getClassTier = (vType: string): AllocationTier => {
    if (recommendedTypes.includes(vType)) return 'recommended';
    if (backupTypes.includes(vType)) return 'backup';
    return 'none';
  };

  const setClassTier = (vType: string, tier: AllocationTier) => {
    setRecommendedTypes((prev) =>
      tier === 'recommended'
        ? Array.from(new Set([...prev, vType]))
        : prev.filter((t) => t !== vType)
    );
    setBackupTypes((prev) =>
      tier === 'backup'
        ? Array.from(new Set([...prev, vType]))
        : prev.filter((t) => t !== vType)
    );
  };

  const handleSaveAllocation = () => {
    updateCurrentRoute((prev) => ({
      ...prev,
      vehicleRestrictions: {
        ...prev.vehicleRestrictions,
        recommendedVehicleIds: recommendedIds,
        recommendedVehicleTypes: recommendedTypes,
        recommendedReason: recommendedReason.trim(),
        backupVehicleIds: backupIds,
        backupVehicleTypes: backupTypes,
        backupReason: backupReason.trim(),
        notes: engineeringNotes.trim() || prev.vehicleRestrictions.notes,
      },
    }));
    showToast(
      `Saved Fleet Clearance: ${recommendedIds.length + recommendedTypes.length} Recommended, ${backupIds.length + backupTypes.length} Backup`
    );
  };

  const isBusHeightRisk = (bus: BusVehicle) => {
    if (!compatibility.doubleDeckerSafe && bus.vehicleType === 'double_decker') return true;
    if (restrictions.maxVehicleHeightM && bus.heightM > restrictions.maxVehicleHeightM) return true;
    return false;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24 md:pb-12">

      {/* Header Banner */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-stagecoach-blue text-xs font-black uppercase">
              Route {currentRoute.routeNumber}
            </span>
            <span className="text-xs text-slate-500 font-semibold">Fleet Compatibility & Bridge Clearances</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            Vehicle Allocation & Engineering Safety
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Select Recommended (Primary) and Backup (2nd Option) fleet vehicles for this route and record your operational reasons.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAllocation}
          className="inline-flex items-center space-x-2 px-5 py-2.5 bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber font-black text-xs sm:text-sm rounded-xl shadow-lg transition cursor-pointer active:scale-95"
        >
          <Save className="w-4 h-4" />
          <span>Save Fleet Clearance</span>
        </button>
      </div>

      {/* Warning Alert Banner if prohibited */}
      {compatibility.warnings.length > 0 && (
        <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-5">
          <div className="flex items-center space-x-2 text-red-800 font-extrabold text-sm mb-2">
            <ShieldAlert className="w-5 h-5 text-red-600" />
            <span>CRITICAL FLEET ALLOCATION WARNINGS ({compatibility.warnings.length})</span>
          </div>
          <ul className="space-y-1.5 pl-6 list-disc text-xs sm:text-sm text-red-700 font-medium">
            {compatibility.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Fleet Type Matrix Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

        {/* Double Decker Bus */}
        <div className={`p-6 rounded-2xl border-2 transition-all ${
          compatibility.doubleDeckerSafe
            ? 'bg-white border-emerald-200 shadow-sm'
            : 'bg-red-50/50 border-red-300 shadow-md'
        }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-stagecoach-blue font-black text-2xl">
              🚌
            </div>
            {compatibility.doubleDeckerSafe ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Cleared
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-red-100 text-red-800 text-xs font-bold">
                <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" />
                Prohibited
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-slate-900">Double Decker Vehicles</h3>
          <p className="text-xs text-slate-500 mt-1">Alexander Dennis Enviro400 MMC / EV (Height ~4.3m)</p>

          <div className="mt-4 pt-4 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Max Bridge Clearance: <strong className="text-slate-900">{restrictions.maxVehicleHeightM}m</strong></div>
            <div>Overhead Foliage: <strong className={compatibility.doubleDeckerSafe ? 'text-emerald-700' : 'text-red-700'}>
              {compatibility.doubleDeckerSafe ? 'Acceptable' : 'Foliage / Arch Risk'}
            </strong></div>
          </div>
        </div>

        {/* Single Decker / Coaches */}
        <div className={`p-6 rounded-2xl border-2 transition-all ${
          compatibility.coachSafe
            ? 'bg-white border-emerald-200 shadow-sm'
            : 'bg-amber-50/50 border-amber-300 shadow-md'
        }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-700 font-black text-2xl">
              🚐
            </div>
            {compatibility.coachSafe ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Cleared
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-amber-600" />
                Caution
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-slate-900">Single Decker & 15m Coaches</h3>
          <p className="text-xs text-slate-500 mt-1">Enviro200 / Volvo B8RLE / Plaxton Elite</p>

          <div className="mt-4 pt-4 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Turning Radius Requirement: <strong className="text-slate-900">{restrictions.minTurningRadiusM || 12.5}m</strong></div>
            <div>Axle Clearance: <strong className="text-emerald-700">Cleared</strong></div>
          </div>
        </div>

        {/* Zero-Emission Battery EV */}
        <div className={`p-6 rounded-2xl border-2 transition-all ${
          compatibility.evSafe
            ? 'bg-white border-emerald-200 shadow-sm'
            : 'bg-amber-50/50 border-amber-300 shadow-md'
        }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 font-black text-2xl">
              ⚡
            </div>
            {compatibility.evSafe ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                EV Certified
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-amber-600" />
                Review
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-slate-900">Zero-Emission Battery Electric</h3>
          <p className="text-xs text-slate-500 mt-1">BYD / ADL Electric & Yutong E12</p>

          <div className="mt-4 pt-4 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Max Axle Load: <strong className="text-slate-900">{restrictions.maxAxleWeightTonnes || 18.0} Tonnes</strong></div>
            <div>Regen Gradient Clearance: <strong className="text-emerald-700">Suitable</strong></div>
          </div>
        </div>

      </div>

      {/* SECTION A: Vehicle Class Clearance (Primary vs Backup) */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-stagecoach-amber" />
              <span>1. Select Recommended & Backup Vehicle Classes</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mark which vehicle classes are <strong>Recommended (Primary)</strong> or allowed as a <strong>2nd Option (Backup)</strong> on Route {currentRoute.routeNumber}.
            </p>
          </div>
          <div className="flex items-center space-x-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              {recommendedTypes.length} Primary Class(es)
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
              {backupTypes.length} Backup Class(es)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {VEHICLE_CLASSES.map((vc) => {
            const tier = getClassTier(vc.type);
            const isBlocked = vc.type === 'double_decker' && !compatibility.doubleDeckerSafe;
            return (
              <div
                key={vc.type}
                className={`p-3.5 rounded-xl border-2 transition-all flex flex-col justify-between gap-2.5 ${
                  tier === 'recommended'
                    ? 'border-emerald-500 bg-emerald-50/40'
                    : tier === 'backup'
                    ? 'border-amber-500 bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-slate-900">{vc.label}</div>
                    <div className="text-[11px] text-slate-500">Typical Height {vc.typicalHeight}</div>
                  </div>
                  {isBlocked && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                      Hazard Risk
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setClassTier(vc.type, tier === 'recommended' ? 'none' : 'recommended')}
                    className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                      tier === 'recommended'
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    Recommended
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassTier(vc.type, tier === 'backup' ? 'none' : 'backup')}
                    className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                      tier === 'backup'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    Backup
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassTier(vc.type, 'none')}
                    className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                      tier === 'none'
                        ? 'bg-slate-200 text-slate-700 border-slate-300'
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    None
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION B: Specific Depot Fleet Vehicles Picker */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
              <Bus className="w-4 h-4 text-stagecoach-blue" />
              <span>2. Select Specific Fleet Vehicles ({currentRoute.depot})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose individual buses from your fleet that are cleared as <strong>Recommended</strong> or permitted as a <strong>Backup</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={fleetSearch}
                onChange={(e) => setFleetSearch(e.target.value)}
                placeholder="Search fleet #, reg, model..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-stagecoach-blue w-48"
              />
            </div>

            <button
              type="button"
              onClick={() => setDepotOnlyFilter(!depotOnlyFilter)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                depotOnlyFilter
                  ? 'bg-stagecoach-blue text-white border-stagecoach-blue'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {depotOnlyFilter ? `Depot: ${currentRoute.depot}` : 'All Network Fleet'}
            </button>
          </div>
        </div>

        {filteredBuses.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
            <p className="font-bold text-slate-700">
              {buses.length === 0
                ? 'No individual buses added in Depot Bus Fleet yet.'
                : `No buses matched in "${depotOnlyFilter ? currentRoute.depot : 'All Network'}".`}
            </p>
            <p className="mt-1">
              {buses.length === 0
                ? 'You can still allocate by Vehicle Class above, or add individual fleet numbers in the Depot Bus Fleet page.'
                : 'Try switching to "All Network Fleet" or clearing the search filter.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pr-1">
            {filteredBuses.map((bus) => {
              const tier = getBusTier(bus.id);
              const heightRisk = isBusHeightRisk(bus);
              const typeMeta = VEHICLE_TYPE_LABELS[bus.vehicleType];
              return (
                <div
                  key={bus.id}
                  className={`p-3.5 rounded-xl border-2 transition-all space-y-2.5 ${
                    tier === 'recommended'
                      ? 'border-emerald-500 bg-emerald-50/40'
                      : tier === 'backup'
                      ? 'border-amber-500 bg-amber-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-black text-slate-900">#{bus.fleetNumber}</span>
                        <span className="text-[11px] font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 border border-slate-200">
                          {bus.registration}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 font-medium truncate mt-0.5">{bus.makeModel}</p>
                      <p className="text-[10px] text-slate-400">
                        {typeMeta?.label || bus.vehicleType} • H: {bus.heightM}m • L: {bus.lengthM}m • {bus.seatingCapacity} seats
                      </p>
                    </div>

                    {heightRisk && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200 shrink-0">
                        Height Risk
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setBusTier(bus.id, tier === 'recommended' ? 'none' : 'recommended')}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                        tier === 'recommended'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      Recommended
                    </button>
                    <button
                      type="button"
                      onClick={() => setBusTier(bus.id, tier === 'backup' ? 'none' : 'backup')}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                        tier === 'backup'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50'
                      }`}
                    >
                      Backup
                    </button>
                    <button
                      type="button"
                      onClick={() => setBusTier(bus.id, 'none')}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                        tier === 'none'
                          ? 'bg-slate-200 text-slate-700 border-slate-300'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION C: Rationale & Operational Justification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-2xl border-2 border-emerald-200 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center space-x-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Why Recommended Vehicles Are Suitable *</span>
            </label>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Primary Choice
            </span>
          </div>
          <textarea
            rows={4}
            value={recommendedReason}
            onChange={(e) => setRecommendedReason(e.target.value)}
            placeholder="e.g. Short-wheelbase single deckers / midi buses safely clear all passing places on narrow sections and maintain required overhead clearance under low trees/bridges..."
            className="w-full text-xs sm:text-sm p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="bg-white p-5 rounded-2xl border-2 border-amber-200 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-amber-800 uppercase tracking-wider flex items-center space-x-1.5">
              <RefreshCw className="w-4 h-4 text-amber-600" />
              <span>Why Backup (2nd Option) Is Allowed & Conditions</span>
            </label>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
              2nd Option
            </span>
          </div>
          <textarea
            rows={4}
            value={backupReason}
            onChange={(e) => setBackupReason(e.target.value)}
            placeholder="e.g. Standard 11.8m single decker permitted as backup during peak cover or maintenance, provided speed is reduced to 15 mph through narrow sections and driver uses designated passing bays..."
            className="w-full text-xs sm:text-sm p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Engineering Notes Card (Editable + Save) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
            <FileText className="w-4 h-4 text-slate-500" />
            <span>Depot Engineering Allocation Directive</span>
          </h4>
          <button
            type="button"
            onClick={handleSaveAllocation}
            className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save All Fleet Clearance Details</span>
          </button>
        </div>
        <textarea
          rows={2}
          value={engineeringNotes}
          onChange={(e) => setEngineeringNotes(e.target.value)}
          placeholder="All standard depot vehicle types permitted pending regular maintenance checks."
          className="w-full text-xs sm:text-sm p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
        />
      </div>

    </div>
  );
}
