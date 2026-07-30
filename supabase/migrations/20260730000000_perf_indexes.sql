-- Performance indexes for hot query paths (2026-07-30). Idempotent.
-- These back the queries the app runs most: opening a chat, listing a doer's
-- bids, and loading a user's conversations.

-- Chat: messages fetched by conversation, ordered by time (ChatRoom + Chats).
CREATE INDEX IF NOT EXISTS idx_messages_conv_created
  ON public.messages (conversation_id, created_at);

-- MyBids: a doer's own bids. (The UNIQUE(task_id,doer_id) index already covers
-- lookups by task_id, but not by doer_id alone.)
CREATE INDEX IF NOT EXISTS idx_bids_doer
  ON public.bids (doer_id);

-- Chats list: conversations where the user is either participant.
CREATE INDEX IF NOT EXISTS idx_conversations_asker
  ON public.conversations (asker_id);
CREATE INDEX IF NOT EXISTS idx_conversations_doer
  ON public.conversations (doer_id);
