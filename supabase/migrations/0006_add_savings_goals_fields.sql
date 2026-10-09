ALTER TABLE "savings_goals" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;