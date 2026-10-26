-- Enable RLS and add isolation policies for dashboard_layouts
ALTER TABLE "dashboard_layouts" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own dashboard layouts" ON "dashboard_layouts" 
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own dashboard layouts" ON "dashboard_layouts" 
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own dashboard layouts" ON "dashboard_layouts" 
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own dashboard layouts" ON "dashboard_layouts" 
  FOR DELETE USING (auth.uid() = user_id);

-- Enable RLS and add isolation policies for recurring_executions
ALTER TABLE "recurring_executions" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own recurring executions" ON "recurring_executions" 
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "recurring_transactions" 
      WHERE "recurring_transactions"."id" = "recurring_executions"."recurring_id" 
      AND "recurring_transactions"."user_id" = auth.uid()
    )
  );

CREATE POLICY "Users can insert own recurring executions" ON "recurring_executions" 
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM "recurring_transactions" 
      WHERE "recurring_transactions"."id" = "recurring_executions"."recurring_id" 
      AND "recurring_transactions"."user_id" = auth.uid()
    )
  );

CREATE POLICY "Users can update own recurring executions" ON "recurring_executions" 
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM "recurring_transactions" 
      WHERE "recurring_transactions"."id" = "recurring_executions"."recurring_id" 
      AND "recurring_transactions"."user_id" = auth.uid()
    )
  );

CREATE POLICY "Users can delete own recurring executions" ON "recurring_executions" 
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM "recurring_transactions" 
      WHERE "recurring_transactions"."id" = "recurring_executions"."recurring_id" 
      AND "recurring_transactions"."user_id" = auth.uid()
    )
  );
