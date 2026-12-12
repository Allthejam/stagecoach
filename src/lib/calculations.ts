import { RouteStop, HazardObservation, VehicleRestrictions } from '@/types/route';

/**
 * Calculates Great-Circle distance between two coordinates in Kilometres (Haversine formula)
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculates total route path distance in KM
 */
export function calculateTotalRouteDistanceKm(coords: [number, number][]): number {
  if (!coords || coords.length < 2) return 0;
  let totalKm = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    totalKm += calculateHaversineDistanceKm(
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1]
    );
  }
  return parseFloat(totalKm.toFixed(2));
}

/**
 * Calculates estimated running time (in minutes)
 * Default urban speed: 20 km/h + 1 minute baseline dwell time per passenger stop
 */
export function calculateEstimatedRunningTime(
  distanceKm: number,
  stops: RouteStop[],
  avgSpeedKph: number = 22
): number {
  if (distanceKm <= 0) return 0;
  const drivingMinutes = (distanceKm / avgSpeedKph) * 60;
  const totalDwellMinutes = stops.reduce((sum, stop) => sum + (stop.dwellMinutes ?? 1), 0);
  return Math.round(drivingMinutes + totalDwellMinutes);
}

/**
 * 5x5 HSE Risk Matrix Categorization
 */
export function getRiskLevel(score: number): {
  level: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME';
  label: string;
  badgeClass: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
} {
  if (score >= 15) {
    return {
      level: 'HIGH',
      label: 'High Risk (15-25)',
      badgeClass: 'bg-red-600 text-white',
      bgClass: 'bg-red-50',
      textClass: 'text-red-700',
      borderClass: 'border-red-500',
    };
  } else if (score >= 8) {
    return {
      level: 'MEDIUM',
      label: 'Medium Risk (8-12)',
      badgeClass: 'bg-amber-500 text-white',
      bgClass: 'bg-amber-50',
      textClass: 'text-amber-700',
      borderClass: 'border-amber-500',
    };
  } else {
    return {
      level: 'LOW',
      label: 'Low / Acceptable (1-6)',
      badgeClass: 'bg-emerald-600 text-white',
      bgClass: 'bg-emerald-50',
      textClass: 'text-emerald-700',
      borderClass: 'border-emerald-500',
    };
  }
}

/**
 * Calculates an overall 1-25 Route Risk Score that respects the 5x5 scale
 * without inflating long routes by raw summation.
 */
export function calculateRouteOverallRisk(
  hazards: HazardObservation[],
  totalDistanceKm: number = 0
): {
  overallScore: number;
  peakScore: number;
  winterPeakScore: number | null;
  highCount: number;
  medCount: number;
  lowCount: number;
  hazardsPer10Km: number;
  riskInfo: ReturnType<typeof getRiskLevel>;
} {
  if (!hazards || hazards.length === 0) {
    return {
      overallScore: 0,
      peakScore: 0,
      winterPeakScore: null,
      highCount: 0,
      medCount: 0,
      lowCount: 0,
      hazardsPer10Km: 0,
      riskInfo: getRiskLevel(1),
    };
  }

  const peakScore = Math.max(...hazards.map((h) => h.residualScore || 1));
  const highCount = hazards.filter((h) => (h.residualScore || 0) >= 15).length;
  const medCount = hazards.filter((h) => (h.residualScore || 0) >= 8 && (h.residualScore || 0) < 15).length;
  const lowCount = hazards.length - highCount - medCount;

  const hazardsPer10Km =
    totalDistanceKm > 0
      ? parseFloat((hazards.length / (totalDistanceKm / 10)).toFixed(1))
      : hazards.length;

  let uplift = 0;
  if (peakScore >= 8) {
    if (highCount >= 3) uplift += 2;
    else if (highCount === 2) uplift += 1;

    if (medCount >= 4 || (hazardsPer10Km >= 5 && medCount >= 2)) {
      uplift += 1;
    }
  }

  const overallScore = Math.min(25, peakScore + Math.min(3, uplift));

  const winterScores = hazards
    .filter((h) => h.seasonality === 'winter_critical')
    .map((h) => h.winterScore || h.initialScore || 1);
  const winterPeakScore =
    winterScores.length > 0 ? Math.min(25, Math.max(overallScore, ...winterScores)) : null;

  return {
    overallScore,
    peakScore,
    winterPeakScore,
    highCount,
    medCount,
    lowCount,
    hazardsPer10Km,
    riskInfo: getRiskLevel(overallScore),
  };
}

/**
 * Validates fleet restrictions against logged route hazards
 */
export function evaluateFleetCompatibility(
  hazards: HazardObservation[],
  restrictions: VehicleRestrictions
): {
  doubleDeckerSafe: boolean;
  coachSafe: boolean;
  evSafe: boolean;
  minBridgeWeightTonnes: number | null;
  warnings: string[];
} {
  const warnings: string[] = [];
  let doubleDeckerSafe = restrictions.doubleDeckerAllowed;
  let coachSafe = restrictions.coachAllowed;
  let evSafe = restrictions.evAllowed;
  let minBridgeWeightTonnes: number | null = null;

  hazards.forEach((hazard) => {
    if (hazard.category === 'Low Bridge') {
      doubleDeckerSafe = false;
      warnings.push(`Low Bridge at ${hazard.locationName} prohibits Double Deck vehicles.`);
    }
    if (hazard.vehicleRestrictions?.some((r) => r.toLowerCase().includes('double deck'))) {
      doubleDeckerSafe = false;
      warnings.push(`Hazard "${hazard.title}" at ${hazard.locationName} prohibits Double Deck vehicles.`);
    }
    if (hazard.vehicleRestrictions?.some((r) => r.toLowerCase().includes('coach'))) {
      coachSafe = false;
      warnings.push(`Hazard "${hazard.title}" at ${hazard.locationName} prohibits Long Coaches (15m / Tri-Axle).`);
    }
    if (hazard.weightLimitTonnes && hazard.weightLimitTonnes > 0) {
      minBridgeWeightTonnes =
        minBridgeWeightTonnes === null
          ? hazard.weightLimitTonnes
          : Math.min(minBridgeWeightTonnes, hazard.weightLimitTonnes);
    }
    if (hazard.category === 'Narrow Bridge' && (hazard.severity >= 3 || hazard.residualScore >= 9)) {
      warnings.push(`Narrow Bridge at ${hazard.locationName} — check vehicle width clearance (prefer <= 2.35m narrow/midi).`);
    }
    if (hazard.category === 'Weight Limit / Weak Bridge') {
      const limitStr = hazard.weightLimitTonnes ? ` (${hazard.weightLimitTonnes}t limit)` : '';
      warnings.push(`Weight Limit / Weak Bridge at ${hazard.locationName}${limitStr} — verify gross vehicle weight and ${hazard.speedLimitMph ? `${hazard.speedLimitMph} mph` : '5–10 mph'} speed restriction.`);
    }
    if (hazard.category === 'Blind Corner / Narrow Carriageway' && (hazard.severity >= 4 || hazard.residualScore >= 12)) {
      warnings.push(`Narrow carriageway at ${hazard.locationName} — restrict long/wide vehicles where passing bays are limited.`);
    }
    if (hazard.category === 'Tree Strike / Overhanging Foliage' && (hazard.severity >= 4 || hazard.residualScore >= 12)) {
      warnings.push(`Severe foliage at ${hazard.locationName} poses high upper-deck strike risk.`);
    }
    if (hazard.category === 'Tight Turning Radius' && hazard.residualScore >= 12) {
      coachSafe = false;
      warnings.push(`Tight turning radius at ${hazard.locationName} restricts long 15m / Tri-Axle coaches.`);
    }
    if (hazard.category === 'Steep Gradient / Poor Camber' && hazard.residualScore >= 15) {
      warnings.push(`Severe gradient at ${hazard.locationName} requires EV regeneration / battery thermal review.`);
    }
  });

  return {
    doubleDeckerSafe,
    coachSafe,
    evSafe,
    minBridgeWeightTonnes,
    warnings,
  };
}

/**
 * Checks whether logged hazards conflict with setting Road Clearance to "ANY (No Limits)"
 * and calculates recommended safe dimensional limits if a conflict exists.
 */
export function detectAnyClearanceConflicts(hazards: HazardObservation[]): {
  hasConflict: boolean;
  conflictReasons: string[];
  suggestedLimits: {
    maxVehicleHeightM: number;
    maxVehicleWidthM: number;
    maxVehicleLengthM: number;
    minTurningRadiusM: number;
  };
} {
  const conflictReasons: string[] = [];
  let maxVehicleHeightM = 4.4;
  let maxVehicleWidthM = 2.55;
  let maxVehicleLengthM = 15.0;
  let minTurningRadiusM = 12.5;

  hazards.forEach((hazard) => {
    const loc = hazard.locationName || 'Route';

    if (
      hazard.category === 'Low Bridge' ||
      hazard.vehicleRestrictions?.some((r) => r.toLowerCase().includes('double deck'))
    ) {
      conflictReasons.push(`"${hazard.title}" (${loc}): Double-Deckers prohibited`);
      maxVehicleHeightM = Math.min(maxVehicleHeightM, 3.5);
    }

    if (
      hazard.vehicleRestrictions?.some((r) => r.toLowerCase().includes('coach')) ||
      (hazard.category === 'Tight Turning Radius' && hazard.residualScore >= 12)
    ) {
      conflictReasons.push(`"${hazard.title}" (${loc}): Long Coaches (15m / Tri-Axle) prohibited or restricted`);
      maxVehicleLengthM = Math.min(maxVehicleLengthM, 12.9);
      minTurningRadiusM = Math.min(minTurningRadiusM, 11.5);
    }

    if (hazard.weightLimitTonnes && hazard.weightLimitTonnes > 0) {
      conflictReasons.push(`"${hazard.title}" (${loc}): Weight limit ${hazard.weightLimitTonnes}t`);
    } else if (hazard.category === 'Weight Limit / Weak Bridge') {
      conflictReasons.push(`"${hazard.title}" (${loc}): Weak bridge / weight restriction`);
    }

    if (
      hazard.category === 'Narrow Bridge' ||
      (hazard.category === 'Blind Corner / Narrow Carriageway' &&
        (hazard.severity >= 4 || hazard.residualScore >= 12))
    ) {
      conflictReasons.push(`"${hazard.title}" (${loc}): Narrow carriageway / bridge width restriction`);
      maxVehicleWidthM = Math.min(maxVehicleWidthM, 2.35);
      maxVehicleLengthM = Math.min(maxVehicleLengthM, 10.8);
    }

    if (hazard.category === 'Turning Area (Reversing)' || hazard.category === 'Tight Turning Radius') {
      minTurningRadiusM = Math.min(minTurningRadiusM, 10.5);
    }
  });

  return {
    hasConflict: conflictReasons.length > 0,
    conflictReasons,
    suggestedLimits: {
      maxVehicleHeightM,
      maxVehicleWidthM,
      maxVehicleLengthM,
      minTurningRadiusM,
    },
  };
}

/**
 * Converts Kilometres to Statute Miles
 */
export function kmToMiles(km: number): number {
  return parseFloat((km * 0.621371).toFixed(2));
}

/**
 * Converts Statute Miles to Kilometres
 */
export function milesToKm(miles: number): number {
  return parseFloat((miles / 0.621371).toFixed(2));
}

/**
 * Converts GPS speed in Metres/Second to Miles Per Hour (mph)
 */
export function mpsToMph(mps: number): number {
  if (!mps || mps <= 0) return 0;
  return parseFloat((mps * 2.23694).toFixed(1));
}

/**
 * Formats total seconds into HH:MM:SS or MM:SS format
 */
export function formatDurationHMS(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Computes True Average Moving Speed (excluding paused / hold times)
 */
export function calculateTrueAverageSpeed(
  distanceKm: number,
  activeMovingSeconds: number
): { speedKph: number; speedMph: number } {
  if (distanceKm <= 0 || activeMovingSeconds <= 5) {
    return { speedKph: 0, speedMph: 0 };
  }
  const hours = activeMovingSeconds / 3600;
  const speedKph = parseFloat((distanceKm / hours).toFixed(1));
  const speedMph = parseFloat((speedKph * 0.621371).toFixed(1));
  return { speedKph, speedMph };
}

