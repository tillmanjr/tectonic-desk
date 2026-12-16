CREATE TABLE "event_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"lineage" text NOT NULL,
	"source" text NOT NULL,
	"merged_from" text,
	"superseded_updated" timestamp with time zone NOT NULL,
	"by_updated" timestamp with time zone NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"time" timestamp with time zone NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"depth_km" double precision,
	"mag" double precision,
	"mag_type" text,
	"status" text,
	CONSTRAINT "event_revisions_source_check" CHECK ("event_revisions"."source" in ('feed', 'detail', 'backfill', 'reread'))
);
--> statement-breakpoint
CREATE INDEX "event_revisions_event_idx" ON "event_revisions" USING btree ("event_id","by_updated");