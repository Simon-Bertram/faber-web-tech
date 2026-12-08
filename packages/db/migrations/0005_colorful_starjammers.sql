CREATE TABLE `ai_questionnaire_leads` (
	`ai_recommendation_strategy` text NOT NULL,
	`bottleneck` text NOT NULL,
	`contacted` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`email` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`manual_task` text NOT NULL,
	`software_used` text NOT NULL
);
