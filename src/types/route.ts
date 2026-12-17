export type StopType = 
  | 'main_stop_time_point' 
  | 'bus_stop_regular' 
  | 'junction' 
  | 'roadworks_long_term' 
  | 'other'
  | 'bus_stop' 
  | 'popup_stop' 
  | 'roadworks';

export type RouteDirection = 'both' | 'outbound' | 'inbound' | 'circular';

export interface RouteStop {
  id: string;
  name: string;
  stopType: StopType;
  direction?: RouteDirection;
  lat: number;
  lng: number;
  dwellMinutes: number;
  notes?: string;
  order: number;
}

export type HazardCategory = 
  | 'Low Bridge'
  | 'Narrow Bridge'
  | 'Weight Limit / Weak Bridge'
  | 'Tree Strike / Overhanging Foliage'
  | 'School Zone / Pedestrian Density'
  | 'Blind Corner / Narrow Carriageway'
  | 'Tight Turning Radius'
  | 'Turning Area (Reversing)'
  | 'Steep Gradient / Poor Camber'
  | 'Traffic Congestion / Unsignalised Junction'
  | 'Roadworks / Temporary Diversion'
  | 'Parked Vehicles / Bottleneck'
  | 'Accident Zone'
  | 'Flooding Area (Ford)'
  | 'Level Crossing'
  | 'Other Operational Hazard';

export type HazardSeverity = 1 | 2 | 3 | 4 | 5;
export type HazardLikelihood = 1 | 2 | 3 | 4 | 5;
export type HazardCoverageType = 'point' | 'stretch' | 'entire_route';
export type HazardSeasonality = 'all_year' | 'winter_critical' | 'summer_foliage' | 'wet_weather';

export interface HazardObservation {
  id: string;
  title: string;
  category: HazardCategory;
  direction?: RouteDirection;
  coverageType?: HazardCoverageType;
  lat: number;
  lng: number;
  endLat?: number;
  endLng?: number;
  locationName: string;
  endLocationName?: string;
  seasonality?: HazardSeasonality;
  winterSeverity?: HazardSeverity;
  winterLikelihood?: HazardLikelihood;
  winterScore?: number;
  severity: HazardSeverity;
  likelihood: HazardLikelihood;
  initialScore: number;
  residualSeverity: HazardSeverity;
  residualLikelihood: HazardLikelihood;
  residualScore: number;
  controlMeasures: string;
  riskDescription?: string;
  controlMeasure?: string;
  speedLimitMph?: number;
  weightLimitTonnes?: number;
  maxVehicleHeightM?: number;
  maxVehicleWidthM?: number;
  maxVehicleLengthM?: number;
  alarpConfirmed?: boolean;
  alarpJustification?: string;
  vehicleRestrictions?: string[];
  photos?: string[];
  assessorNotes?: string;
  timestamp: string;
}

export interface VehicleRestrictions {
  maxVehicleHeightM: number;
  maxVehicleWidthM?: number;
  maxVehicleLengthM?: number;
  unlimitedClearance?: boolean;
  doubleDeckerAllowed: boolean;
  coachAllowed: boolean;
  evAllowed: boolean;
  minTurningRadiusM?: number;
  maxAxleWeightTonnes?: number;
  notes?: string;
  recommendedVehicleIds?: string[];
  recommendedVehicleTypes?: string[];
  recommendedReason?: string;
  backupVehicleIds?: string[];
  backupVehicleTypes?: string[];
  backupReason?: string;
}

export interface GovernanceSignOff {
  assessorName: string;
  assessorRole: string;
  assessorSignature?: string;
  assessorDate?: string;
  managerName: string;
  managerRole: string;
  managerSignature?: string;
  managerDate?: string;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewComments?: string;
}

export type SurveyStatus = 'idle' | 'recording' | 'paused' | 'completed';

export type SurveyPauseReason = 
  | 'Hazard Site Inspection'
  | 'Comfort Break / Toilet'
  | 'Railway Level Crossing'
  | 'Roadworks / Temporary Diversion'
  | 'Traffic Congestion / Bottleneck'
  | 'Driver Rest / Dwell Hold'
  | 'Depot Operations Consult'
  | 'Other Operational Pause';

export interface SurveyPauseLog {
  id: string;
  pausedAt: string;
  resumedAt?: string;
  durationSeconds: number;
  reason: SurveyPauseReason | string;
  coordinates?: [number, number];
}

export interface LiveSurveyTelemetry {
  status: SurveyStatus;
  startedAt?: string;
  completedAt?: string;
  elapsedSeconds: number;
  activeMovingSeconds: number;
  pausedSeconds: number;
  currentSpeedMph: number;
  averageMovingSpeedMph: number;
  averageMovingSpeedKph: number;
  recordedDistanceMiles: number;
  recordedDistanceKm: number;
  pauseLogs: SurveyPauseLog[];
}

export interface EscapeRoute {
  id: string;
  name: string;
  reason?: string;
  pathCoordinates: [number, number][];
  distanceKm: number;
  estimatedExtraMinutes: number;
  maxVehicleHeightM?: number;
  maxVehicleWidthM?: number;
  maxVehicleLengthM?: number;
  weightLimitTonnes?: number;
  notes?: string;
  createdAt: string;
}

export type AlternativeRoute = EscapeRoute;

export interface RouteRevisionEntry {
  id: string;
  timestamp: string;
  author: string;
  summary: string;
}

export interface DriverAcknowledgement {
  id: string;
  driverName: string;
  driverNumber?: string;
  acknowledgedAt: string;
}

export type RouteServiceType =
  | 'Service Route'
  | 'School Contract'
  | 'Other Contract Route'
  | 'Engineering Test Route';

export interface IndicativeTimetableGuide {
  monday?: string;
  tuesday?: string;
  wednesday?: string;
  thursday?: string;
  friday?: string;
  saturday?: string;
  sunday?: string;
  notes?: string;
}

export interface RouteAssessment {
  id: string;
  routeNumber: string;
  routeTitle: string;
  routeServiceType?: RouteServiceType;
  routeSummary?: string;
  routeControlMeasures?: string;
  assessorOverviewNotes?: string;
  indicativeTimetable?: IndicativeTimetableGuide;
  hs4RenewalDate?: string;
  direction?: RouteDirection;
  region: string; // User-defined Operating Region
  depot: string;  // User-defined Garage / Depot
  operatingCompany: string;
  assessorName: string;
  assessmentDate: string;
  reviewDate: string;
  approvedAt?: string;
  expiresAt?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedReason?: string;
  revisionHistory?: RouteRevisionEntry[];
  driverAcknowledgements?: DriverAcknowledgement[];
  status: 'Draft' | 'Submitted' | 'Approved' | 'Requires Review';
  
  // GIS Geometry & Metric Data
  pathCoordinates: [number, number][];
  totalDistanceKm: number;
  estimatedRunningTimeMin: number;
  averageSpeedKph: number;
  
  // Stops & Hazards
  stops: RouteStop[];
  hazards: HazardObservation[];
  
  // Live Survey Telemetry (Start / Pause / Resume / Stop)
  surveyTelemetry?: LiveSurveyTelemetry;
  
  // Emergency Escape / Diversion Routes (Yellow)
  escapeRoutes?: EscapeRoute[];
  
  // Assignment & Chain of Command Delegation
  assignedToAssessorId?: string;
  assignedAssessorName?: string;
  assignedByDepotAdmin?: string;
  targetCompletionDate?: string;
  assignmentNotes?: string;
  
  // Fleet & Governance
  vehicleRestrictions: VehicleRestrictions;
  governance: GovernanceSignOff;
  
  createdAt: string;
  updatedAt: string;
}

export type GisToolMode = 
  | 'browse'
  | 'draw_path'
  | 'drop_bus_stop'
  | 'drop_popup_stop'
  | 'drop_junction'
  | 'drop_roadworks'
  | 'drop_other'
  | 'drop_hazard'
  | 'drop_hazard_stretch'
  | 'draw_escape_route';
