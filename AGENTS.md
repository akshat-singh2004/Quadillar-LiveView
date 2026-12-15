# AGENTS.md
You are working on Quadillar LiveView (`v4.9.x`, Phase B0 Hardened). Binding engineering and claims rules live in `docs/BIBLE.md`.
1. At the start of every session read `docs/BIBLE.md` Sections 0–4, then the sections relevant to the task.
2. List the rule IDs your change touches. Obey Section 3 (stop-ship rules) and Section 4 (banned claims policy).
3. Never invent engineering standards, clauses, thresholds, legal citations, or numbers: add `TODO-VERIFY` and ask the founder.
4. Stop and ask before: weakening security/RLS, enabling `MONEY_ACTIONS` or `ENGINEERING_ACTIVE_MODULES`, destructive migrations, adding AI/data vendors, or deciding any item in Section 21.
5. Every security, auth, money, or evidence change must ship with negative (denied) tests, a captured migration file in `supabase/migrations/` (no dashboard-only SQL), and a rollback note.
6. Explain consequences to the founder in plain language first; never ask for secrets, keys, or passwords in chat.
