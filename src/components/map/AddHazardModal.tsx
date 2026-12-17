"use client";

import React, { useState, useEffect } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { HazardCategory, HazardObservation, HazardSeverity, HazardLikelihood, HazardCoverageType, HazardSeasonality, RouteDirection } from '@/types/route';
import { getRiskLevel, detectAnyClearanceConflicts } from '@/lib/calculations';
import { compressImageFile } from '@/lib/storage';
import { AlertTriangle, Camera, X, ShieldCheck, Gauge, Bus, MapPin } from 'lucide-react';

const hazardCategories: HazardCategory[] = [
  'Low Bridge',
  'Narrow Bridge',
  'Weight Limit / Weak Bridge',
  'Tree Strike / Overhanging Foliage',
  'School Zone / Pedestrian Density',
  'Blind Corner / Narrow Carriageway',
  'Tight Turning Radius',
  'Turning Area (Reversing)',
  'Steep Gradient / Poor Camber',
  'Traffic Congestion / Unsignalised Junction',
  'Roadworks / Temporary Diversion',
  'Parked Vehicles / Bottleneck',
  'Accident Zone',
  'Flooding Area (Ford)',
  'Level Crossing',
  'Other Operational Hazard',
];

export default function AddHazardModal() {
  const {
    isAddHazardModalOpen,
    setIsAddHazardModalOpen,
    pendingCoords,
    pendingEndCoords,
    setPendingEndCoords,
    convertingStopId,
    setConvertingStopId,
    currentRoute,
    updateCurrentRoute,
    showConfirmModal,
    showToast,
    setActiveTab,
    setGisToolMode,
  } = useRouteContext();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HazardCategory>('Low Bridge');
  const [locationName, setLocationName] = useState('');
  const [severity, setSeverity] = useState<HazardSeverity>(4);
  const [likelihood, setLikelihood] = useState<HazardLikelihood>(3);
  const [residualSeverity, setResidualSeverity] = useState<HazardSeverity>(3);
  const [residualLikelihood, setResidualLikelihood] = useState<HazardLikelihood>(1);
  const [controlMeasures, setControlMeasures] = useState('');
  const [speedLimitMph, setSpeedLimitMph] = useState<number | ''>(20);
  const [weightLimitTonnes, setWeightLimitTonnes] = useState<number | ''>('');
  const [maxVehicleLengthM, setMaxVehicleLengthM] = useState<number | ''>('');
  const [maxVehicleWidthM, setMaxVehicleWidthM] = useState<number | ''>('');
  const [maxVehicleHeightM, setMaxVehicleHeightM] = useState<number | ''>('');
  const [alarpConfirmed, setAlarpConfirmed] = useState(false);
  const [alarpJustification, setAlarpJustification] = useState('');
  const [assessorNotes, setAssessorNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  
  const [prohibitDoubleDeck, setProhibitDoubleDeck] = useState(false);
  const [prohibitCoach, setProhibitCoach] = useState(false);
  const [coverageType, setCoverageType] = useState<HazardCoverageType>('point');
  const [endLocationName, setEndLocationName] = useState('');
  const [seasonality, setSeasonality] = useState<HazardSeasonality>('all_year');
  const [direction, setDirection] = useState<RouteDirection>('both');
  const [winterSeverity, setWinterSeverity] = useState<HazardSeverity>(4);
  const [winterLikelihood, setWinterLikelihood] = useState<HazardLikelihood>(4);

  useEffect(() => {
    if (isAddHazardModalOpen) {
      setTitle('');
      setLocationName('');
      setEndLocationName('');
      setControlMeasures('');
      setAssessorNotes('');
      setPhotos([]);
      setSeverity(4);
      setLikelihood(3);
      setResidualSeverity(3);
      setResidualLikelihood(1);
      setSpeedLimitMph(20);
      setWeightLimitTonnes('');
      setMaxVehicleLengthM('');
      setMaxVehicleWidthM('');
      setMaxVehicleHeightM('');
      setAlarpConfirmed(false);
      setAlarpJustification('');
      setProhibitDoubleDeck(false);
      setProhibitCoach(false);
      setCoverageType(pendingEndCoords ? 'stretch' : 'point');
      setSeasonality('all_year');
      setDirection('both');
      setWinterSeverity(4);
      setWinterLikelihood(4);
    }
  }, [isAddHazardModalOpen, pendingEndCoords]);

  // Auto-set category specific defaults
  useEffect(() => {
    if (category === 'Low Bridge') {
      setProhibitDoubleDeck(true);
      if (!controlMeasures) {
        setControlMeasures('Mandatory vehicle height check. Double-deckers prohibited. Drive in center carriageway arch.');
      }
    } else if (category === 'Tree Strike / Overhanging Foliage') {
      if (!controlMeasures) {
        setControlMeasures('Tree branch overhang at nearside. Reduce speed to 15 mph. Log council trimming request.');
      }
    } else if (category === 'Narrow Bridge') {
      if (!controlMeasures) {
        setControlMeasures('Give way to oncoming traffic before bridge entry. Reduce speed to 10 mph, fold mirrors if required, and check parapet clearance.');
      }
    } else if (category === 'Weight Limit / Weak Bridge') {
      setSpeedLimitMph(5);
      if (!controlMeasures) {
        setControlMeasures('Strict bridge weight limit & low speed restriction (5–10 mph). Do not exceed posted gross vehicle weight; single-vehicle crossing only.');
      }
    } else if (category === 'Accident Zone') {
      if (!controlMeasures) {
        setControlMeasures('Known collision hotspot. Reduce speed, increase following distance, and maintain heightened observation on approach.');
      }
    } else if (category === 'Flooding Area (Ford)') {
      if (!controlMeasures) {
        setControlMeasures('Assess water depth via gauge post before entry. Do not enter if depth exceeds safe axle/exhaust limit; use diversion if flooded.');
      }
    } else if (category === 'Turning Area (Reversing)') {
      if (!controlMeasures) {
        setControlMeasures('Reversing manoeuvre required to turn vehicle. Use reversing camera, hazard lights, and banksman where available; check rear/nearside swing.');
      }
    }
  }, [category]);

  if (!isAddHazardModalOpen || !pendingCoords) return null;

  const initialScore = severity * likelihood;
  const residualScore = residualSeverity * residualLikelihood;
  const initialRisk = getRiskLevel(initialScore);
  const residualRisk = getRiskLevel(residualScore);

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setIsProcessingPhoto(true);
      try {
        const compressedBase64 = await compressImageFile(e.target.files[0]);
        setPhotos((prev) => [...prev, compressedBase64]);
        showToast('Photo captured & compressed');
      } catch (err) {
        console.error(err);
      } finally {
        setIsProcessingPhoto(false);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedLocation =
      coverageType === 'entire_route' && !locationName.trim()
        ? 'Entire Route Corridor'
        : locationName.trim();
    if (!title.trim() || !resolvedLocation) return;

    const restrictions: string[] = [];
    if (prohibitDoubleDeck) restrictions.push('Double Deck Vehicles Prohibited');
    if (prohibitCoach) restrictions.push('Long Coaches (15m) Prohibited');

    const winterScore = seasonality === 'winter_critical' ? winterSeverity * winterLikelihood : undefined;

    const newHazard: HazardObservation = {
      id: `haz-${Date.now().toString(36)}`,
      title: title.trim(),
      category: category,
      direction,
      coverageType,
      lat: pendingCoords[0],
      lng: pendingCoords[1],
      endLat: coverageType === 'stretch' && pendingEndCoords ? pendingEndCoords[0] : undefined,
      endLng: coverageType === 'stretch' && pendingEndCoords ? pendingEndCoords[1] : undefined,
      locationName: resolvedLocation,
      endLocationName: coverageType === 'stretch' && endLocationName.trim() ? endLocationName.trim() : undefined,
      seasonality,
      winterSeverity: seasonality === 'winter_critical' ? winterSeverity : undefined,
      winterLikelihood: seasonality === 'winter_critical' ? winterLikelihood : undefined,
      winterScore,
      severity: severity,
      likelihood: likelihood,
      initialScore: initialScore,
      residualSeverity: residualSeverity,
      residualLikelihood: residualLikelihood,
      residualScore: residualScore,
      controlMeasures: controlMeasures.trim() || 'Standard defensive driving and adherence to speed limit.',
      speedLimitMph: speedLimitMph !== '' ? Number(speedLimitMph) : undefined,
      weightLimitTonnes: weightLimitTonnes !== '' ? Number(weightLimitTonnes) : undefined,
      maxVehicleHeightM: maxVehicleHeightM !== '' ? Number(maxVehicleHeightM) : undefined,
      maxVehicleWidthM: maxVehicleWidthM !== '' ? Number(maxVehicleWidthM) : undefined,
      maxVehicleLengthM: maxVehicleLengthM !== '' ? Number(maxVehicleLengthM) : undefined,
      alarpConfirmed,
      alarpJustification: alarpJustification.trim() || undefined,
      vehicleRestrictions: restrictions.length > 0 ? restrictions : undefined,
      photos: photos,
      assessorNotes: assessorNotes.trim() || undefined,
      timestamp: new Date().toISOString(),
    };

    const commitNewHazard = (disableUnlimitedClearance: boolean) => {
      updateCurrentRoute((prev) => {
        const nextHazards = [...prev.hazards, newHazard];
        const nextSuggested = detectAnyClearanceConflicts(nextHazards, prev.escapeRoutes || []).suggestedLimits;
        return {
          ...prev,
          hazards: nextHazards,
          stops: convertingStopId
            ? prev.stops.filter((s) => s.id !== convertingStopId)
            : prev.stops,
          vehicleRestrictions: disableUnlimitedClearance
            ? {
                ...prev.vehicleRestrictions,
                unlimitedClearance: false,
                ...nextSuggested,
              }
            : prev.vehicleRestrictions,
        };
      });

      const wasConverted = Boolean(convertingStopId);
      setConvertingStopId(null);
      setPendingEndCoords(null);
      setIsAddHazardModalOpen(false);
      showToast(
        disableUnlimitedClearance
          ? `Logged Hazard "${newHazard.title}" & switched Road Clearance off "ANY"`
          : wasConverted
          ? `Converted stop to Hazard: "${newHazard.title}" (Residual Risk ${residualScore})`
          : `Logged Hazard: "${newHazard.title}" (Residual Risk ${residualScore})`
      );
    };

    const hazardConflict = detectAnyClearanceConflicts([newHazard]);
    if (currentRoute?.vehicleRestrictions?.unlimitedClearance && hazardConflict.hasConflict) {
      showConfirmModal({
        title: 'Conflict With Route "ANY" Clearance',
        message: `This route's Road Clearance is currently set to "ANY (No Limits)", which conflicts with this hazard (${hazardConflict.conflictReasons.join('; ')}). Confirm to save the hazard and automatically switch Road Clearance off "ANY" to safe dimensional limits.`,
        confirmText: 'Save Hazard & Remove "ANY"',
        onConfirm: () => commitNewHazard(true),
      });
      return;
    }

    commitNewHazard(false);
  };

  return (
    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-stagecoach-navy text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center text-white">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Pin Geotagged Hazard</h3>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <p className="text-[11px] text-slate-300 font-mono">
                  GPS: {pendingCoords[0].toFixed(5)}, {pendingCoords[1].toFixed(5)}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddHazardModalOpen(false);
                    setActiveTab('map');
                    setGisToolMode('drop_hazard');
                    showToast('Tap anywhere on the map to place the missed hazard');
                  }}
                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold transition cursor-pointer"
                >
                  <MapPin className="w-3 h-3" />
                  <span>Pick Location on Map</span>
                </button>
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              setConvertingStopId(null);
              setIsAddHazardModalOpen(false);
            }}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-slate-800 text-xs sm:text-sm">

          {/* Coverage Scope: Pinpoint vs 2-Point Stretch vs Entire Route */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Hazard Coverage Scope
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'point', label: '📍 Pinpoint', desc: 'Single spot' },
                { id: 'stretch', label: '↔️ Road Stretch', desc: 'Between 2 points' },
                { id: 'entire_route', label: '🛣️ Entire Route', desc: 'Full corridor' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCoverageType(opt.id as HazardCoverageType)}
                  className={`p-2 rounded-xl border-2 text-left transition cursor-pointer ${
                    coverageType === opt.id
                      ? 'border-stagecoach-navy bg-blue-50 text-stagecoach-navy font-bold'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[10px] text-slate-500">{opt.desc}</div>
                </button>
              ))}
            </div>

            {coverageType === 'stretch' && (
              <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-amber-900">
                    {pendingEndCoords
                      ? `Stretch End GPS: ${pendingEndCoords[0].toFixed(5)}, ${pendingEndCoords[1].toFixed(5)}`
                      : 'No end point picked yet — tap below to mark Start & End on map'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddHazardModalOpen(false);
                      setActiveTab('map');
                      setGisToolMode('drop_hazard_stretch');
                      showToast('Tap Point A (Start of hazard stretch) on the map');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] cursor-pointer"
                  >
                    Pick 2 Points on Map
                  </button>
                </div>
                <input
                  type="text"
                  value={endLocationName}
                  onChange={(e) => setEndLocationName(e.target.value)}
                  placeholder="End of stretch landmark (e.g. Woodland Exit / Junction)"
                  className="w-full px-3 py-1.5 border border-amber-300 rounded-lg bg-white text-xs focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Seasonal Risk Profile */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Seasonal Risk Profile (Summer vs Winter)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                { id: 'all_year', label: '📅 All-Year' },
                { id: 'winter_critical', label: '❄️ Winter Critical' },
                { id: 'summer_foliage', label: '🌿 Summer Foliage' },
                { id: 'wet_weather', label: '🌧️ Wet / Flood' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSeasonality(s.id as HazardSeasonality)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    seasonality === s.id
                      ? 'bg-slate-900 text-amber-400 border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {seasonality === 'winter_critical' && (
              <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-sky-900">❄️ Winter Risk Override (vs Summer):</span>
                <div className="flex items-center space-x-2">
                  <select
                    value={winterSeverity}
                    onChange={(e) => setWinterSeverity(Number(e.target.value) as HazardSeverity)}
                    className="px-2 py-1 rounded border border-sky-300 bg-white text-xs font-bold"
                  >
                    {[1, 2, 3, 4, 5].map((v) => (
                      <option key={v} value={v}>Sev {v}</option>
                    ))}
                  </select>
                  <span className="font-bold text-sky-700">×</span>
                  <select
                    value={winterLikelihood}
                    onChange={(e) => setWinterLikelihood(Number(e.target.value) as HazardLikelihood)}
                    className="px-2 py-1 rounded border border-sky-300 bg-white text-xs font-bold"
                  >
                    {[1, 2, 3, 4, 5].map((v) => (
                      <option key={v} value={v}>Lik {v}</option>
                    ))}
                  </select>
                  <span className="px-2 py-1 rounded bg-sky-700 text-white font-black">
                    Winter: {winterSeverity * winterLikelihood}
                  </span>
                </div>
              </div>
            )}
          </div>
          
          {/* Category & Direction */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Hazard Classification *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HazardCategory)}
                className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
              >
                {hazardCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Direction
              </label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as RouteDirection)}
                className="w-full text-xs sm:text-sm px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
              >
                <option value="both">Both Ways</option>
                <option value="outbound">➡️ Outbound Only</option>
                <option value="inbound">⬅️ Inbound Only</option>
              </select>
            </div>
          </div>

          {/* Title & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Hazard Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Low Railway Arch Clearance"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Location Reference *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ashton Old Road / Fairfield Arch"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
              />
            </div>
          </div>

          {/* 5x5 Matrix Scoring Grid */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-slate-700">Two-Stage 5×5 Risk Assessment</span>
              <div className="flex items-center space-x-2">
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200">
                  No Controls: {initialScore}
                </span>
                <span className="text-xs font-bold text-slate-400">→</span>
                <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${residualRisk.badgeClass}`}>
                  After Controls: {residualScore} ({residualRisk.level})
                </span>
              </div>
            </div>

            {/* 1. Risk With No Control Measures */}
            <div className="bg-white p-3 rounded-lg border border-red-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-red-700">
                  1. Risk With No Control Measures (Unmitigated)
                </span>
                <span className="text-[11px] font-black text-red-700">Score: {initialScore}/25</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                    <span>Severity (No Controls)</span>
                    <span className="text-slate-900">{severity}/5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={severity}
                    onChange={(e) => setSeverity(Number(e.target.value) as HazardSeverity)}
                    className="w-full accent-red-600 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                    <span>Likelihood (No Controls)</span>
                    <span className="text-slate-900">{likelihood}/5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={likelihood}
                    onChange={(e) => setLikelihood(Number(e.target.value) as HazardLikelihood)}
                    className="w-full accent-red-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* 2. Risk After Control Measures (ALARP) */}
            <div className="bg-white p-3 rounded-lg border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-emerald-700">
                  2. Risk After Control Measures (Residual)
                </span>
                <span className="text-[11px] font-black text-emerald-700">Score: {residualScore}/25</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                    <span>Residual Severity</span>
                    <span className="text-slate-900">{residualSeverity}/5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={residualSeverity}
                    onChange={(e) => setResidualSeverity(Number(e.target.value) as HazardSeverity)}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                    <span>Residual Likelihood</span>
                    <span className="text-slate-900">{residualLikelihood}/5</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={residualLikelihood}
                    onChange={(e) => setResidualLikelihood(Number(e.target.value) as HazardLikelihood)}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Control Measures */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Mandatory Driver & Operational Controls *
            </label>
            <textarea
              rows={2}
              required
              placeholder="e.g. Maintain center of carriageway, reduce speed to 15 mph, sound horn if blind approach."
              value={controlMeasures}
              onChange={(e) => setControlMeasures(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm resize-none"
            />
          </div>

          {/* ALARP Confirmation */}
          <div className={`p-3 rounded-xl border space-y-2 ${alarpConfirmed ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'}`}>
            <label className="flex items-start space-x-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={alarpConfirmed}
                onChange={(e) => setAlarpConfirmed(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="text-xs font-black text-slate-900 block">
                  Confirm ALARP (As Low As Reasonably Practicable)
                </span>
                <span className="text-[11px] text-slate-600">
                  Confirm that with these control measures, residual risk is reduced as low as reasonably practicable.
                </span>
              </div>
            </label>
            <input
              type="text"
              placeholder="ALARP justification / why further reduction is not practicable (optional)"
              value={alarpJustification}
              onChange={(e) => setAlarpJustification(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          {/* Speed Limit, Weight Limit & Fleet Restrictions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Advisory Speed Limit (MPH)
                </label>
                <input
                  type="number"
                  min="5"
                  max="70"
                  step="5"
                  value={speedLimitMph}
                  onChange={(e) => setSpeedLimitMph(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[5, 10, 15, 20, 30].map((mph) => (
                    <button
                      key={mph}
                      type="button"
                      onClick={() => setSpeedLimitMph(mph)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                        speedLimitMph === mph
                          ? 'bg-stagecoach-navy text-white border-stagecoach-navy'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {mph} mph
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Bridge Weight Limit (Tonnes)
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  step="0.5"
                  placeholder="Optional (e.g. 7.5, 12, 18)"
                  value={weightLimitTonnes}
                  onChange={(e) => setWeightLimitTonnes(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[7.5, 12, 18].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setWeightLimitTonnes(t)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                        weightLimitTonnes === t
                          ? 'bg-amber-500 text-slate-950 border-amber-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {t}t
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider">Fleet Prohibitions</span>
              <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prohibitDoubleDeck}
                  onChange={(e) => setProhibitDoubleDeck(e.target.checked)}
                  className="w-4 h-4 rounded text-red-600 focus:ring-red-500"
                />
                <span className="font-semibold text-red-700">Prohibit Double Deckers</span>
              </label>
              <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prohibitCoach}
                  onChange={(e) => setProhibitCoach(e.target.checked)}
                  className="w-4 h-4 rounded text-red-600 focus:ring-red-500"
                />
                <span>Prohibit Coaches (15m)</span>
              </label>

              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <span className="block text-[10px] font-black text-slate-600 uppercase">
                  Route Bottleneck Limits (Caps Entire Route)
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="text-[10px] text-slate-500 block">Max Len (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="6"
                      max="18"
                      placeholder="e.g. 11.0"
                      value={maxVehicleLengthM}
                      onChange={(e) => setMaxVehicleLengthM(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 block">Max Wid (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="2.0"
                      max="2.6"
                      placeholder="e.g. 2.35"
                      value={maxVehicleWidthM}
                      onChange={(e) => setMaxVehicleWidthM(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 block">Max Hgt (m)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="2.5"
                      max="4.6"
                      placeholder="e.g. 3.5"
                      value={maxVehicleHeightM}
                      onChange={(e) => setMaxVehicleHeightM(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[9.5, 10.8, 11.3, 12.9].map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => setMaxVehicleLengthM(len)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        maxVehicleLengthM === len
                          ? 'bg-red-600 text-white border-red-700'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      ≤{len}m
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Native Camera Photo Capture */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Geotagged Survey Photos ({photos.length})
              </label>
              <label className="inline-flex items-center px-2.5 py-1 bg-stagecoach-blue text-white rounded-lg text-xs font-bold cursor-pointer hover:bg-blue-800 transition-colors shadow-sm">
                <Camera className="w-3.5 h-3.5 mr-1" />
                <span>Take / Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoCapture}
                  className="hidden"
                />
              </label>
            </div>

            {photos.length > 0 && (
              <div className="flex gap-2 overflow-x-auto py-1">
                {photos.map((src, idx) => (
                  <div key={idx} className="relative w-20 h-20 flex-shrink-0 rounded-lg overflow-hidden border border-slate-300">
                    <img src={src} alt="Evidence" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assessor Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Assessor Confidential Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Council survey pending; inspection date 18/09/2026."
              value={assessorNotes}
              onChange={(e) => setAssessorNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAddHazardModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isProcessingPhoto}
              className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-md transition-all"
            >
              Pin Hazard to Map
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
