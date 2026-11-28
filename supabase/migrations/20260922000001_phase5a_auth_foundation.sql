-- -----------------------------------------------------------------------------
-- AutoVault Phase 5A: Auth Foundation Migration
-- -----------------------------------------------------------------------------

-- 1. Enforce foreign key from public.users to auth.users
-- This ensures that any user in our application database corresponds to a valid
-- authenticated identity in Supabase Auth.
ALTER TABLE public.users
  ADD CONSTRAINT fk_public_users_auth_users
  FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. Identity Synchronization Trigger Function
-- Automatically creates a corresponding public.users record whenever a new
-- user is created in Supabase Auth.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
DECLARE
  sanitized_role text;
BEGIN
  -- Extract and sanitize the role from user metadata
  sanitized_role := NEW.raw_user_meta_data->>'role';
  
  -- Strictly default to 'staff' if the role is not 'owner' or 'staff', or if it's NULL
  IF sanitized_role IS NULL OR sanitized_role NOT IN ('owner', 'staff') THEN
    sanitized_role := 'staff';
  END IF;

  -- Insert the synchronized user record into public.users
  INSERT INTO public.users (
    id,
    username,
    password_hash,
    legacy_hash,
    role,
    is_active
  ) VALUES (
    NEW.id,
    COALESCE(NEW.email, NEW.raw_user_meta_data->>'username', NEW.id::text),
    'supabase_auth_managed', -- Phase 5A transitional bridge data due to NOT NULL constraint (to be removed in Phase 5E)
    false,
    sanitized_role,
    true
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Identity Synchronization Trigger
-- Attach the trigger function to listen on AFTER INSERT ON auth.users
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
