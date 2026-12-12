"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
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
  Ruler,
} from 'lucide-react';

type AllocationTier = 'none' | 'recommended' | 'backup';

interface VehicleClassSpec {
  type: VehicleType;
  label: string;
  models: string;
  heightM: number;
  widthM: number;
  lengthM: number;
  standardLengths: number[];
  turningRadiusM: number;
}

const VEHICLE_CLASSES: VehicleClassSpec[] = [
  {
    type: 'midi_bus',
    label: 'Midi Bus (Narrow Road)',
    models: 'Optare Solo SR / ADL E200 Short',
    heightM: 2.9,
    widthM: 2.33,
    lengthM: 8.9,
    standardLengths: [7.9, 8.9, 9.7],
    turningRadiusM: 9.2,
  },
  {
    type: 'single_decker',
    label: 'Single Decker (Low-Entry Chassis)',
    models: 'ADL Enviro200 MMC / Volvo B8RLE / MCV Evora',
    heightM: 3.0,
    widthM: 2.47,
    lengthM: 10.8,
    standardLengths: [10.8, 11.3, 12.1, 12.9],
    turningRadiusM: 11.2,
  },
  {
    type: 'double_decker',
    label: 'Double Decker',
    models: 'ADL Enviro400 MMC / City',
    heightM: 4.3,
    widthM: 2.55,
    lengthM: 10.9,
    standardLengths: [10.3, 10.9, 11.5],
    turningRadiusM: 10.8,
  },
  {
    type: 'electric_ev',
    label: 'Electric EV (Low-Entry)',
    models: 'BYD ADL E200EV / Yutong E12',
    heightM: 3.2,
    widthM: 2.50,
    lengthM: 11.6,
    standardLengths: [10.9, 11.6, 12.1],
    turningRadiusM: 11.0,
  },
  {
    type: 'coach_single_axle',
    label: '2-Axle Coach (Single Rear Axle)',
    models: 'Plaxton Leopard / Volvo B8R / Midi Coach',
    heightM: 3.5,
    widthM: 2.55,
    lengthM: 12.2,
    standardLengths: [10.0, 12.0, 12.8, 13.2],
    turningRadiusM: 11.4,
  },
  {
    type: 'coach_tri_axle',
    label: 'Tri-Axle Coach (3-Axle Long / Heavy)',
    models: 'Plaxton Elite i / Volvo B11RT / Van Hool',
    heightM: 3.7,
    widthM: 2.55,
    lengthM: 15.0,
    standardLengths: [13.8, 14.5, 15.0],
    turningRadiusM: 12.8,
  },
  {
    type: 'articulated',
    label: 'Articulated / Bendy',
    models: 'Mercedes Citaro G / Volvo 7900A',
    heightM: 3.2,
    widthM: 2.55,
    lengthM: 18.0,
    standardLengths: [18.0],
    turningRadiusM: 12.8,
  },
];

export default function FleetCompatibility() {
  const { currentRoute, updateCurrentRoute, showToast } = useRouteContext();
  const { buses, addBus } = useFleetContext();

  const restrictions = currentRoute?.vehicleRestrictions;

  const [recommendedIds, setRecommendedIds] = useState<string[]>([]);
  const [backupIds, setBackupIds] = useState<string[]>([]);
  const [recommendedTypes, setRecommendedTypes] = useState<string[]>([]);
  const [backupTypes, setBackupTypes] = useState<string[]>([]);
  const [recommendedReason, setRecommendedReason] = useState('');
  const [backupReason, setBackupReason] = useState('');
  const [engineeringNotes, setEngineeringNotes] = useState('');
  const [maxHeightM, setMaxHeightM] = useState<number>(4.4);
  const [maxWidthM, setMaxWidthM] = useState<number>(2.55);
  const [maxLengthM, setMaxLengthM] = useState<number>(15.0);
  const [minTurningM, setMinTurningM] = useState<number>(12.5);
  const [fleetSearch, setFleetSearch] = useState('');
  const [depotOnlyFilter, setDepotOnlyFilter] = useState(true);
  const [selectedClassLengths, setSelectedClassLengths] = useState<Record<string, number>>({
    midi_bus: 8.9,
    single_decker: 10.8,
    double_decker: 10.9,
    electric_ev: 11.6,
    coach_single_axle: 12.0,
    coach_tri_axle: 15.0,
    articulated: 18.0,
  });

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
    setMaxHeightM(vr.maxVehicleHeightM ?? 4.4);
    setMaxWidthM(vr.maxVehicleWidthM ?? 2.55);
    setMaxLengthM(vr.maxVehicleLengthM ?? 15.0);
    setMinTurningM(vr.minTurningRadiusM ?? 12.5);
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

  const compatibility = evaluateFleetCompatibility(currentRoute.hazards, {
    ...restrictions,
    maxVehicleHeightM: maxHeightM,
    maxVehicleWidthM: maxWidthM,
    maxVehicleLengthM: maxLengthM,
    minTurningRadiusM: minTurningM,
  });

  const getBusTier = (busId: string): AllocationTier => {
    if (recommendedIds.includes(busId)) return 'recommended';
    if (backupIds.includes(busId)) return 'backup';
    return 'none';
  };

  const persistRestrictions = (overrides: Partial<typeof restrictions>) => {
    updateCurrentRoute((prev) => ({
      ...prev,
      vehicleRestrictions: {
        ...prev.vehicleRestrictions,
        maxVehicleHeightM: Number(maxHeightM) || 4.4,
        maxVehicleWidthM: Number(maxWidthM) || 2.55,
        maxVehicleLengthM: Number(maxLengthM) || 15.0,
        minTurningRadiusM: Number(minTurningM) || 12.5,
        recommendedVehicleIds: recommendedIds,
        recommendedVehicleTypes: recommendedTypes,
        recommendedReason: recommendedReason.trim(),
        backupVehicleIds: backupIds,
        backupVehicleTypes: backupTypes,
        backupReason: backupReason.trim(),
        notes: engineeringNotes.trim() || prev.vehicleRestrictions.notes,
        ...overrides,
      },
    }));
  };

  const setBusTier = (busId: string, tier: AllocationTier) => {
    const nextRec =
      tier === 'recommended'
        ? Array.from(new Set([...recommendedIds, busId]))
        : recommendedIds.filter((id) => id !== busId);
    const nextBak =
      tier === 'backup'
        ? Array.from(new Set([...backupIds, busId]))
        : backupIds.filter((id) => id !== busId);
    setRecommendedIds(nextRec);
    setBackupIds(nextBak);
    persistRestrictions({ recommendedVehicleIds: nextRec, backupVehicleIds: nextBak });
  };

  const getClassTier = (vType: string): AllocationTier => {
    if (recommendedTypes.includes(vType)) return 'recommended';
    if (backupTypes.includes(vType)) return 'backup';
    return 'none';
  };

  const setClassTier = (vType: string, tier: AllocationTier) => {
    const nextRec =
      tier === 'recommended'
        ? Array.from(new Set([...recommendedTypes, vType]))
        : recommendedTypes.filter((t) => t !== vType);
    const nextBak =
      tier === 'backup'
        ? Array.from(new Set([...backupTypes, vType]))
        : backupTypes.filter((t) => t !== vType);
    setRecommendedTypes(nextRec);
    setBackupTypes(nextBak);
    persistRestrictions({ recommendedVehicleTypes: nextRec, backupVehicleTypes: nextBak });
  };

  const applyClearancePreset = (preset: 'narrow' | 'standard' | 'full') => {
    if (preset === 'narrow') {
      setMaxHeightM(3.2);
      setMaxWidthM(2.35);
      setMaxLengthM(9.5);
      setMinTurningM(9.5);
      persistRestrictions({ maxVehicleHeightM: 3.2, maxVehicleWidthM: 2.35, maxVehicleLengthM: 9.5, minTurningRadiusM: 9.5 });
      showToast('Applied Narrow Rural Road limits (Max W: 2.35m, L: 9.5m)');
    } else if (preset === 'standard') {
      setMaxHeightM(3.5);
      setMaxWidthM(2.50);
      setMaxLengthM(12.0);
      setMinTurningM(11.5);
      persistRestrictions({ maxVehicleHeightM: 3.5, maxVehicleWidthM: 2.50, maxVehicleLengthM: 12.0, minTurningRadiusM: 11.5 });
      showToast('Applied Standard Single-Deck limits (Max W: 2.50m, L: 12.0m)');
    } else {
      setMaxHeightM(4.4);
      setMaxWidthM(2.55);
      setMaxLengthM(15.0);
      setMinTurningM(12.5);
      persistRestrictions({ maxVehicleHeightM: 4.4, maxVehicleWidthM: 2.55, maxVehicleLengthM: 15.0, minTurningRadiusM: 12.5 });
      showToast('Applied Full Fleet limits (Max H: 4.4m, W: 2.55m, L: 15.0m)');
    }
  };

  const handleSeedDepotFleet = async () => {
    const depotName = currentRoute.depot || 'Aviemore Depot';
    const regionName = currentRoute.region || 'Highlands';
    const starterFleet: Omit<BusVehicle, 'id' | 'updatedAt'>[] = [
      { fleetNumber: '47801', registration: 'SN68 AVO', region: regionName, depot: depotName, vehicleType: 'midi_bus', makeModel: 'Optare Solo SR (Narrow)', heightM: 2.9, widthM: 2.33, lengthM: 8.9, turningRadiusM: 9.2, seatingCapacity: 28, isEv: false, status: 'in_service' },
      { fleetNumber: '37412', registration: 'YX69 AVB', region: regionName, depot: depotName, vehicleType: 'single_decker', makeModel: 'ADL Enviro200 MMC (10.8m)', heightM: 3.0, widthM: 2.47, lengthM: 10.8, turningRadiusM: 10.5, seatingCapacity: 39, isEv: false, status: 'in_service' },
      { fleetNumber: '26305', registration: 'SN21 AVC', region: regionName, depot: depotName, vehicleType: 'single_decker', makeModel: 'ADL Enviro200 MMC (11.3m)', heightM: 3.0, widthM: 2.47, lengthM: 11.3, turningRadiusM: 11.0, seatingCapacity: 41, isEv: false, status: 'in_service' },
      { fleetNumber: '21310', registration: 'SF71 AVD', region: regionName, depot: depotName, vehicleType: 'single_decker', makeModel: 'Volvo B8RLE / MCV Evora (12.1m)', heightM: 3.1, widthM: 2.52, lengthM: 12.1, turningRadiusM: 11.6, seatingCapacity: 46, isEv: false, status: 'in_service' },
      { fleetNumber: '11204', registration: 'SN70 AVE', region: regionName, depot: depotName, vehicleType: 'double_decker', makeModel: 'ADL Enviro400 MMC', heightM: 4.3, widthM: 2.55, lengthM: 10.9, turningRadiusM: 10.8, seatingCapacity: 76, isEv: false, status: 'in_service' },
      { fleetNumber: '53602', registration: 'SV22 AVF', region: regionName, depot: depotName, vehicleType: 'coach_single_axle', makeModel: 'Plaxton Leopard (2-Axle Coach)', heightM: 3.5, widthM: 2.55, lengthM: 12.0, turningRadiusM: 11.4, seatingCapacity: 53, isEv: false, status: 'in_service' },
      { fleetNumber: '54801', registration: 'SV23 AVG', region: regionName, depot: depotName, vehicleType: 'coach_tri_axle', makeModel: 'Plaxton Elite i (Tri-Axle Coach)', heightM: 3.7, widthM: 2.55, lengthM: 15.0, turningRadiusM: 12.8, seatingCapacity: 65, isEv: false, status: 'in_service' },
    ];
    for (const b of starterFleet) {
      await addBus(b);
    }
    showToast(`Added ${starterFleet.length} typical vehicles to ${depotName} fleet`);
  };

  const handleSaveAllocation = () => {
    updateCurrentRoute((prev) => ({
      ...prev,
      vehicleRestrictions: {
        ...prev.vehicleRestrictions,
        maxVehicleHeightM: Number(maxHeightM) || 4.4,
        maxVehicleWidthM: Number(maxWidthM) || 2.55,
        maxVehicleLengthM: Number(maxLengthM) || 15.0,
        minTurningRadiusM: Number(minTurningM) || 12.5,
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

  const getDimensionRisks = (heightM: number, widthM: number, lengthM: number, isDoubleDecker?: boolean) => {
    const risks: string[] = [];
    if ((!compatibility.doubleDeckerSafe && isDoubleDecker) || (maxHeightM && heightM > maxHeightM)) {
      risks.push(`Height (${heightM}m > ${maxHeightM}m)`);
    }
    if (maxWidthM && widthM > maxWidthM) {
      risks.push(`Width (${widthM}m > ${maxWidthM}m)`);
    }
    if (maxLengthM && lengthM > maxLengthM) {
      risks.push(`Length (${lengthM}m > ${maxLengthM}m)`);
    }
    return risks;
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
            <span className="text-xs text-slate-500 font-semibold">Fleet Compatibility & Dimensional Clearances</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            Vehicle Allocation & Engineering Safety
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Set route height, width & length limits for narrow roads, select Recommended & Backup fleet, and record reasons.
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

      {/* Route Dimensional Clearance Limits (Height, Width, Length) */}
      <div className="bg-slate-900 text-white p-5 sm:p-6 rounded-2xl border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black flex items-center space-x-2 text-white">
              <Ruler className="w-4 h-4 text-stagecoach-amber" />
              <span>Route Road Clearance Limits (Height / Width / Length)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Set maximum vehicle dimensions for this route. Any bus or class exceeding these limits will be flagged.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyClearancePreset('narrow')}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold cursor-pointer"
            >
              Narrow Rural Road
            </button>
            <button
              type="button"
              onClick={() => applyClearancePreset('standard')}
              className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-[11px] font-bold cursor-pointer"
            >
              Standard Single Deck
            </button>
            <button
              type="button"
              onClick={() => applyClearancePreset('full')}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold cursor-pointer"
            >
              Full Fleet
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Max Height (m)</label>
            <input
              type="number"
              step="0.05"
              min="2.0"
              max="5.0"
              value={maxHeightM}
              onChange={(e) => setMaxHeightM(parseFloat(e.target.value) || 0)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-black text-white focus:outline-none focus:border-amber-400"
            />
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Max Width (m)</label>
            <input
              type="number"
              step="0.01"
              min="1.8"
              max="3.0"
              value={maxWidthM}
              onChange={(e) => setMaxWidthM(parseFloat(e.target.value) || 0)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-black text-amber-300 focus:outline-none focus:border-amber-400"
            />
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Max Length (m)</label>
            <input
              type="number"
              step="0.1"
              min="5.0"
              max="20.0"
              value={maxLengthM}
              onChange={(e) => setMaxLengthM(parseFloat(e.target.value) || 0)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-black text-sky-300 focus:outline-none focus:border-amber-400"
            />
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Turning Radius (m)</label>
            <input
              type="number"
              step="0.5"
              min="6.0"
              max="20.0"
              value={minTurningM}
              onChange={(e) => setMinTurningM(parseFloat(e.target.value) || 0)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-black text-white focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>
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
          compatibility.doubleDeckerSafe && maxHeightM >= 4.3 && maxWidthM >= 2.55
            ? 'bg-white border-emerald-200 shadow-sm'
            : 'bg-red-50/50 border-red-300 shadow-md'
        }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-stagecoach-blue font-black text-2xl">
              🚌
            </div>
            {compatibility.doubleDeckerSafe && maxHeightM >= 4.3 && maxWidthM >= 2.55 ? (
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
          <p className="text-xs text-slate-500 mt-1">ADL Enviro400 MMC (H: 4.3m • W: 2.55m • L: 10.9m)</p>

          <div className="mt-4 pt-4 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Route Max Height / Width: <strong className="text-slate-900">{maxHeightM}m / {maxWidthM}m</strong></div>
            <div>Overhead Foliage: <strong className={compatibility.doubleDeckerSafe ? 'text-emerald-700' : 'text-red-700'}>
              {compatibility.doubleDeckerSafe ? 'Acceptable' : 'Foliage / Arch Risk'}
            </strong></div>
          </div>
        </div>

        {/* Single Decker / Coaches */}
        <div className={`p-6 rounded-2xl border-2 transition-all ${
          compatibility.coachSafe && maxWidthM >= 2.47 && maxLengthM >= 11.8
            ? 'bg-white border-emerald-200 shadow-sm'
            : 'bg-amber-50/50 border-amber-300 shadow-md'
        }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-700 font-black text-2xl">
              🚐
            </div>
            {compatibility.coachSafe && maxWidthM >= 2.47 && maxLengthM >= 11.8 ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Cleared
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-amber-600" />
                Width / Length Caution
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-slate-900">Single Decker Buses & Coaches</h3>
          <p className="text-xs text-slate-500 mt-1">Service Bus (10.8–12.9m) • 2-Axle Coach (10.0–13.2m) • Tri-Axle Coach (13.8–15.0m)</p>

          <div className="mt-4 pt-4 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Route Max Width / Length: <strong className="text-slate-900">{maxWidthM}m / {maxLengthM}m</strong></div>
            <div>Turning Radius Requirement: <strong className="text-slate-900">{minTurningM}m</strong></div>
          </div>
        </div>

        {/* Midi / Narrow Road & EV */}
        <div className={`p-6 rounded-2xl border-2 transition-all ${
          maxWidthM >= 2.33 && maxLengthM >= 8.8
            ? 'bg-white border-emerald-200 shadow-sm'
            : 'bg-amber-50/50 border-amber-300 shadow-md'
        }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 font-black text-2xl">
              ⚡
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              Narrow-Road Ready
            </span>
          </div>

          <h3 className="text-base font-bold text-slate-900">Midi Bus & Zero-Emission EV</h3>
          <p className="text-xs text-slate-500 mt-1">Solo SR / E200 Short (W: 2.33m • L: 8.8m) / EV (W: 2.50m • L: 11.6m)</p>

          <div className="mt-4 pt-4 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Max Axle Load: <strong className="text-slate-900">{restrictions.maxAxleWeightTonnes || 18.0} Tonnes</strong></div>
            <div>Narrow Carriageway Fit: <strong className="text-emerald-700">Optimal (2.33m wide)</strong></div>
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
              Populated with typical UK bus Height, Width & Length. Mark classes as <strong>Recommended</strong> or <strong>Backup</strong>.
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
            const activeLengthM = selectedClassLengths[vc.type] ?? vc.lengthM;
            const dimRisks = getDimensionRisks(vc.heightM, vc.widthM, activeLengthM, vc.type === 'double_decker');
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
                    <div className="text-[10px] text-slate-500">{vc.models}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-bold">
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        H: {vc.heightM}m
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border ${
                        vc.widthM > maxWidthM
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        W: {vc.widthM}m
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border ${
                        activeLengthM > maxLengthM
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        L: {activeLengthM}m
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-2">
                      <span className="text-[9px] font-bold text-slate-400 uppercase mr-0.5">Lengths:</span>
                      {vc.standardLengths.map((len) => {
                        const isSelectedLen = activeLengthM === len;
                        const exceedsLen = len > maxLengthM;
                        return (
                          <button
                            key={len}
                            type="button"
                            onClick={() => setSelectedClassLengths((prev) => ({ ...prev, [vc.type]: len }))}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                              isSelectedLen
                                ? exceedsLen
                                  ? 'bg-red-600 text-white border-red-700'
                                  : 'bg-stagecoach-navy text-white border-stagecoach-navy'
                                : exceedsLen
                                ? 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {len}m
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {dimRisks.length > 0 && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200 shrink-0"
                      title={dimRisks.join(', ')}
                    >
                      Exceeds Limit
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

            <Link
              href="/fleet"
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-stagecoach-amber transition"
            >
              Edit / Manage Fleet
            </Link>
          </div>
        </div>

        {filteredBuses.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 space-y-3">
            <div>
              <p className="font-bold text-slate-700">
                {buses.length === 0
                  ? `No individual buses added to ${currentRoute.depot} yet.`
                  : `No buses matched in "${depotOnlyFilter ? currentRoute.depot : 'All Network'}".`}
              </p>
              <p className="mt-1">
                Section 1 above selects by general Vehicle Class, while Section 2 lets you pick specific fleet numbers from your Depot Bus Fleet.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeedDepotFleet}
              className="px-4 py-2 bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber font-black text-xs rounded-xl shadow transition cursor-pointer"
            >
              + Load Typical Fleet into {currentRoute.depot}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pr-1">
            {filteredBuses.map((bus) => {
              const tier = getBusTier(bus.id);
              const dimRisks = getDimensionRisks(
                bus.heightM,
                bus.widthM,
                bus.lengthM,
                bus.vehicleType === 'double_decker'
              );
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
                      <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                        {typeMeta?.label || bus.vehicleType} • H: {bus.heightM}m • W: {bus.widthM}m • L: {bus.lengthM}m • {bus.seatingCapacity} seats
                      </p>
                    </div>

                    {dimRisks.length > 0 && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200 shrink-0"
                        title={dimRisks.join(', ')}
                      >
                        Size Risk
                      </span>
                    )}
                  </div>

                  {(bus.notRecommendedForRoutes || bus.status === 'maintenance' || bus.status === 'retired') && (
                    <div className="bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 text-[10px] text-red-800 font-bold flex items-start space-x-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                      <span>
                        {bus.notRecommendedForRoutes
                          ? `Not Suitable: ${bus.fieldRestrictionReason || 'Field defect / handling / lights'}`
                          : `Status: ${bus.status.toUpperCase()} — Not in active service`}
                      </span>
                    </div>
                  )}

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
            placeholder="e.g. Narrow 2.33m midi buses safely clear all passing places on single-track sections and maintain required overhead clearance..."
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
            placeholder="e.g. Standard 11.8m single decker permitted as backup during peak cover or maintenance, provided speed is reduced to 15 mph through narrow sections..."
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
