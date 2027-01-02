# HBG Orchestration — Phase 2

**Status:** In progress. This document records verified integration boundaries and the first bounded implementation slice.
**Working branch:** `hbg/ui-rebuild-real`
**Baseline:** Phase 1 closeout `15c698989c72dfe4144006b416851f74ac733d6f`
**Current work must be revalidated against the branch HEAD before further implementation.**

## 1. Phase 2 objective

HBG CORE coordinates requests across independent HBG applications without absorbing their domain logic, data ownership, visual identity, or security boundaries.

HBG CORE is a dispatcher and coordination layer. It is not an authority issuer. Capability metadata supports discovery and lazy module activation; it does not authorize execution. The target module remains responsible for domain behavior and result truth.

## 2. Current request architecture

### Client-side

`LINGUA / UI / AI tool / workflow → HBG CORE dispatch → capability lookup (lazy module hint) → registered module handler → structured result → lifecycle event`

- `HBG_ACTION_NAMES` is the typed action vocabulary.
- `HBGCapabilityRegistry` is the discoverability catalog.
- Actual handlers are registered by the owning module while mounted.
- `HBGRequestProcessor` queues bounded requests while lazy modules mount, then executes the registered handler.
- `dispatchAction` emits requested/succeeded/failed lifecycle events.
- A catalog entry or successful module navigation is not proof that a requested domain operation succeeded.
- The module handler's result is the completion signal.

### Server-side

The server Mediator is a separate bounded planner for `core.chat`, `instinto.songwriter`, and `registry.read`. It checks a server-derived permission context and then delegates to existing server services. It does not dispatch client HBG CORE actions and is not yet a universal server-side module orchestrator.

The normal `/api/core/chat` route remains a separate conversation endpoint. It does not execute HBG CORE tools. The INSTINTO remote songwriter route also remains separate. Do not redirect these paths through the Mediator without a dedicated compatibility, provider-cost, permission, and client-contract review.

## 3. Canonical LINGUA-to-HBG action contract

A shared pure mapper now lives in `artifacts/universo-hbg/src/core/voiceActionContract.ts`.

Responsibilities:
- Translate LINGUA music intents into stable HBG CORE action names and payloads.
- Keep translation separate from authorization and execution.
- Be reused by the normal voice executor, Terminador's music action adapter, and Terminador plan labels.
- Return no dispatch request for informational, clarification, or protected-development intents.

The mapper does not grant access. All mapped actions still pass through HBG CORE's normal dispatch and owning module handler.

Terminador preserves its previous narrower execution boundary: direct library scans and generic music searches remain blocked from Terminador's generic action path. Its verified track-play flow continues to search first, select an unambiguous result with a valid ID, and only then dispatch `music.playTrack`.

## 4. AI tool catalog alignment

The AI tool catalog is generated from enabled capabilities. Parameter schemas must match the action dispatcher validation contract.

The `music.favorite` tool already exposed its optional `id` and `mode` parameters at the Phase 1 baseline. Phase 2 adds a regression test to preserve that schema. Its existing confirmation requirement remains enforced by the AI tool dispatcher. Playlist mutations continue to require confirmation; invalid payloads remain rejected before dispatch.

The device-local `music.scanLibrary` action remains outside the AI capability catalog. It is not exposed to a model simply because it exists in the typed action vocabulary or the VIBRA handler registry.

Public AI navigation remains restricted to `universo`, `instinto`, and `vibra`. Terminador remains behind the Shell's OWNER session gate and is not an AI navigation target.

## 5. Application ownership and memory boundaries

| Owner | Responsibility | Phase 2 rule |
|---|---|---|
| HBG CORE | Dispatch, shared context, event lifecycle, local core memory | Coordinate through stable action/event contracts; do not own module internals. |
| VIBRA PRO | Audio, playback, library, playlists and DJ runtime | Owns music execution. AUTO DJ continues to reuse the VIBRA runtime. |
| INSTINTO | Creative content and learning profile | Preserve its local project/content store; share only explicit, approved learning context. |
| TERMINADOR | OWNER administration/development and its local memory | Keep OWNER-only operations and memory isolated; no automatic exposure to public AI tools. |
| QR RESTAURANT | Restaurant workflow and local MVP data | No claim of server-backed or multi-device coordination until separately implemented and tested. |
| Android bridge | OS permissions and native device functions | Native permission/consent checks remain execution boundaries. |

Current memory stores are not interchangeable:
- HBG CORE uses `HBGMemoryStore`, with local persistence and optional device-sync code behind explicit build and consent controls.
- TERMINADOR uses a separate `TerminadorMemory` local store with its own validation and backup format.
- INSTINTO has its own content persistence and learning-profile flow, with selected learning data bridged into HBG CORE.

Do not merge these stores in Phase 2 without a separate data classification, ownership, consent, retention, deletion, conflict-resolution, and OWNER-only isolation design. In particular, TERMINADOR memories must not leak into general-user HBG CORE context.

## 6. First implementation slice

Completed in this Phase 2 working branch:
1. Added the canonical LINGUA-to-HBG action mapper.
2. Updated voice execution to dispatch through the shared mapper for music controls, playlists, search, and local-library scan while retaining VIBRA-specific responses and state updates.
3. Updated Terminador's music adapter and planner labels to use the shared mapping.
4. Added an explicit guard preserving Terminador's previous restriction on direct library scan and generic music search.
5. Added tests for canonical action translation and Terminador boundary preservation.
6. Added regression coverage for the existing optional `music.favorite` parameter schema and its confirmation boundary.

## 7. Verified client handler inventory

At the inspected branch HEAD, the typed action vocabulary contains 21 actions and the owning client components register all 21:

- VIBRA registers 16 music actions, including `music.scanLibrary`.
- INSTINTO registers its 4 creative actions.
- Shell registers `universe.navigate`.

The capability catalog intentionally exposes 20 of those actions: the 15 non-scan VIBRA actions, 4 INSTINTO actions, and public navigation. The remaining typed action, `music.scanLibrary`, stays out of model tool discovery because it invokes device-library access and must remain within the explicit VIBRA/OS-permission flow.

This is source-level handler inventory evidence. It does not prove every handler succeeds on a physical device or under every permission/provider state.

## 8. Remaining Phase 2 work

- Verify CI for the exact latest branch HEAD after the current changes.
- Audit every capability against the owning module's registered handler and the AI tool's parameter/confirmation policy.
- Add a stable capability contract/version and diagnostics for handler-not-mounted versus capability-not-found, without turning metadata into authorization.
- Review action idempotency, cancellation, timeout and retry behavior across voice, workflows and Terminador.
- Map HBG CORE, INSTINTO and TERMINADOR memory readers/writers and define safe, explicit context-sharing APIs. Do not merge storage.
- Decide whether any additional Mediator integration is actually needed; retain current separate endpoints until compatibility and permissions are proven.
- Document module-specific action ownership for QR, Profile, ADN and other currently navigation-only modules. Do not invent handlers or capabilities for UI-only functionality.
- Run full regression tests and inspect the exact resulting CI/Android build evidence before Phase 2 closeout.

## 9. Phase 2 exit criteria

Phase 2 can close only when:
- Every exposed action has a single declared owner, a stable payload/result contract, and a verified execution handler or an explicit documented exclusion.
- AI tool discovery schemas and runtime validation/confirmation rules are consistent.
- Voice and Terminador share translation logic without widening Terminador's authority.
- Events, context and memory have explicit data ownership and privacy boundaries.
- The Mediator's role is clear and no client path silently bypasses a required server authorization boundary.
- Cancellation, timeout, retry and partial-result behavior are tested for cross-engine flows.
- CI, typecheck, builds and regressions pass on the exact final SHA.
- No production deployment, PR merge, shared infrastructure mutation, or OWNER-only security change occurs without authorization.


## 10. Exact-SHA validation checkpoint — 2027-01-01

The bounded Phase 2 implementation at `3d5a5fa04999e14770d0845aedf07acc2bbdae1d` passed:
- HBG Universe CI run [53216187248](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/53216187248): 647 application tests passed, 0 failed; typecheck, production build, and static PWA build succeeded.
- Android run [53216187041](https://github.com/humbertogomez310-beep/Hbg-Universe/actions/runs/53216187041): Android device-capability tests and debug APK packaging succeeded.

This validates that commit's CI and Android build. It does **not** close Phase 2: the exit criteria in section 9 remain open for capability/handler parity, cancellation/timeout/retry contracts, namespaced memory boundaries, and cross-engine behavior. Do not mark Phase 2 complete until those items are verified. Physical-device testing is also still outstanding.


## 11. Capability contracts, ownership and diagnostics — 2027-01-02

- Every exposed HBG capability now declares `contractVersion: 1`. The version describes the action payload/result contract and must be incremented only with an explicit compatibility migration.
- The capability registry rejects a second module owner for an existing action and rejects silent contract-version changes. Same-owner metadata overrides remain reversible for controlled registration lifecycle.
- `HBGCore.getActionDiagnostic(action)` is observational only. It distinguishes `unknown-action`, `capability-not-found`, `capability-disabled`, `handler-not-mounted`, `handler-without-capability` (internal handler not exposed as a public capability), and `ready`. It does not authorize execution.
- The existing 21-action inventory remains: VIBRA owns 16 handlers (including local-only `music.scanLibrary`); INSTINTO owns 4 creative handlers; Shell owns public navigation. `music.scanLibrary` remains intentionally excluded from model tool discovery.
- AUTO DJ reuses VIBRA's music runtime and does not register a competing action owner. QR Restaurant, Profile and ADN Digital are navigation/UI modules in this phase, not exposed AI action owners. Do not invent handlers for UI-only capabilities. TERMINADOR remains OWNER-gated and outside public AI navigation.

## 12. Memory and context ownership map

- **HBG CORE:** shared local key-value memory, namespaced by key prefixes (`core.*`, `assistant.*`, `hbg.learning.*`, `vibra.*`). Device sync remains disabled unless the build flag and explicit user consent are both present.
- **INSTINTO:** owns creative content and its IndexedDB persistence. The selected learning profile is the explicit persistent learning-data bridge into HBG CORE, under `hbg.learning.shared.profile.v1`; this does not merge INSTINTO's project/content database.
- **TERMINADOR:** owns a separate local memory store (`hbg_terminador_memory_v1`) with independent validation and backup format. It is not automatically exposed to general HBG CORE or public AI tools.
- **VIBRA/AUTO DJ:** own the music library and playback settings in their existing IndexedDB/local-storage stores. HBG CORE receives limited live context (current track, playback state, mood) for coordination; it does not own the library.
- **QR RESTAURANT:** current MVP data remains local to the browser/device; no server-backed multi-device order flow is claimed.

## 13. Cancellation, timeout, retry and partial-result contract

- Pending action discovery and active handler execution have separate bounded timeouts. External `AbortSignal` can cancel a queued request or request cancellation of an active handler.
- Cancellation is confirmed only when the handler settles with `ACTION_CANCELLED` (or an `AbortError`). If a handler ignores cancellation, HBG CORE returns `ACTION_CANCELLATION_UNCONFIRMED`; it does not claim that work stopped.
- Cross-engine workflows remain sequential and bounded to 16 steps. They preserve completed step results when a later step fails or is cancelled. Side effects from completed steps are not rolled back.
- Automatic retries are deliberately disabled for workflow side effects. A caller must inspect the partial result and current domain state before deciding whether a manual retry is safe; this avoids duplicate playlists, favorites, content creation or playback actions.
- TERMINADOR forwards cancellation to VIBRA action handlers and marks subsequent plan tasks cancelled. An unconfirmed cancellation remains a failure, not a successful cancellation.
- The action idempotency review remains open: TERMINADOR plans carry an `idempotencyKey`, but this client-side key is not a durable deduplication guarantee. Do not claim exactly-once execution.

## 14. Mediator integration decision for this phase

No additional Mediator routing is required for the current bounded client orchestration phase. `/api/core/chat` and INSTINTO remote songwriter remain separate server endpoints with their existing permission/provider boundaries. Revisit only with a separate compatibility and authorization design; do not route them through the client dispatcher or widen server authority.
