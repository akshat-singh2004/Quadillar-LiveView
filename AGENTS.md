# AGENTS.md
You are working on Quadillar LiveView (`v4.9.x`, Phase B0 Hardened). Binding engineering and claims rules live in `docs/BIBLE.md`.
1. At the start of every session read `docs/BIBLE.md` Sections 0–4, then the sections relevant to the task.
2. List the rule IDs your change touches. Obey Section 3 (stop-ship rules) and Section 4 (banned claims policy).
3. Never invent engineering standards, clauses, thresholds, legal citations, or numbers: add `TODO-VERIFY` and ask the founder.
4. Stop and ask before: weakening security/RLS, enabling `MONEY_ACTIONS` or `ENGINEERING_ACTIVE_MODULES`, destructive migrations, adding AI/data vendors, or deciding any item in Section 21.
5. Every security, auth, money, or evidence change must ship with negative (denied) tests, a captured migration file in `supabase/migrations/` (no dashboard-only SQL), and a rollback note.
6. Explain consequences to the founder in plain language first; never ask for secrets, keys, or passwords in chat.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
