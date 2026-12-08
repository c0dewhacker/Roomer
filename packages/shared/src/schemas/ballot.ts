import { z } from 'zod'

const wallClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a valid HH:MM time')

// .trim() before .min(1) on name — see schemas/department.ts for why.
export const createBallotSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255),
  // Scope: at least one building or floor required, UNLESS scopeAllBuildings
  // is set (validated below) — the asset pool is the union of assets on any
  // listed floor, plus every floor of any listed building.
  buildingIds: z.array(z.string().min(1)).default([]),
  floorIds: z.array(z.string().min(1)).default([]),
  // Org-wide scope that stays current as buildings are added later, unlike
  // buildingIds/floorIds (a snapshot frozen at creation time) — see the
  // Ballot.scopeAllBuildings schema comment. SUPER_ADMIN only, enforced in
  // the route handler (a building/floor manager's scope is inherently
  // bounded to what they manage).
  scopeAllBuildings: z.boolean().default(false),
  // Empty = every bookable asset in scope, no category filter.
  assetCategoryIds: z.array(z.string().min(1)).default([]),
  frequency: z.enum(['ONCE', 'WEEKLY', 'MONTHLY']).default('WEEKLY'),
  dayOfWeek: z.number().int().min(0).max(6).optional(),
  // Capped at 28 to avoid "day 30" never landing in February etc. — a
  // monthly ballot always draws on the same day-of-month, clamped to the
  // shortest month if higher were allowed.
  dayOfMonth: z.number().int().min(1).max(28).optional(),
  registrationWindowHours: z.number().int().min(1).max(24 * 30).default(72),
  slotStartTime: wallClockTime.default('00:00'),
  slotEndTime: wallClockTime.default('23:59'),
  slotLeadDays: z.number().int().min(0).max(90).default(1),
  slotDurationDays: z.number().int().min(1).max(90).default(1),
  autoPromoteWaitlist: z.boolean().default(true),
  allowOutOfOrderPromotion: z.boolean().default(true),
  allowExtraAssetPromotion: z.boolean().default(true),
  preferenceMode: z.enum(['DISABLED', 'OPTIONAL', 'REQUIRED']).default('DISABLED'),
  allowUnlistedFallback: z.boolean().default(false),
  allocationStrategy: z.enum(['PRIORITY_FIRST', 'MAXIMIZE_PLACEMENTS']).default('PRIORITY_FIRST'),
  winnerResponse: z.enum(['IMMEDIATE', 'OFFER']).default('IMMEDIATE'),
  offerWindowHours: z.number().int().min(1).max(168).default(24),
  waitlistCloseHoursBeforeStart: z.number().int().min(0).max(168).default(0),
  weightingEnabled: z.boolean().default(false),
  weightingSource: z.enum(['ORGANISATION', 'BALLOT']).default('ORGANISATION'),
  weightIncrement: z.number().min(0).max(5).default(0.2),
  weightCapStreak: z.number().int().min(1).max(50).default(5),
  weightScope: z.enum(['PER_BALLOT', 'GLOBAL']).default('PER_BALLOT'),
}).refine(
  (d) => d.scopeAllBuildings || d.buildingIds.length > 0 || d.floorIds.length > 0,
  { message: 'Select at least one building or floor, or scope this ballot to all buildings', path: ['buildingIds'] },
).refine(
  (d) => d.frequency !== 'WEEKLY' || d.dayOfWeek !== undefined,
  { message: 'dayOfWeek is required for weekly ballots', path: ['dayOfWeek'] },
).refine(
  (d) => d.frequency !== 'MONTHLY' || d.dayOfMonth !== undefined,
  { message: 'dayOfMonth is required for monthly ballots', path: ['dayOfMonth'] },
).refine(
  (d) => d.slotDurationDays > 1 || d.slotEndTime > d.slotStartTime,
  { message: 'End time must be after start time for a one-day slot', path: ['slotEndTime'] },
)

export const updateBallotSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  frequency: z.enum(['ONCE', 'WEEKLY', 'MONTHLY']).optional(),
  buildingIds: z.array(z.string().min(1)).optional(),
  floorIds: z.array(z.string().min(1)).optional(),
  scopeAllBuildings: z.boolean().optional(),
  assetCategoryIds: z.array(z.string().min(1)).optional(),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(28).nullable().optional(),
  registrationWindowHours: z.number().int().min(1).max(24 * 30).optional(),
  slotStartTime: wallClockTime.optional(),
  slotEndTime: wallClockTime.optional(),
  slotLeadDays: z.number().int().min(0).max(90).optional(),
  slotDurationDays: z.number().int().min(1).max(90).optional(),
  autoPromoteWaitlist: z.boolean().optional(),
  allowOutOfOrderPromotion: z.boolean().optional(),
  allowExtraAssetPromotion: z.boolean().optional(),
  preferenceMode: z.enum(['DISABLED', 'OPTIONAL', 'REQUIRED']).optional(),
  allowUnlistedFallback: z.boolean().optional(),
  allocationStrategy: z.enum(['PRIORITY_FIRST', 'MAXIMIZE_PLACEMENTS']).optional(),
  winnerResponse: z.enum(['IMMEDIATE', 'OFFER']).optional(),
  offerWindowHours: z.number().int().min(1).max(168).optional(),
  waitlistCloseHoursBeforeStart: z.number().int().min(0).max(168).optional(),
  weightingEnabled: z.boolean().optional(),
  weightingSource: z.enum(['ORGANISATION', 'BALLOT']).optional(),
  weightIncrement: z.number().min(0).max(5).optional(),
  weightCapStreak: z.number().int().min(1).max(50).optional(),
  weightScope: z.enum(['PER_BALLOT', 'GLOBAL']).optional(),
  status: z.enum(['ACTIVE', 'PAUSED', 'CANCELLED']).optional(),
})

export const enterBallotSchema = z.object({
  preferredBuildingIds: z.array(z.string().min(1)).max(100).default([]),
  allowOtherBuildings: z.boolean().default(true),
}).refine((data) => new Set(data.preferredBuildingIds).size === data.preferredBuildingIds.length, {
  message: 'Choose each building only once', path: ['preferredBuildingIds'],
})

export type CreateBallotInput = z.infer<typeof createBallotSchema>
export type UpdateBallotInput = z.infer<typeof updateBallotSchema>
