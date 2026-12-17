"use client";

import React, { useEffect, useRef, useState } from 'react';
import { RouteAssessment } from '@/types/route';

let L: typeof import('leaflet') | null = null;
if (typeof window !== 'undefined') {
  L = require('leaflet');
}

interface DossierMapSnapshotProps {
  route: RouteAssessment;
  mode: 'route_only' | 'full_operational';
}

export default function DossierMapSnapshot({ route, mode }: DossierMapSnapshotProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [tilesReady, setTilesReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || !L) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    setTilesReady(false);

    const map = L.map(containerRef.current, {
      center: route.pathCoordinates?.[0] || [57.3295, -3.6062],
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    tileLayer.on('load', () => {
      setTilesReady(true);
    });

    const allBoundsPts: [number, number][] = [];

    // 1. Main Route Blue Line
    if (route.pathCoordinates && route.pathCoordinates.length > 0) {
      route.pathCoordinates.forEach((pt) => allBoundsPts.push(pt));
      L.polyline(route.pathCoordinates, {
        color: '#002D62',
        weight: 6,
        opacity: 0.95,
        lineJoin: 'round',
      }).addTo(map);

      if (mode === 'route_only') {
        const startPt = route.pathCoordinates[0];
        const endPt = route.pathCoordinates[route.pathCoordinates.length - 1];
        L.circleMarker(startPt, {
          radius: 7,
          color: '#ffffff',
          weight: 2,
          fillColor: '#10b981',
          fillOpacity: 1,
        }).addTo(map);
        L.circleMarker(endPt, {
          radius: 7,
          color: '#ffffff',
          weight: 2,
          fillColor: '#ef4444',
          fillOpacity: 1,
        }).addTo(map);
      }
    }

    // 2. Escape / Diversion Routes (Yellow)
    (route.escapeRoutes || []).forEach((esc) => {
      if (!esc.pathCoordinates || esc.pathCoordinates.length < 2) return;
      esc.pathCoordinates.forEach((pt) => allBoundsPts.push(pt));

      L.polyline(esc.pathCoordinates, {
        color: '#0f172a',
        weight: 8,
        opacity: 0.75,
        lineJoin: 'round',
      }).addTo(map);

      L.polyline(esc.pathCoordinates, {
        color: '#facc15',
        weight: 5,
        opacity: 1,
        dashArray: '10, 6',
        lineJoin: 'round',
      }).addTo(map);
    });

    // Always include path, escape routes, stops, and hazards in bounds so the entire route fits
    (route.stops || []).forEach((s) => allBoundsPts.push([s.lat, s.lng]));
    (route.hazards || []).forEach((h) => {
      allBoundsPts.push([h.lat, h.lng]);
      if (h.endLat !== undefined && h.endLng !== undefined) {
        allBoundsPts.push([h.endLat, h.endLng]);
      }
    });

    // 3. Full Operational Mode: Add Stops & Hazards
    if (mode === 'full_operational') {
      (route.stops || []).forEach((stop, idx) => {
        allBoundsPts.push([stop.lat, stop.lng]);
        let emoji = '🚏';
        let bg = '#0284c7';
        if (stop.stopType === 'main_stop_time_point' || (stop.stopType as string) === 'popup_stop') {
          emoji = '⏱️';
          bg = '#2563eb';
        } else if (stop.stopType === 'junction') {
          emoji = '🚦';
          bg = '#9333ea';
        } else if (stop.stopType === 'roadworks_long_term' || (stop.stopType as string) === 'roadworks') {
          emoji = '🚧';
          bg = '#059669';
        } else if (stop.stopType === 'other') {
          emoji = '📍';
          bg = '#d97706';
        }

        const icon = L.divIcon({
          className: 'custom-stop-marker',
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,0.4);">${emoji}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        L.marker([stop.lat, stop.lng], { icon }).addTo(map);
      });

      (route.hazards || []).forEach((hazard, idx) => {
        allBoundsPts.push([hazard.lat, hazard.lng]);
        if (hazard.coverageType === 'stretch' && hazard.endLat !== undefined && hazard.endLng !== undefined) {
          allBoundsPts.push([hazard.endLat, hazard.endLng]);
          L.polyline(
            [
              [hazard.lat, hazard.lng],
              [hazard.endLat, hazard.endLng],
            ],
            {
              color: '#dc2626',
              weight: 7,
              opacity: 0.8,
              dashArray: '8, 6',
            }
          ).addTo(map);
        }

        const hIcon = L.divIcon({
          className: 'custom-hazard-marker',
          html: `<div style="width:26px;height:26px;border-radius:9999px;background:#dc2626;color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,0.5);">!${idx + 1}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        L.marker([hazard.lat, hazard.lng], { icon: hIcon }).addTo(map);
      });
    }

    const refitEntireRoute = () => {
      if (!mapRef.current) return;
      mapRef.current.invalidateSize({ animate: false });
      if (allBoundsPts.length >= 2) {
        mapRef.current.fitBounds(allBoundsPts, { padding: [40, 40], animate: false });
      } else if (allBoundsPts.length === 1) {
        mapRef.current.setView(allBoundsPts[0], 14, { animate: false });
      }
    };

    if (allBoundsPts.length >= 2) {
      map.fitBounds(allBoundsPts, { padding: [40, 40], animate: false });
    } else if (allBoundsPts.length === 1) {
      map.setView(allBoundsPts[0], 14, { animate: false });
    }

    mapRef.current = map;

    const timer = setTimeout(refitEntireRoute, 250);
    const timer2 = setTimeout(refitEntireRoute, 750);

    let resizeObs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      resizeObs = new ResizeObserver(() => {
        refitEntireRoute();
      });
      resizeObs.observe(containerRef.current);
    }

    window.addEventListener('beforeprint', refitEntireRoute);
    const readyFallback = setTimeout(() => setTilesReady(true), 2500);

    return () => {
      clearTimeout(timer);
      clearTimeout(timer2);
      clearTimeout(readyFallback);
      window.removeEventListener('beforeprint', refitEntireRoute);
      if (resizeObs) resizeObs.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [route, mode]);

  return (
    <div className="relative w-full h-[520px] print:h-[540px] rounded-xl overflow-hidden border-2 border-slate-300 bg-slate-100">
      <div ref={containerRef} className="w-full h-full" />
      {!tilesReady && (
        <div className="no-print absolute top-3 right-3 z-[500] bg-slate-900/90 text-white text-[11px] font-bold px-3 py-1 rounded-full">
          Loading map tiles...
        </div>
      )}
    </div>
  );
}
