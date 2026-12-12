import { db, isFirebaseConfigured } from './firebase';
import { 
  collection, 
  doc, 
  getDoc,
  getDocs, 
  setDoc, 
  deleteDoc 
} from 'firebase/firestore';
import { RouteAssessment } from '@/types/route';
import { initialMockRoutes } from './mockData';

const LOCAL_STORAGE_KEY = 'stagecoach_rra_live_v4';
const PENDING_SYNC_KEY = 'stagecoach_rra_pending_sync_v1';

export function getPendingSyncIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getPendingSyncCount(): number {
  return getPendingSyncIds().length;
}

function addPendingSyncId(routeId: string) {
  if (typeof window === 'undefined') return;
  try {
    const current = getPendingSyncIds();
    if (!current.includes(routeId)) {
      localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify([...current, routeId]));
    }
  } catch {}
}

function removePendingSyncId(routeId: string) {
  if (typeof window === 'undefined') return;
  try {
    const current = getPendingSyncIds();
    const next = current.filter((id) => id !== routeId);
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(next));
  } catch {}
}

export async function flushPendingSyncQueue(): Promise<{ synced: number; remaining: number }> {
  if (typeof window === 'undefined') return { synced: 0, remaining: 0 };
  const pendingIds = getPendingSyncIds();
  if (pendingIds.length === 0) return { synced: 0, remaining: 0 };
  if (!navigator.onLine || !isFirebaseConfigured || !db) {
    return { synced: 0, remaining: pendingIds.length };
  }

  const localRoutes = readLocalRoutes();
  let synced = 0;

  for (const id of pendingIds) {
    const route = localRoutes.find((r) => r.id === id);
    if (!route) {
      removePendingSyncId(id);
      continue;
    }
    try {
      const firestorePayload = serializeRouteForFirestore(route);
      await setDoc(doc(db, 'routes', route.id), firestorePayload, { merge: true });
      removePendingSyncId(id);
      synced += 1;
    } catch (err) {
      console.warn(`Pending sync failed for route ${id}:`, err);
    }
  }

  return { synced, remaining: getPendingSyncCount() };
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function serializeRouteForFirestore(route: RouteAssessment): Record<string, any> {
  const pathPoints = (route.pathCoordinates || []).map((pt) =>
    Array.isArray(pt) ? { lat: pt[0], lng: pt[1] } : pt
  );

  const serializedTelemetry = route.surveyTelemetry
    ? {
        ...route.surveyTelemetry,
        pauseLogs: (route.surveyTelemetry.pauseLogs || []).map((log) => ({
          ...log,
          coordinates: Array.isArray(log.coordinates)
            ? { lat: log.coordinates[0], lng: log.coordinates[1] }
            : log.coordinates,
        })),
      }
    : undefined;

  const serializedEscapeRoutes = (route.escapeRoutes || []).map((er) => ({
    ...er,
    pathCoordinates: (er.pathCoordinates || []).map((pt) =>
      Array.isArray(pt) ? { lat: pt[0], lng: pt[1] } : pt
    ),
  }));

  return stripUndefined({
    ...route,
    pathCoordinates: pathPoints,
    surveyTelemetry: serializedTelemetry,
    escapeRoutes: route.escapeRoutes ? serializedEscapeRoutes : undefined,
  });
}

function deserializeRouteFromFirestore(raw: any): RouteAssessment {
  const rawPath = Array.isArray(raw?.pathCoordinates) ? raw.pathCoordinates : [];
  const pathCoordinates: [number, number][] = rawPath
    .map((pt: any) => {
      if (Array.isArray(pt) && pt.length >= 2) return [Number(pt[0]), Number(pt[1])] as [number, number];
      if (pt && typeof pt.lat === 'number' && typeof pt.lng === 'number') {
        return [pt.lat, pt.lng] as [number, number];
      }
      return null;
    })
    .filter((pt: [number, number] | null): pt is [number, number] =>
      pt !== null && Number.isFinite(pt[0]) && Number.isFinite(pt[1])
    );

  let surveyTelemetry = raw?.surveyTelemetry;
  if (surveyTelemetry && Array.isArray(surveyTelemetry.pauseLogs)) {
    surveyTelemetry = {
      ...surveyTelemetry,
      pauseLogs: surveyTelemetry.pauseLogs.map((log: any) => {
        let coords = log.coordinates;
        if (coords && !Array.isArray(coords) && typeof coords.lat === 'number' && typeof coords.lng === 'number') {
          coords = [coords.lat, coords.lng] as [number, number];
        }
        return { ...log, coordinates: coords };
      }),
    };
  }

  const escapeRoutes = Array.isArray(raw?.escapeRoutes)
    ? raw.escapeRoutes.map((er: any) => ({
        ...er,
        pathCoordinates: (Array.isArray(er?.pathCoordinates) ? er.pathCoordinates : [])
          .map((pt: any) => {
            if (Array.isArray(pt) && pt.length >= 2) return [Number(pt[0]), Number(pt[1])] as [number, number];
            if (pt && typeof pt.lat === 'number' && typeof pt.lng === 'number') {
              return [pt.lat, pt.lng] as [number, number];
            }
            return null;
          })
          .filter(
            (pt: [number, number] | null): pt is [number, number] =>
              pt !== null && Number.isFinite(pt[0]) && Number.isFinite(pt[1])
          ),
      }))
    : undefined;

  return {
    ...raw,
    pathCoordinates,
    stops: Array.isArray(raw?.stops) ? raw.stops : [],
    hazards: Array.isArray(raw?.hazards) ? raw.hazards : [],
    surveyTelemetry,
    escapeRoutes,
  } as RouteAssessment;
}

function readLocalRoutes(): RouteAssessment[] {
  if (typeof window === 'undefined') return initialMockRoutes;
  try {
    const localData = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (localData !== null) {
      const parsed = JSON.parse(localData);
      if (Array.isArray(parsed)) {
        return parsed.map(deserializeRouteFromFirestore);
      }
    }
  } catch (e) {
    console.error('Error loading routes from LocalStorage:', e);
  }
  return [];
}

/**
 * Get all routes (from Firestore if configured, or LocalStorage)
 */
export async function getAllRoutes(): Promise<RouteAssessment[]> {
  if (typeof window === 'undefined') return initialMockRoutes;

  if (isFirebaseConfigured && db) {
    try {
      const querySnapshot = await getDocs(collection(db, 'routes'));
      if (!querySnapshot.empty) {
        const routes: RouteAssessment[] = [];
        querySnapshot.forEach((docSnap) => {
          routes.push(deserializeRouteFromFirestore(docSnap.data()));
        });
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(routes));
        } catch {}
        return routes;
      }
    } catch (err) {
      console.warn('Firestore fetch failed, falling back to local storage', err);
    }
  }

  // LocalStorage fallback
  const localRoutes = readLocalRoutes();
  if (localRoutes.length > 0) {
    return localRoutes;
  }

  // Initial clean slate
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialMockRoutes));
  } catch {}
  return initialMockRoutes;
}

/**
 * Get a single route by ID (for public QR driver briefings without requiring login)
 */
export async function getRouteById(routeId: string): Promise<RouteAssessment | null> {
  if (!routeId) return null;

  if (typeof window !== 'undefined' && isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'routes', routeId));
      if (snap.exists()) {
        return deserializeRouteFromFirestore(snap.data());
      }
    } catch (err) {
      console.warn('Firestore single-route fetch failed, falling back to local storage', err);
    }
  }

  if (typeof window !== 'undefined') {
    const localRoutes = readLocalRoutes();
    const localMatch = localRoutes.find((r) => r.id === routeId);
    if (localMatch) return localMatch;
  }

  return initialMockRoutes.find((r) => r.id === routeId) || null;
}

/**
 * Save / Update a single Route Assessment
 */
export async function saveRoute(route: RouteAssessment): Promise<void> {
  // Update LocalStorage first for instant UI response and offline safety
  if (typeof window !== 'undefined') {
    try {
      const currentRoutes = readLocalRoutes();
      const existingIdx = currentRoutes.findIndex((r) => r.id === route.id);
      let updatedRoutes: RouteAssessment[];
      if (existingIdx >= 0) {
        updatedRoutes = [...currentRoutes];
        updatedRoutes[existingIdx] = route;
      } else {
        updatedRoutes = [route, ...currentRoutes];
      }
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedRoutes));
    } catch (e) {
      console.error('Failed saving to LocalStorage', e);
    }
  }

  // Sync to Cloud Firestore if configured (serialized to avoid nested arrays)
  if (isFirebaseConfigured && db) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addPendingSyncId(route.id);
      return;
    }
    try {
      const firestorePayload = serializeRouteForFirestore(route);
      await setDoc(doc(db, 'routes', route.id), firestorePayload, { merge: true });
      removePendingSyncId(route.id);
    } catch (err) {
      addPendingSyncId(route.id);
      console.warn('Firestore sync failed, queued for offline sync', err);
    }
  }
}

/**
 * Delete a Route Assessment
 */
export async function deleteRoute(routeId: string): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      const currentRoutes = readLocalRoutes();
      const filtered = currentRoutes.filter((r) => r.id !== routeId);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
    } catch (e) {
      console.error('Failed deleting from LocalStorage', e);
    }
  }

  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'routes', routeId));
    } catch (err) {
      console.warn('Firestore delete failed', err);
    }
  }
}

/**
 * Clear all routes (clean slate)
 */
export function resetMockData(): RouteAssessment[] {
  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([]));
  }
  return [];
}
