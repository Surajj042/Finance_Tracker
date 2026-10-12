-- Migration 0008: Update handle_new_user trigger to populate default categories on user creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  -- Insert profile if not exists
  INSERT INTO public.profiles (id, email)
  VALUES (new.id, new.email)
  ON CONFLICT (id) DO UPDATE 
  SET email = EXCLUDED.email;

  -- Insert default categories for the new user
  INSERT INTO public.categories (user_id, name, type, icon, color)
  VALUES
    -- Income categories
    (new.id, 'Salary & Wages', 'income', 'Briefcase', '#10B981'),
    (new.id, 'Investments & Dividends', 'income', 'TrendingUp', '#8B5CF6'),
    (new.id, 'Freelance & Extra', 'income', 'DollarSign', '#06B6D4'),
    (new.id, 'Other Income', 'income', 'Wallet', '#14B8A6'),
    -- Expense categories
    (new.id, 'Housing & Rent', 'expense', 'Home', '#2563FF'),
    (new.id, 'Groceries & Food', 'expense', 'Coffee', '#38BDF8'),
    (new.id, 'Dining & Drinks', 'expense', 'Utensils', '#F59E0B'),
    (new.id, 'Transportation', 'expense', 'Car', '#818CF8'),
    (new.id, 'Utilities & Bills', 'expense', 'Zap', '#34D399'),
    (new.id, 'Shopping', 'expense', 'ShoppingBag', '#F472B6'),
    (new.id, 'Entertainment', 'expense', 'Film', '#A855F7'),
    (new.id, 'Health & Wellness', 'expense', 'HeartPulse', '#EC4899')
  ON CONFLICT DO NOTHING;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
