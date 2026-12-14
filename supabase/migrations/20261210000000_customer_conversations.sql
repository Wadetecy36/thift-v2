
-- THRIFTED customer conversations
-- Adds conversation storage without changing existing tables or policies.

CREATE TABLE public.customer_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL DEFAULT 'whatsapp'
    CHECK (channel IN ('whatsapp')),
  customer_jid text NOT NULL,
  customer_phone text,
  customer_name text,
  listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'closed')),
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX customer_conversations_jid_idx
  ON public.customer_conversations(customer_jid);

CREATE INDEX customer_conversations_status_idx
  ON public.customer_conversations(status);

CREATE INDEX customer_conversations_listing_idx
  ON public.customer_conversations(listing_id);

CREATE TABLE public.conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL
    REFERENCES public.customer_conversations(id) ON DELETE CASCADE,
  direction text NOT NULL
    CHECK (direction IN ('inbound', 'outbound')),
  external_message_id text,
  sender_jid text,
  body text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX conversation_messages_conversation_idx
  ON public.conversation_messages(conversation_id, sent_at);

CREATE UNIQUE INDEX conversation_messages_external_id_idx
  ON public.conversation_messages(external_message_id)
  WHERE external_message_id IS NOT NULL;

-- Restrict access through RLS.
ALTER TABLE public.customer_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_conversations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages FORCE ROW LEVEL SECURITY;

-- Only active Firebase-authenticated administrators can access conversations.
CREATE POLICY "Active admins manage customer conversations"
ON public.customer_conversations
FOR ALL
TO authenticated
USING (
  public.is_thrifted_firebase_jwt() IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.admin_users a
    WHERE a.firebase_uid = auth.jwt()->>'sub'
      AND a.is_active IS TRUE
  )
)
WITH CHECK (
  public.is_thrifted_firebase_jwt() IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.admin_users a
    WHERE a.firebase_uid = auth.jwt()->>'sub'
      AND a.is_active IS TRUE
  )
);

CREATE POLICY "Active admins manage conversation messages"
ON public.conversation_messages
FOR ALL
TO authenticated
USING (
  public.is_thrifted_firebase_jwt() IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.admin_users a
    WHERE a.firebase_uid = auth.jwt()->>'sub'
      AND a.is_active IS TRUE
  )
)
WITH CHECK (
  public.is_thrifted_firebase_jwt() IS TRUE
  AND EXISTS (
    SELECT 1
    FROM public.admin_users a
    WHERE a.firebase_uid = auth.jwt()->>'sub'
      AND a.is_active IS TRUE
  )
);

-- No public or anonymous access.
REVOKE ALL ON public.customer_conversations FROM PUBLIC, anon;
REVOKE ALL ON public.conversation_messages FROM PUBLIC, anon;

