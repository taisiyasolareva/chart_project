## Security & Authentication Plan

This document describes how to harden the Relationship Chart app as a **fully private, invite‑only** application, with a focus on **email-based authentication**, **database row‑level security**, and **abuse prevention**.

---

## 1. Goals

- **No public access**: Nobody (including anonymous visitors) can read or write anything unless explicitly approved.
- **Invite‑only access**: Only authenticated users that you mark as approved can read or write nodes/edges.
- **Support an admin role**: Admins (starting with you) can moderate content and manage who gets access.
- **Minimize complexity**: Use Supabase’s built‑in Auth and RLS instead of custom auth servers.

---

## 2. Auth Model

- **Provider**: Supabase Auth.
- **Primary flow**: Email‑based sign‑in (magic link or email+password, depending on preference).
- **Optional providers**: OAuth (GitHub, Google, etc.) can be added later; not required initially.
- **Session storage**: Supabase JS client manages the session in the browser; Next.js components access it via the existing `supabase` client.

Recommended starting point:

- Enable **email magic link sign‑in** (passwordless) in Supabase → Auth → Providers → Email.
- Allow sign‑ups if you want, but **gate all access** (even read) behind an “approved users” table (see below).

---

## 3. Roles & Permissions

High‑level roles:

- **Anonymous user**
  - Cannot read anything.
  - Cannot insert, update, or delete anything.
- **Authenticated but not approved user**
  - Can sign in but still cannot read/write until you approve them.
- **Approved user**
  - Can **read** nodes and edges.
  - Can **insert** nodes and edges.
  - Can **update/delete** only their own content (optional, see below).
- **Admin**
  - Is always an approved user.
  - Can insert, update, and delete **any** nodes/edges.
  - Can mark items as approved or remove abusive content.
  - Can approve or revoke other users’ access.

Implementation approach:

- Use `auth.uid()` in RLS policies to tie rows to users.
- Add a `user_roles` table keyed by `auth.uid()` to store `role` and whether the user is approved.

---

## 4. Database Changes

### 4.1 Add ownership & moderation fields

In Supabase SQL editor, extend `nodes` and `edges`:

```sql
ALTER TABLE nodes
  ADD COLUMN user_id UUID REFERENCES auth.users(id),
  ADD COLUMN approved BOOLEAN DEFAULT TRUE;

ALTER TABLE edges
  ADD COLUMN user_id UUID REFERENCES auth.users(id),
  ADD COLUMN approved BOOLEAN DEFAULT TRUE;
```

Notes:

- `user_id` is the Supabase Auth user ID (`auth.uid()`).
- `approved` lets you implement a moderation flow later (e.g. only show `approved = TRUE` to everyone).

### 4.2 Roles / approvals table

```sql
CREATE TABLE user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer',  -- 'viewer' or 'admin'
  approved BOOLEAN NOT NULL DEFAULT FALSE
);
```

Seed yourself as an approved admin:

```sql
INSERT INTO user_roles (user_id, role, approved)
VALUES ('YOUR_AUTH_USER_ID', 'admin', TRUE);
```

---

## 5. Row Level Security (RLS) Policies

First, **remove** the current “public read/insert/update/delete” policies, so anonymous access is impossible.

### 5.1 Read policies (invite‑only)

```sql
-- Only approved users can read nodes
CREATE POLICY "Approved users read nodes"
  ON nodes
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );

-- Only approved users can read edges
CREATE POLICY "Approved users read edges"
  ON edges
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );
```

### 5.2 Insert policies

```sql
-- Only approved users can insert nodes/edges; rows are tagged with their user_id
CREATE POLICY "Approved users insert nodes"
  ON nodes
  FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );

CREATE POLICY "Approved users insert edges"
  ON edges
  FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );
```

You can enforce setting `user_id` in the insert trigger or from the client:

```sql
ALTER TABLE nodes
  ALTER COLUMN user_id SET DEFAULT auth.uid();

ALTER TABLE edges
  ALTER COLUMN user_id SET DEFAULT auth.uid();
```

### 5.3 Update/Delete policies

Option A (simple): only approved users can edit/delete their own rows.

```sql
CREATE POLICY "Approved users update own nodes"
  ON nodes
  FOR UPDATE
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );

CREATE POLICY "Approved users delete own nodes"
  ON nodes
  FOR DELETE
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );

CREATE POLICY "Approved users update own edges"
  ON edges
  FOR UPDATE
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );

CREATE POLICY "Approved users delete own edges"
  ON edges
  FOR DELETE
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.approved = TRUE
    )
  );
```

Option B (with admins): allow admins to change anything.

```sql
CREATE POLICY "Admins manage all nodes"
  ON nodes
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Admins manage all edges"
  ON edges
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'admin'
    )
  );
```

---

## 6. Frontend Auth Flow (Next.js)

### 6.1 UI pieces

Add simple components:

- `LoginForm`:
  - Email input + “Send magic link” button using `supabase.auth.signInWithOtp({ email })`.
- `LogoutButton`:
  - Calls `supabase.auth.signOut()`.
- Optional: `AccountMenu` showing the current user’s email and a logout button.

These can be rendered in `layout.tsx` or as an overlay on top of the graph.

### 6.2 Protect write forms

Update `AddNodeForm` and `AddEdgeForm` to:

- Check if a user is logged in (via `supabase.auth.getUser()` or an auth context).
- If **not** logged in:
  - Disable the form or show a message like “Sign in to add nodes and connections”.
- If logged in:
  - Allow submit; server‑side RLS will still enforce the rules.

On the client, when inserting:

- You no longer need to send `user_id` manually if you use `DEFAULT auth.uid()` in the DB.
- Just insert `label`, `type`, and relationship fields as before.

---

## 7. Rate Limiting & Abuse Mitigation

Even with auth, users can spam. Consider:

- **Per‑user rate limiting**:
  - Use Supabase Edge Functions or database constraints to limit inserts, e.g. max N nodes per user per minute.
- **Content filters**:
  - Add simple checks in the frontend (e.g. minimum length, disallow empty labels).
  - Optionally add a moderation queue using the `approved` flag, so new content is hidden until an admin approves it.

Example basic constraint (soft protection):

```sql
-- Example: limit total nodes per user (very simple cap)
ALTER TABLE nodes
  ADD CONSTRAINT max_nodes_per_user
  CHECK (
    user_id IS NULL
    OR (
      (SELECT COUNT(*) FROM nodes n2 WHERE n2.user_id = user_id) < 1000
    )
  );
```

For more flexible per‑minute limits, prefer Edge Functions and custom logic.

---

## 8. Environment & Secrets

- Keep `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` and Vercel environment variables (already covered in `DOCUMENTATION.md`).
- Do **not** expose the **service role key** to the browser; it must only live in secure backend contexts (e.g. Edge Functions).
- When adding future admin tools that need elevated privileges, build them as Supabase Edge Functions using the service role key, and call them from the frontend.

---

## 9. Rollout Steps

1. **Enable email Auth** in Supabase (email magic link recommended).
2. **Add DB columns** (`user_id`, `approved`) and the `user_roles` table.
3. **Tighten RLS**: remove old “public read/insert/update/delete” policies and add the new invite‑only ones above.
4. **Seed yourself as admin** in `user_roles` with `approved = TRUE`.
5. **Add login/logout UI** in Next.js.
6. **Test access**:
   - Anonymous: cannot read or write anything.
   - Logged‑in but not approved: signed in but still cannot read/write.
   - Approved viewer: can see the graph and manage their own content.
   - Admin: can moderate all content.
7. **Gate forms** (`AddNodeForm`, `AddEdgeForm`) and any future admin tools behind “user must be logged in AND approved”.
8. **Monitor** usage and tweak rate limits and moderation as needed.

