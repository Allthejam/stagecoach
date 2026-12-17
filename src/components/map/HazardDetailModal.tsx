"use client";

import React, { useState, useEffect } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { getRiskLevel, detectAnyClearanceConflicts } from '@/lib/calculations';
import { compressImageFile } from '@/lib/storage';
import {
  HazardCategory,
  HazardCoverageType,
  HazardLikelihood,
  HazardObservation,
  HazardSeasonality,
  HazardSeverity,
  RouteDirection,
} from '@/types/route';
import {
  X,
  AlertTriangle,
  MapPin,
  ShieldCheck,
  Gauge,
  Bus,
  Trash2,
  Camera,
  Pencil,
  Save,
} from 'lucide-react';

const HAZARD_CATEGORIES: HazardCategory[] = [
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

export default function HazardDetailModal() {
  const {
    selectedHazardForModal,
    setSelectedHazardForModal,
    currentRoute,
    updateCurrentRoute,
    showConfirmModal,
    showToast,
  } = useRouteContext();

  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HazardCategory>('Other Operational Hazard');
  const [locationName, setLocationName] = useState('');
  const [endLocationName, setEndLocationName] = useState('');
  const [coverageType, setCoverageType] = useState<HazardCoverageType>('point');
  const [direction, setDirection] = useState<RouteDirection>('both');
  const [seasonality, setSeasonality] = useState<HazardSeasonality>('all_year');
  const [winterSeverity, setWinterSeverity] = useState<HazardSeverity>(4);
  const [winterLikelihood, setWinterLikelihood] = useState<HazardLikelihood>(4);
  const [severity, setSeverity] = useState<HazardSeverity>(3);
  const [likelihood, setLikelihood] = useState<HazardLikelihood>(3);
  const [residualSeverity, setResidualSeverity] = useState<HazardSeverity>(2);
  const [residualLikelihood, setResidualLikelihood] = useState<HazardLikelihood>(2);
  const [controlMeasures, setControlMeasures] = useState('');
  const [speedLimitMph, setSpeedLimitMph] = useState<string>('');
  const [weightLimitTonnes, setWeightLimitTonnes] = useState<string>('');
  const [maxVehicleLengthM, setMaxVehicleLengthM] = useState<string>('');
  const [maxVehicleWidthM, setMaxVehicleWidthM] = useState<string>('');
  const [maxVehicleHeightM, setMaxVehicleHeightM] = useState<string>('');
  const [alarpConfirmed, setAlarpConfirmed] = useState<boolean>(false);
  const [alarpJustification, setAlarpJustification] = useState<string>('');
  const [assessorNotes, setAssessorNotes] = useState('');
  const [prohibitDoubleDeck, setProhibitDoubleDeck] = useState(false);
  const [prohibitCoach, setProhibitCoach] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedHazardForModal) return;
    const h = selectedHazardForModal;
    setIsEditing(false);
    setTitle(h.title || '');
    setCategory(h.category || 'Other Operational Hazard');
    setLocationName(h.locationName || '');
    setEndLocationName(h.endLocationName || '');
    setCoverageType(h.coverageType || 'point');
    setDirection(h.direction || 'both');
    setSeasonality(h.seasonality || 'all_year');
    setWinterSeverity(h.winterSeverity || 4);
    setWinterLikelihood(h.winterLikelihood || 4);
    setSeverity(h.severity || 3);
    setLikelihood(h.likelihood || 3);
    setResidualSeverity(h.residualSeverity || 2);
    setResidualLikelihood(h.residualLikelihood || 2);
    setControlMeasures(h.controlMeasures || h.controlMeasure || '');
    setSpeedLimitMph(h.speedLimitMph !== undefined ? String(h.speedLimitMph) : '');
    setWeightLimitTonnes(h.weightLimitTonnes !== undefined ? String(h.weightLimitTonnes) : '');
    setMaxVehicleLengthM(h.maxVehicleLengthM !== undefined ? String(h.maxVehicleLengthM) : '');
    setMaxVehicleWidthM(h.maxVehicleWidthM !== undefined ? String(h.maxVehicleWidthM) : '');
    setMaxVehicleHeightM(h.maxVehicleHeightM !== undefined ? String(h.maxVehicleHeightM) : '');
    setAlarpConfirmed(Boolean(h.alarpConfirmed));
    setAlarpJustification(h.alarpJustification || '');
    setAssessorNotes(h.assessorNotes || '');
    setProhibitDoubleDeck(Boolean(h.vehicleRestrictions?.some((r) => r.includes('Double Deck'))));
    setProhibitCoach(Boolean(h.vehicleRestrictions?.some((r) => r.includes('Coach'))));
    setPhotos(h.photos || []);
  }, [selectedHazardForModal]);

  if (!selectedHazardForModal) return null;

  const hazard = selectedHazardForModal;
  const initialScore = isEditing ? severity * likelihood : hazard.initialScore;
  const residualScore = isEditing ? residualSeverity * residualLikelihood : hazard.residualScore;
  const residualRisk = getRiskLevel(residualScore);

  const handlePhotoAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      try {
        const compressed = await compressImageFile(e.target.files[0]);
        setPhotos((prev) => [...prev, compressed]);
        showToast('Photo added');
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !locationName.trim()) {
      showToast('Title and Location are required');
      return;
    }

    const restrictions: string[] = [];
    if (prohibitDoubleDeck) restrictions.push('Double Deck Vehicles Prohibited');
    if (prohibitCoach) restrictions.push('Long Coaches (15m) Prohibited');

    const updatedHazard: HazardObservation = {
      ...hazard,
      title: title.trim(),
      category,
      direction,
      coverageType,
      locationName: locationName.trim(),
      endLocationName: coverageType === 'stretch' && endLocationName.trim() ? endLocationName.trim() : undefined,
      seasonality,
      winterSeverity: seasonality === 'winter_critical' ? winterSeverity : undefined,
      winterLikelihood: seasonality === 'winter_critical' ? winterLikelihood : undefined,
      winterScore: seasonality === 'winter_critical' ? winterSeverity * winterLikelihood : undefined,
      severity,
      likelihood,
      initialScore: severity * likelihood,
      residualSeverity,
      residualLikelihood,
      residualScore: residualSeverity * residualLikelihood,
      controlMeasures: controlMeasures.trim() || 'Standard defensive driving and adherence to speed limit.',
      controlMeasure: controlMeasures.trim() || undefined,
      speedLimitMph: speedLimitMph.trim() !== '' ? Number(speedLimitMph) : undefined,
      weightLimitTonnes: weightLimitTonnes.trim() !== '' ? Number(weightLimitTonnes) : undefined,
      maxVehicleHeightM: maxVehicleHeightM.trim() !== '' ? Number(maxVehicleHeightM) : undefined,
      maxVehicleWidthM: maxVehicleWidthM.trim() !== '' ? Number(maxVehicleWidthM) : undefined,
      maxVehicleLengthM: maxVehicleLengthM.trim() !== '' ? Number(maxVehicleLengthM) : undefined,
      alarpConfirmed,
      alarpJustification: alarpJustification.trim() || undefined,
      vehicleRestrictions: restrictions.length > 0 ? restrictions : undefined,
      assessorNotes: assessorNotes.trim() || undefined,
      photos,
    };

    const commitHazardEdit = (disableUnlimitedClearance: boolean) => {
      updateCurrentRoute((prev) => {
        const nextHazards = prev.hazards.map((h) => (h.id === updatedHazard.id ? updatedHazard : h));
        const nextSuggested = detectAnyClearanceConflicts(nextHazards, prev.escapeRoutes || []).suggestedLimits;
        return {
          ...prev,
          hazards: nextHazards,
          vehicleRestrictions: disableUnlimitedClearance
            ? {
                ...prev.vehicleRestrictions,
                unlimitedClearance: false,
                ...nextSuggested,
              }
            : prev.vehicleRestrictions,
        };
      });

      setSelectedHazardForModal(updatedHazard);
      setIsEditing(false);
      showToast(
        disableUnlimitedClearance
          ? `Updated "${updatedHazard.title}" & switched Road Clearance off "ANY"`
          : `Updated hazard "${updatedHazard.title}"`
      );
    };

    const hazardConflict = detectAnyClearanceConflicts([updatedHazard]);
    if (currentRoute?.vehicleRestrictions?.unlimitedClearance && hazardConflict.hasConflict) {
      showConfirmModal({
        title: 'Conflict With Route "ANY" Clearance',
        message: `This route's Road Clearance is currently set to "ANY (No Limits)", which conflicts with this hazard (${hazardConflict.conflictReasons.join('; ')}). Confirm to save changes and automatically switch Road Clearance off "ANY" to safe dimensional limits.`,
        confirmText: 'Save Changes & Remove "ANY"',
        onConfirm: () => commitHazardEdit(true),
      });
      return;
    }

    commitHazardEdit(false);
  };

  const handleDeleteHazard = () => {
    showConfirmModal({
      title: 'Delete Hazard Observation?',
      message: `Are you sure you want to remove the hazard "${hazard.title}" from this route assessment?`,
      confirmText: 'Delete Hazard',
      isDestructive: true,
      onConfirm: () => {
        updateCurrentRoute((prev) => ({
          ...prev,
          hazards: prev.hazards.filter((h) => h.id !== hazard.id),
        }));
        setSelectedHazardForModal(null);
        showToast('Hazard deleted');
      },
    });
  };

  return (
    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden transform animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-xl ${residualRisk.bgClass} ${residualRisk.textClass}`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-800 text-stagecoach-amber border border-slate-700">
                  {isEditing ? category : hazard.category}
                </span>
                <span className={`text-xs font-bold px-2 py-0.5 rounded ${residualRisk.badgeClass}`}>
                  Residual Risk: {residualScore} ({residualRisk.level})
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white mt-1 leading-tight">
                {isEditing ? `Editing: ${title || hazard.title}` : hazard.title}
              </h3>
            </div>
          </div>
          <div className="flex items-center space-x-1.5">
            {!isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-stagecoach-amber hover:bg-amber-400 text-slate-950 text-xs font-black transition cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Hazard</span>
              </button>
            )}
            <button
              onClick={() => setSelectedHazardForModal(null)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: Edit Form OR Read-only Dossier */}
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="p-5 sm:p-6 overflow-y-auto space-y-4 text-slate-800 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Hazard Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Classification *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as HazardCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
                >
                  {HAZARD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Location Reference *</label>
                <input
                  type="text"
                  required
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scope</label>
                <select
                  value={coverageType}
                  onChange={(e) => setCoverageType(e.target.value as HazardCoverageType)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-xs sm:text-sm"
                >
                  <option value="point">📍 Pinpoint Location</option>
                  <option value="stretch">↔️ Road Stretch (2 Points)</option>
                  <option value="entire_route">🛣️ Entire Route Corridor</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Direction</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as RouteDirection)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-xs sm:text-sm font-bold"
              >
                <option value="both">Both Directions</option>
                <option value="outbound">➡️ Outbound Only</option>
                <option value="inbound">⬅️ Inbound Only</option>
              </select>
            </div>

            {coverageType === 'stretch' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">End of Stretch Landmark</label>
                <input
                  type="text"
                  value={endLocationName}
                  onChange={(e) => setEndLocationName(e.target.value)}
                  placeholder="End of stretch landmark..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm"
                />
              </div>
            )}

            {/* Seasonal Risk Profile */}
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase">Seasonal Risk Profile</label>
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
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {seasonality === 'winter_critical' && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="font-bold text-sky-900">❄️ Winter Score:</span>
                  <select
                    value={winterSeverity}
                    onChange={(e) => setWinterSeverity(Number(e.target.value) as HazardSeverity)}
                    className="px-2 py-1 rounded border border-sky-300 bg-white font-bold"
                  >
                    {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>Sev {v}</option>)}
                  </select>
                  <span>×</span>
                  <select
                    value={winterLikelihood}
                    onChange={(e) => setWinterLikelihood(Number(e.target.value) as HazardLikelihood)}
                    className="px-2 py-1 rounded border border-sky-300 bg-white font-bold"
                  >
                    {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>Lik {v}</option>)}
                  </select>
                  <span className="px-2 py-0.5 rounded bg-sky-700 text-white font-black">
                    {winterSeverity * winterLikelihood}
                  </span>
                </div>
              )}
            </div>

            {/* Initial & Residual 5x5 Scores */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-red-50/60 rounded-xl border border-red-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-red-800">1. Risk With No Control Measures</span>
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-900">{initialScore}/25</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label>
                    <span className="text-[10px] text-slate-500 block">Severity</span>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(Number(e.target.value) as HazardSeverity)}
                      className="w-full px-2 py-1 border rounded-lg bg-white font-bold"
                    >
                      {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}/5</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="text-[10px] text-slate-500 block">Likelihood</span>
                    <select
                      value={likelihood}
                      onChange={(e) => setLikelihood(Number(e.target.value) as HazardLikelihood)}
                      className="w-full px-2 py-1 border rounded-lg bg-white font-bold"
                    >
                      {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}/5</option>)}
                    </select>
                  </label>
                </div>
              </div>

              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-800">2. Risk After Controls (Residual)</span>
                  <span className={`px-2 py-0.5 rounded ${residualRisk.badgeClass}`}>{residualScore}/25</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label>
                    <span className="text-[10px] text-slate-500 block">Res. Severity</span>
                    <select
                      value={residualSeverity}
                      onChange={(e) => setResidualSeverity(Number(e.target.value) as HazardSeverity)}
                      className="w-full px-2 py-1 border rounded-lg bg-white font-bold"
                    >
                      {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}/5</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="text-[10px] text-slate-500 block">Res. Likelihood</span>
                    <select
                      value={residualLikelihood}
                      onChange={(e) => setResidualLikelihood(Number(e.target.value) as HazardLikelihood)}
                      className="w-full px-2 py-1 border rounded-lg bg-white font-bold"
                    >
                      {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}/5</option>)}
                    </select>
                  </label>
                </div>
              </div>
            </div>

            {/* Control Measures */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Mandatory Driver & Operational Control Measures
              </label>
              <textarea
                rows={3}
                value={controlMeasures}
                onChange={(e) => setControlMeasures(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-stagecoach-blue focus:outline-none text-xs sm:text-sm"
              />
            </div>

            {/* ALARP Confirmation */}
            <div className={`p-3 rounded-xl border space-y-2 ${alarpConfirmed ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'}`}>
              <label className="flex items-start space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alarpConfirmed}
                  onChange={(e) => setAlarpConfirmed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded text-emerald-600"
                />
                <div>
                  <span className="text-xs font-black text-slate-900 block">
                    Confirm ALARP (As Low As Reasonably Practicable)
                  </span>
                  <span className="text-[11px] text-slate-600">
                    Confirm residual risk is reduced as low as reasonably practicable with these controls.
                  </span>
                </div>
              </label>
              <input
                type="text"
                value={alarpJustification}
                onChange={(e) => setAlarpJustification(e.target.value)}
                placeholder="ALARP justification (optional)..."
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
              />
            </div>

            {/* Advisory Speed, Weight Limit & Restrictions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Advisory Speed Limit (MPH)</label>
                  <input
                    type="number"
                    min="5"
                    max="70"
                    step="5"
                    placeholder="Optional (e.g. 5, 10, 15)"
                    value={speedLimitMph}
                    onChange={(e) => setSpeedLimitMph(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Weight Limit (Tonnes)</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    step="0.5"
                    placeholder="Optional (e.g. 7.5, 12, 18)"
                    value={weightLimitTonnes}
                    onChange={(e) => setWeightLimitTonnes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1.5 pt-2 sm:pt-4 text-xs">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prohibitDoubleDeck}
                    onChange={(e) => setProhibitDoubleDeck(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="font-semibold">Prohibit Double Deck Vehicles</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prohibitCoach}
                    onChange={(e) => setProhibitCoach(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="font-semibold">Prohibit Long Coaches (15m)</span>
                </label>

                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <span className="block text-[10px] font-black text-slate-600 uppercase">
                    Route Bottleneck Limits (Caps Entire Route)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <label>
                      <span className="text-[10px] text-slate-500 block">Max Len (m)</span>
                      <input
                        type="number"
                        step="0.1"
                        min="6"
                        max="18"
                        placeholder="11.0"
                        value={maxVehicleLengthM}
                        onChange={(e) => setMaxVehicleLengthM(e.target.value)}
                        className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs"
                      />
                    </label>
                    <label>
                      <span className="text-[10px] text-slate-500 block">Max Wid (m)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="2.0"
                        max="2.6"
                        placeholder="2.35"
                        value={maxVehicleWidthM}
                        onChange={(e) => setMaxVehicleWidthM(e.target.value)}
                        className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs"
                      />
                    </label>
                    <label>
                      <span className="text-[10px] text-slate-500 block">Max Hgt (m)</span>
                      <input
                        type="number"
                        step="0.05"
                        min="2.5"
                        max="4.6"
                        placeholder="3.5"
                        value={maxVehicleHeightM}
                        onChange={(e) => setMaxVehicleHeightM(e.target.value)}
                        className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Assessor Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Assessor Notes</label>
              <input
                type="text"
                value={assessorNotes}
                onChange={(e) => setAssessorNotes(e.target.value)}
                placeholder="Optional field notes..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm"
              />
            </div>

            {/* Photos */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase">Survey Photos ({photos.length})</label>
                <label className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer">
                  + Add Photo
                  <input type="file" accept="image/*" onChange={handlePhotoAdd} className="hidden" />
                </label>
              </div>
              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((url, idx) => (
                    <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100">
                      <img src={url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 bg-red-600 text-white rounded-full w-5 h-5 text-[10px] font-bold flex items-center justify-center cursor-pointer"
                        title="Remove photo"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center space-x-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Updates</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-slate-800">
            {/* Location & GPS Info */}
            <div className="flex items-start justify-between bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="flex items-start space-x-2.5">
                <MapPin className="w-5 h-5 text-stagecoach-blue flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Exact Survey Location</p>
                  <p className="text-sm font-bold text-slate-900">
                    {hazard.locationName}
                    {hazard.endLocationName ? ` → ${hazard.endLocationName}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    GPS: {hazard.lat.toFixed(5)}, {hazard.lng.toFixed(5)}
                  </p>
                  <a
                    href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${hazard.lat},${hazard.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-1 mt-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold transition"
                  >
                    <span>📷 Open in Google Street View</span>
                  </a>
                </div>
              </div>
              {(hazard.speedLimitMph || hazard.weightLimitTonnes) && (
                <div className="flex items-center space-x-2">
                  {hazard.weightLimitTonnes && (
                    <div className="flex flex-col items-center bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200 shadow-sm">
                      <span className="text-xs font-extrabold text-amber-900">{hazard.weightLimitTonnes}t</span>
                      <span className="text-[9px] text-amber-700 font-medium">Max Weight</span>
                    </div>
                  )}
                  {hazard.speedLimitMph && (
                    <div className="flex flex-col items-center bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-sm">
                      <Gauge className="w-4 h-4 text-slate-600 mb-0.5" />
                      <span className="text-xs font-extrabold text-slate-900">{hazard.speedLimitMph} MPH</span>
                      <span className="text-[9px] text-slate-400 font-medium">Advisory</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 5x5 HSE Risk Matrix Comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-red-50/60 rounded-xl border border-red-200">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-red-800 uppercase">1. Risk With No Control Measures</span>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-red-100 text-red-900">
                    Score: {hazard.initialScore}
                  </span>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div>Severity: <span className="font-semibold text-slate-900">{hazard.severity}/5</span></div>
                  <div>Likelihood: <span className="font-semibold text-slate-900">{hazard.likelihood}/5</span></div>
                  <div className="text-[11px] text-red-700/80 italic">Unmitigated baseline (no controls)</div>
                </div>
              </div>

              <div className={`p-3.5 rounded-xl border ${residualRisk.bgClass} ${residualRisk.borderClass}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-900 uppercase">2. Risk After Controls (Residual)</span>
                  <span className={`text-xs font-extrabold px-2 py-0.5 rounded ${residualRisk.badgeClass}`}>
                    Score: {hazard.residualScore}
                  </span>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div>Residual Severity: <span className="font-semibold text-slate-900">{hazard.residualSeverity}/5</span></div>
                  <div>Residual Likelihood: <span className="font-semibold text-slate-900">{hazard.residualLikelihood}/5</span></div>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[11px] font-semibold text-slate-800">{residualRisk.label}</span>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      hazard.alarpConfirmed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-200 text-amber-900'
                    }`}>
                      {hazard.alarpConfirmed ? '✓ ALARP Confirmed' : 'ALARP Pending'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {hazard.alarpJustification && (
              <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                <strong className="uppercase text-[10px] block text-emerald-700">ALARP Justification:</strong>
                {hazard.alarpJustification}
              </div>
            )}

            {(hazard.maxVehicleLengthM || hazard.maxVehicleWidthM || hazard.maxVehicleHeightM) && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex flex-wrap gap-2 items-center">
                <strong className="text-[10px] uppercase tracking-wider text-amber-800">Route Bottleneck Limits:</strong>
                {hazard.maxVehicleLengthM && <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-bold">Max Length: {hazard.maxVehicleLengthM}m</span>}
                {hazard.maxVehicleWidthM && <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-bold">Max Width: {hazard.maxVehicleWidthM}m</span>}
                {hazard.maxVehicleHeightM && <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-bold">Max Height: {hazard.maxVehicleHeightM}m</span>}
              </div>
            )}

            {/* Control Measures */}
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold uppercase text-slate-700 mb-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Mandatory Driver & Operational Control Measures</span>
              </div>
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                {hazard.controlMeasures || hazard.controlMeasure || 'No specific control measures recorded.'}
              </div>
            </div>

            {/* Vehicle Restrictions */}
            {hazard.vehicleRestrictions && hazard.vehicleRestrictions.length > 0 && (
              <div>
                <div className="flex items-center space-x-2 text-xs font-bold uppercase text-slate-700 mb-1.5">
                  <Bus className="w-4 h-4 text-stagecoach-blue" />
                  <span>Vehicle Fleet Restrictions & Prohibitions</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hazard.vehicleRestrictions.map((item, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold"
                    >
                      ⚠️ {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Photos */}
            {hazard.photos && hazard.photos.length > 0 && (
              <div>
                <div className="flex items-center space-x-2 text-xs font-bold uppercase text-slate-700 mb-2">
                  <Camera className="w-4 h-4 text-slate-600" />
                  <span>Field Geotagged Survey Photos ({hazard.photos.length})</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {hazard.photos.map((url, idx) => (
                    <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100">
                      <img
                        src={url}
                        alt={`Survey Hazard ${idx + 1}`}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Assessor Notes */}
            {hazard.assessorNotes && (
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-600">
                <span className="font-bold text-slate-800">Assessor Confidential Notes: </span>
                {hazard.assessorNotes}
              </div>
            )}
          </div>
        )}

        {/* Footer Actions (when not editing) */}
        {!isEditing && (
          <div className="bg-slate-50 px-5 py-3.5 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={handleDeleteHazard}
              className="inline-flex items-center px-3 py-2 text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 mr-1" />
              Delete Hazard
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl shadow transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Hazard</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedHazardForModal(null)}
                className="px-5 py-2 bg-stagecoach-navy hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
