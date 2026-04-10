# NexusMap — AI Context

## What this project is
NexusMap is a Next.js (App Router) web app that generates and edits mind maps ("Nexus" documents). Users can:
- Generate a mind map from:
  - Text prompts
  - YouTube transcripts
  - PDFs
  - Audio (transcribed with Deepgram)
- Edit the mind map in a React Flow canvas (nodes/edges)
- Use AI micro-actions on nodes (expand node, generate subtitle, Ask AI)
- Export maps (PDF/SVG) which costs credits

The editing experience is a mind map built with `@xyflow/react` (React Flow), with custom node types (`core`, `sub`, `leaf`). Data is stored in Supabase Postgres.

## Tech stack
- **Frontend**: Next.js App Router, React 19, TypeScript, Tailwind
- **Canvas**: `@xyflow/react`
- **Backend**: Next.js route handlers under `src/app/api/*`
- **DB/Auth**: Supabase (Auth + Postgres)
- **Payments**: Stripe Checkout + webhook for credits
- **AI**:
  - Google Gemini (generation)
  - Deepgram (audio transcription)
  - YouTube transcript extraction (`youtube-transcript`)

## Data model (Supabase)
Main tables:
- `public.profiles`
  - `id` (uuid, matches `auth.users.id`)
  - `email`, `full_name`
  - `credits` (integer)
  - Extra columns used by the app (not always reflected in `supabase-schema.sql`):
    - `identity_verified` (boolean)
    - `verification_bonus_claimed` (boolean)
    - `cpf` (string)
- `public.nexus`
  - `id` (uuid)
  - `user_id` (uuid)
  - `title`
  - `react_flow_data` (jsonb) — authoritative mind map state
  - `summary`, `action_items` (optional)

Important runtime note: in the current deployment, RLS may be disabled for `profiles` and `nexus`.

## Credits model
Credits are deducted server-side (admin Supabase client) for:
- Creating maps from prompt/PDF/YouTube/audio (cost depends on size)
- Micro-actions:
  - Expand node (`/api/expand-node`) — 1 credit
  - Generate subtitle (`/api/generate/subtitle`) — 1 credit
  - Ask AI (`/api/ask-node`) — 1 credit
- Export (`/api/export-charge`) — costs credits

Core credit logic lives in `src/lib/credits.ts`:
- `calculatePromptCost`, `calculateMicroActionCost`, etc.
- `checkAndDeductCredits(userId, cost)` does the atomic deduction.

## Key environment variables
Supabase:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

AI:
- `GEMINI_API_KEY`
- `DEEPGRAM_API_KEY`

Stripe:
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

## Key server-side modules
- `src/lib/supabase-server.ts`
  - `createServerSupabase()` — session-based server client (uses cookies)
  - `createAdminClient()` — service role client (bypasses RLS)

- `src/lib/database.ts`
  - CRUD for `public.nexus` including `updateNexusReactFlowData`

- `src/lib/gemini-engine.ts`
  - Shared engine for generating full mind maps (summary/action items + `reactFlowData`)
  - Applies deterministic edge handles + branch colors

## API routes (main)
Map generation:
- `POST /api/process-text` — prompt -> full mind map
- `POST /api/process` — audio -> transcript -> mind map
- `POST /api/generate/youtube` — YouTube -> transcript -> mind map
- `POST /api/generate/pdf` — PDF -> extracted text -> mind map

Mind map micro-actions:
- `POST /api/expand-node`
  - Input: `nodeLabel`, optional `parentLabel`, optional `userPrompt`
  - Output: `children[]` (3 generated child nodes)

- `POST /api/generate/subtitle`
  - Input: node label + root title
  - Output: short subtitle

- `POST /api/ask-node`
  - Input: `nodeLabel`, optional `parentLabel`, `question`, plus extra grounding fields:
    - `rootLabel`
    - `topicLabels[]`
  - Output: `answer` + `children[]` suggestions (not automatically inserted until user confirms)

Profile/identity:
- `POST /api/ensure-profile` — ensures `profiles` row exists
- `POST /api/verify-identity` — sets identity fields + bonus credits

Stripe:
- `POST /api/checkout` — creates Checkout Session for credit packages
- `POST /api/webhooks/stripe` — credits the user on successful payment

Exports:
- `POST /api/export-charge` — deducts credits for export

## Frontend architecture (key files)
- `src/app/workspace/page.tsx`
  - main dashboard: generate maps, show conversions, onboarding modal for verification

- `src/app/nexus/[id]/page.tsx`
  - loads a Nexus document and renders:
    - `MindMapCanvas`
    - `InsightsPanel`
  - handles saving + exporting

- `src/components/dashboard/MindMapCanvas.tsx`
  - authoritative client-side editor:
    - holds `nodes` and `edges` state
    - right-click context menu
    - keyboard shortcuts
    - Ask AI flow UI (answer first, then confirm to generate nodes)

- `src/components/dashboard/NodeToolbarMenu.tsx`
  - node context menu actions:
    - AI Expand
    - Ask AI
    - Generate Subtitle
    - Add child/sibling
    - Style changes
    - Delete

## Known UX behaviors / invariants
- Ask AI is a 2-step flow:
  1) user asks a question -> gets an answer (credit is charged)
  2) user optionally confirms inserting suggested nodes

- Node expansion and subtitle generation are immediate micro-actions (each charges 1 credit).

- Mind map persistence happens by saving `react_flow_data` JSON to `public.nexus`.
