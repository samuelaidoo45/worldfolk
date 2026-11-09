CREATE TABLE `map_transition_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`player_id` text NOT NULL,
	`review_id` text NOT NULL,
	`claim_id` text NOT NULL,
	`plan_sha256` text NOT NULL,
	`receipt_json` text NOT NULL,
	`receipt_sha256` text NOT NULL,
	`applied_revision` integer NOT NULL,
	`reversed_transition_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `map_receipts_review_unique` ON `map_transition_receipts` (`review_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `map_receipts_claim_unique` ON `map_transition_receipts` (`claim_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `map_receipts_reversal_unique` ON `map_transition_receipts` (`reversed_transition_id`);--> statement-breakpoint
CREATE INDEX `map_receipts_player_created` ON `map_transition_receipts` (`player_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `map_transition_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`player_id` text NOT NULL,
	`review_sha256` text NOT NULL,
	`state_sha256` text NOT NULL,
	`from_map_id` text NOT NULL,
	`from_source_sha256` text NOT NULL,
	`to_map_id` text NOT NULL,
	`to_source_sha256` text NOT NULL,
	`reverses_transition_id` text,
	`recovery_choice_sha256` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`approved_by` text,
	`approved_at` integer DEFAULT 0 NOT NULL,
	`expires_at` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `map_reviews_player_status` ON `map_transition_reviews` (`player_id`,`status`);