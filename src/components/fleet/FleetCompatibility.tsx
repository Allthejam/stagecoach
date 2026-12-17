"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouteContext } from '@/context/RouteContext';
import { useFleetContext, BusVehicle, VehicleType, VEHICLE_TYPE_LABELS } from '@/context/FleetContext';
import { evaluateFleetCompatibility, detectAnyClearanceConflicts, calculateRouteBottleneckLimits } from '@/lib/calculations';
import {
  Bus,
  CheckCircle2,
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
  weightTonnes: number;
  standardLengths: number[];
  standardWeights: number[];
  turningRadiusM: number;
}

const DEFAULT_WEIGHT_BY_TYPE: Record<string, number> = {
  midi_bus: 11.5,
  single_decker: 16.5,
  double_decker: 18.0,
  electric_ev: 19.5,
  coach: 18.0,
  coach_single_axle: 18.0,
  coach_tri_axle: 24.5,
  articulated: 28.0,
};

const VEHICLE_CLASSES: VehicleClassSpec[] = [
  {
    type: 'midi_bus',
    label: 'Midi Bus (Narrow Road)',
    models: 'Optare Solo SR / ADL E200 Short',
    heightM: 2.9,
    widthM: 2.33,
    lengthM: 8.9,
    weightTonnes: 11.5,
    standardLengths: [7.9, 8.9, 9.7],
    standardWeights: [9.5, 11.5, 13.0],
    turningRadiusM: 9.2,
  },
  {
    type: 'single_decker',
    label: 'Single Decker (Low-Entry Chassis)',
    models: 'ADL Enviro200 MMC / Volvo B8RLE / MCV Evora',
    heightM: 3.0,
    widthM: 2.47,
    lengthM: 10.8,
    weightTonnes: 16.5,
    standardLengths: [10.8, 11.3, 12.1, 12.9],
    standardWeights: [15.0, 16.5, 18.0],
    turningRadiusM: 11.2,
  },
  {
    type: 'double_decker',
    label: 'Double Decker',
    models: 'ADL Enviro400 MMC / City',
    heightM: 4.3,
    widthM: 2.55,
    lengthM: 10.9,
    weightTonnes: 18.0,
    standardLengths: [10.3, 10.9, 11.5],
    standardWeights: [18.0, 19.5],
    turningRadiusM: 10.8,
  },
  {
    type: 'electric_ev',
    label: 'Electric EV (Low-Entry)',
    models: 'BYD ADL E200EV / Yutong E12',
    heightM: 3.2,
    widthM: 2.5,
    lengthM: 11.6,
    weightTonnes: 19.5,
    standardLengths: [10.9, 11.6, 12.1],
    standardWeights: [18.5, 19.5],
    turningRadiusM: 11.0,
  },
  {
    type: 'coach_single_axle',
    label: '2-Axle Coach (Single Rear Axle)',
    models: 'Plaxton Leopard / Volvo B8R / Midi Coach',
    heightM: 3.5,
    widthM: 2.55,
    lengthM: 12.0,
    weightTonnes: 18.0,
    standardLengths: [10.0, 12.0, 12.8, 13.2],
    standardWeights: [14.5, 18.0, 19.0],
    turningRadiusM: 11.4,
  },
  {
    type: 'coach_tri_axle',
    label: 'Tri-Axle Coach (3-Axle Long / Heavy)',
    models: 'Plaxton Elite i / Volvo B11RT / Van Hool',
    heightM: 3.7,
    widthM: 2.55,
    lengthM: 15.0,
    weightTonnes: 24.5,
    standardLengths: [13.8, 14.5, 15.0],
    standardWeights: [24.0, 24.5, 26.0],
    turningRadiusM: 12.8,
  },
  {
    type: 'articulated',
    label: 'Articulated / Bendy',
    models: 'Mercedes Citaro G / Volvo 7900A',
    heightM: 3.2,
    widthM: 2.55,
    lengthM: 18.0,
    weightTonnes: 28.0,
    standardLengths: [18.0],
    standardWeights: [28.0],
    turningRadiusM: 12.8,
  },
];

export default function FleetCompatibility() {
  const { currentRoute, updateCurrentRoute, showToast } = useRouteContext();
  const { buses, addBus } = useFleetContext();

  const restrictions = currentRoute?.vehicleRestrictions;

  const [activeSelectionTab, setActiveSelectionTab] = useState<'depot_fleet' | 'vehicle_classes'>('depot_fleet');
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
  const [unlimitedClearance, setUnlimitedClearance] = useState<boolean>(false);
  const [showAnyConflictModal, setShowAnyConflictModal] = useState<boolean>(false);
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
  const [selectedClassWeights, setSelectedClassWeights] = useState<Record<string, number>>({
    midi_bus: 11.5,
    single_decker: 16.5,
    double_decker: 18.0,
    electric_ev: 19.5,
    coach_single_axle: 18.0,
    coach_tri_axle: 24.5,
    articulated: 28.0,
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
    setUnlimitedClearance(Boolean(vr.unlimitedClearance));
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

  const anyConflicts = detectAnyClearanceConflicts(currentRoute.hazards, currentRoute.escapeRoutes || []);
  const bottleneck = calculateRouteBottleneckLimits(currentRoute.hazards, currentRoute.escapeRoutes || []);
  const effectiveMaxHeightM =
    bottleneck.maxHeightM !== null
      ? unlimitedClearance
        ? bottleneck.maxHeightM
        : Math.min(maxHeightM || 99, bottleneck.maxHeightM)
      : unlimitedClearance
      ? null
      : maxHeightM;
  const effectiveMaxWidthM =
    bottleneck.maxWidthM !== null
      ? unlimitedClearance
        ? bottleneck.maxWidthM
        : Math.min(maxWidthM || 99, bottleneck.maxWidthM)
      : unlimitedClearance
      ? null
      : maxWidthM;
  const effectiveMaxLengthM =
    bottleneck.maxLengthM !== null
      ? unlimitedClearance
        ? bottleneck.maxLengthM
        : Math.min(maxLengthM || 99, bottleneck.maxLengthM)
      : unlimitedClearance
      ? null
      : maxLengthM;
  const effectiveMaxWeightT =
    bottleneck.maxWeightTonnes !== null
      ? compatibility.minBridgeWeightTonnes !== null
        ? Math.min(compatibility.minBridgeWeightTonnes, bottleneck.maxWeightTonnes)
        : bottleneck.maxWeightTonnes
      : compatibility.minBridgeWeightTonnes;

  const persistRestrictions = (overrides: Partial<typeof restrictions>) => {
    updateCurrentRoute((prev) => ({
      ...prev,
      vehicleRestrictions: {
        ...prev.vehicleRestrictions,
        maxVehicleHeightM: Number(maxHeightM) || 4.4,
        maxVehicleWidthM: Number(maxWidthM) || 2.55,
        maxVehicleLengthM: Number(maxLengthM) || 15.0,
        minTurningRadiusM: Number(minTurningM) || 12.5,
        unlimitedClearance,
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

  const getBusTier = (busId: string): AllocationTier => {
    if (recommendedIds.includes(busId)) return 'recommended';
    if (backupIds.includes(busId)) return 'backup';
    return 'none';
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

  const applySafeLimitsFromHazards = () => {
    const { suggestedLimits } = anyConflicts;
    setUnlimitedClearance(false);
    setMaxHeightM(suggestedLimits.maxVehicleHeightM);
    setMaxWidthM(suggestedLimits.maxVehicleWidthM);
    setMaxLengthM(suggestedLimits.maxVehicleLengthM);
    setMinTurningM(suggestedLimits.minTurningRadiusM);
    persistRestrictions({
      unlimitedClearance: false,
      ...suggestedLimits,
    });
    setShowAnyConflictModal(false);
    showToast(
      `Applied safe limits from route hazards (Max H: ${suggestedLimits.maxVehicleHeightM}m, W: ${suggestedLimits.maxVehicleWidthM}m, L: ${suggestedLimits.maxVehicleLengthM}m)`
    );
  };

  const applyClearancePreset = (preset: 'any' | 'narrow' | 'standard' | 'full', forceAny = false) => {
    if (preset === 'any') {
      if (anyConflicts.hasConflict && !forceAny) {
        setShowAnyConflictModal(true);
        return;
      }
      setUnlimitedClearance(true);
      persistRestrictions({ unlimitedClearance: true });
      setShowAnyConflictModal(false);
      showToast(
        anyConflicts.hasConflict
          ? 'Applied ANY Road Clearance — Hazard prohibitions remain enforced'
          : 'Applied ANY Vehicle — No road dimensional clearance limits'
      );
    } else if (preset === 'narrow') {
      setUnlimitedClearance(false);
      setMaxHeightM(3.2);
      setMaxWidthM(2.35);
      setMaxLengthM(9.5);
      setMinTurningM(9.5);
      persistRestrictions({ unlimitedClearance: false, maxVehicleHeightM: 3.2, maxVehicleWidthM: 2.35, maxVehicleLengthM: 9.5, minTurningRadiusM: 9.5 });
      showToast('Applied Narrow Rural Road limits (Max W: 2.35m, L: 9.5m)');
    } else if (preset === 'standard') {
      setUnlimitedClearance(false);
      setMaxHeightM(3.5);
      setMaxWidthM(2.5);
      setMaxLengthM(12.0);
      setMinTurningM(11.5);
      persistRestrictions({ unlimitedClearance: false, maxVehicleHeightM: 3.5, maxVehicleWidthM: 2.5, maxVehicleLengthM: 12.0, minTurningRadiusM: 11.5 });
      showToast('Applied Standard Single-Deck limits (Max W: 2.50m, L: 12.0m)');
    } else {
      setUnlimitedClearance(false);
      setMaxHeightM(4.4);
      setMaxWidthM(2.55);
      setMaxLengthM(15.0);
      setMinTurningM(12.5);
      persistRestrictions({ unlimitedClearance: false, maxVehicleHeightM: 4.4, maxVehicleWidthM: 2.55, maxVehicleLengthM: 15.0, minTurningRadiusM: 12.5 });
      showToast('Applied Full Fleet limits (Max H: 4.4m, W: 2.55m, L: 15.0m)');
    }
  };

  const handleSeedDepotFleet = async () => {
    const depotName = currentRoute.depot || 'Aviemore Depot';
    const regionName = currentRoute.region || 'Highlands';
    const starterFleet: Omit<BusVehicle, 'id' | 'updatedAt'>[] = [
      { fleetNumber: '47801', registration: 'SN68 AVO', region: regionName, depot: depotName, vehicleType: 'midi_bus', makeModel: 'Optare Solo SR (Narrow)', heightM: 2.9, widthM: 2.33, lengthM: 8.9, weightTonnes: 11.5, turningRadiusM: 9.2, seatingCapacity: 28, isEv: false, status: 'in_service' },
      { fleetNumber: '37412', registration: 'YX69 AVB', region: regionName, depot: depotName, vehicleType: 'single_decker', makeModel: 'ADL Enviro200 MMC (10.8m)', heightM: 3.0, widthM: 2.47, lengthM: 10.8, weightTonnes: 15.0, turningRadiusM: 10.5, seatingCapacity: 39, isEv: false, status: 'in_service' },
      { fleetNumber: '26305', registration: 'SN21 AVC', region: regionName, depot: depotName, vehicleType: 'single_decker', makeModel: 'ADL Enviro200 MMC (11.3m)', heightM: 3.0, widthM: 2.47, lengthM: 11.3, weightTonnes: 16.5, turningRadiusM: 11.0, seatingCapacity: 41, isEv: false, status: 'in_service' },
      { fleetNumber: '21310', registration: 'SF71 AVD', region: regionName, depot: depotName, vehicleType: 'single_decker', makeModel: 'Volvo B8RLE / MCV Evora (12.1m)', heightM: 3.1, widthM: 2.52, lengthM: 12.1, weightTonnes: 18.0, turningRadiusM: 11.6, seatingCapacity: 46, isEv: false, status: 'in_service' },
      { fleetNumber: '11204', registration: 'SN70 AVE', region: regionName, depot: depotName, vehicleType: 'double_decker', makeModel: 'ADL Enviro400 MMC', heightM: 4.3, widthM: 2.55, lengthM: 10.9, weightTonnes: 18.0, turningRadiusM: 10.8, seatingCapacity: 76, isEv: false, status: 'in_service' },
      { fleetNumber: '53602', registration: 'SV22 AVF', region: regionName, depot: depotName, vehicleType: 'coach_single_axle', makeModel: 'Plaxton Leopard (2-Axle Coach)', heightM: 3.5, widthM: 2.55, lengthM: 12.0, weightTonnes: 18.0, turningRadiusM: 11.4, seatingCapacity: 53, isEv: false, status: 'in_service' },
      { fleetNumber: '54801', registration: 'SV23 AVG', region: regionName, depot: depotName, vehicleType: 'coach_tri_axle', makeModel: 'Plaxton Elite i (Tri-Axle Coach)', heightM: 3.7, widthM: 2.55, lengthM: 15.0, weightTonnes: 24.5, turningRadiusM: 12.8, seatingCapacity: 65, isEv: false, status: 'in_service' },
    ];
    for (const b of starterFleet) {
      await addBus(b);
    }
    showToast(`Added ${starterFleet.length} typical vehicles to ${depotName} fleet`);
  };

  const handleSaveAllocation = () => {
    persistRestrictions({});
    showToast(
      `Saved Fleet Clearance: ${recommendedIds.length + recommendedTypes.length} Recommended, ${backupIds.length + backupTypes.length} Backup`
    );
  };

  const getVehicleComplianceIssues = (
    heightM: number,
    widthM: number,
    lengthM: number,
    weightTonnes: number,
    vehicleType: string
  ): string[] => {
    const issues: string[] = [];
    if (!compatibility.doubleDeckerSafe && vehicleType === 'double_decker') {
      issues.push('Double-Decker Prohibited by Hazard');
    } else if (effectiveMaxHeightM && heightM > effectiveMaxHeightM) {
      issues.push(
        bottleneck.maxHeightM !== null && effectiveMaxHeightM === bottleneck.maxHeightM
          ? `Height (${heightM}m > ${effectiveMaxHeightM}m bottleneck: ${bottleneck.heightSource})`
          : `Height (${heightM}m > ${effectiveMaxHeightM}m)`
      );
    }
    if (
      !compatibility.coachSafe &&
      (vehicleType === 'coach_tri_axle' || vehicleType === 'coach' || lengthM >= 13.5)
    ) {
      issues.push('Long Coach Prohibited by Hazard');
    } else if (effectiveMaxLengthM && lengthM > effectiveMaxLengthM) {
      issues.push(
        bottleneck.maxLengthM !== null && effectiveMaxLengthM === bottleneck.maxLengthM
          ? `Length (${lengthM}m > ${effectiveMaxLengthM}m bottleneck: ${bottleneck.lengthSource})`
          : `Length (${lengthM}m > ${effectiveMaxLengthM}m)`
      );
    }
    if (effectiveMaxWidthM && widthM > effectiveMaxWidthM) {
      issues.push(
        bottleneck.maxWidthM !== null && effectiveMaxWidthM === bottleneck.maxWidthM
          ? `Width (${widthM}m > ${effectiveMaxWidthM}m bottleneck: ${bottleneck.widthSource})`
          : `Width (${widthM}m > ${effectiveMaxWidthM}m)`
      );
    }
    if (effectiveMaxWeightT !== null && weightTonnes > effectiveMaxWeightT) {
      issues.push(`Weight (${weightTonnes}t > ${effectiveMaxWeightT}t limit)`);
    }
    return issues;
  };

  const totalRecommended = recommendedIds.length + recommendedTypes.length;
  const totalBackup = backupIds.length + backupTypes.length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24 md:pb-12">

      {/* Header Banner */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-stagecoach-blue text-xs font-black uppercase">
              Route {currentRoute.routeNumber}
            </span>
            <span className="text-xs text-slate-500 font-semibold">Fleet Clearance & Vehicle Allocation</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            Approved Fleet & Road Dimensions
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Set route road limits, select Recommended & Backup vehicles, and record your operational reasons.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAllocation}
          className="inline-flex items-center space-x-2 px-5 py-2.5 bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber font-black text-xs sm:text-sm rounded-xl shadow-lg transition cursor-pointer active:scale-95"
        >
          <Save className="w-4 h-4" />
          <span>Save Notes & Limits</span>
        </button>
      </div>

      {/* Warning Alert Banner if hazard prohibitions exist */}
      {compatibility.warnings.length > 0 && (
        <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-5">
          <div className="flex items-center space-x-2 text-red-800 font-extrabold text-sm mb-2">
            <ShieldAlert className="w-5 h-5 text-red-600" />
            <span>CRITICAL ROUTE HAZARD WARNINGS ({compatibility.warnings.length})</span>
          </div>
          <ul className="space-y-1.5 pl-6 list-disc text-xs sm:text-sm text-red-700 font-medium">
            {compatibility.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 1. Route Road Clearance Limits */}
      <div className="bg-slate-900 text-white p-5 sm:p-6 rounded-2xl border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black flex items-center space-x-2 text-white">
              <Ruler className="w-4 h-4 text-stagecoach-amber" />
              <span>Route Road Clearance Limits (Height / Width / Length)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Vehicles exceeding these limits are automatically flagged below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyClearancePreset('any')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                unlimitedClearance
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                  : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
              }`}
            >
              ANY (No Limits)
            </button>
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
              className="px-2.5 py-1.5 rounded-lg bg-slate-700/60 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[11px] font-bold cursor-pointer"
            >
              Full Fleet
            </button>
          </div>
        </div>

        {unlimitedClearance ? (
          <div className="space-y-3">
            <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <span className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 text-sm font-black tracking-wide">
                  ANY
                </span>
                <div>
                  <p className="text-sm font-black text-emerald-200">
                    Unrestricted Road Clearance — Suitable for Any Bus or Coach
                  </p>
                  <p className="text-xs text-emerald-300/80">
                    No height, width, length, or turning-radius road limits applied (trunk road / unrestricted corridor).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUnlimitedClearance(false);
                  persistRestrictions({ unlimitedClearance: false });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold cursor-pointer"
              >
                Set Custom Limits
              </button>
            </div>

            {anyConflicts.hasConflict && (
              <div className="bg-red-950/70 border border-red-500/60 rounded-xl p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start space-x-3">
                  <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs sm:text-sm font-black text-red-200">
                      Safeguard Alert: &quot;ANY&quot; Conflicts With Logged Route Hazards ({anyConflicts.conflictReasons.length})
                    </p>
                    <ul className="text-xs text-red-200/90 list-disc list-inside space-y-0.5">
                      {anyConflicts.conflictReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-amber-300 font-semibold pt-1">
                      Affected vehicles remain blocked below, or switch to safe dimensional limits now.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={applySafeLimitsFromHazards}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow cursor-pointer shrink-0"
                >
                  Resolve Conflict: Apply Safe Limits
                </button>
              </div>
            )}
            {bottleneck.hasBottleneck && (
              <div className="bg-amber-950/60 border border-amber-500/50 rounded-xl p-3.5 text-xs text-amber-100 space-y-1">
                <div className="font-black uppercase tracking-wider text-stagecoach-amber flex items-center space-x-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Active Fixed-Route Bottleneck Ceiling (Strictest Limit Across All Hazards &amp; Alternative Routes)</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-amber-100/90 font-semibold">
                  {bottleneck.summaryItems.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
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
        {bottleneck.hasBottleneck && (
          <div className="bg-amber-950/60 border border-amber-500/50 rounded-xl p-3.5 text-xs text-amber-100 space-y-1">
            <div className="font-black uppercase tracking-wider text-stagecoach-amber flex items-center space-x-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Active Fixed-Route Bottleneck Ceiling (Strictest Limit Across All Hazards &amp; Alternative Routes)</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-amber-100/90 font-semibold">
              {bottleneck.summaryItems.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}
          </div>
        )}
      </div>

      {/* 2. Unified Fleet & Vehicle Selection */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSelectionTab('depot_fleet')}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center space-x-1.5 transition cursor-pointer ${
                activeSelectionTab === 'depot_fleet'
                  ? 'bg-stagecoach-navy text-stagecoach-amber shadow'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Bus className="w-4 h-4" />
              <span>Depot Fleet ({currentRoute.depot})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSelectionTab('vehicle_classes')}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center space-x-1.5 transition cursor-pointer ${
                activeSelectionTab === 'vehicle_classes'
                  ? 'bg-stagecoach-navy text-stagecoach-amber shadow'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Vehicle Classes (Lengths &amp; Weights)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              {totalRecommended} Recommended
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
              {totalBackup} Backup
            </span>
            <Link
              href="/fleet"
              className="px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-white transition"
            >
              Edit / Manage Fleet
            </Link>
          </div>
        </div>

        {/* TAB 1: Depot Fleet (Clean Section-1 Card Style) */}
        {activeSelectionTab === 'depot_fleet' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={fleetSearch}
                  onChange={(e) => setFleetSearch(e.target.value)}
                  placeholder="Search fleet #, reg, model..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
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
                {depotOnlyFilter ? `Showing Depot: ${currentRoute.depot}` : 'Showing All Network Fleet'}
              </button>
            </div>

            {filteredBuses.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 space-y-3">
                <p className="font-bold text-slate-700">
                  {buses.length === 0
                    ? `No individual buses registered in ${currentRoute.depot} yet.`
                    : `No buses matched in "${depotOnlyFilter ? currentRoute.depot : 'All Network'}".`}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleSeedDepotFleet}
                    className="px-4 py-2 bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber font-black text-xs rounded-xl shadow transition cursor-pointer"
                  >
                    + Load Typical Fleet into {currentRoute.depot}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSelectionTab('vehicle_classes')}
                    className="px-4 py-2 bg-white border border-slate-300 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-100 cursor-pointer"
                  >
                    Or Select by General Vehicle Class
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredBuses.map((bus) => {
                  const tier = getBusTier(bus.id);
                  const busWeight = bus.weightTonnes ?? DEFAULT_WEIGHT_BY_TYPE[bus.vehicleType] ?? 18.0;
                  const issues = getVehicleComplianceIssues(
                    bus.heightM,
                    bus.widthM,
                    bus.lengthM,
                    busWeight,
                    bus.vehicleType
                  );
                  const isBlocked = issues.length > 0 || Boolean(bus.notRecommendedForRoutes) || bus.status === 'maintenance' || bus.status === 'retired';
                  const typeMeta = VEHICLE_TYPE_LABELS[bus.vehicleType];
                  return (
                    <div
                      key={bus.id}
                      className={`p-3.5 rounded-xl border-2 transition-all flex flex-col justify-between gap-2.5 ${
                        isBlocked
                          ? 'border-red-300 bg-red-50/40'
                          : tier === 'recommended'
                          ? 'border-emerald-500 bg-emerald-50/40'
                          : tier === 'backup'
                          ? 'border-amber-500 bg-amber-50/40'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-black text-slate-900">#{bus.fleetNumber}</span>
                              <span className="text-[10px] font-mono bg-white px-1.5 py-0.5 rounded text-slate-700 border border-slate-200">
                                {bus.registration}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-slate-700 truncate mt-0.5">
                              {bus.makeModel}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {typeMeta?.label || bus.vehicleType} • {bus.seatingCapacity} seats
                            </div>
                          </div>

                          {issues.length > 0 && (
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white shrink-0"
                              title={issues.join(' | ')}
                            >
                              Prohibited
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <span className={`px-1.5 py-0.5 rounded border ${
                            effectiveMaxHeightM && bus.heightM > effectiveMaxHeightM ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            H: {bus.heightM}m
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border ${
                            effectiveMaxWidthM && bus.widthM > effectiveMaxWidthM ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            W: {bus.widthM}m
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border ${
                            effectiveMaxLengthM && bus.lengthM > effectiveMaxLengthM ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            L: {bus.lengthM}m
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border ${
                            effectiveMaxWeightT !== null && busWeight > effectiveMaxWeightT
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            Wt: {busWeight}t
                          </span>
                        </div>

                        {(issues.length > 0 || bus.notRecommendedForRoutes || bus.status === 'maintenance' || bus.status === 'retired') && (
                          <div className="bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 text-[10px] text-red-800 font-bold flex items-start space-x-1">
                            <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                            <span>
                              {issues.length > 0
                                ? issues.join(' • ')
                                : bus.notRecommendedForRoutes
                                ? `Not Suitable: ${bus.fieldRestrictionReason || 'Field defect / handling / lights'}`
                                : `Status: ${bus.status.toUpperCase()} — Not in active service`}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                        <button
                          type="button"
                          disabled={isBlocked}
                          onClick={() => setBusTier(bus.id, tier === 'recommended' ? 'none' : 'recommended')}
                          className={`py-1.5 px-2 rounded-lg border transition ${
                            isBlocked
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                              : tier === 'recommended'
                              ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm cursor-pointer'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 cursor-pointer'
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
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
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
            )}
          </div>
        )}

        {/* TAB 2: General Vehicle Classes */}
        {activeSelectionTab === 'vehicle_classes' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {VEHICLE_CLASSES.map((vc) => {
              const tier = getClassTier(vc.type);
              const activeLengthM = selectedClassLengths[vc.type] ?? vc.lengthM;
              const activeWeightT = selectedClassWeights[vc.type] ?? vc.weightTonnes;
              const issues = getVehicleComplianceIssues(
                vc.heightM,
                vc.widthM,
                activeLengthM,
                activeWeightT,
                vc.type
              );
              const isBlocked = issues.length > 0;
              return (
                <div
                  key={vc.type}
                  className={`p-3.5 rounded-xl border-2 transition-all flex flex-col justify-between gap-2.5 ${
                    isBlocked
                      ? 'border-red-300 bg-red-50/40'
                      : tier === 'recommended'
                      ? 'border-emerald-500 bg-emerald-50/40'
                      : tier === 'backup'
                      ? 'border-amber-500 bg-amber-50/40'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-slate-900">{vc.label}</div>
                        <div className="text-[10px] text-slate-500">{vc.models}</div>
                      </div>
                      {isBlocked && (
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white shrink-0"
                          title={issues.join(' | ')}
                        >
                          Prohibited
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className={`px-1.5 py-0.5 rounded border ${
                        effectiveMaxHeightM && vc.heightM > effectiveMaxHeightM ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        H: {vc.heightM}m
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border ${
                        effectiveMaxWidthM && vc.widthM > effectiveMaxWidthM ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        W: {vc.widthM}m
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border ${
                        effectiveMaxLengthM && activeLengthM > effectiveMaxLengthM ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        L: {activeLengthM}m
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border ${
                        effectiveMaxWeightT !== null && activeWeightT > effectiveMaxWeightT
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        Wt: {activeWeightT}t
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase mr-0.5">Lengths:</span>
                      {vc.standardLengths.map((len) => {
                        const isSelectedLen = activeLengthM === len;
                        const exceedsLen = Boolean(effectiveMaxLengthM && len > effectiveMaxLengthM);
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

                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase mr-0.5">Weights:</span>
                      {vc.standardWeights.map((wt) => {
                        const isSelectedWt = activeWeightT === wt;
                        const exceedsWt = compatibility.minBridgeWeightTonnes !== null && wt > compatibility.minBridgeWeightTonnes;
                        return (
                          <button
                            key={wt}
                            type="button"
                            onClick={() => setSelectedClassWeights((prev) => ({ ...prev, [vc.type]: wt }))}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                              isSelectedWt
                                ? exceedsWt
                                  ? 'bg-red-600 text-white border-red-700'
                                  : 'bg-stagecoach-navy text-white border-stagecoach-navy'
                                : exceedsWt
                                ? 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {wt}t
                          </button>
                        );
                      })}
                    </div>

                    {isBlocked && (
                      <div className="bg-red-50 border border-red-200 rounded-lg px-2 py-1 text-[10px] text-red-800 font-bold">
                        🚫 {issues.join(' • ')}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={() => setClassTier(vc.type, tier === 'recommended' ? 'none' : 'recommended')}
                      className={`py-1.5 px-2 rounded-lg border transition ${
                        isBlocked
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          : tier === 'recommended'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm cursor-pointer'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 cursor-pointer'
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
        )}
      </div>

      {/* 3. Operational Justifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-2xl border-2 border-emerald-200 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center space-x-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Why Recommended Vehicles Are Suitable</span>
            </label>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Primary Choice
            </span>
          </div>
          <textarea
            rows={3}
            value={recommendedReason}
            onChange={(e) => setRecommendedReason(e.target.value)}
            placeholder="e.g. Narrow 2.33m midi buses & 10.8m E200s safely clear passing bays and low trees..."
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
            rows={3}
            value={backupReason}
            onChange={(e) => setBackupReason(e.target.value)}
            placeholder="e.g. Standard 11.3m single decker permitted as backup during maintenance, max 15 mph at pinch points..."
            className="w-full text-xs sm:text-sm p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* 4. Engineering Directive */}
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
          placeholder="All approved depot vehicles permitted pending regular maintenance checks."
          className="w-full text-xs sm:text-sm p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
        />
      </div>

      {/* Conflict Safeguard Modal for ANY preset */}
      {showAnyConflictModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="bg-red-600 text-white px-5 py-4 flex items-center space-x-3">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="text-base font-black">Conflicting Route Hazards Detected</h3>
                <p className="text-xs text-red-100">
                  &quot;ANY (No Limits)&quot; conflicts with vehicle restrictions logged on this route.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 font-medium">
                The following {anyConflicts.conflictReasons.length} hazard(s) on the map restrict which vehicles can safely operate on this route:
              </p>

              <ul className="bg-red-50 border border-red-200 rounded-xl p-3.5 space-y-1.5 text-xs text-red-900 font-semibold max-h-48 overflow-y-auto">
                {anyConflicts.conflictReasons.map((reason, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
                Recommended safe limits based on logged hazards:{' '}
                <strong className="text-slate-900">
                  Max H: {anyConflicts.suggestedLimits.maxVehicleHeightM}m, W: {anyConflicts.suggestedLimits.maxVehicleWidthM}m, L: {anyConflicts.suggestedLimits.maxVehicleLengthM}m
                </strong>
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAnyConflictModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applySafeLimitsFromHazards}
                  className="px-3.5 py-2 rounded-xl bg-stagecoach-navy hover:bg-slate-800 text-stagecoach-amber text-xs font-black cursor-pointer"
                >
                  Apply Recommended Safe Limits
                </button>
                <button
                  type="button"
                  onClick={() => applyClearancePreset('any', true)}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  Use ANY (Keep Hazard Blocks)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
