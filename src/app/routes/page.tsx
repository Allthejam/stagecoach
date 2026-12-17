"use client";

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouteContext, ActiveTab } from '@/context/RouteContext';
import { useAuthContext } from '@/context/AuthContext';
import LoginPage from '@/components/auth/LoginPage';
import HazardRegister from '@/components/hazards/HazardRegister';
import FleetCompatibility from '@/components/fleet/FleetCompatibility';
import DriverFlashcard from '@/components/driver/DriverFlashcard';
import GovernanceSignOff from '@/components/governance/GovernanceSignOff';
import RouteAssignmentManager from '@/components/routes/RouteAssignmentManager';
import RouteOverviewPanel from '@/components/routes/RouteOverviewPanel';
import AddHazardModal from '@/components/map/AddHazardModal';
import HazardDetailModal from '@/components/map/HazardDetailModal';
import { 
  Bus, 
  MapPin, 
  AlertTriangle, 
  ShieldCheck, 
  Plus, 
  RotateCcw, 
  FileText,
  Printer,
  Trash2,
  Building2,
  Warehouse,
  ClipboardList
} from 'lucide-react';

const LeafletMap = dynamic(() => import('@/components/map/LeafletMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[calc(100vh-170px)] bg-slate-900 flex flex-col items-center justify-center text-white">
      <div className="w-12 h-12 rounded-full border-4 border-stagecoach-amber border-t-transparent animate-spin mb-4"></div>
      <p className="font-bold text-base">Loading Stagecoach GIS Engine...</p>
      <p className="text-xs text-slate-400 mt-1">Calibrating UK GPS & Vector Layers</p>
    </div>
  ),
});

export default function RoutesPage() {
  const { isAuthenticated, loading, operatorProfile } = useAuthContext();
  const { 
    activeTab, 
    setActiveTab,
    currentRouteId,
    currentRoute, 
    routes, 
    filteredRoutes, 
    selectRoute,
    selectedRegionFilter, 
    selectedGarageFilter, 
    setSelectedRegionFilter, 
    setSelectedGarageFilter, 
    availableRegionsForFilter, 
    availableGaragesForFilter, 
    createNewRoute,
    deleteCurrentRoute,
    showConfirmModal,
    setIsDossierModalOpen,
    isOnline,
    pendingSyncCount,
    isSyncing,
    syncNow,
    archiveAndRenewRoute,
    isNewRouteModalOpen,
    setIsNewRouteModalOpen,
  } = useRouteContext();

  const [modalRegion, setModalRegion] = useState('');
  const [modalDepot, setModalDepot] = useState('');
  const [modalNumber, setModalNumber] = useState('');
  const [modalTitle, setModalTitle] = useState('');
  const [modalAssessor, setModalAssessor] = useState('');
  const [modalError, setModalError] = useState('');

  const openNewRouteModal = () => {
    // Explicitly reset all boxes to empty strings so nothing is prefilled
    setModalRegion('');
    setModalDepot('');
    setModalNumber('');
    setModalTitle('');
    setModalAssessor('');
    setModalError('');
    setIsNewRouteModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center text-slate-700">
        <div className="w-10 h-10 border-4 border-stagecoach-amber border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="font-bold text-xs">Loading Route Assessments...</p>
      </div>
    );
  }

  if (!isAuthenticated) return <LoginPage />;

  const handleCreateRoute = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !modalRegion.trim() || 
      !modalDepot.trim() || 
      !modalNumber.trim() || 
      !modalTitle.trim() || 
      !modalAssessor.trim()
    ) {
      setModalError('All fields are mandatory. Please fill in Operating Region, Depot, Route Number, Lead Assessor, and Route Title.');
      return;
    }

    createNewRoute(
      modalNumber.trim(), 
      modalTitle.trim(), 
      modalRegion.trim(), 
      modalDepot.trim(),
      modalAssessor.trim()
    );

    setModalNumber('');
    setModalTitle('');
    setModalRegion('');
    setModalDepot('');
    setModalAssessor('');
    setModalError('');
    setIsNewRouteModalOpen(false);
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'map', label: 'GIS & Route Map', icon: MapPin },
    { id: 'assignments', label: 'Assessor Delegation', icon: ClipboardList },
    { id: 'hazards', label: 'Hazard Register', icon: AlertTriangle, count: currentRoute?.hazards.length || 0 },
    { id: 'fleet', label: 'Fleet Clearance', icon: Bus },
    { id: 'driver', label: 'Driver Flashcard', icon: FileText },
    { id: 'governance', label: 'Governance Sign-off', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-[calc(100vh-100px)] flex flex-col bg-slate-100">
      
      {/* Secondary Route Assessment Filter Toolbar */}
      <div className="bg-slate-900 border-b border-slate-800 text-white px-4 sm:px-6 py-2.5 shadow-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
          
          {/* Cascading Filter Controls */}
          <div className="flex flex-wrap items-center gap-2">
            
            {/* TIER 1: Region */}
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 shadow-inner">
              <Building2 className="w-3.5 h-3.5 text-stagecoach-amber mr-1.5 shrink-0" />
              <select
                value={selectedRegionFilter}
                onChange={(e) => setSelectedRegionFilter(e.target.value)}
                disabled={availableRegionsForFilter.length === 0}
                className="bg-transparent text-white font-medium focus:outline-none cursor-pointer max-w-[140px] truncate"
              >
                <option value="" className="bg-slate-900">
                  {availableRegionsForFilter.length === 0 ? 'No Regions' : 'All Regions (' + availableRegionsForFilter.length + ')'}
                </option>
                {availableRegionsForFilter.map((reg) => (
                  <option key={reg} value={reg} className="bg-slate-900">{reg}</option>
                ))}
              </select>
            </div>

            {/* TIER 2: Depot */}
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 shadow-inner">
              <Warehouse className="w-3.5 h-3.5 text-blue-400 mr-1.5 shrink-0" />
              <select
                value={selectedGarageFilter}
                onChange={(e) => setSelectedGarageFilter(e.target.value)}
                disabled={availableGaragesForFilter.length === 0}
                className="bg-transparent text-white font-medium focus:outline-none cursor-pointer max-w-[140px] truncate"
              >
                <option value="" className="bg-slate-900">
                  {availableGaragesForFilter.length === 0 ? 'No Depots' : 'All Depots (' + availableGaragesForFilter.length + ')'}
                </option>
                {availableGaragesForFilter.map((garage) => (
                  <option key={garage} value={garage} className="bg-slate-900">{garage}</option>
                ))}
              </select>
            </div>

            {/* TIER 3: Route */}
            <div className="flex items-center bg-slate-800 border border-slate-600 rounded-lg px-2.5 py-1.5 shadow-inner">
              <Bus className="w-3.5 h-3.5 text-emerald-400 mr-1.5 shrink-0" />
              <select
                value={currentRouteId}
                onChange={(e) => selectRoute(e.target.value)}
                disabled={filteredRoutes.length === 0}
                className="bg-transparent text-white font-bold focus:outline-none cursor-pointer max-w-[180px] truncate"
              >
                {filteredRoutes.length === 0 ? (
                  <option value="" className="bg-slate-900 text-slate-400">No routes found</option>
                ) : (
                  filteredRoutes.map((r) => (
                    <option key={r.id} value={r.id} className="bg-slate-900">
                      Rte {r.routeNumber} - {r.routeTitle}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* New Route Button */}
            <button
              onClick={() => {
                setModalRegion(selectedRegionFilter || operatorProfile.region || '');
                setModalDepot(selectedGarageFilter || operatorProfile.depot || '');
                setModalAssessor(operatorProfile.displayName || '');
                setIsNewRouteModalOpen(true);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-stagecoach-blue hover:bg-blue-700 text-white font-bold rounded-lg shadow transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Route</span>
            </button>
          </div>

          {/* Right Action Tools */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={syncNow}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition flex items-center space-x-1.5 cursor-pointer ${
                !isOnline
                  ? 'bg-red-950/80 border-red-500/40 text-red-200'
                  : pendingSyncCount > 0
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
              }`}
              title="Click to sync pending offline changes to cloud"
            >
              <span>{!isOnline ? '📶 Offline' : isSyncing ? '☁️ Syncing...' : '☁️ Synced'}</span>
              {pendingSyncCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 font-black text-[10px]">
                  {pendingSyncCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setIsDossierModalOpen(true)}
              disabled={!currentRoute}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-semibold border border-slate-700 transition disabled:opacity-40 flex items-center space-x-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Dossier</span>
            </button>

            {currentRoute && (
              <button
                onClick={() => {
                  showConfirmModal({
                    title: 'Delete Route ' + (currentRoute?.routeNumber || '') + '?',
                    message: 'Are you sure you want to delete ' + (currentRoute?.routeTitle || '') + '? All hazards and GPS tracks will be removed.',
                    confirmText: 'Delete Route',
                    isDestructive: true,
                    onConfirm: () => deleteCurrentRoute(),
                  });
                }}
                className="p-1.5 text-red-400 hover:text-red-300 rounded-lg hover:bg-red-950/40 transition"
                title="Delete Current Route"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Route Assessment Tabs Strip */}
        <div className="max-w-7xl mx-auto pt-2 border-t border-slate-800 flex space-x-1 overflow-x-auto scrollbar-none">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                disabled={!currentRoute}
                className={'flex items-center space-x-2 py-1.5 px-3 rounded-lg font-semibold text-xs transition whitespace-nowrap disabled:opacity-40 ' + (
                  isActive
                    ? 'bg-stagecoach-amber text-slate-950 font-black shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                )}
              >
                <Icon className={'w-3.5 h-3.5 ' + (isActive ? 'text-slate-950' : 'text-slate-400')} />
                <span>{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className={'px-1.5 py-0.2 rounded-full text-[10px] font-black ' + (
                    isActive ? 'bg-slate-950 text-white' : 'bg-red-600 text-white'
                  )}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Workspace */}
      <div className="flex-1 w-full bg-slate-100 flex flex-col">
        {/* 1-Year Approval Expiry Notification Banner */}
        {currentRoute?.expiresAt && !currentRoute.isArchived && (() => {
          const msLeft = new Date(currentRoute.expiresAt).getTime() - Date.now();
          const daysLeft = Math.ceil(msLeft / 86400000);
          if (daysLeft > 30) return null;
          const isExpired = daysLeft <= 0;
          return (
            <div className={`px-4 sm:px-6 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 border-b ${
              isExpired ? 'bg-red-600 text-white border-red-700' : 'bg-amber-400 text-slate-950 border-amber-500'
            }`}>
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isExpired
                    ? `Route ${currentRoute.routeNumber} 1-Year Approval EXPIRED (${currentRoute.expiresAt.split('T')[0]}). Re-assessment & re-approval required.`
                    : `Route ${currentRoute.routeNumber} 1-Year Approval expires in ${daysLeft} day(s) (${currentRoute.expiresAt.split('T')[0]}).`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => archiveAndRenewRoute(currentRoute.id)}
                className="px-3 py-1 rounded-lg bg-slate-950 text-white font-black text-[11px] hover:bg-slate-800 cursor-pointer"
              >
                Archive & Start New Year
              </button>
            </div>
          );
        })()}
        {!currentRoute ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-500 flex items-center justify-center mx-auto">
              <MapPin className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-black text-slate-900">No Active Route Selected</h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Select a route from the top toolbar or create a new assessment for your depot.
              </p>
            </div>
            <button
              onClick={openNewRouteModal}
              className="px-6 py-3 bg-stagecoach-navy hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-lg transition cursor-pointer"
            >
              + Create New Route Risk Assessment
            </button>
          </div>
        ) : (
          <div className="w-full h-full pb-12">
            {activeTab === 'map' && (
              <div className="space-y-6">
                <LeafletMap />
                <div className="max-w-7xl mx-auto px-3 sm:px-6">
                  <RouteOverviewPanel />
                </div>
              </div>
            )}
            {activeTab === 'assignments' && (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
                <RouteAssignmentManager />
              </div>
            )}
            {activeTab === 'hazards' && (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
                <HazardRegister />
              </div>
            )}
            {activeTab === 'fleet' && (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
                <FleetCompatibility />
              </div>
            )}
            {activeTab === 'driver' && (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
                <DriverFlashcard />
              </div>
            )}
            {activeTab === 'governance' && (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
                <GovernanceSignOff />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Shared Route Hazard Modals (Available on both Map & Hazard Register tabs) */}
      <AddHazardModal />
      <HazardDetailModal />

      {/* New Route Modal */}
      {isNewRouteModalOpen && (
        <div className="fixed inset-0 z-[10050] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-stagecoach-navy text-white p-5 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-stagecoach-amber text-slate-950 flex items-center justify-center font-black">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base">Create New Route Risk Assessment</h3>
                  <p className="text-[11px] text-slate-300">Enter accurate route, region, and assessor information</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewRouteModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateRoute} className="p-5 space-y-4">
              {modalError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Operating Region <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={modalRegion}
                    onChange={(e) => setModalRegion(e.target.value)}
                    placeholder="Enter Operating Region (e.g. North Scotland)"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Depot / Garage <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={modalDepot}
                    onChange={(e) => setModalDepot(e.target.value)}
                    placeholder="Enter Garage Name (e.g. Inverness Depot)"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Route Number / Line <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={modalNumber}
                    onChange={(e) => setModalNumber(e.target.value)}
                    placeholder="e.g. 10A, X99, 1"
                    className="w-full text-xs font-bold px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lead Safety Assessor <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={modalAssessor}
                    onChange={(e) => setModalAssessor(e.target.value)}
                    placeholder="Assessor Full Name"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Route Title / Corridor Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={modalTitle}
                  onChange={(e) => setModalTitle(e.target.value)}
                  placeholder="Enter full corridor description (e.g. Inverness Bus Station to Aviemore Interchange)"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stagecoach-blue"
                />
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewRouteModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-stagecoach-navy hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow transition"
                >
                  Create & Launch Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
