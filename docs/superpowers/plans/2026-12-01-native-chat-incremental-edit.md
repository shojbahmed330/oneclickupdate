# Native Chat + Incremental Theme Edit — Implementation Plan

> For the agentic worker: execute inline (this session). Steps are checkboxes.

**Goal:** Make the Studio chat the single workspace for native apps, and make a
follow-up prompt a targeted change instead of a new app. First change type:
theme colour (the shopping-app "dark navy blue" case).

**Architecture:** A native project gets its own chat panel in the Studio. The
panel reads/writes `chat_messages`, starts a `native-agent` edit run, and polls
the run/build. The edit endpoint sends the model **no project code** for a
colour change: it updates the spec seed colour and `lib/app/theme.dart`
deterministically, then triggers a rebuild. Larger edits will use a change
planner that receives the spec, a file index, and only the relevant files.

**Tech Stack:** React/TypeScript Studio, Supabase Edge (Deno), Postgres,
GitHub Actions Flutter build.

**Spec:** this plan (design agreed in conversation 2026-12-01).

## Global Constraints

- Never send the whole project to a model.
- Every change is a patch on the existing project; no full regeneration for an
  edit.
- Theme edits are deterministic: no model call.
- Only `lib/app/theme.dart` and the spec change for a colour edit.
- APK rebuild is automatic after the edit.
- Native chat must show: user prompt, assistant status, build phase, APK link.

## Tasks

### Task 1: Theme edit endpoint

**Files:**
- Create: `supabase/functions/native-agent/edit.ts`
- Modify: `supabase/functions/native-agent/index.ts`
- Test: `supabase/functions/native-agent/edit.test.ts`

**Interfaces:**
- `parseColor(prompt: string): string | null` returns `#RRGGBB`.
- `applyThemeEdit(admin, { projectId, userId, prompt, spec, supabaseUrl, internalSecret }): Promise<{ runId: string; seedColor: string; changedFiles: string[] }>`

- [ ] Parse colour names/hex; test "dark navy blue" and "#0A1F44".
- [ ] Load spec + files, update seed colour and `theme.dart`.
- [ ] Create run, post chat messages, trigger build.
- [ ] Reject non-colour edits with a clear 422.

### Task 2: Native chat panel

**Files:**
- Create: `src/components/native/NativeChatPanel.tsx`
- Create: `src/components/native/NativeStatusCard.tsx`
- Create: `src/hooks/useNativeRun.ts`
- Modify: `src/lib/native/api.ts`
- Modify: `src/pages/BuilderV2.tsx`

- [ ] `startNativeEdit(projectId, prompt)` posts `{mode:"edit"}`.
- [ ] Chat panel fetches `chat_messages`, polls the latest run/build/steps.
- [ ] Status card shows phase, latest build step, repair, APK download.
- [ ] BuilderV2 renders the native panel for native projects.

### Task 3: Web/Native choice

**Files:**
- Create: `src/components/native/NativeStartBox.tsx`
- Modify: `src/pages/BuilderV2.tsx`

- [ ] Empty project shows a Web app / Native APK switch.
- [ ] Native choice sends the prompt to `native-agent` generate and shows the
  native panel immediately.

### Task 4: Verify

- [ ] `npm run build` / TypeScript check.
- [ ] Deploy `native-agent`.
- [ ] In the Studio, on the generated native project, send "make the colour
  dark navy blue": only theme.dart + spec change, new APK builds.
- [ ] Install/download the APK; report SHA256 and commit.

## Review Focus

- Colour words that are not theme changes ("the blue button on the stats
  screen") must not be treated as a global theme edit once screen edits land.
- A chat message sent while a build is active must not start a second run.
- The native panel must show server-posted messages after reload.
- No model context may include android/, secrets, or the whole project.
