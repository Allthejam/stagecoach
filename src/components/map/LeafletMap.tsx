"use client";

import React, { useEffect, useRef, useState } from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { RouteStop, HazardObservation, StopType, GisToolMode, EscapeRoute } from '@/types/route';
import { getRiskLevel, calculateTotalRouteDistanceKm } from '@/lib/calculations';
import GisToolbar from './GisToolbar';
import MobileGisSheet from './MobileGisSheet';
import AddStopModal from './AddStopModal';
import LiveSurveyControlBar from './LiveSurveyControlBar';
import SurveyPauseModal from './SurveyPauseModal';
import SurveySummaryModal from './SurveySummaryModal';
import QuickSetRiskModal from './QuickSetRiskModal';
import StopCategorisationWizard from './StopCategorisationWizard';
import StartLocationConfirmModal from './StartLocationConfirmModal';
import { usePwa } from '@/context/PwaContext';
import { 
  Maximize2, 
  Minimize2, 
  Layers, 
  Navigation, 
  MapPin, 
  Clock, 
  AlertTriangle, 
  Bus, 
  Info, 
  Undo2, 
  ArrowLeftRight, 
  Trash2, 
  RotateCcw,
  PenTool,
  MousePointer,
  Crosshair,
  Locate,
  Compass,
  Sparkles,
  Search
} from 'lucide-react';

let L: typeof import('leaflet') | null = null;
if (typeof window !== 'undefined') {
  L = require('leaflet');
}

export default function LeafletMap() {
  const {
    currentRoute,
    routes,
    gisToolMode,
    setGisToolMode,
    tileLayer,
    setTileLayer,
    setPendingCoords,
    setPendingEndCoords,
    setPendingStopType,
    setIsAddStopModalOpen,
    setIsAddHazardModalOpen,
    setSelectedHazardForModal,
    addPathPoint,
    undoPathPoint,
    reversePath,
    clearPath,
    startOver,
    isGpsTracking,
    setIsGpsTracking,
    userGpsPosition,
    setUserGpsPosition,
    showToast,
    surveyStatus,
    cleanRouteCoordinates,
    isStartLocationModalOpen,
    setIsStartLocationModalOpen,
    recordGpsBreadcrumb,
    isAutoCenterMap,
    setIsAutoCenterMap,
    setIsCategorisationWizardOpen,
    updateCurrentRoute,
    showConfirmModal,
    convertStopToHazard,
  } = useRouteContext();

  const { openPermissionsModal, requestGpsPermission, gpsPermission } = usePwa();

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [stretchStartCoord, setStretchStartCoord] = useState<[number, number] | null>(null);
  const [escapeWaypoints, setEscapeWaypoints] = useState<[number, number][]>([]);
  const [escapeRouteName, setEscapeRouteName] = useState('Alternative Diversion Route');
  const [altMaxLengthM, setAltMaxLengthM] = useState<string>('');
  const [altMaxWidthM, setAltMaxWidthM] = useState<string>('');
  const [altMaxHeightM, setAltMaxHeightM] = useState<string>('');
  const [altMaxWeightT, setAltMaxWeightT] = useState<string>('');
  const [isRoutingEscape, setIsRoutingEscape] = useState(false);
  const [isRepairingRoutePath, setIsRepairingRoutePath] = useState(false);
  const lastAutoFittedRouteIdRef = useRef<string | null>(null);
  const [isDrivingEscapeRoute, setIsDrivingEscapeRoute] = useState(false);
  const [editingEscapeRouteId, setEditingEscapeRouteId] = useState<string | null>(null);
  const escapeWatchIdRef = useRef<number | null>(null);
  const escapeLastCoordRef = useRef<[number, number] | null>(null);

  const startEditingEscapeRoute = (escape: EscapeRoute) => {
    const pts = escape.pathCoordinates || [];
    // If a road-snapped route has many points, reduce to key draggable handles (Start, Midpoints, End)
    let handles: [number, number][] = pts;
    if (pts.length > 8) {
      const step = Math.max(1, Math.floor((pts.length - 1) / 4));
      handles = [pts[0]];
      for (let i = step; i < pts.length - 1; i += step) {
        handles.push(pts[i]);
      }
      handles.push(pts[pts.length - 1]);
    }
    setEditingEscapeRouteId(escape.id);
    setEscapeRouteName(escape.name || 'Alternative Diversion Route');
    setAltMaxLengthM(escape.maxVehicleLengthM !== undefined ? String(escape.maxVehicleLengthM) : '');
    setAltMaxWidthM(escape.maxVehicleWidthM !== undefined ? String(escape.maxVehicleWidthM) : '');
    setAltMaxHeightM(escape.maxVehicleHeightM !== undefined ? String(escape.maxVehicleHeightM) : '');
    setAltMaxWeightT(escape.weightLimitTonnes !== undefined ? String(escape.weightLimitTonnes) : '');
    setEscapeWaypoints(handles);
    setGisToolMode('draw_escape_route');
    showToast(`Editing "${escape.name}" — drag yellow numbered pins to move Start, Via, or End points`);
  };

  const confirmRemoveEscapeRoute = (escape: EscapeRoute) => {
    showConfirmModal({
      title: `Remove Alternative Route "${escape.name}"?`,
      message: 'This will remove this yellow alternative diversion line from the route map.',
      confirmText: 'Remove',
      isDestructive: true,
      onConfirm: () => {
        updateCurrentRoute((prev) => ({
          ...prev,
          escapeRoutes: (prev.escapeRoutes || []).filter((e) => e.id !== escape.id),
        }));
        if (editingEscapeRouteId === escape.id) {
          setEditingEscapeRouteId(null);
          setEscapeWaypoints([]);
          setGisToolMode('browse');
        }
        showToast(`Removed alternative route "${escape.name}"`);
      },
    });
  };

  const stopDrivingEscapeGps = () => {
    if (escapeWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(escapeWatchIdRef.current);
      escapeWatchIdRef.current = null;
    }
    escapeLastCoordRef.current = null;
    setIsDrivingEscapeRoute(false);
    releaseWakeLock();
  };

  const handleStartDriveEscapeRoute = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Geolocation is not supported in this browser.');
      return;
    }
    if (isDrivingEscapeRoute) {
      stopDrivingEscapeGps();
      showToast(`Paused driving escape capture (${escapeWaypoints.length} GPS points captured)`);
      return;
    }

    setEscapeWaypoints([]);
    escapeLastCoordRef.current = null;
    setIsDrivingEscapeRoute(true);
    requestWakeLock();
    showToast('🚗 Driving Escape Route — GPS points will trace in yellow as you drive');

    escapeWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const coord: [number, number] = [latitude, longitude];

        if (mapInstanceRef.current && L) {
          mapInstanceRef.current.panTo(coord, { animate: true, duration: 0.8 });
          updateMapGpsMarker(coord, accuracy || 10, false);
        }

        const prev = escapeLastCoordRef.current;
        if (!prev) {
          escapeLastCoordRef.current = coord;
          setEscapeWaypoints([coord]);
        } else {
          const dLat = ((latitude - prev[0]) * Math.PI) / 180;
          const dLon = ((longitude - prev[1]) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((prev[0] * Math.PI) / 180) *
              Math.cos((latitude * Math.PI) / 180) *
              Math.sin(dLon / 2) *
              Math.sin(dLon / 2);
          const stepKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          if (stepKm >= 0.005 && stepKm < 1.0) {
            escapeLastCoordRef.current = coord;
            setEscapeWaypoints((pts) => [...pts, coord]);
          }
        }
      },
      (err) => {
        console.error('Escape route GPS error:', err);
        handleGpsError(err);
        stopDrivingEscapeGps();
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  };

  useEffect(() => {
    return () => {
      if (escapeWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(escapeWatchIdRef.current);
      }
    };
  }, []);

  const fetchSnappedRoadCoords = async (waypoints: [number, number][]): Promise<{ coords: [number, number][]; distanceKm: number } | null> => {
    const coordStr = waypoints.map((pt) => `${pt[1]},${pt[0]}`).join(';');
    const endpoints = [
      `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
      `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
    ];

    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 9000);
        const resp = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        if (!resp.ok) continue;
        const data = await resp.json();
        if (data?.code === 'Ok' && data?.routes?.[0]?.geometry?.coordinates?.length > 1) {
          const coords = data.routes[0].geometry.coordinates.map(
            (c: [number, number]) => [c[1], c[0]] as [number, number]
          );
          const distKm =
            parseFloat(((data.routes[0].distance || 0) / 1000).toFixed(2)) ||
            calculateTotalRouteDistanceKm(coords);
          return { coords, distanceKm: distKm };
        }
      } catch {
        // Try next routing endpoint
      }
    }
    return null;
  };

  const handleTraceRouteFromStops = async () => {
    if (!currentRoute || currentRoute.stops.length < 2) {
      showToast('Need at least 2 recorded stops to trace the road route');
      return;
    }

    setIsRepairingRoutePath(true);
    try {
      const sortedStops = [...currentRoute.stops].sort((a, b) => (a.order || 0) - (b.order || 0));
      const waypoints: [number, number][] = sortedStops.map((s) => [s.lat, s.lng]);
      if (currentRoute.pathCoordinates.length === 1) {
        const startPt = currentRoute.pathCoordinates[0];
        const firstStop = waypoints[0];
        if (Math.abs(startPt[0] - firstStop[0]) > 0.0005 || Math.abs(startPt[1] - firstStop[1]) > 0.0005) {
          waypoints.unshift(startPt);
        }
      }

      let finalCoords: [number, number][] = [];
      let nextDistKm = 0;
      let usedRoadSnap = false;

      if (waypoints.length <= 15) {
        const snapped = await fetchSnappedRoadCoords(waypoints);
        if (snapped) {
          finalCoords = snapped.coords;
          nextDistKm = snapped.distanceKm;
          usedRoadSnap = true;
        }
      } else {
        // Chunk large stop lists into batches of 15 for OSRM reliability
        let allSnapped = true;
        for (let i = 0; i < waypoints.length - 1; i += 14) {
          const chunk = waypoints.slice(i, i + 15);
          const snappedChunk = await fetchSnappedRoadCoords(chunk);
          if (!snappedChunk) {
            allSnapped = false;
            break;
          }
          finalCoords = finalCoords.length === 0 ? snappedChunk.coords : [...finalCoords, ...snappedChunk.coords.slice(1)];
          nextDistKm += snappedChunk.distanceKm;
        }
        if (allSnapped && finalCoords.length >= 2) {
          nextDistKm = parseFloat(nextDistKm.toFixed(2));
          usedRoadSnap = true;
        } else {
          finalCoords = [];
          nextDistKm = 0;
        }
      }

      if (!usedRoadSnap) {
        finalCoords = waypoints;
        nextDistKm = calculateTotalRouteDistanceKm(finalCoords);
      }

      updateCurrentRoute((prev) => ({
        ...prev,
        pathCoordinates: finalCoords,
        totalDistanceKm: nextDistKm,
        updatedAt: new Date().toISOString(),
      }));

      showToast(
        usedRoadSnap
          ? `✅ Traced road route through ${sortedStops.length} stops (${nextDistKm} km)`
          : `⚠️ Connected ${sortedStops.length} stops (${nextDistKm} km) — road router offline`
      );
    } finally {
      setIsRepairingRoutePath(false);
    }
  };

  const handleSaveEscapeRoute = async (autoSnapRoads: boolean) => {
    if (escapeWaypoints.length < 2 || !currentRoute) {
      showToast('Record or tap at least 2 points on the map (Diversion Start & Rejoin)');
      return;
    }

    stopDrivingEscapeGps();
    let finalCoords: [number, number][] = escapeWaypoints;
    let distanceKm = calculateTotalRouteDistanceKm(finalCoords);

    if (autoSnapRoads) {
      setIsRoutingEscape(true);
      const snapped = await fetchSnappedRoadCoords(escapeWaypoints);
      setIsRoutingEscape(false);
      if (!snapped) {
        showToast('Road routing unavailable right now — tap bends manually or use "Drive Escape Route"');
        return;
      }
      finalCoords = snapped.coords;
      distanceKm = snapped.distanceKm;
    }

    const avgSpeed = currentRoute.averageSpeedKph || 22;
    const estMinutes = Math.max(1, Math.round((distanceKm / avgSpeed) * 60));

    const newEscape: EscapeRoute = {
      id: editingEscapeRouteId || `esc-${Date.now().toString(36)}`,
      name: escapeRouteName.trim() || `Alternative Route #${(currentRoute.escapeRoutes?.length || 0) + 1}`,
      reason: 'Road Closure / Alternative Diversion',
      pathCoordinates: finalCoords,
      distanceKm,
      estimatedExtraMinutes: estMinutes,
      maxVehicleLengthM: altMaxLengthM.trim() !== '' ? Number(altMaxLengthM) : undefined,
      maxVehicleWidthM: altMaxWidthM.trim() !== '' ? Number(altMaxWidthM) : undefined,
      maxVehicleHeightM: altMaxHeightM.trim() !== '' ? Number(altMaxHeightM) : undefined,
      weightLimitTonnes: altMaxWeightT.trim() !== '' ? Number(altMaxWeightT) : undefined,
      createdAt: new Date().toISOString(),
    };

    updateCurrentRoute((prev) => {
      const existing = prev.escapeRoutes || [];
      const nextList = editingEscapeRouteId
        ? existing.map((e) => (e.id === editingEscapeRouteId ? newEscape : e))
        : [...existing, newEscape];
      return {
        ...prev,
        escapeRoutes: nextList,
      };
    });

    const wasEditing = Boolean(editingEscapeRouteId);
    setEditingEscapeRouteId(null);
    setEscapeWaypoints([]);
    setEscapeRouteName('Alternative Diversion Route');
    setAltMaxLengthM('');
    setAltMaxWidthM('');
    setAltMaxHeightM('');
    setAltMaxWeightT('');
    setGisToolMode('browse');
    showToast(
      `🟨 ${wasEditing ? 'Updated' : 'Saved'} Yellow Alternative Route "${newEscape.name}" (${distanceKm} km, ~${estMinutes} min)`
    );
  };

  const handleSearchLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mapSearchQuery.trim();
    if (!q || !mapInstanceRef.current) return;
    setIsSearchingLocation(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=gb&limit=1&q=${encodeURIComponent(q)}`
      );
      const results = await resp.json();
      if (Array.isArray(results) && results.length > 0) {
        const lat = parseFloat(results[0].lat);
        const lon = parseFloat(results[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          mapInstanceRef.current.setView([lat, lon], 16, { animate: true });
          showToast(`📍 Centered on ${results[0].display_name.split(',')[0]} — tap map to pin`);
          return;
        }
      }
      showToast(`No UK location found for "${q}"`);
    } catch {
      showToast('Location search unavailable offline');
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const mapWrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polylineLayerRef = useRef<L.Polyline | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const gpsMarkerRef = useRef<any>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);
  const currentTileLayerRef = useRef<L.TileLayer | null>(null);
  const wakeLockSentinelRef = useRef<any>(null);

  // Toggle Fullscreen with CSS viewport overlay + HTML5 API fallback
  const toggleFullscreen = async () => {
    const nextState = !isFullscreen;
    setIsFullscreen(nextState);

    try {
      if (nextState) {
        if (mapWrapperRef.current?.requestFullscreen) {
          await mapWrapperRef.current.requestFullscreen().catch(() => {});
        }
      } else {
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        }
      }
    } catch (err) {
      // Ignore native fullscreen errors; CSS fullscreen overlay functions seamlessly
    }
  };

  // Sync native fullscreen state (e.g. if user presses native Escape key)
  useEffect(() => {
    const handleNativeFullscreenChange = () => {
      const isNativeFull = Boolean(document.fullscreenElement || (document as any).webkitFullscreenElement);
      if (!isNativeFull && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', handleNativeFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleNativeFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('fullscreenchange', handleNativeFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleNativeFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // Lock body scroll when fullscreen is active
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreen]);

  // Screen Wake Lock handlers to keep mobile screen on during GPS survey
  const requestWakeLock = async () => {
    if (typeof window !== 'undefined' && 'wakeLock' in navigator) {
      try {
        wakeLockSentinelRef.current = await (navigator as any).wakeLock.request('screen');
      } catch (err) {
        console.warn('Wake Lock request failed:', err);
      }
    }
  };

  const releaseWakeLock = () => {
    if (wakeLockSentinelRef.current) {
      try {
        wakeLockSentinelRef.current.release();
      } catch (err) {}
      wakeLockSentinelRef.current = null;
    }
  };

  // Re-acquire wake lock if mobile user minimizes and comes back while tracking
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible' && isGpsTracking) {
        await requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseWakeLock();
    };
  }, [isGpsTracking]);

  // Initialize Map ONCE
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current || !L) return;

    const firstPathPt = currentRoute?.pathCoordinates?.[0];
    const validPathPt =
      Array.isArray(firstPathPt) &&
      firstPathPt.length >= 2 &&
      Number.isFinite(firstPathPt[0]) &&
      Number.isFinite(firstPathPt[1])
        ? ([firstPathPt[0], firstPathPt[1]] as [number, number])
        : null;
    const validUserPt =
      Array.isArray(userGpsPosition) &&
      userGpsPosition.length >= 2 &&
      Number.isFinite(userGpsPosition[0]) &&
      Number.isFinite(userGpsPosition[1])
        ? userGpsPosition
        : null;
    const initialCenter: [number, number] = validPathPt || validUserPt || [57.3295, -3.6062];
    
    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 13,
      zoomControl: false,
    });

    // Place zoom controls at bottom-right so top-left and top-right are dedicated for action bars
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tileUrl =
      tileLayer === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const tiles = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: '© Stagecoach GIS / OpenStreetMap',
    }).addTo(map);

    currentTileLayerRef.current = tiles;

    const markersGroup = L.layerGroup().addTo(map);
    markersGroupRef.current = markersGroup;

    mapInstanceRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Continuous ResizeObserver to immediately resize Leaflet on any layout/fullscreen change
  useEffect(() => {
    if (!mapContainerRef.current) return;
    const ro = new ResizeObserver(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize({ animate: false });
      }
    });
    ro.observe(mapContainerRef.current);
    return () => {
      ro.disconnect();
    };
  }, []);

  // Update Tile Layer
  useEffect(() => {
    if (!mapInstanceRef.current || !L) return;
    if (currentTileLayerRef.current) {
      mapInstanceRef.current.removeLayer(currentTileLayerRef.current);
    }
    const tileUrl =
      tileLayer === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const tiles = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: '© Stagecoach GIS / OpenStreetMap',
    }).addTo(mapInstanceRef.current);

    currentTileLayerRef.current = tiles;
  }, [tileLayer]);

  // Recalculate dimensions smoothly across micro-frames on fullscreen toggle
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const invalidate = () => mapInstanceRef.current?.invalidateSize({ animate: false });
    invalidate();
    const timers = [
      setTimeout(invalidate, 50),
      setTimeout(invalidate, 150),
      setTimeout(invalidate, 300),
      setTimeout(invalidate, 600),
    ];
    return () => timers.forEach(clearTimeout);
  }, [isFullscreen]);

  // Handle Map Click based on Active GIS Tool
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    const handleClick = (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const coord: [number, number] = [lat, lng];

      // If user is confirming road starting location, allow clicking map to fine-tune exact road position
      if (isStartLocationModalOpen) {
        setUserGpsPosition(coord);
        updateMapGpsMarker(coord, 10, true);
        showToast(`📍 Start position adjusted to road stance [${lat.toFixed(4)}, ${lng.toFixed(4)}]`);
        return;
      }

      if (gisToolMode === 'draw_path') {
        addPathPoint(coord);
        showToast(`Added path node (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      } else if (
        gisToolMode === 'drop_bus_stop' ||
        gisToolMode === 'drop_popup_stop' ||
        gisToolMode === 'drop_junction' ||
        gisToolMode === 'drop_roadworks' ||
        gisToolMode === 'drop_other'
      ) {
        setPendingCoords(coord);
        let type: StopType = 'bus_stop';
        if (gisToolMode === 'drop_popup_stop') type = 'popup_stop';
        if (gisToolMode === 'drop_junction') type = 'junction';
        if (gisToolMode === 'drop_roadworks') type = 'roadworks';
        if (gisToolMode === 'drop_other') type = 'other';
        setPendingStopType(type);
        setIsAddStopModalOpen(true);
      } else if (gisToolMode === 'drop_hazard') {
        setPendingEndCoords(null);
        setPendingCoords(coord);
        setIsAddHazardModalOpen(true);
      } else if (gisToolMode === 'drop_hazard_stretch') {
        if (!stretchStartCoord) {
          setStretchStartCoord(coord);
          showToast('📍 Stretch Start marked — now tap Point B (End of hazard stretch) on the map');
        } else {
          setPendingCoords(stretchStartCoord);
          setPendingEndCoords(coord);
          setStretchStartCoord(null);
          setGisToolMode('browse');
          setIsAddHazardModalOpen(true);
        }
      } else if (gisToolMode === 'draw_escape_route') {
        setEscapeWaypoints((prev) => [...prev, coord]);
        showToast(`🟨 Escape waypoint #${escapeWaypoints.length + 1} added`);
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [gisToolMode, stretchStartCoord, escapeWaypoints.length, addPathPoint, setPendingCoords, setPendingEndCoords, setPendingStopType, setIsAddStopModalOpen, setIsAddHazardModalOpen, setGisToolMode, showToast]);

  // Render Path & Markers
  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current || !L || !currentRoute) return;
    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;

    markersGroup.clearLayers();

    if (polylineLayerRef.current) {
      map.removeLayer(polylineLayerRef.current);
      polylineLayerRef.current = null;
    }

    if (currentRoute.pathCoordinates && currentRoute.pathCoordinates.length > 0) {
      const polyline = L.polyline(currentRoute.pathCoordinates, {
        color: '#00387A',
        weight: 7,
        opacity: 0.95,
        lineJoin: 'round',
      }).addTo(map);

      polylineLayerRef.current = polyline;
    }

    currentRoute.stops.forEach((stop) => {
      let iconEmoji = '🚏';
      let bgColor = 'bg-sky-600';
      let labelType = 'Bus Stop';

      if (stop.stopType === 'main_stop_time_point' || (stop.stopType as string) === 'popup_stop') {
        iconEmoji = '⏱️';
        bgColor = 'bg-blue-600 ring-2 ring-amber-400';
        labelType = 'Main Stop ("Time Point")';
      } else if (stop.stopType === 'bus_stop_regular' || (stop.stopType as string) === 'bus_stop') {
        iconEmoji = '🚏';
        bgColor = 'bg-sky-600';
        labelType = 'Bus Stop (Not Time Point)';
      } else if (stop.stopType === 'junction') {
        iconEmoji = '🚦';
        bgColor = 'bg-purple-600';
        labelType = 'Main Road Junction';
      } else if (stop.stopType === 'roadworks_long_term' || (stop.stopType as string) === 'roadworks') {
        iconEmoji = '🚧';
        bgColor = 'bg-emerald-600';
        labelType = 'Planned Roadworks (9m-3yr)';
      } else if (stop.stopType === 'other') {
        iconEmoji = '📍';
        bgColor = 'bg-amber-500';
        labelType = 'Other';
      }

      const stopIcon = L.divIcon({
        className: 'custom-stop-marker',
        html: `
          <div class="relative flex items-center justify-center w-8 h-8 rounded-full ${bgColor} text-white shadow-lg border-2 border-white cursor-pointer hover:scale-110 transition-transform">
            <span class="text-xs">${iconEmoji}</span>
            <span class="absolute -top-1.5 -right-1.5 bg-slate-900 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center border border-white">
              ${stop.dwellMinutes}m
            </span>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -16],
      });

      const marker = L.marker([stop.lat, stop.lng], { icon: stopIcon }).addTo(markersGroup);
      
      const stopPopupDiv = document.createElement('div');
      stopPopupDiv.style.fontFamily = 'inherit';
      stopPopupDiv.style.minWidth = '205px';
      stopPopupDiv.style.padding = '4px';
      const cleanPopupNotes = stop.notes && !/auto-detected vehicle stop during live drive/i.test(stop.notes) ? stop.notes : '';
      stopPopupDiv.innerHTML = `
        <div style="font-weight: 800; font-size: 13px; color: #0f172a;">${stop.name}</div>
        <div style="font-size: 11px; color: #475569; margin-top: 2px;">
          Type: <strong>${labelType}</strong>
        </div>
        <div style="font-size: 11px; color: #475569;">
          Dwell Time: <strong>${stop.dwellMinutes} min</strong>
        </div>
        ${stop.direction && stop.direction !== 'both' ? `<div style="font-size: 10px; font-weight: 700; color: #1d4ed8; margin-top: 2px;">${stop.direction === 'outbound' ? '➡️ Outbound Only' : stop.direction === 'inbound' ? '⬅️ Inbound Only' : '🔄 Circular'}</div>` : ''}
        ${cleanPopupNotes ? `<div style="font-size: 10px; color: #64748b; margin-top: 4px; font-style: italic;">${cleanPopupNotes}</div>` : ''}
        <a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${stop.lat},${stop.lng}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; margin-top: 8px; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; border-radius: 8px; padding: 5px; font-size: 11px; font-weight: 700; text-decoration: none;">
          📷 Open in Google Street View
        </a>
        <div style="display: flex; gap: 5px; margin-top: 6px;">
          <button id="edit-stop-btn-${stop.id}" style="flex: 1; background: #0f172a; color: #fbbf24; border: 1px solid #334155; border-radius: 8px; padding: 6px 4px; font-size: 11px; font-weight: 700; cursor: pointer;">
            ✏️ Edit
          </button>
          <button id="hazard-stop-btn-${stop.id}" style="flex: 1; background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa; border-radius: 8px; padding: 6px 4px; font-size: 11px; font-weight: 700; cursor: pointer;">
            ⚠️ Hazard
          </button>
          <button id="remove-stop-btn-${stop.id}" style="flex: 1; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 4px; font-size: 11px; font-weight: 700; cursor: pointer;">
            🗑️ Remove
          </button>
        </div>
      `;

      marker.bindPopup(stopPopupDiv);

      marker.on('popupopen', () => {
        const editBtn = document.getElementById(`edit-stop-btn-${stop.id}`);
        if (editBtn) {
          editBtn.onclick = (ev) => {
            ev.stopPropagation();
            marker.closePopup();
            setIsCategorisationWizardOpen(true);
          };
        }
        const hazardBtn = document.getElementById(`hazard-stop-btn-${stop.id}`);
        if (hazardBtn) {
          hazardBtn.onclick = (ev) => {
            ev.stopPropagation();
            marker.closePopup();
            convertStopToHazard(stop);
          };
        }
        const removeBtn = document.getElementById(`remove-stop-btn-${stop.id}`);
        if (removeBtn) {
          removeBtn.onclick = (ev) => {
            ev.stopPropagation();
            marker.closePopup();
            showConfirmModal({
              title: `Remove Stop "${stop.name}"?`,
              message: `Removing this stop will exclude its ${stop.dwellMinutes ?? 1} min dwell time and automatically recalculate the overall route running time. Use this to safely clear narrow-road passing or non-bus safety stops.`,
              confirmText: 'Yes, Remove Stop',
              isDestructive: true,
              onConfirm: () => {
                updateCurrentRoute((prev) => ({
                  ...prev,
                  stops: prev.stops.filter((s) => s.id !== stop.id),
                }));
                showToast(`Removed stop "${stop.name}" & recalculated running time`);
              },
            });
          };
        }
      });
    });

    currentRoute.hazards.forEach((hazard) => {
      const isHighRisk = hazard.residualScore >= 15;

      const hazardIcon = L.divIcon({
        className: 'custom-hazard-marker',
        html: `
          <div class="relative flex items-center justify-center w-9 h-9 rounded-full ${isHighRisk ? 'bg-red-600 animate-bounce' : 'bg-red-600'} text-white shadow-2xl border-2 border-white cursor-pointer hover:scale-125 transition-transform">
            <span class="text-sm">⚠️</span>
            <span class="absolute -bottom-1.5 -right-1.5 bg-black text-white text-[9px] font-extrabold px-1 rounded-full border border-white">
              ${hazard.residualScore || 4}
            </span>
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        popupAnchor: [0, -18],
      });

      const marker = L.marker([hazard.lat, hazard.lng], { icon: hazardIcon }).addTo(markersGroup);

      if (hazard.coverageType === 'stretch' && hazard.endLat !== undefined && hazard.endLng !== undefined) {
        const stretchLine = L.polyline(
          [
            [hazard.lat, hazard.lng],
            [hazard.endLat, hazard.endLng],
          ],
          {
            color: isHighRisk ? '#dc2626' : '#ea580c',
            weight: 8,
            opacity: 0.78,
            dashArray: '10, 8',
          }
        ).addTo(markersGroup);
        stretchLine.bindPopup(
          `<div style="font-family:inherit;font-size:12px;"><strong>↔️ ${hazard.title}</strong><br/>${hazard.locationName}${hazard.endLocationName ? ` → ${hazard.endLocationName}` : ''}</div>`
        );

        const endIcon = L.divIcon({
          className: 'custom-hazard-marker',
          html: `<div class="flex items-center justify-center w-6 h-6 rounded-full bg-orange-600 text-white shadow-lg border-2 border-white text-[10px] font-black">END</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        L.marker([hazard.endLat, hazard.endLng], { icon: endIcon }).addTo(markersGroup);
      }

      const scopeBadge =
        hazard.coverageType === 'stretch'
          ? '↔️ Road Stretch'
          : hazard.coverageType === 'entire_route'
          ? '🛣️ Entire Route'
          : '';
      const seasonBadge =
        hazard.seasonality === 'winter_critical'
          ? `❄️ Winter Risk: ${hazard.winterScore || hazard.initialScore}`
          : hazard.seasonality === 'summer_foliage'
          ? '🌿 Summer Foliage'
          : hazard.seasonality === 'wet_weather'
          ? '🌧️ Wet / Flood'
          : '';

      const popupDiv = document.createElement('div');
      popupDiv.style.fontFamily = 'inherit';
      popupDiv.style.minWidth = '240px';
      popupDiv.style.maxWidth = '280px';
      popupDiv.style.padding = '4px';

      let photosHtml = '';
      if (hazard.photos && hazard.photos.length > 0) {
        photosHtml = `
          <div style="display: flex; gap: 4px; margin-top: 6px; overflow-x: auto; padding-bottom: 2px;">
            ${hazard.photos.map(p => `<img src="${p}" style="width: 55px; height: 42px; object-fit: cover; border-radius: 6px; border: 1px solid #cbd5e1;" />`).join('')}
          </div>
        `;
      }

      popupDiv.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
          <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #b91c1c;">⚠️ ${hazard.category}</span>
          <span style="font-size: 10px; font-weight: 800; background: #fee2e2; color: #991b1b; padding: 1px 6px; border-radius: 9999px;">
            Score: ${hazard.residualScore || 4}
          </span>
        </div>
        <div style="font-weight: 800; font-size: 13px; color: #0f172a; line-height: 1.3;">${hazard.title}</div>
        ${hazard.direction && hazard.direction !== 'both' ? `<div style="font-size:10px;font-weight:800;color:#1d4ed8;margin-top:3px;">${hazard.direction === 'outbound' ? '➡️ Outbound Only' : hazard.direction === 'inbound' ? '⬅️ Inbound Only' : '🔄 Circular'}</div>` : ''}
        ${scopeBadge || seasonBadge || hazard.weightLimitTonnes || hazard.speedLimitMph ? `<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px;">${scopeBadge ? `<span style="font-size:10px;font-weight:700;background:#ffedd5;color:#9a3412;padding:1px 6px;border-radius:6px;">${scopeBadge}</span>` : ''}${seasonBadge ? `<span style="font-size:10px;font-weight:700;background:#e0f2fe;color:#075985;padding:1px 6px;border-radius:6px;">${seasonBadge}</span>` : ''}${hazard.weightLimitTonnes ? `<span style="font-size:10px;font-weight:800;background:#fef3c7;color:#92400e;padding:1px 6px;border-radius:6px;">⚖️ Max ${hazard.weightLimitTonnes}t</span>` : ''}${hazard.speedLimitMph ? `<span style="font-size:10px;font-weight:800;background:#f1f5f9;color:#0f172a;padding:1px 6px;border-radius:6px;">🚦 ${hazard.speedLimitMph} mph</span>` : ''}</div>` : ''}
        <div style="font-size: 11px; color: #475569; margin-top: 2px;">📍 ${hazard.locationName}${hazard.endLocationName ? ` → ${hazard.endLocationName}` : ''}</div>
        ${hazard.riskDescription ? `<div style="font-size: 11px; color: #991b1b; margin-top: 4px;"><strong>Risk:</strong> ${hazard.riskDescription}</div>` : ''}
        <div style="font-size: 11px; color: #15803d; margin-top: 4px; font-weight: 600;">
          🛡️ <strong>Control:</strong> ${hazard.controlMeasure || hazard.controlMeasures}
        </div>
        ${photosHtml}
        <a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${hazard.lat},${hazard.lng}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; margin-top: 8px; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; border-radius: 8px; padding: 5px; font-size: 11px; font-weight: 700; text-decoration: none;">
          📷 Open in Google Street View
        </a>
        <button id="view-hazard-btn-${hazard.id}" style="margin-top: 6px; width: 100%; background: #002D62; color: white; border: none; border-radius: 8px; padding: 6px; font-size: 11px; font-weight: 700; cursor: pointer;">
          View Full Assessment Details
        </button>
      `;

      marker.bindPopup(popupDiv);

      marker.on('popupopen', () => {
        const btn = document.getElementById(`view-hazard-btn-${hazard.id}`);
        if (btn) {
          btn.onclick = (ev) => {
            ev.stopPropagation();
            setSelectedHazardForModal(hazard);
          };
        }
      });
    });

    // Render Saved Yellow Escape / Diversion Routes
    (currentRoute.escapeRoutes || []).forEach((escape) => {
      if (!escape.pathCoordinates || escape.pathCoordinates.length < 2) return;

      // Dark outline underneath for high contrast on street & satellite maps
      L.polyline(escape.pathCoordinates, {
        color: '#0f172a',
        weight: 9,
        opacity: 0.75,
        lineJoin: 'round',
      }).addTo(markersGroup);

      const escapeLine = L.polyline(escape.pathCoordinates, {
        color: '#facc15',
        weight: 5,
        opacity: 0.98,
        dashArray: '12, 6',
        lineJoin: 'round',
      }).addTo(markersGroup);

      const escapePopup = document.createElement('div');
      escapePopup.style.fontFamily = 'inherit';
      escapePopup.style.minWidth = '210px';
      escapePopup.style.padding = '4px';
      escapePopup.innerHTML = `
        <div style="font-size:10px;font-weight:800;color:#854d0e;text-transform:uppercase;">🟨 Escape / Diversion Route</div>
        <div style="font-weight:800;font-size:13px;color:#0f172a;margin-top:2px;">${escape.name}</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">Distance: <strong>${escape.distanceKm} km</strong> • Est: <strong>~${escape.estimatedExtraMinutes} min</strong></div>
        <div style="display:flex;gap:6px;margin-top:8px;">
          <button id="edit-escape-btn-${escape.id}" style="flex:1;background:#0f172a;color:#facc15;border:1px solid #334155;border-radius:8px;padding:5px;font-size:11px;font-weight:700;cursor:pointer;">
            ✏️ Edit / Move
          </button>
          <button id="remove-escape-btn-${escape.id}" style="flex:1;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;border-radius:8px;padding:5px;font-size:11px;font-weight:700;cursor:pointer;">
            🗑️ Remove
          </button>
        </div>
      `;

      const wirePopupActions = (targetLayer: L.Layer) => {
        targetLayer.bindPopup(escapePopup);
        targetLayer.on('popupopen', () => {
          const editBtn = document.getElementById(`edit-escape-btn-${escape.id}`);
          if (editBtn) {
            editBtn.onclick = (ev) => {
              ev.stopPropagation();
              targetLayer.closePopup();
              startEditingEscapeRoute(escape);
            };
          }
          const rmBtn = document.getElementById(`remove-escape-btn-${escape.id}`);
          if (rmBtn) {
            rmBtn.onclick = (ev) => {
              ev.stopPropagation();
              targetLayer.closePopup();
              confirmRemoveEscapeRoute(escape);
            };
          }
        });
      };

      wirePopupActions(escapeLine);

      // Add clickable Start & End pins for easy selection on touch/desktop
      const startPt = escape.pathCoordinates[0];
      const endPt = escape.pathCoordinates[escape.pathCoordinates.length - 1];
      const escStartIcon = L.divIcon({
        className: 'custom-gps-marker',
        html: `<div class="px-1.5 py-0.5 rounded bg-yellow-400 text-slate-950 font-black text-[9px] border border-slate-900 shadow whitespace-nowrap cursor-pointer">🟨 START</div>`,
        iconSize: [52, 18],
        iconAnchor: [26, 9],
      });
      const escEndIcon = L.divIcon({
        className: 'custom-gps-marker',
        html: `<div class="px-1.5 py-0.5 rounded bg-yellow-400 text-slate-950 font-black text-[9px] border border-slate-900 shadow whitespace-nowrap cursor-pointer">🟨 END</div>`,
        iconSize: [44, 18],
        iconAnchor: [22, 9],
      });
      const startPin = L.marker(startPt, { icon: escStartIcon }).addTo(markersGroup);
      const endPin = L.marker(endPt, { icon: escEndIcon }).addTo(markersGroup);
      wirePopupActions(startPin);
      wirePopupActions(endPin);
    });

    // Render Live Preview of Draggable Escape Route Waypoints while building/editing
    if (gisToolMode === 'draw_escape_route' && escapeWaypoints.length > 0) {
      if (escapeWaypoints.length >= 2) {
        L.polyline(escapeWaypoints, {
          color: '#eab308',
          weight: 4,
          opacity: 0.85,
          dashArray: '6, 6',
        }).addTo(markersGroup);
      }
      escapeWaypoints.forEach((wp, idx) => {
        const wpIcon = L.divIcon({
          className: 'custom-gps-marker',
          html: `<div class="flex items-center justify-center w-7 h-7 rounded-full bg-yellow-400 text-slate-950 font-black text-xs border-2 border-slate-900 shadow-lg cursor-grab active:cursor-grabbing" title="Drag to move point">${idx + 1}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        const wpMarker = L.marker(wp, { icon: wpIcon, draggable: true }).addTo(markersGroup);
        wpMarker.on('dragend', () => {
          const newPos = wpMarker.getLatLng();
          setEscapeWaypoints((prev) =>
            prev.map((pt, i) => (i === idx ? [newPos.lat, newPos.lng] : pt))
          );
          showToast(`Moved escape point #${idx + 1} — click Auto-Snap or Save to update`);
        });
      });
    }

  }, [currentRoute, setSelectedHazardForModal, gisToolMode, escapeWaypoints]);

  const handleGpsError = (err: GeolocationPositionError) => {
    let msg = 'Could not acquire GPS position.';
    if (err.code === 1) { // PERMISSION_DENIED
      msg = 'Location permission is blocked. Please allow Location access in your browser to enable live GPS surveying.';
      openPermissionsModal();
    } else if (err.code === 2) { // POSITION_UNAVAILABLE
      msg = 'GPS signal unavailable. Please ensure Location Services are turned ON in your device settings.';
    } else if (err.code === 3) { // TIMEOUT
      msg = 'GPS fix timed out. Retrying with active cellular / Wi-Fi positioning...';
    }
    showToast(msg);
  };

  // Reactive GPS tracking watcher: automatically starts/stops whenever isGpsTracking or surveyStatus changes
  useEffect(() => {
    const isLive = isGpsTracking || surveyStatus === 'recording' || surveyStatus === 'paused';

    if (!isLive) {
      if (gpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      if (gpsMarkerRef.current && mapInstanceRef.current) {
        mapInstanceRef.current.removeLayer(gpsMarkerRef.current);
        gpsMarkerRef.current = null;
      }
      if (accuracyCircleRef.current && mapInstanceRef.current) {
        mapInstanceRef.current.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }
      releaseWakeLock();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Geolocation is not supported in this browser environment.');
      return;
    }

    requestWakeLock();
    showToast('Acquiring live GPS fix (Screen Stay-Awake Active)...');

    // Immediate single fix to quickly center on surveyor
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, speed, accuracy } = pos.coords;
        const posCoord: [number, number] = [latitude, longitude];
        recordGpsBreadcrumb(latitude, longitude, speed, accuracy);

        if (mapInstanceRef.current && L) {
          // Center and zoom to user's location on initial fix
          mapInstanceRef.current.setView(posCoord, Math.max(mapInstanceRef.current.getZoom(), 16), { animate: true });

          if (!accuracyCircleRef.current) {
            accuracyCircleRef.current = L.circle(posCoord, {
              radius: accuracy || 15,
              color: '#0284c7',
              weight: 1,
              fillColor: '#0284c7',
              fillOpacity: 0.15,
            }).addTo(mapInstanceRef.current);
          } else {
            accuracyCircleRef.current.setLatLng(posCoord);
            accuracyCircleRef.current.setRadius(accuracy || 15);
          }

          if (!gpsMarkerRef.current || typeof (gpsMarkerRef.current as any).setStyle !== 'function') {
            if (gpsMarkerRef.current && mapInstanceRef.current) {
              mapInstanceRef.current.removeLayer(gpsMarkerRef.current);
            }
            gpsMarkerRef.current = L.circleMarker(posCoord, {
              radius: 9,
              color: '#ffffff',
              weight: 3,
              fillColor: surveyStatus === 'paused' ? '#f59e0b' : surveyStatus === 'recording' ? '#10b981' : '#0284c7',
              fillOpacity: 0.95,
            }).addTo(mapInstanceRef.current);
          } else {
            if (typeof gpsMarkerRef.current.setLatLng === 'function') {
              gpsMarkerRef.current.setLatLng(posCoord);
            }
            if (typeof (gpsMarkerRef.current as any).setStyle === 'function') {
              (gpsMarkerRef.current as any).setStyle({
                fillColor: surveyStatus === 'paused' ? '#f59e0b' : surveyStatus === 'recording' ? '#10b981' : '#0284c7',
              });
            }
          }
        }
        showToast(`GPS Position Fixed (±${Math.round(accuracy || 5)}m accuracy)`);
      },
      (err) => {
        console.warn('Initial GPS fetch notice:', err);
        handleGpsError(err);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );

    // Continuous watchPosition
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, speed, accuracy } = pos.coords;
        const posCoord: [number, number] = [latitude, longitude];
        recordGpsBreadcrumb(latitude, longitude, speed, accuracy);

        if (mapInstanceRef.current && L) {
          // Keep GPS location strictly centered on screen and move map as vehicle moves
          if (isAutoCenterMap || surveyStatus === 'recording') {
            mapInstanceRef.current.panTo(posCoord, { animate: true, duration: 0.8 });
          }

          if (!accuracyCircleRef.current) {
            accuracyCircleRef.current = L.circle(posCoord, {
              radius: accuracy || 15,
              color: '#0284c7',
              weight: 1,
              fillColor: '#0284c7',
              fillOpacity: 0.15,
            }).addTo(mapInstanceRef.current);
          } else {
            if (typeof accuracyCircleRef.current.setLatLng === 'function') {
              accuracyCircleRef.current.setLatLng(posCoord);
            }
            if (typeof accuracyCircleRef.current.setRadius === 'function') {
              accuracyCircleRef.current.setRadius(accuracy || 15);
            }
          }

          if (!gpsMarkerRef.current || typeof (gpsMarkerRef.current as any).setStyle !== 'function') {
            if (gpsMarkerRef.current && mapInstanceRef.current) {
              mapInstanceRef.current.removeLayer(gpsMarkerRef.current);
            }
            gpsMarkerRef.current = L.circleMarker(posCoord, {
              radius: 9,
              color: '#ffffff',
              weight: 3,
              fillColor: surveyStatus === 'paused' ? '#f59e0b' : surveyStatus === 'recording' ? '#10b981' : '#0284c7',
              fillOpacity: 0.95,
            }).addTo(mapInstanceRef.current);
          } else {
            if (typeof gpsMarkerRef.current.setLatLng === 'function') {
              gpsMarkerRef.current.setLatLng(posCoord);
            }
            if (typeof (gpsMarkerRef.current as any).setStyle === 'function') {
              (gpsMarkerRef.current as any).setStyle({
                fillColor: surveyStatus === 'paused' ? '#f59e0b' : surveyStatus === 'recording' ? '#10b981' : '#0284c7',
              });
            }
          }
        }
      },
      (err) => {
        console.error('GPS Watch error:', err);
        handleGpsError(err);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000,
      }
    );

    gpsWatchIdRef.current = watchId;

    return () => {
      if (gpsWatchIdRef.current !== null && navigator && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };
  }, [isGpsTracking, surveyStatus]);

  const handleToggleGps = () => {
    if (isGpsTracking || surveyStatus !== 'idle') {
      setIsGpsTracking(false);
      setUserGpsPosition(null);
      showToast('GPS Survey Tracking stopped');
    } else {
      setIsGpsTracking(true);
    }
  };

  const updateMapGpsMarker = (posCoord: [number, number], accuracy: number = 15, isPulsing: boolean = false) => {
    if (!mapInstanceRef.current || !L) return;

    if (isPulsing || isStartLocationModalOpen) {
      if (gpsMarkerRef.current) {
        mapInstanceRef.current.removeLayer(gpsMarkerRef.current);
        gpsMarkerRef.current = null;
      }
      const pulseIcon = L.divIcon({
        className: 'custom-gps-marker gps-pulse-ring',
        html: `
          <div class="relative flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 text-slate-950 shadow-2xl border-2 border-white cursor-pointer ring-4 ring-emerald-400/40">
            <span class="text-xs">🚌</span>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      gpsMarkerRef.current = L.marker(posCoord, { icon: pulseIcon }).addTo(mapInstanceRef.current) as any;
    } else {
      if (!gpsMarkerRef.current || typeof (gpsMarkerRef.current as any).setStyle !== 'function') {
        if (gpsMarkerRef.current && mapInstanceRef.current) {
          mapInstanceRef.current.removeLayer(gpsMarkerRef.current);
          gpsMarkerRef.current = null;
        }
        gpsMarkerRef.current = L.circleMarker(posCoord, {
          radius: 9,
          color: '#ffffff',
          weight: 3,
          fillColor: surveyStatus === 'paused' ? '#f59e0b' : surveyStatus === 'recording' ? '#10b981' : '#0284c7',
          fillOpacity: 0.95,
        }).addTo(mapInstanceRef.current);
      } else {
        if (typeof gpsMarkerRef.current.setLatLng === 'function') {
          gpsMarkerRef.current.setLatLng(posCoord);
        }
        if (typeof (gpsMarkerRef.current as any).setStyle === 'function') {
          (gpsMarkerRef.current as any).setStyle({
            fillColor: surveyStatus === 'paused' ? '#f59e0b' : surveyStatus === 'recording' ? '#10b981' : '#0284c7',
          });
        }
      }
    }

    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = L.circle(posCoord, {
        radius: accuracy,
        color: isPulsing || isStartLocationModalOpen ? '#10b981' : '#0284c7',
        weight: 1,
        fillColor: isPulsing || isStartLocationModalOpen ? '#10b981' : '#0284c7',
        fillOpacity: 0.15,
      }).addTo(mapInstanceRef.current);
    } else {
      accuracyCircleRef.current.setLatLng(posCoord);
      accuracyCircleRef.current.setRadius(accuracy);
    }
  };

  // When starting location calibration is active, auto-center on road position and pulse marker
  useEffect(() => {
    if (!isStartLocationModalOpen || !mapInstanceRef.current || !L) return;
    
    if (userGpsPosition) {
      mapInstanceRef.current.setView(userGpsPosition, 16, { animate: true });
      updateMapGpsMarker(userGpsPosition, 10, true);
    } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          const coord: [number, number] = [latitude, longitude];
          setUserGpsPosition(coord);
          mapInstanceRef.current?.setView(coord, 16, { animate: true });
          updateMapGpsMarker(coord, accuracy || 10, true);
        },
        (err) => {
          console.warn('GPS fetch failed:', err);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    }
  }, [isStartLocationModalOpen]);

  const handleLocateMe = async () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    showToast('Acquiring live GPS position...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude, accuracy } = pos.coords;
        const posCoord: [number, number] = [latitude, longitude];
        setUserGpsPosition(posCoord);

        if (mapInstanceRef.current && L) {
          mapInstanceRef.current.setView(posCoord, 16, { animate: true });
          updateMapGpsMarker(posCoord, accuracy || 5);
        }
        showToast(`📍 GPS Located: [${latitude.toFixed(4)}, ${longitude.toFixed(4)}] (±${Math.round(accuracy || 5)}m)`);
      },
      (err) => {
        setIsLocating(false);
        handleGpsError(err);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const fitMapToCurrentRoute = (showFeedback = false) => {
    if (!mapInstanceRef.current || !L || !currentRoute) return false;
    const allPts: [number, number][] = [
      ...(currentRoute.pathCoordinates || []),
      ...(currentRoute.stops || []).map((s) => [s.lat, s.lng] as [number, number]),
      ...(currentRoute.hazards || []).map((h) => [h.lat, h.lng] as [number, number]),
      ...(currentRoute.escapeRoutes || []).flatMap((e) => e.pathCoordinates || []),
    ];
    if (allPts.length === 0) return false;

    if (allPts.length === 1) {
      mapInstanceRef.current.setView(allPts[0], 14, { animate: true });
    } else {
      const bounds = L.latLngBounds(allPts);
      mapInstanceRef.current.fitBounds(bounds, {
        padding: [50, 50],
        maxZoom: 15,
        animate: true,
      });
    }
    if (showFeedback) {
      showToast('Map centered to route geometry');
    }
    return true;
  };

  useEffect(() => {
    if (!currentRoute?.id || !mapInstanceRef.current || !L) return;
    if (lastAutoFittedRouteIdRef.current === currentRoute.id) return;
    const fitted = fitMapToCurrentRoute(false);
    if (fitted) {
      lastAutoFittedRouteIdRef.current = currentRoute.id;
    }
  }, [currentRoute?.id, L, currentRoute?.pathCoordinates?.length, currentRoute?.stops?.length]);

  const handleCenterMap = () => {
    fitMapToCurrentRoute(true);
  };

  const totalDwellMin = currentRoute?.stops.reduce((sum, s) => sum + (s.dwellMinutes ?? 1), 0) || 0;
  const totalDriveMin = Math.max(0, (currentRoute?.estimatedRunningTimeMin || 0) - totalDwellMin);

  return (
    <>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 pb-24 md:pb-12">
        
        {/* Live Route Profile & Timetable Metrics Banner */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-stagecoach-blue font-black text-xs uppercase">
                  Service {currentRoute?.routeNumber}
                </span>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  {currentRoute?.routeTitle}
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                <strong>Region:</strong> {currentRoute?.region || currentRoute?.operatingCompany} • <strong>Garage:</strong> {currentRoute?.depot} • <strong>Surveyor:</strong> {currentRoute?.assessorName} • <strong>Date:</strong> {currentRoute?.assessmentDate}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCategorisationWizardOpen(true)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-full text-xs font-bold flex items-center space-x-1.5 shadow-sm transition cursor-pointer"
                title="Review, rename, or recategorise recorded stops and pins"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Edit Stops ({currentRoute?.stops.length || 0})</span>
              </button>

              <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>RRA {currentRoute?.status?.toUpperCase()}</span>
              </span>
            </div>
          </div>

          {/* Metric Cards Row */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium block">Route Distance</span>
              <strong className="text-sm font-black text-stagecoach-navy">{currentRoute?.totalDistanceKm} km</strong>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium block">Driving Time</span>
              <strong className="text-sm font-black text-stagecoach-blue">{totalDriveMin} min</strong>
            </div>
            <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200">
              <span className="text-[11px] text-amber-800 font-medium block">Total Dwell Time</span>
              <strong className="text-sm font-black text-amber-700">{totalDwellMin} min</strong>
            </div>
            <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
              <span className="text-[11px] text-emerald-800 font-medium block">Total Cycle Time</span>
              <strong className="text-sm font-black text-emerald-700">{currentRoute?.estimatedRunningTimeMin} min</strong>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium block">Bus Stops / Points</span>
              <strong className="text-sm font-black text-slate-700">{currentRoute?.stops.length}</strong>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium block">Active Hazards</span>
              <strong className="text-sm font-black text-red-600">{currentRoute?.hazards.length}</strong>
            </div>
          </div>
        </div>

        {/* Live Survey Control HUD (Start / Pause / Resume / Cancel / Stop) */}
        <LiveSurveyControlBar />

        {/* Post-Survey Map & Stop Editing Bar (shown when not actively driving) */}
        {(surveyStatus === 'idle' || surveyStatus === 'completed') && currentRoute && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 mr-1.5">
                Map & Stop Editor:
              </span>
              <button
                type="button"
                onClick={() => setGisToolMode('browse')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  gisToolMode === 'browse'
                    ? 'bg-slate-900 text-white shadow'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>Inspect / Pan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGisToolMode(gisToolMode === 'drop_bus_stop' ? 'browse' : 'drop_bus_stop');
                  if (gisToolMode !== 'drop_bus_stop') {
                    showToast('Tap anywhere on the map to add a bus stop & set dwell time');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  gisToolMode === 'drop_bus_stop'
                    ? 'bg-sky-600 text-white shadow ring-2 ring-sky-300'
                    : 'bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100'
                }`}
              >
                <span>🚏</span>
                <span>+ Add Bus Stop</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGisToolMode(gisToolMode === 'draw_path' ? 'browse' : 'draw_path');
                  if (gisToolMode !== 'draw_path') {
                    showToast('Tap map to extend or adjust route path');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  gisToolMode === 'draw_path'
                    ? 'bg-stagecoach-blue text-white shadow ring-2 ring-blue-300'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Edit Path</span>
              </button>

              {gisToolMode === 'draw_path' && (
                <button
                  type="button"
                  onClick={undoPathPoint}
                  disabled={!currentRoute.pathCoordinates.length}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 flex items-center space-x-1 cursor-pointer"
                  title="Undo last added path point"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setStretchStartCoord(null);
                  setGisToolMode(gisToolMode === 'drop_hazard' ? 'browse' : 'drop_hazard');
                  if (gisToolMode !== 'drop_hazard') {
                    showToast('Tap map to pin a 5x5 route hazard');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  gisToolMode === 'drop_hazard'
                    ? 'bg-red-600 text-white shadow ring-2 ring-red-300'
                    : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>+ Pin Hazard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStretchStartCoord(null);
                  setGisToolMode(gisToolMode === 'drop_hazard_stretch' ? 'browse' : 'drop_hazard_stretch');
                  if (gisToolMode !== 'drop_hazard_stretch') {
                    showToast('Tap Point A (Start of hazard stretch) on the map');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  gisToolMode === 'drop_hazard_stretch'
                    ? 'bg-orange-600 text-white shadow ring-2 ring-orange-300'
                    : 'bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100'
                }`}
                title="Mark a hazard stretch between 2 points (e.g. woodland trees, narrow single-track)"
              >
                <span>↔️</span>
                <span>+ Stretch Hazard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStretchStartCoord(null);
                  setEditingEscapeRouteId(null);
                  setEscapeWaypoints([]);
                  setEscapeRouteName('Emergency Road-Closure Diversion');
                  setGisToolMode(gisToolMode === 'draw_escape_route' ? 'browse' : 'draw_escape_route');
                  if (gisToolMode !== 'draw_escape_route') {
                    showToast('Tap Diversion Start, optional Via points, and Rejoin on the map');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${
                  gisToolMode === 'draw_escape_route'
                    ? 'bg-yellow-400 text-slate-950 shadow ring-2 ring-yellow-300'
                    : 'bg-yellow-50 text-amber-900 border border-yellow-300 hover:bg-yellow-100'
                }`}
                title="Add a yellow alternative diversion route for road closures"
              >
                <span>🟨</span>
                <span>+ Alternative Route</span>
              </button>

              {currentRoute.stops.length >= 2 && (
                <button
                  type="button"
                  disabled={isRepairingRoutePath}
                  onClick={handleTraceRouteFromStops}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white shadow-sm"
                  title="Snap a highlighted blue road line through all recorded stops"
                >
                  <span>✨</span>
                  <span>{isRepairingRoutePath ? 'Tracing...' : 'Trace Road Line'}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSearchLocation} className="flex items-center space-x-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={mapSearchQuery}
                  onChange={(e) => setMapSearchQuery(e.target.value)}
                  placeholder="Find road, town, postcode..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue w-44 sm:w-52"
                />
              </div>
              <button
                type="submit"
                disabled={isSearchingLocation || !mapSearchQuery.trim()}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                {isSearchingLocation ? '...' : 'Go'}
              </button>
            </form>

            {gisToolMode !== 'browse' && (
              <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg">
                {gisToolMode === 'drop_bus_stop'
                  ? 'Tap map to place missing stop & set dwell time'
                  : gisToolMode === 'draw_path'
                  ? 'Tap map to extend route line'
                  : gisToolMode === 'drop_hazard_stretch'
                  ? stretchStartCoord
                    ? 'Now tap Point B (End of stretch) on the map'
                    : 'Tap Point A (Start of stretch) on the map'
                  : gisToolMode === 'draw_escape_route'
                  ? `Tap Start → Via → Rejoin (${escapeWaypoints.length} point${escapeWaypoints.length === 1 ? '' : 's'} placed)`
                  : 'Tap map to pin hazard'}
              </span>
            )}
          </div>
        )}

        {/* Yellow Alternative / Diversion Route Builder Bar */}
        {gisToolMode === 'draw_escape_route' && currentRoute && (
          <div className="bg-yellow-50 border-2 border-yellow-400 rounded-2xl p-3.5 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <span className="text-xs font-black text-amber-950 uppercase tracking-wider">
                  🟨 Alternative Route Builder:
                </span>
                <input
                  type="text"
                  value={escapeRouteName}
                  onChange={(e) => setEscapeRouteName(e.target.value)}
                  placeholder="Alternative route name (e.g. A9 Closure via Village)"
                  className="px-3 py-1.5 text-xs font-bold bg-white border border-yellow-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-yellow-500 flex-1 min-w-[200px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartDriveEscapeRoute}
                  className={`px-3.5 py-1.5 font-black text-xs rounded-xl border shadow-sm transition cursor-pointer flex items-center space-x-1.5 ${
                    isDrivingEscapeRoute
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-600 animate-pulse'
                      : 'bg-slate-900 hover:bg-slate-800 text-yellow-300 border-slate-700'
                  }`}
                  title="Drive the alternative route with live GPS to record it in yellow"
                >
                  <span>{isDrivingEscapeRoute ? `🚗 Recording (${escapeWaypoints.length} pts) — Tap to Pause` : '🚗 Drive Alternative Route (GPS)'}</span>
                </button>

              <button
                type="button"
                disabled={escapeWaypoints.length < 2 || isRoutingEscape || isDrivingEscapeRoute}
                onClick={() => handleSaveEscapeRoute(true)}
                className="px-3.5 py-1.5 bg-yellow-400 hover:bg-yellow-300 disabled:opacity-40 text-slate-950 font-black text-xs rounded-xl border border-yellow-500 shadow-sm transition cursor-pointer"
              >
                {isRoutingEscape ? 'Snapping Roads...' : '✨ Auto-Snap Roads'}
              </button>

              <button
                type="button"
                disabled={escapeWaypoints.length < 2 || isRoutingEscape}
                onClick={() => handleSaveEscapeRoute(false)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl border border-emerald-700 transition cursor-pointer"
              >
                {isDrivingEscapeRoute ? '✅ Finish & Save Driven Route' : 'Save Drawn Points'}
              </button>

              <button
                type="button"
                disabled={escapeWaypoints.length === 0 || isDrivingEscapeRoute}
                onClick={() => setEscapeWaypoints((prev) => prev.slice(0, -1))}
                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 cursor-pointer"
              >
                Undo
              </button>

              <button
                type="button"
                onClick={() => {
                  stopDrivingEscapeGps();
                  setEditingEscapeRouteId(null);
                  setEscapeWaypoints([]);
                  setGisToolMode('browse');
                }}
                className="px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              </div>
            </div>

            {/* Optional Alternative Route Bottleneck Limits */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-yellow-200 text-[11px]">
              <span className="font-black text-amber-900 uppercase">Alternative Route Limits (Caps Whole Fixed Route):</span>
              <input
                type="number"
                step="0.1"
                min="6"
                max="18"
                placeholder="Max Len (m)"
                value={altMaxLengthM}
                onChange={(e) => setAltMaxLengthM(e.target.value)}
                className="w-24 px-2 py-1 bg-white border border-yellow-300 rounded-lg text-xs"
              />
              <input
                type="number"
                step="0.01"
                min="2.0"
                max="2.6"
                placeholder="Max Wid (m)"
                value={altMaxWidthM}
                onChange={(e) => setAltMaxWidthM(e.target.value)}
                className="w-24 px-2 py-1 bg-white border border-yellow-300 rounded-lg text-xs"
              />
              <input
                type="number"
                step="0.05"
                min="2.5"
                max="4.6"
                placeholder="Max Hgt (m)"
                value={altMaxHeightM}
                onChange={(e) => setAltMaxHeightM(e.target.value)}
                className="w-24 px-2 py-1 bg-white border border-yellow-300 rounded-lg text-xs"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                max="60"
                placeholder="Max Wt (t)"
                value={altMaxWeightT}
                onChange={(e) => setAltMaxWeightT(e.target.value)}
                className="w-24 px-2 py-1 bg-white border border-yellow-300 rounded-lg text-xs"
              />
            </div>
          </div>
        )}

        {/* Repair Banner when stops exist but route line is missing or incomplete */}
        {currentRoute &&
          surveyStatus !== 'recording' &&
          currentRoute.stops.length >= 2 &&
          currentRoute.pathCoordinates.length < currentRoute.stops.length && (
            <div className="bg-sky-50 border-2 border-sky-400 rounded-2xl p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-sky-950">
                <strong className="block font-black">
                  Route Stops Saved Without Highlighted Road Line ({currentRoute.stops.length} stops)
                </strong>
                <span>
                  Click to automatically snap a highlighted blue road line through your recorded stops — no need to re-drive the route.
                </span>
              </div>
              <button
                type="button"
                disabled={isRepairingRoutePath}
                onClick={handleTraceRouteFromStops}
                className="px-4 py-2 rounded-xl bg-stagecoach-navy hover:bg-slate-800 disabled:opacity-50 text-stagecoach-amber text-xs font-black shadow cursor-pointer shrink-0"
              >
                {isRepairingRoutePath ? 'Tracing Road Line...' : '✨ Trace Route Through Stops'}
              </button>
            </div>
          )}

        {/* Saved Alternative Routes Quick-Manage Strip */}
        {(surveyStatus === 'idle' || surveyStatus === 'completed') &&
          currentRoute?.escapeRoutes &&
          currentRoute.escapeRoutes.length > 0 && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-900 mr-1">
                🟨 Alternative Routes:
              </span>
              {currentRoute.escapeRoutes.map((esc) => (
                <div
                  key={esc.id}
                  className="inline-flex items-center space-x-2 bg-white border border-amber-300 rounded-xl px-2.5 py-1 text-xs shadow-sm"
                >
                  <span className="font-bold text-slate-900">{esc.name}</span>
                  <span className="text-[10px] font-mono text-slate-500">
                    ({esc.distanceKm} km
                    {esc.maxVehicleLengthM ? ` • ≤${esc.maxVehicleLengthM}m` : ''}
                    {esc.weightLimitTonnes ? ` • ≤${esc.weightLimitTonnes}t` : ''})
                  </span>
                  <button
                    type="button"
                    onClick={() => startEditingEscapeRoute(esc)}
                    className="px-2 py-0.5 rounded bg-slate-900 text-yellow-300 font-bold text-[10px] hover:bg-slate-800 cursor-pointer"
                  >
                    Edit / Move
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmRemoveEscapeRoute(esc)}
                    className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[10px] hover:bg-red-100 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

        {/* Full-Width Map Canvas */}
        <div className="w-full space-y-3">
          
          {/* The Outer Wrapper that seamlessly handles Fullscreen without unmounting the Map */}
          <div 
            ref={mapWrapperRef}
            className={`${
              isFullscreen 
                ? 'fixed inset-0 z-[9990] bg-slate-950 w-screen h-screen p-0 m-0 overflow-hidden' 
                : 'bg-white p-3 rounded-2xl border border-slate-200 shadow-sm relative isolate z-0 overflow-hidden'
            }`}
          >

            {/* === MAP CONTAINER VIEWPORT (100% Fullscreen via absolute inset-0) === */}
            <div className={`${
              isFullscreen 
                ? 'absolute inset-0 w-full h-full min-h-screen z-10' 
                : 'relative w-full h-[620px] sm:h-[700px] rounded-xl overflow-hidden border border-slate-200 shadow-inner'
            }`}>
                
                {/* 1. TOP-LEFT HUD */}
                {isFullscreen ? (
                  /* Fullscreen Top-Left Stats Badge */
                  <div className="absolute top-4 left-4 z-[1000] flex items-center space-x-3 bg-slate-900/90 backdrop-blur-md px-4 py-2 rounded-2xl border border-slate-700/80 text-xs text-white shadow-2xl pointer-events-none">
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Route</span>
                      <strong className="font-bold text-amber-400">{currentRoute ? `Line ${currentRoute.routeNumber}` : 'Live Survey'}</strong>
                    </div>
                    <div className="h-5 w-px bg-slate-700"></div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Distance</span>
                      <strong className="font-black text-amber-400">{currentRoute?.totalDistanceKm} km</strong>
                    </div>
                    <div className="h-5 w-px bg-slate-700"></div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Nodes</span>
                      <strong className="font-black text-white">{currentRoute?.pathCoordinates.length || 0}</strong>
                    </div>
                    <div className="h-5 w-px bg-slate-700"></div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Stops</span>
                      <strong className="font-black text-blue-400">{currentRoute?.stops.length || 0}</strong>
                    </div>
                  </div>
                ) : (
                  /* Normal Card View Floating Controls */
                  <div className="absolute top-3 left-3 z-[1000] flex flex-wrap items-center gap-2 pointer-events-auto">
                    <button
                      onClick={toggleFullscreen}
                      className="bg-slate-900/90 hover:bg-slate-800 text-white px-3 py-1.5 rounded-xl shadow-xl border border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer backdrop-blur"
                      title="Expand Map to Fullscreen"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-stagecoach-amber" />
                      <span>Fullscreen</span>
                    </button>

                    <button
                      onClick={handleLocateMe}
                      disabled={isLocating}
                      className={`bg-slate-900/90 hover:bg-slate-800 text-white px-3 py-1.5 rounded-xl shadow-xl border border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer backdrop-blur ${
                        isLocating ? 'opacity-75' : ''
                      }`}
                      title="Center map on your current GPS location"
                    >
                      <Locate className={`w-3.5 h-3.5 ${isLocating ? 'text-stagecoach-amber animate-spin' : 'text-sky-400'}`} />
                      <span>{isLocating ? 'Locating...' : 'Locate Me'}</span>
                    </button>

                    <button
                      onClick={() => setIsAutoCenterMap(!isAutoCenterMap)}
                      className={`bg-slate-900/90 hover:bg-slate-800 px-3 py-1.5 rounded-xl shadow-xl border border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer backdrop-blur ${
                        isAutoCenterMap 
                          ? 'border-emerald-500/60 bg-slate-900 text-emerald-300 ring-1 ring-emerald-500/40' 
                          : 'text-slate-400'
                      }`}
                      title="Keeps your GPS location strictly centered on screen as the vehicle moves"
                    >
                      <Crosshair className={`w-3.5 h-3.5 ${isAutoCenterMap ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
                      <span>Follow: {isAutoCenterMap ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      onClick={handleCenterMap}
                      className="bg-slate-900/90 hover:bg-slate-800 text-white px-3 py-1.5 rounded-xl shadow-xl border border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer backdrop-blur"
                      title="Center & Fit Route"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Fit Route</span>
                    </button>

                    <button
                      onClick={() => setTileLayer(tileLayer === 'osm' ? 'satellite' : 'osm')}
                      className="bg-slate-900/90 hover:bg-slate-800 text-white px-3 py-1.5 rounded-xl shadow-xl border border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer backdrop-blur"
                      title="Toggle Satellite Imagery / Standard Streets"
                    >
                      <Layers className="w-3.5 h-3.5 text-blue-400" />
                      <span>{tileLayer === 'osm' ? 'Satellite' : 'Streets'}</span>
                    </button>
                  </div>
                )}

                {/* 2. TOP-RIGHT CONTROLS */}
                {isFullscreen ? (
                  /* Fullscreen Top-Right Control Bar (Locate + Follow + Exit Fullscreen) */
                  <div className="absolute top-4 right-4 z-[1000] flex items-center space-x-2">
                    <button
                      onClick={handleLocateMe}
                      disabled={isLocating}
                      className={`bg-slate-900/90 backdrop-blur-md hover:bg-slate-800 text-white px-3.5 py-2 rounded-2xl shadow-xl border border-slate-700/80 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
                        isLocating ? 'opacity-75' : ''
                      }`}
                      title="Center map on your current GPS location"
                    >
                      <Locate className={`w-3.5 h-3.5 ${isLocating ? 'text-stagecoach-amber animate-spin' : 'text-sky-400'}`} />
                      <span className="hidden sm:inline">{isLocating ? 'Locating...' : 'Locate Me'}</span>
                    </button>

                    <button
                      onClick={() => setIsAutoCenterMap(!isAutoCenterMap)}
                      className={`px-3.5 py-2 rounded-2xl shadow-xl border text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer backdrop-blur-md ${
                        isAutoCenterMap 
                          ? 'border-emerald-500/80 bg-emerald-950/80 text-emerald-300 ring-1 ring-emerald-500/50' 
                          : 'bg-slate-900/90 text-slate-400 border-slate-700/80 hover:bg-slate-800'
                      }`}
                      title="Keeps your GPS location strictly centered on screen as the vehicle moves"
                    >
                      <Crosshair className={`w-3.5 h-3.5 ${isAutoCenterMap ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
                      <span>Follow: {isAutoCenterMap ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      onClick={toggleFullscreen}
                      className="bg-stagecoach-amber hover:bg-amber-600 text-slate-950 px-4 py-2 rounded-2xl shadow-2xl font-black text-xs flex items-center space-x-1.5 transition-all cursor-pointer border border-amber-300"
                      title="Exit Fullscreen (Esc)"
                    >
                      <Minimize2 className="w-4 h-4 text-slate-950" />
                      <span>Exit Fullscreen</span>
                    </button>
                  </div>
                ) : (
                  /* Normal Card View Top-Right HUD Stats */
                  <div className="absolute top-3 right-3 z-[1000] bg-slate-900/90 backdrop-blur text-white px-3 py-1.5 rounded-xl shadow-lg border border-slate-700 flex items-center space-x-3 text-xs pointer-events-none">
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Distance</span>
                      <strong className="font-black text-amber-400">{currentRoute?.totalDistanceKm} km</strong>
                    </div>
                    <div className="h-5 w-px bg-slate-700"></div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Nodes</span>
                      <strong className="font-black text-white">{currentRoute?.pathCoordinates.length || 0}</strong>
                    </div>
                    <div className="h-5 w-px bg-slate-700"></div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase font-mono">Stops</span>
                      <strong className="font-black text-blue-400">{currentRoute?.stops.length || 0}</strong>
                    </div>
                  </div>
                )}

                {/* 3. FULLSCREEN FLOATING BOTTOM-CENTER GIS TOOLS ISLAND */}
                {isFullscreen && (
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] flex flex-wrap items-center justify-center gap-1.5 bg-slate-900/95 backdrop-blur-md p-2 rounded-2xl shadow-2xl border border-slate-700/80 max-w-[calc(100vw-32px)]">
                    <button
                      onClick={() => setGisToolMode('browse')}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'browse' ? 'bg-stagecoach-blue text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Select & Inspect elements"
                    >
                      <MousePointer className="w-3.5 h-3.5" />
                      <span>Inspect</span>
                    </button>

                    <button
                      onClick={() => setGisToolMode('draw_path')}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'draw_path' ? 'bg-stagecoach-blue text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Draw / Extend Route Path"
                    >
                      <PenTool className="w-3.5 h-3.5 text-sky-400" />
                      <span>Draw</span>
                    </button>

                    <button
                      onClick={() => setGisToolMode('drop_bus_stop')}
                      className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'drop_bus_stop' ? 'bg-stagecoach-blue text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Drop Bus Stop"
                    >
                      <span>🚏</span>
                      <span>Stop</span>
                    </button>

                    <button
                      onClick={() => setGisToolMode('drop_popup_stop')}
                      className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'drop_popup_stop' ? 'bg-stagecoach-blue text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Drop Pop-up / Temporary Stop"
                    >
                      <span>🚧</span>
                      <span>Temp</span>
                    </button>

                    <button
                      onClick={() => setGisToolMode('drop_junction')}
                      className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'drop_junction' ? 'bg-stagecoach-blue text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Drop Critical Junction"
                    >
                      <span>🚦</span>
                      <span>Junction</span>
                    </button>

                    <button
                      onClick={() => setGisToolMode('drop_roadworks')}
                      className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'drop_roadworks' ? 'bg-stagecoach-blue text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Drop Long-term Roadworks (9m-3yr)"
                    >
                      <span>🏗️</span>
                      <span>Roadworks</span>
                    </button>

                    <button
                      onClick={() => setGisToolMode('drop_hazard')}
                      className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        gisToolMode === 'drop_hazard' ? 'bg-red-600 text-white shadow' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Drop Geotagged 5x5 Hazard"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Hazard</span>
                    </button>

                    <div className="h-5 w-px bg-slate-700 mx-1"></div>

                    <button
                      onClick={undoPathPoint}
                      disabled={!currentRoute || currentRoute.pathCoordinates.length === 0}
                      className="p-1.5 rounded-xl text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition"
                      title="Undo last path point"
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={cleanRouteCoordinates}
                      disabled={!currentRoute || currentRoute.pathCoordinates.length === 0}
                      className="p-1.5 rounded-xl text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition"
                      title="Sanitize Path (Remove stray England/Bolton coordinates)"
                    >
                      <Sparkles className="w-4 h-4 text-sky-400" />
                    </button>

                    <button
                      onClick={clearPath}
                      disabled={!currentRoute || currentRoute.pathCoordinates.length === 0}
                      className="p-1.5 rounded-xl text-slate-300 hover:bg-amber-950/80 hover:text-amber-400 disabled:opacity-40 transition"
                      title="Clear Path"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => setTileLayer(tileLayer === 'osm' ? 'satellite' : 'osm')}
                      className="p-1.5 rounded-xl text-slate-300 hover:bg-slate-800 transition"
                      title={tileLayer === 'osm' ? 'Switch to Satellite View' : 'Switch to Street View'}
                    >
                      <Layers className="w-4 h-4 text-sky-400" />
                    </button>

                    <button
                      onClick={handleCenterMap}
                      className="p-1.5 rounded-xl text-slate-300 hover:bg-slate-800 transition"
                      title="Center & Fit Route"
                    >
                      <MapPin className="w-4 h-4 text-emerald-400" />
                    </button>
                  </div>
                )}

                {/* THE MAP ELEMENT (Continuously Mounted in DOM - 100% Size) */}
                <div
                  ref={mapContainerRef}
                  className="w-full h-full min-h-[300px] bg-slate-200"
                />
              </div>

              {/* Bottom Legend (in Card view only) */}
              {!isFullscreen && (
                <div className="mt-2.5 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between text-[11px] text-slate-600 gap-2">
                  <div className="flex items-center space-x-3 sm:space-x-4 flex-wrap">
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block"></span><span>Time Point ⏱️</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block"></span><span>Bus Stop 🚏</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-600 inline-block"></span><span>Junction 🚦</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span><span>Roadworks (9m-3yr) 🚧</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span><span>Risk Event 🔴</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span><span>Other 📍</span></span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    Highland GIS Engine • Scottish Grid
                  </div>
                </div>
              )}

            </div>
          </div>

      </div>

      {/* Modals */}
      <AddStopModal />
      <SurveyPauseModal />
      <SurveySummaryModal />
      <QuickSetRiskModal />
      <StopCategorisationWizard />
      <StartLocationConfirmModal />
    </>
  );
}
