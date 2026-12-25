export type GlobalRole = 'SUPER_ADMIN' | 'USER'
export type BookableStatus = 'OPEN' | 'RESTRICTED' | 'ASSIGNED' | 'DISABLED'
/** @deprecated Use BookableStatus instead */
export type DeskStatus = BookableStatus
export type BookingStatus = 'CONFIRMED' | 'BALLOT_OFFERED' | 'CANCELLED' | 'COMPLETED' | 'PENDING_APPROVAL'
export type QueueEntryStatus = 'WAITING' | 'PROMOTED' | 'CLAIMED' | 'EXPIRED' | 'CANCELLED'
export type AssetBookingStatus = 'available' | 'partial' | 'mine' | 'mine_pending' | 'booked' | 'restricted' | 'assigned' | 'disabled' | 'queued' | 'promoted' | 'zone_conflict'
/** @deprecated Use AssetBookingStatus instead */
export type DeskBookingStatus = AssetBookingStatus
export type ResourceRoleType = 'FLOOR_MANAGER' | 'BUILDING_ADMIN'
export type ResourceScopeType = 'FLOOR' | 'BUILDING'

export interface ResourceRole {
  id: string
  role: ResourceRoleType
  scopeType: ResourceScopeType
  floorId?: string
  buildingId?: string
  floor?: { id: string; name: string }
  building?: { id: string; name: string }
}

export interface GroupResourceRole {
  id: string
  role: ResourceRoleType
  scopeType: ResourceScopeType
  floorId?: string
  buildingId?: string
  floor?: { id: string; name: string }
  building?: { id: string; name: string }
}

export interface UserGroupMembership {
  groupId: string
  group: {
    id: string
    name: string
    globalRole: GlobalRole
    groupResourceRoles?: GroupResourceRole[]
  }
}

export interface User {
  id: string
  email: string
  displayName: string
  globalRole: GlobalRole
  accountStatus: 'ACTIVE' | 'BLOCKED'
  provider: 'LOCAL' | 'LDAP' | 'OIDC' | 'SAML'
  externalId?: string
  visibleInColleagueSearch?: boolean
  createdAt: string
  resourceRoles?: ResourceRole[]
  groupMemberships?: UserGroupMembership[]
}

export type QrCheckInMode = 'DISABLED' | 'OPTIONAL' | 'MANDATORY'

export interface Building {
  id: string
  name: string
  address?: string
  organisationId: string
  /** null = inherit org default; true/false = explicit override */
  noShowReleaseEnabled?: boolean | null
  /** null = inherit org default; explicit override otherwise */
  qrCheckInMode?: QrCheckInMode | null
  /** null = inherit org default; true/false = explicit override */
  requiresApproval?: boolean | null
  /** null = inherit org default (see #72) */
  timezone?: string | null
  workingHoursStart?: string | null
  workingHoursEnd?: string | null
}

export interface Floor {
  id: string
  buildingId: string
  name: string
  level: number
  floorPlan?: FloorPlan
  building?: Building
  zones?: Zone[]
  /** null = inherit (floor → building → org) */
  noShowReleaseEnabled?: boolean | null
  /** null = inherit (floor → building → org) */
  qrCheckInMode?: QrCheckInMode | null
}

export interface FloorPlan {
  id: string
  floorId: string
  fileType: 'IMAGE' | 'PDF' | 'DXF'
  renderedPath: string
  thumbnailPath?: string
  width: number
  height: number
}

export interface Zone {
  id: string
  floorId: string
  name: string
  colour: string
  assets: Asset[]
  zoneGroupId?: string | null
  /** null = inherit (zone → building → org) */
  requiresApproval?: boolean | null
}

export interface AssetAssignedUser {
  id: string
  displayName: string
  email: string
  isPrimary: boolean
}
/** @deprecated Use AssetAssignedUser instead */
export type DeskAssignedUser = AssetAssignedUser

export interface Asset {
  id: string
  name: string
  description?: string
  categoryId: string
  category?: AssetCategory
  serialNumber?: string
  assetTag?: string
  status: AssetStatus
  // Bookable asset fields
  isBookable?: boolean
  bookingLabel?: string
  bookingStatus?: BookableStatus
  /** Occupant capacity. Unset = single-occupant (a desk); >1 = a room/shared space. */
  capacity?: number | null
  primaryZoneId?: string
  floorId?: string
  /** Set by the admin asset list, so building admins can be matched to their assets. */
  floor?: { buildingId: string } | null
  x?: number
  y?: number
  width?: number
  height?: number
  rotation?: number
  amenities?: string[]
  purchaseDate?: string
  warrantyExpiry?: string
  notes?: string
  createdAt?: string
  userAssignments?: Array<{ isPrimary: boolean; user: { id: string; displayName: string; email: string } }>
}

/** @deprecated Use Asset instead — desks are now Asset rows with isBookable: true */
export type Desk = Asset

/** A building's working hours, as HH:mm in its own timezone. */
export interface BookingHours {
  start: string
  end: string
  /** True when bookings outside these hours are rejected. */
  enforce: boolean
}

export interface AssetWithStatus extends Omit<Asset, 'bookingStatus'> {
  bookingStatus: AssetBookingStatus
  rawBookingStatus?: BookableStatus
  currentBooking?: Booking & { bookerName?: string }
  bookedBy?: Array<{ userId: string; displayName: string }>
  /** Times on this day that other people hold. */
  busySlots?: Array<{ startsAt: string; endsAt: string; bookerName: string | null }>
  /** Gaps in working hours still bookable. Only filled when busySlots is not empty. */
  freeSlots?: Array<{ startsAt: string; endsAt: string }>
  zoneColour: string
  zoneName: string
  /** False when this entry came from a secondary (AssetZone) membership rather than the asset's primary zone. */
  isPrimaryZone?: boolean
  assignedUsers?: AssetAssignedUser[]
  queueDepth?: number
  /** Resolved zone → building → org override chain — see #74. */
  requiresApproval?: boolean
  /** Resolved building IANA timezone (building → org, see #72) — every asset on a floor shares one value. */
  resolvedTimezone?: string
  /** What "Full Day" means in this building. */
  workingHours?: BookingHours
}
/** @deprecated Use AssetWithStatus instead */
export type DeskWithStatus = AssetWithStatus

export type RecurringRuleStatus = 'ACTIVE' | 'CANCELLED'
export type RecurringFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY'

export interface RecurringBookingRule {
  id: string
  userId: string
  assetId: string
  frequency: RecurringFrequency
  dayOfWeek: number | null
  startTime: string
  endTime: string
  firstDate: string
  lastDate: string
  status: RecurringRuleStatus
  createdAt: string
  updatedAt: string
  asset?: {
    id: string
    name: string
    bookingLabel?: string | null
    floor?: { name: string; building: { name: string } } | null
  }
  bookings?: Array<{ id: string; startsAt: string; endsAt: string; status?: string }>
  _count?: { bookings: number }
}

export type BallotFrequency = 'ONCE' | 'WEEKLY' | 'MONTHLY'
export type BallotStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED'
export type BallotRunStatus = 'OPEN' | 'DRAWN' | 'CANCELLED'
export type BallotEntryStatus = 'ENTERED' | 'OFFERED' | 'WON' | 'DECLINED' | 'LOST' | 'WAITLISTED' | 'REVOKED' | 'WITHDRAWN' | 'CANCELLED' | 'EXPIRED'

/** A recurring or one-off random-allocation draw for scarce assets — see #159. */
export interface Ballot {
  id: string
  name: string
  createdByUserId: string
  buildingIds: string[]
  floorIds: string[]
  scopeAllBuildings: boolean
  assetCategoryIds: string[]
  frequency: BallotFrequency
  dayOfWeek: number | null
  dayOfMonth: number | null
  registrationWindowHours: number
  slotStartTime: string
  slotEndTime: string
  slotLeadDays: number
  slotDurationDays: number
  autoPromoteWaitlist: boolean
  allowOutOfOrderPromotion: boolean
  allowExtraAssetPromotion: boolean
  preferenceMode: 'DISABLED' | 'OPTIONAL' | 'REQUIRED'
  allowUnlistedFallback: boolean
  allocationStrategy: 'PRIORITY_FIRST' | 'MAXIMIZE_PLACEMENTS'
  winnerResponse: 'IMMEDIATE' | 'OFFER'
  offerWindowHours: number
  waitlistCloseHoursBeforeStart: number
  weightingEnabled: boolean
  weightingSource: 'ORGANISATION' | 'BALLOT'
  weightIncrement: number
  weightCapStreak: number
  weightScope: 'PER_BALLOT' | 'GLOBAL'
  status: BallotStatus
  createdAt: string
  updatedAt: string
  _count?: { runs: number }
  pendingReleaseCount?: number
}

/** One concrete occurrence of a Ballot — its own registration window, draw, and results. */
export interface BallotRun {
  id: string
  ballotId: string
  registrationOpensAt: string
  registrationClosesAt: string
  slotStartsAt: string
  slotEndsAt: string
  status: BallotRunStatus
  drawnAt: string | null
  waitlistClosedAt?: string | null
  rules?: Partial<Ballot> | null
  createdAt: string
  ballot?: Ballot
  myEntry?: BallotEntry | null
  _count?: { entries: number }
  pendingReleaseCount?: number
  poolSize?: number
  availableBuildings?: Array<{ id: string; name: string }>
  entries?: BallotEntry[]
}

/** One user's opt-in entry for one BallotRun. */
export interface BallotEntry {
  id: string
  runId: string
  userId: string
  status: BallotEntryStatus
  assetId: string | null
  bookingId: string | null
  waitlistPosition: number | null
  preferredBuildingIds: string[]
  preferredBuildingNames?: string[]
  allowOtherBuildings: boolean
  offerExpiresAt: string | null
  releasePending: boolean
  currentWaitlistPosition?: number | null
  createdAt: string
  run?: BallotRun & { ballot: { id: string; name: string } }
  user?: { id: string; displayName: string; email: string }
  asset?: { id: string; name: string } | null
  booking?: { id: string; startsAt: string; endsAt: string; status: BookingStatus; resolvedTimezone?: string } | null
}

export interface Booking {
  id: string
  userId: string
  assetId: string
  startsAt: string
  endsAt: string
  status: BookingStatus
  notes?: string
  /** Declared group size for a room/shared-space booking. Informational only. */
  attendeeCount?: number | null
  checkedInAt?: string | null
  recurringRuleId?: string | null
  /** Resolved zone → building → org setting: whether moving this booking needs approval. */
  requiresApproval?: boolean
  approvalExpiresAt?: string | null
  approvedAt?: string | null
  rejectionNote?: string | null
  /** Visitor/guest booking (#79) — set when this booking was made on behalf of an external visitor. */
  guestName?: string | null
  guestEmail?: string | null
  user?: User
  asset?: Asset & {
    floor?: Floor & { building?: Building }
    primaryZone?: { id: string; name: string }
    zone?: Zone & {
      floor?: Floor & {
        building?: Building
      }
    }
  }
  /** @deprecated Use assetId */
  deskId?: string
  /** @deprecated Use asset */
  desk?: Asset & {
    floor?: Floor & { building?: Building }
    primaryZone?: { id: string; name: string }
    zone?: Zone & {
      floor?: Floor & {
        building?: Building
      }
    }
  }
  /** Resolved (floor → building → org), only present on the GET /bookings list response. */
  qrCheckInMode?: QrCheckInMode
  /** Resolved building IANA timezone (floor → building → org, see #72), only present on the GET /bookings list response. */
  resolvedTimezone?: string
}

export type TransferRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED'

interface BookingSummary {
  id: string
  startsAt: string
  endsAt: string
  asset: { name: string }
  resolvedTimezone?: string
}

interface UserRef {
  id: string
  displayName: string
  email: string
}

export interface BookingTransfer {
  id: string
  bookingId: string
  fromUserId: string
  toUserId: string
  status: TransferRequestStatus
  expiresAt: string
  respondedAt?: string | null
  createdAt: string
  booking?: BookingSummary
  fromUser?: UserRef
  toUser?: UserRef
}

export interface BookingSwap {
  id: string
  bookingAId: string
  bookingBId: string
  initiatorUserId: string
  recipientUserId: string
  status: TransferRequestStatus
  expiresAt: string
  respondedAt?: string | null
  createdAt: string
  bookingA?: BookingSummary
  bookingB?: BookingSummary
  initiator?: UserRef
  recipient?: UserRef
}

export interface QueueEntry {
  id: string
  userId: string
  assetId: string
  wantedStartsAt: string
  wantedEndsAt: string
  position: number
  status: QueueEntryStatus
  expiresAt: string
  claimDeadline?: string
  asset?: Asset & { zone?: Zone; resolvedTimezone?: string }
  /** @deprecated Use assetId */
  deskId?: string
  /** @deprecated Use asset */
  desk?: Asset & { zone?: Zone }
}

export interface Notification {
  id: string
  type: string
  title: string
  body: string
  read: boolean
  createdAt: string
  metadata: Record<string, unknown>
}

export type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE' | 'RETIRED' | 'DISABLED'

export interface AssetCategory {
  id: string
  name: string
  description?: string
  defaultIsBookable?: boolean
  defaultIcon?: string
  iconUrl?: string
  colour?: string
}

export interface AssetZone {
  id: string
  name: string
  colour: string
  isPrimary: boolean
}

export interface LeaseDocument {
  id: string
  leaseId: string
  filename: string
  mimeType: string
  sizeBytes: number
  uploadedAt: string
  storagePath?: string
}

export interface Lease {
  id: string
  buildingId: string
  building?: { id: string; name: string }
  name: string
  startDate: string
  endDate?: string
  landlord?: string
  rentAmount?: number
  currency: string
  notes?: string
  createdAt: string
  updatedAt: string
  documents?: LeaseDocument[]
}

export interface UserGroupMember {
  groupId: string
  userId: string
  createdAt: string
  user?: { id: string; displayName: string; email: string }
}

export interface GroupBuildingAccess {
  groupId: string
  buildingId: string
  building?: { id: string; name: string }
}

export interface GroupFloorAccess {
  groupId: string
  floorId: string
  floor?: { id: string; name: string; buildingId: string }
}

export interface UserGroup {
  id: string
  name: string
  description?: string
  globalRole: 'USER' | 'SUPER_ADMIN'
  organisationId: string
  createdAt: string
  updatedAt: string
  members?: UserGroupMember[]
  buildingAccess?: GroupBuildingAccess[]
  floorAccess?: GroupFloorAccess[]
  _count?: { members: number }
}

export interface FloorSubscriptionZone {
  subscriptionId: string
  zoneId: string
  zone: { id: string; name: string; colour: string }
}

export interface FloorSubscription {
  id: string
  userId: string
  floorId: string
  lastNotifiedAt?: string | null
  createdAt: string
  floor: { id: string; name: string; building: { id: string; name: string } }
  zones: FloorSubscriptionZone[]
}

export interface UtilisationDataPoint {
  floorId: string
  floorName: string
  buildingId?: string
  buildingName?: string
  zoneId: string
  zoneName: string
  totalDesks: number
  bookableDesks: number
  assignedDesks: number
  disabledDesks: number
  bookingCount: number
  utilisationPct: number
}

export interface BookingDataPoint {
  date: string
  count: number
}

export interface TopUserDataPoint {
  userId: string
  displayName: string
  email: string
  bookingCount: number
}

export type ManagerRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED'

export interface FloorManagerRequest {
  id: string
  userId: string
  floorId: string
  status: ManagerRequestStatus
  note: string | null
  reviewedById: string | null
  reviewedAt: string | null
  reviewNote: string | null
  expiresAt: string
  createdAt: string
  updatedAt: string
  user?: { id: string; displayName: string; email: string }
  floor?: { id: string; name: string; building: { id: string; name: string } }
  reviewedBy?: { id: string; displayName: string } | null
  resolvedTimezone?: string
}

export interface AuditLogEntry {
  id: string
  actorId: string | null
  action: string
  resourceType: string
  resourceId: string
  before: unknown
  after: unknown
  ipAddress: string | null
  createdAt: string
  actor: { id: string; displayName: string; email: string } | null
}
