-- Enable RLS for all tables
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "budgets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "savings_goals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recurring_transactions" ENABLE ROW LEVEL SECURITY;

-- Policies for profiles
CREATE POLICY "Users can view own profile" ON "profiles" FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON "profiles" FOR UPDATE USING (auth.uid() = id);

-- Policies for accounts
CREATE POLICY "Users can view own accounts" ON "accounts" FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own accounts" ON "accounts" FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own accounts" ON "accounts" FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own accounts" ON "accounts" FOR DELETE USING (auth.uid() = user_id);

-- Policies for categories
CREATE POLICY "Users can view own categories" ON "categories" FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own categories" ON "categories" FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own categories" ON "categories" FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own categories" ON "categories" FOR DELETE USING (auth.uid() = user_id);

-- Policies for transactions
CREATE POLICY "Users can view own transactions" ON "transactions" FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own transactions" ON "transactions" FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own transactions" ON "transactions" FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own transactions" ON "transactions" FOR DELETE USING (auth.uid() = user_id);

-- Policies for budgets
CREATE POLICY "Users can view own budgets" ON "budgets" FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own budgets" ON "budgets" FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own budgets" ON "budgets" FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own budgets" ON "budgets" FOR DELETE USING (auth.uid() = user_id);

-- Policies for savings_goals
CREATE POLICY "Users can view own savings goals" ON "savings_goals" FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own savings goals" ON "savings_goals" FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own savings goals" ON "savings_goals" FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own savings goals" ON "savings_goals" FOR DELETE USING (auth.uid() = user_id);

-- Policies for recurring_transactions
CREATE POLICY "Users can view own recurring transactions" ON "recurring_transactions" FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own recurring transactions" ON "recurring_transactions" FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own recurring transactions" ON "recurring_transactions" FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own recurring transactions" ON "recurring_transactions" FOR DELETE USING (auth.uid() = user_id);

-- Trigger for new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (new.id, new.email);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
