"use client";

import React from 'react';
import { useRouteContext } from '@/context/RouteContext';
import { IndicativeTimetableGuide, RouteServiceType } from '@/types/route';
import { CalendarClock, ClipboardList, Clock, FileText, Copy, ShieldCheck } from 'lucide-react';

const DAYS: { key: keyof Omit<IndicativeTimetableGuide, 'notes'>; label: string }[] = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

export function computeFiveYearRenewal(assessmentDate?: string): string {
  const base = assessmentDate ? new Date(assessmentDate) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  const next = new Date(base);
  next.setFullYear(next.getFullYear() + 5);
  return next.toISOString().split('T')[0];
}

export default function RouteOverviewPanel() {
  const {
    currentRoute,
    updateCurrentRoute,
    showToast,
    availableRegionsForFilter,
    availableGaragesForFilter,
    selectedRegionFilter,
    setSelectedRegionFilter,
  } = useRouteContext();
  if (!currentRoute) return null;

  const tt = currentRoute.indicativeTimetable || {};
  const fiveYearRenewal = currentRoute.hs4RenewalDate || computeFiveYearRenewal(currentRoute.assessmentDate);

  const updateTimetableDay = (day: keyof IndicativeTimetableGuide, value: string) => {
    updateCurrentRoute((prev) => ({
      ...prev,
      indicativeTimetable: {
        ...(prev.indicativeTimetable || {}),
        [day]: value,
      },
    }));
  };

  const copyMondayToWeekdays = () => {
    const mon = (tt.monday || '').trim();
    if (!mon) {
      showToast('Enter Monday start times first before copying to Tue–Fri');
      return;
    }
    updateCurrentRoute((prev) => ({
      ...prev,
      indicativeTimetable: {
        ...(prev.indicativeTimetable || {}),
        tuesday: mon,
        wednesday: mon,
        thursday: mon,
        friday: mon,
      },
    }));
    showToast('Copied Monday start times to Tuesday–Friday');
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-xl bg-stagecoach-navy text-stagecoach-amber flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              Route Summary, 7-Day Timetable Guide &amp; RRA Assessor Notes
            </h3>
            <p className="text-xs text-slate-500">
              Feeds directly into the HS4 Route Risk Assessment Checklist &amp; Printable A4 Dossier.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-stagecoach-blue border border-blue-200">
            12-Month Review (HS43): {currentRoute.reviewDate}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
            5-Year Full HS4 Renewal: {fiveYearRenewal || '—'}
          </span>
        </div>
      </div>

      {/* Route Identity, Region & Depot Editor */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
        <div>
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
            Route Number
          </label>
          <input
            type="text"
            value={currentRoute.routeNumber || ''}
            onChange={(e) =>
              updateCurrentRoute((prev) => ({ ...prev, routeNumber: e.target.value }))
            }
            placeholder="e.g. 137"
            className="w-full px-3 py-1.5 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
        </div>

        <div>
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
            Route Title
          </label>
          <input
            type="text"
            value={currentRoute.routeTitle || ''}
            onChange={(e) =>
              updateCurrentRoute((prev) => ({ ...prev, routeTitle: e.target.value }))
            }
            placeholder="e.g. Aviemore to Kingussie"
            className="w-full px-3 py-1.5 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
        </div>

        <div>
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
            Operating Region
          </label>
          <input
            type="text"
            list="route-region-options"
            value={currentRoute.region || ''}
            onChange={(e) => {
              const nextRegion = e.target.value;
              updateCurrentRoute((prev) => ({
                ...prev,
                region: nextRegion,
                operatingCompany: nextRegion || prev.operatingCompany,
              }));
              if (selectedRegionFilter) {
                setSelectedRegionFilter('');
              }
            }}
            placeholder="e.g. Highlands"
            className="w-full px-3 py-1.5 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
          <datalist id="route-region-options">
            {availableRegionsForFilter
              .filter((r) => r.toUpperCase() !== 'ALL' && r.toUpperCase() !== 'ALL REGIONS')
              .map((r) => (
                <option key={r} value={r} />
              ))}
          </datalist>
        </div>

        <div>
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
            Depot / Garage
          </label>
          <input
            type="text"
            list="route-depot-options"
            value={currentRoute.depot || ''}
            onChange={(e) =>
              updateCurrentRoute((prev) => ({ ...prev, depot: e.target.value }))
            }
            placeholder="e.g. Aviemore"
            className="w-full px-3 py-1.5 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
          <datalist id="route-depot-options">
            {availableGaragesForFilter.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      </div>

      {/* Classification, Route Summary & Assessor Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 block mb-1.5">
              Route Classification (HS4)
            </label>
            <select
              value={currentRoute.routeServiceType || 'Service Route'}
              onChange={(e) => {
                const val = e.target.value as RouteServiceType;
                updateCurrentRoute((prev) => ({ ...prev, routeServiceType: val }));
                showToast(`Route classification set to ${val}`);
              }}
              className="w-full px-3 py-2 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
            >
              <option value="Service Route">Service Route</option>
              <option value="School Contract">School Contract</option>
              <option value="Other Contract Route">Other Contract Route</option>
              <option value="Engineering Test Route">Engineering Test Route</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 block mb-1.5 flex items-center space-x-1">
              <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
              <span>5-Year HS4 Renewal Date</span>
            </label>
            <input
              type="date"
              value={fiveYearRenewal}
              onChange={(e) =>
                updateCurrentRoute((prev) => ({ ...prev, hs4RenewalDate: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs sm:text-sm font-bold border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 block mb-1.5">
            Route Summary &amp; Operational Purpose
          </label>
          <textarea
            rows={4}
            value={currentRoute.routeSummary || ''}
            onChange={(e) =>
              updateCurrentRoute((prev) => ({ ...prev, routeSummary: e.target.value }))
            }
            placeholder="Describe what this route is (e.g. School contract & public rural service via Glenmore and Feshiebridge; single-track bridges, seasonal cyclist/tourist volume, winter gradients...)"
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
        </div>

        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 block mb-1.5 flex items-center space-x-1">
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Notes From RRA Assessor</span>
          </label>
          <textarea
            rows={4}
            value={currentRoute.assessorOverviewNotes || ''}
            onChange={(e) =>
              updateCurrentRoute((prev) => ({ ...prev, assessorOverviewNotes: e.target.value }))
            }
            placeholder="Enter RRA assessor field observations, pinch-point commentary, seasonal warnings, or handover notes for Depot Managers & Drivers..."
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
          />
        </div>
      </div>

      {/* Entire-Route Control Measures (If Applicable) */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-1.5">
        <label className="text-[11px] font-black uppercase tracking-wider text-emerald-900 flex items-center space-x-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>Entire-Route Control Measures (If Applicable — e.g. Steep Mountain / Winter Corridor)</span>
        </label>
        <textarea
          rows={2}
          value={currentRoute.routeControlMeasures || ''}
          onChange={(e) =>
            updateCurrentRoute((prev) => ({ ...prev, routeControlMeasures: e.target.value }))
          }
          placeholder="e.g. Cairngorm Mountain ascent/descent: use low gear & retarder on descent, max 20 mph in wet/icy conditions, check snow-gate status with Depot Control before departure..."
          className="w-full px-3 py-2 text-xs sm:text-sm border border-emerald-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {/* 7-Day Indicative Timetable / Start Times from 1st Time Point */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-black text-slate-900 flex items-center space-x-1.5">
              <Clock className="w-4 h-4 text-stagecoach-blue" />
              <span>Indicative Start Times From 1st Time Point (7-Day Guide)</span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Guide only — enter multiple departure times separated by commas (e.g. 07:35, 10:15, 15:30) or &quot;No Service&quot;.
            </p>
          </div>
          <button
            type="button"
            onClick={copyMondayToWeekdays}
            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 shadow-sm cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Mon to Tue–Fri</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {DAYS.map((d) => (
            <div key={d.key} className="bg-white border border-slate-200 rounded-xl p-2.5">
              <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                {d.label}
              </label>
              <input
                type="text"
                value={tt[d.key] || ''}
                onChange={(e) => updateTimetableDay(d.key, e.target.value)}
                placeholder="e.g. 07:40, 12:15, 16:05"
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
              />
            </div>
          ))}
          <div className="bg-white border border-slate-200 rounded-xl p-2.5">
            <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
              Timetable Guide Notes
            </label>
            <input
              type="text"
              value={tt.notes || ''}
              onChange={(e) => updateTimetableDay('notes', e.target.value)}
              placeholder="e.g. School days only / subject to seasonal changes"
              className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
