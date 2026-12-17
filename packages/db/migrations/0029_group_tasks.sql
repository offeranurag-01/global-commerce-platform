-- Group CEO task inbox (contract group-status/1, shared with VideoAdda, GameHub and APNAYAN).
-- Instructions from the group level to BuySense agents, with acceptance, outcome and evidence.
-- A task is only 'done' with evidence attached. No personal data goes here.
CREATE TABLE group_tasks (
  id text PRIMARY KEY,
  agent text NOT NULL,
  title text NOT NULL,
  instruction text NOT NULL,
  kpi text,
  due_at timestamptz,
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','accepted','rejected','in_progress','done','failed','cancelled')),
  response text,
  outcome text,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text NOT NULL DEFAULT 'group_ceo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX group_tasks_status ON group_tasks (status, updated_at);
