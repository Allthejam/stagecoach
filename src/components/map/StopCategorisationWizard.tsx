"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { RouteStop, StopType } from '@/types/route';
import { 
  CheckCircle2, 
  Clock, 
  MapPin, 
  Layers, 
  Sparkles, 
  X, 
  Plus, 
  Trash2,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  LocateFixed
} from 'lucide-react';

const CATEGORY_OPTIONS: { type: StopType; label: string; icon: string; color: string; activeColor: string }[] = [
  { 
    type: 'main_stop_time_point', 
    label: 'Main Stop ("Time Point")', 
    icon: '⏱️', 
    color: 'border-blue-500/40 text-blue-300 hover:bg-blue-950/40',
    activeColor: 'bg-blue-600 text-white border-blue-400 font-bold shadow-md shadow-blue-950'
  },
  { 
    type: 'bus_stop_regular', 
    label: 'Bus Stop (Not Time Point)', 
    icon: '🚏', 
    color: 'border-sky-500/40 text-sky-300 hover:bg-sky-950/40',
    activeColor: 'bg-sky-600 text-white border-sky-400 font-bold shadow-md shadow-sky-950'
  },
  { 
    type: 'junction', 
    label: 'Main Road Junction', 
    icon: '🚦', 
    color: 'border-purple-500/40 text-purple-300 hover:bg-purple-950/40',
    activeColor: 'bg-purple-600 text-white border-purple-400 font-bold shadow-md shadow-purple-950'
  },
  { 
    type: 'roadworks_long_term', 
    label: 'Planned Roadworks (9m-3yr)', 
    icon: '🚧', 
    color: 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40',
    activeColor: 'bg-emerald-600 text-white border-emerald-400 font-bold shadow-md shadow-emerald-950'
  },
  { 
    type: 'other', 
    label: 'Other Location', 
    icon: '📍', 
    color: 'border-amber-500/40 text-amber-300 hover:bg-amber-950/40',
    activeColor: 'bg-amber-500 text-slate-950 border-amber-300 font-bold shadow-md shadow-amber-950'
  }
];

export default function StopCategorisationWizard() {
  const {
    isCategorisationWizardOpen,
    setIsCategorisationWizardOpen,
    currentRoute,
    routes,
    batchUpdateStopCategories,
    setIsSurveySummaryModalOpen,
    surveyStatus,
    showConfirmModal,
    convertStopToHazard,
    moveStopToRoute,
  } = useRouteContext();

  const otherRoutes = routes.filter((r) => r.id !== currentRoute?.id && !r.isArchived);

  const [stopsList, setStopsList] = useState<RouteStop[]>([]);
  const [focusedStopId, setFocusedStopId] = useState<string | null>(null);
  const miniMapContainerRef = useRef<HTMLDivElement>(null);
  const miniMapRef = useRef<any>(null);
  const miniLeafletRef = useRef<any>(null);
  const miniMarkersGroupRef = useRef<any>(null);

  useEffect(() => {
    if (isCategorisationWizardOpen && currentRoute?.stops) {
      // Normalize legacy types if present
      const normalized = currentRoute.stops.map((stop) => {
        let nType: StopType = stop.stopType;
        if ((stop.stopType as string) === 'bus_stop') nType = 'bus_stop_regular';
        if ((stop.stopType as string) === 'popup_stop') nType = 'main_stop_time_point';
        if ((stop.stopType as string) === 'roadworks') nType = 'roadworks_long_term';
        return {
          ...stop,
          stopType: nType
        };
      });
      setStopsList(normalized);
      setFocusedStopId(normalized[0]?.id || null);
    }
  }, [isCategorisationWizardOpen, currentRoute]);

  // Initialize interactive mini-map when wizard opens
  useEffect(() => {
    if (!isCategorisationWizardOpen) {
      if (miniMapRef.current) {
        miniMapRef.current.remove();
        miniMapRef.current = null;
        miniMarkersGroupRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const initMiniMap = async () => {
      if (!miniMapContainerRef.current || miniMapRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !miniMapContainerRef.current) return;

      miniLeafletRef.current = L;
      const map = L.map(miniMapContainerRef.current, {
        center: [57.15, -3.8],
        zoom: 11,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      miniMarkersGroupRef.current = L.layerGroup().addTo(map);
      miniMapRef.current = map;

      setTimeout(() => {
        map.invalidateSize();
      }, 150);
    };

    initMiniMap();
    return () => {
      cancelled = true;
    };
  }, [isCategorisationWizardOpen]);

  // Render route line + numbered stop pins on the mini-map & pan to focusedStopId
  useEffect(() => {
    const map = miniMapRef.current;
    const L = miniLeafletRef.current;
    const group = miniMarkersGroupRef.current;
    if (!isCategorisationWizardOpen || !map || !L || !group) return;

    group.clearLayers();

    if (currentRoute?.pathCoordinates && currentRoute.pathCoordinates.length >= 2) {
      L.polyline(currentRoute.pathCoordinates, {
        color: '#00387A',
        weight: 4,
        opacity: 0.75,
      }).addTo(group);
    }

    stopsList.forEach((stop, idx) => {
      const isFocused = stop.id === focusedStopId;
      const icon = L.divIcon({
        className: 'wizard-stop-pin',
        html: `<div style="width:${isFocused ? 30 : 24}px;height:${isFocused ? 30 : 24}px;border-radius:9999px;background:${isFocused ? '#f59e0b' : '#0284c7'};color:${isFocused ? '#0f172a' : '#ffffff'};border:${isFocused ? '3px solid #ffffff' : '2px solid #ffffff'};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${isFocused ? 13 : 11}px;box-shadow:0 3px 10px rgba(0,0,0,0.45);">${idx + 1}</div>`,
        iconSize: [isFocused ? 30 : 24, isFocused ? 30 : 24],
        iconAnchor: [isFocused ? 15 : 12, isFocused ? 15 : 12],
      });
      const marker = L.marker([stop.lat, stop.lng], { icon, zIndexOffset: isFocused ? 1000 : 100 }).addTo(group);
      marker.bindTooltip(`#${idx + 1} ${stop.name}`, { direction: 'top', offset: [0, -10] });
      marker.on('click', () => {
        setFocusedStopId(stop.id);
      });
    });

    const focused = stopsList.find((s) => s.id === focusedStopId);
    if (focused) {
      map.setView([focused.lat, focused.lng], Math.max(map.getZoom(), 15), { animate: true });
    } else if (stopsList.length > 0) {
      const bounds = L.latLngBounds(stopsList.map((s) => [s.lat, s.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  }, [isCategorisationWizardOpen, stopsList, focusedStopId, currentRoute?.pathCoordinates]);

  if (!isCategorisationWizardOpen) return null;

  const handleUpdateStopType = (stopId: string, newType: StopType) => {
    setStopsList((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, stopType: newType } : s))
    );
  };

  const handleUpdateStopName = (stopId: string, newName: string) => {
    setStopsList((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, name: newName } : s))
    );
  };

  const handleUpdateNotes = (stopId: string, notes: string) => {
    setStopsList((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, notes } : s))
    );
  };

  const handleUpdateDwell = (stopId: string, dwellMinutes: number) => {
    setStopsList((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, dwellMinutes: Math.max(0, dwellMinutes) } : s))
    );
  };

  const handleAddNewStop = () => {
    const lat = currentRoute?.pathCoordinates?.[0]?.[0] || 57.3295;
    const lng = currentRoute?.pathCoordinates?.[0]?.[1] || -3.6062;
    const newStop: RouteStop = {
      id: 'stop_' + Date.now(),
      name: `New Stop #${stopsList.length + 1}`,
      stopType: 'bus_stop_regular',
      lat,
      lng,
      dwellMinutes: 1,
      order: stopsList.length + 1
    };
    setStopsList((prev) => [...prev, newStop]);
  };

  const handleDeleteStop = (stop: RouteStop) => {
    showConfirmModal({
      title: `Remove Stop "${stop.name}"?`,
      message: `This will remove the stop and exclude its ${stop.dwellMinutes ?? 1} min dwell time from the overall route running time (ideal for clearing narrow-road passing/safety stops).`,
      confirmText: 'Yes, Remove Stop',
      isDestructive: true,
      onConfirm: () => {
        setStopsList((prev) => prev.filter((s) => s.id !== stop.id));
      },
    });
  };

  const isLiveSurveyFinish = surveyStatus === 'recording' || surveyStatus === 'paused';

  const handleFinalize = () => {
    batchUpdateStopCategories(stopsList);
    setIsCategorisationWizardOpen(false);
    if (isLiveSurveyFinish) {
      setIsSurveySummaryModalOpen(true);
    }
  };

  // Stats Breakdown
  const timePointsCount = stopsList.filter(s => s.stopType === 'main_stop_time_point' || (s.stopType as string) === 'popup_stop').length;
  const regularStopsCount = stopsList.filter(s => s.stopType === 'bus_stop_regular' || (s.stopType as string) === 'bus_stop').length;
  const junctionsCount = stopsList.filter(s => s.stopType === 'junction').length;
  const roadworksCount = stopsList.filter(s => s.stopType === 'roadworks_long_term' || (s.stopType as string) === 'roadworks').length;
  const otherCount = stopsList.filter(s => s.stopType === 'other').length;

  return (
    <div className="fixed inset-0 z-[10010] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150 my-auto flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 p-5 border-b border-slate-800 flex items-start justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-11 h-11 rounded-2xl bg-stagecoach-amber/20 border border-stagecoach-amber/40 text-stagecoach-amber flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Step 2 of 3: Stop Categorisation
                </span>
                <span className="text-xs text-slate-400">
                  {stopsList.length} Total Stops
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white mt-0.5">
                Categorise Survey Stops & Timetable Points
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCategorisationWizardOpen(false)}
            className="text-slate-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Category Badges */}
        <div className="bg-slate-950/80 px-5 py-3 border-b border-slate-800 flex flex-wrap items-center gap-2 text-xs shrink-0">
          <span className="text-slate-400 font-semibold mr-1">Summary:</span>
          <span className="bg-blue-950 text-blue-300 border border-blue-800/60 px-2.5 py-1 rounded-lg font-bold">
            ⏱️ {timePointsCount} Time Points
          </span>
          <span className="bg-sky-950 text-sky-300 border border-sky-800/60 px-2.5 py-1 rounded-lg font-bold">
            🚏 {regularStopsCount} Regular Stops
          </span>
          <span className="bg-purple-950 text-purple-300 border border-purple-800/60 px-2.5 py-1 rounded-lg font-bold">
            🚦 {junctionsCount} Junctions
          </span>
          <span className="bg-emerald-950 text-emerald-300 border border-emerald-800/60 px-2.5 py-1 rounded-lg font-bold">
            🚧 {roadworksCount} Roadworks
          </span>
          {otherCount > 0 && (
            <span className="bg-amber-950 text-amber-300 border border-amber-800/60 px-2.5 py-1 rounded-lg font-bold">
              📍 {otherCount} Other
            </span>
          )}
        </div>

        {/* Stops List + Live Map Preview Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-4 overflow-y-auto">
          {stopsList.length === 0 ? (
            <div className="text-center py-10 bg-slate-950/40 rounded-2xl border border-dashed border-slate-800 p-6">
              <MapPin className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-300">No stops recorded on this route yet.</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                You can add stops now to categorise time points and junctions.
              </p>
              <button
                type="button"
                onClick={handleAddNewStop}
                className="px-4 py-2 bg-stagecoach-amber text-slate-950 text-xs font-black rounded-xl shadow cursor-pointer"
              >
                + Add First Stop
              </button>
            </div>
          ) : (
            stopsList.map((stop, index) => (
              <div
                key={stop.id || index}
                onClick={() => setFocusedStopId(stop.id)}
                className={`bg-slate-950 rounded-2xl p-4 transition-all space-y-3 cursor-pointer border ${
                  focusedStopId === stop.id
                    ? 'border-stagecoach-amber ring-2 ring-amber-500/30'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Top Row: Name & Lat/Lng */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 flex-1">
                    <span className="w-6 h-6 rounded-full bg-slate-800 text-slate-300 text-xs font-black flex items-center justify-center shrink-0 border border-slate-700">
                      {index + 1}
                    </span>
                    <input
                      type="text"
                      value={stop.name}
                      onChange={(e) => handleUpdateStopName(stop.id, e.target.value)}
                      placeholder="Stop Name / Landmark"
                      className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold text-white focus:outline-none focus:border-amber-400 flex-1"
                    />
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <label className="flex items-center space-x-1 text-[11px] text-slate-300 bg-slate-900 px-2 py-1 rounded-lg border border-slate-800">
                      <Clock className="w-3 h-3 text-amber-400" />
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={stop.dwellMinutes ?? 1}
                        onChange={(e) => handleUpdateDwell(stop.id, parseInt(e.target.value, 10) || 0)}
                        className="w-10 bg-transparent text-white font-bold text-center focus:outline-none"
                        title="Dwell time in minutes"
                      />
                      <span className="text-slate-400">min</span>
                    </label>
                    <span className="text-[11px] font-mono text-slate-400 bg-slate-900 px-2 py-1 rounded-lg border border-slate-800">
                      {stop.lat.toFixed(4)}, {stop.lng.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFocusedStopId(stop.id);
                      }}
                      className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold transition cursor-pointer inline-flex items-center space-x-1"
                      title="Show this stop on the map"
                    >
                      <LocateFixed className="w-3 h-3" />
                      <span>Locate</span>
                    </button>
                    <a
                      href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${stop.lat},${stop.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-[10px] font-bold transition"
                      title="Open in Google Street View"
                    >
                      📷 Street View
                    </a>
                    <button
                      type="button"
                      onClick={() => convertStopToHazard(stop)}
                      className="px-2 py-1 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/40 text-[10px] font-bold transition cursor-pointer"
                      title="Convert this stop pin into a geotagged hazard"
                    >
                      ⚠️ To Hazard
                    </button>
                    {otherRoutes.length > 0 && (
                      <select
                        value=""
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const targetId = e.target.value;
                          if (!targetId) return;
                          moveStopToRoute(stop, targetId);
                          setStopsList((prev) => prev.filter((s) => s.id !== stop.id));
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-900 text-sky-300 border border-sky-500/40 text-[10px] font-bold cursor-pointer max-w-[125px]"
                        title="Move this stop pin to another route"
                      >
                        <option value="">Move to Route...</option>
                        {otherRoutes.map((r) => (
                          <option key={r.id} value={r.id}>
                            Rte {r.routeNumber} - {r.routeTitle}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteStop(stop)}
                      className="text-slate-500 hover:text-red-400 p-1.5 rounded-lg transition cursor-pointer"
                      title="Safely remove passing/safety stop"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Category Selector Pills */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">
                    Categorise Location Type:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CATEGORY_OPTIONS.map((opt) => {
                      const isSelected = stop.stopType === opt.type || 
                        (opt.type === 'bus_stop_regular' && (stop.stopType as string) === 'bus_stop') ||
                        (opt.type === 'main_stop_time_point' && (stop.stopType as string) === 'popup_stop') ||
                        (opt.type === 'roadworks_long_term' && (stop.stopType as string) === 'roadworks');

                      return (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={() => handleUpdateStopType(stop.id, opt.type)}
                          className={`px-2.5 py-2 rounded-xl text-xs border text-left transition-all flex items-center space-x-1.5 cursor-pointer ${
                            isSelected ? opt.activeColor : `bg-slate-900/60 ${opt.color}`
                          }`}
                        >
                          <span className="text-xs">{opt.icon}</span>
                          <span className="truncate text-[11px] font-semibold">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Notes box if 'other' is selected */}
                {stop.stopType === 'other' && (
                  <div className="pt-1">
                    <input
                      type="text"
                      value={stop.notes || ''}
                      onChange={(e) => handleUpdateNotes(stop.id, e.target.value)}
                      placeholder="Specify details for this custom location point..."
                      className="w-full bg-slate-900 border border-amber-500/40 rounded-xl px-3 py-1.5 text-xs text-amber-200 placeholder-slate-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            ))
          )}

          {/* Add Stop Button */}
          {stopsList.length > 0 && (
            <button
              type="button"
              onClick={handleAddNewStop}
              className="w-full py-2.5 border border-dashed border-slate-700 hover:border-slate-500 rounded-2xl text-xs font-bold text-slate-400 hover:text-white transition flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Another Location Point</span>
            </button>
          )}
          </div>

          {/* Right Panel: Interactive Stop Locator Mini-Map */}
          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-950 flex flex-col min-h-[240px] lg:min-h-0">
            <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs">
              <span className="font-black text-stagecoach-amber uppercase tracking-wider flex items-center space-x-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Stop Location Preview</span>
              </span>
              <span className="text-[11px] text-slate-400">
                Click any stop to zoom to pin
              </span>
            </div>
            <div ref={miniMapContainerRef} className="w-full flex-1 min-h-[220px]" />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setIsCategorisationWizardOpen(false)}
            className="px-4 py-2 text-xs text-slate-400 hover:text-white font-bold transition"
          >
            Back to Map
          </button>

          <button
            type="button"
            onClick={handleFinalize}
            className="px-5 py-2.5 bg-stagecoach-amber hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg transition flex items-center space-x-2 cursor-pointer"
          >
            <span>{isLiveSurveyFinish ? 'Complete Assessment & View Summary' : 'Save Stop Changes'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
}
