-- 0007: Subscriptions and billing transactions for plan upgrades, renewals, and invoice history.

CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (plan_id IN ('free', 'starter', 'growth', 'business')),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'past_due', 'canceled')),
  provider_id text,
  provider_customer_id text,
  provider_subscription_id text,
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL DEFAULT (now() + interval '1 month'),
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS billing_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (plan_id IN ('free', 'starter', 'growth', 'business')),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  amount_bdt integer NOT NULL CHECK (amount_bdt >= 0),
  currency text NOT NULL DEFAULT 'BDT',
  provider_id text NOT NULL,
  provider_reference text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'canceled')),
  description text NOT NULL,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS billing_transactions_org_created_idx
  ON billing_transactions (organization_id, created_at DESC);

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_transactions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'subscriptions' AND policyname = 'tenant_read_subscriptions'
  ) THEN
    CREATE POLICY tenant_read_subscriptions ON subscriptions
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM organization_members m
          WHERE m.organization_id = subscriptions.organization_id AND m.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'billing_transactions' AND policyname = 'tenant_read_billing_transactions'
  ) THEN
    CREATE POLICY tenant_read_billing_transactions ON billing_transactions
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM organization_members m
          WHERE m.organization_id = billing_transactions.organization_id AND m.user_id = auth.uid()
        )
      );
  END IF;
END $$;
