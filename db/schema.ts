import { integer, real, sqliteTable, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const players = sqliteTable("players", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  avatar: text("avatar").notNull().default("🧑🏾"),
  placeId: text("place_id").notNull().default("home"),
  posLng: real("pos_lng"),
  posLat: real("pos_lat"),
  heading: integer("heading").notNull().default(0),
  driving: integer("driving").notNull().default(0),
  lastMoveAt: integer("last_move_at").notNull().default(0),
  sessionToken: text("session_token"),
  sessionExpiresAt: integer("session_expires_at").notNull().default(0),
  lifeJson: text("life_json").notNull().default("{}"),
  revision: integer("revision").notNull().default(0),
  money: integer("money").notNull().default(120),
  energy: integer("energy").notNull().default(80),
  hunger: integer("hunger").notNull().default(80),
  fun: integer("fun").notNull().default(70),
  social: integer("social").notNull().default(65),
  hygiene: integer("hygiene").notNull().default(80),
  xp: integer("xp").notNull().default(0),
  day: integer("day").notNull().default(1),
  minute: integer("minute").notNull().default(480),
  homeTier: integer("home_tier").notNull().default(0),
  job: text("job").notNull().default("Finding my way"),
  jobsDone: integer("jobs_done").notNull().default(0),
  chatsSent: integer("chats_sent").notNull().default(0),
  visits: integer("visits").notNull().default(0),
  lastActionAt: integer("last_action_at").notNull().default(0),
  lastChatAt: integer("last_chat_at").notNull().default(0),
  lastSeenAt: integer("last_seen_at").notNull().default(0),
  createdAt: integer("created_at").notNull().default(0),
}, table => [uniqueIndex("players_session_token_unique").on(table.sessionToken),index("players_presence").on(table.lastSeenAt,table.sessionExpiresAt)]);

export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  playerId: text("player_id").notNull().references(() => players.id),
  channel: text("channel").notNull(),
  body: text("body").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const propertyInvites = sqliteTable("property_invites", {
  id: text("id").primaryKey(),
  propertyId: text("property_id").notNull(),
  ownerId: text("owner_id").notNull().references(() => players.id),
  codeHash: text("code_hash").notNull(),
  guestId: text("guest_id"),
  expiresAt: integer("expires_at").notNull(),
}, table => [uniqueIndex("property_invites_code_unique").on(table.codeHash),index("property_invites_property_guest").on(table.propertyId,table.guestId),index("property_invites_owner_expiry").on(table.ownerId,table.expiresAt)]);

export const voiceSessions = sqliteTable('voice_sessions', {
  playerId: text('player_id').primaryKey().references(() => players.id),
  sessionId: text('session_id').notNull(),
  roomId: text('room_id').notNull().default('city'),
  lastSeen: integer('last_seen').notNull(),
  lastSignal: integer('last_signal').notNull().default(0),
}, table => [index('voice_sessions_room').on(table.roomId,table.lastSeen),index('voice_sessions_id').on(table.sessionId)]);
export const voiceSignals = sqliteTable('voice_signals', {
  id: integer('id').primaryKey({autoIncrement:true}),
  fromSession: text('from_session').notNull(),
  toSession: text('to_session').notNull(),
  payload: text('payload').notNull(),
  createdAt: integer('created_at').notNull(),
}, table => [index('voice_signals_recipient').on(table.toSession,table.id),index('voice_signals_expiry').on(table.createdAt)]);

export const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  playerId: text('player_id').notNull().references(() => players.id),
  username: text('username').notNull(),
  passwordHash: text('password_hash').notNull(),
  recoveryHash: text('recovery_hash').notNull(),
  createdAt: integer('created_at').notNull(),
}, table => [uniqueIndex('accounts_username_unique').on(table.username),uniqueIndex('accounts_player_unique').on(table.playerId)]);
export const authRateLimits = sqliteTable('auth_rate_limits', {
  bucket: text('bucket').primaryKey(),
  count: integer('count').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('auth_rate_expiry').on(table.expiresAt)]);

export const friendships = sqliteTable('friendships', {
 id: text('id').primaryKey(),
 playerA: text('player_a').notNull().references(() => players.id),
 playerB: text('player_b').notNull().references(() => players.id),
 requestedBy: text('requested_by').notNull(),
 status: text('status').notNull().default('pending'),
 createdAt: integer('created_at').notNull(),
}, t => [uniqueIndex('friendships_pair').on(t.playerA,t.playerB),index('friendships_b').on(t.playerB)]);
export const friendCalls = sqliteTable('friend_calls', {
 id: text('id').primaryKey(),
 caller: text('caller').notNull().references(() => players.id),
 callee: text('callee').notNull().references(() => players.id),
 status: text('status').notNull().default('ringing'),
 createdAt: integer('created_at').notNull(),
 expiresAt: integer('expires_at').notNull(),
}, t => [index('friend_calls_caller').on(t.caller,t.expiresAt),index('friend_calls_callee').on(t.callee,t.expiresAt)]);

export const playerProfiles = sqliteTable('player_profiles', {
 playerId:text('player_id').primaryKey().references(()=>players.id),
 bio:text('bio').notNull().default(''), socialJson:text('social_json').notNull().default('{}'),
 photoKey:text('photo_key'),updatedAt:integer('updated_at').notNull().default(0),
});
export const adCampaigns=sqliteTable('ad_campaigns',{
 id:text('id').primaryKey(),playerId:text('player_id').notNull().references(()=>players.id),
 brand:text('brand').notNull(),headline:text('headline').notNull(),detail:text('detail').notNull(),url:text('url').notNull().default(''),
 color:text('color').notNull(),audience:text('audience').notNull(),status:text('status').notNull().default('active'),
 amountMinor:integer('amount_minor').notNull().default(0),durationHours:integer('duration_hours').notNull().default(24),
 contact:text('contact').notNull().default(''),paymentReference:text('payment_reference').notNull().default(''),reviewNote:text('review_note').notNull().default(''),
 approvedAt:integer('approved_at').notNull().default(0),approvedBy:text('approved_by'),paymentConfirmedAt:integer('payment_confirmed_at').notNull().default(0),paymentConfirmedBy:text('payment_confirmed_by'),publishedAt:integer('published_at').notNull().default(0),
 createdAt:integer('created_at').notNull(),expiresAt:integer('expires_at').notNull(),
},t=>[index('ads_live').on(t.status,t.expiresAt),index('ads_owner').on(t.playerId,t.createdAt)]);
export const adReports=sqliteTable('ad_reports',{
 campaignId:text('campaign_id').notNull().references(()=>adCampaigns.id),playerId:text('player_id').notNull().references(()=>players.id),
 reason:text('reason').notNull(),createdAt:integer('created_at').notNull(),
},t=>[uniqueIndex('ad_report_unique').on(t.campaignId,t.playerId)]);

export const platformAdmins=sqliteTable('platform_admins',{
 playerId:text('player_id').primaryKey().references(()=>players.id),createdAt:integer('created_at').notNull(),
});
export const adEvents=sqliteTable('ad_events',{
 id:text('id').primaryKey(),campaignId:text('campaign_id').notNull().references(()=>adCampaigns.id),
 actorId:text('actor_id').notNull().references(()=>players.id),action:text('action').notNull(),createdAt:integer('created_at').notNull(),
},t=>[index('ad_events_campaign').on(t.campaignId,t.createdAt)]);

// Maintainer-controlled map reviews. No game endpoint creates or approves them.
// Store evidence/state hashes, never full saved lives, passwords or sessions.
export const mapTransitionReviews=sqliteTable('map_transition_reviews',{
  id:text('id').primaryKey(),
  playerId:text('player_id').notNull().references(()=>players.id,{onDelete:'cascade'}),
  reviewSha256:text('review_sha256').notNull(),stateSha256:text('state_sha256').notNull(),
  fromMapId:text('from_map_id').notNull(),fromSourceSha256:text('from_source_sha256').notNull(),
  toMapId:text('to_map_id').notNull(),toSourceSha256:text('to_source_sha256').notNull(),
  reversesTransitionId:text('reverses_transition_id'),recoveryChoiceSha256:text('recovery_choice_sha256'),
  status:text('status').notNull().default('pending'),approvedBy:text('approved_by'),
  approvedAt:integer('approved_at').notNull().default(0),expiresAt:integer('expires_at').notNull().default(0),
},t=>[index('map_reviews_player_status').on(t.playerId,t.status)]);

export const mapTransitionReceipts=sqliteTable('map_transition_receipts',{
  id:text('id').primaryKey(),
  playerId:text('player_id').notNull().references(()=>players.id,{onDelete:'cascade'}),
  reviewId:text('review_id').notNull(),claimId:text('claim_id').notNull(),
  planSha256:text('plan_sha256').notNull(),receiptJson:text('receipt_json').notNull(),receiptSha256:text('receipt_sha256').notNull(),
  appliedRevision:integer('applied_revision').notNull(),reversedTransitionId:text('reversed_transition_id'),createdAt:integer('created_at').notNull(),
},t=>[uniqueIndex('map_receipts_review_unique').on(t.reviewId),uniqueIndex('map_receipts_claim_unique').on(t.claimId),
  uniqueIndex('map_receipts_reversal_unique').on(t.reversedTransitionId),index('map_receipts_player_created').on(t.playerId,t.createdAt)]);
