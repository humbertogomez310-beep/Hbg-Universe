# HBG Ecosystem Integration Contract — Phase 1

**Status:** Phase 1 working contract, based on source inspection at `f5f07567c1d6e4ef60d3b9c2177d41528fce7b2a` and the bounded capability-alignment changes recorded after that inspection.
**Scope:** architecture and integration contracts only. This document does not certify production behavior, physical-device behavior, penetration-test results, or external service availability.

## 1. Governing principles

1. HBG Authority is the source of truth for authenticated identity, role, permission, and privileged development authorization.
2. HBG CORE coordinates application actions; its capability catalog is routing/discovery metadata, not an authorization system.
3. Each application owns its domain behavior and data. A shared coordinator must not become a reason to merge application identities or internal state.
4. Events and memory are data channels. Neither may grant roles, permissions, development sessions, or approval.
5. Every protected server operation must independently enforce Authority at the execution boundary.
6. An unavailable dependency must fail closed for privileged operations and return a bounded, structured error.
7. Integrations must preserve the $0 operating constraint and must not activate remote paid providers, migrations, shared infrastructure, production deploys, or external services without explicit OWNER authorization.

## 2. Current request and execution paths

### 2.1 Client-side application actions

The observed HBG CORE path is:

`module UI / voice / AI tool → HBGCore.dispatchAction → capability lookup (lazy-module hint) → HBGRequestProcessor → registered module handler → action result → lifecycle event`

- `HBG_ACTION_NAMES` defines the typed action vocabulary.
- `HBGCapabilityRegistry` describes the module, discoverability, and optional permission/auth requirements.
- `HBGRequestProcessor` owns handler registration, bounded pending queue, timeout, cancellation signaling, and result normalization.
- The capability registry may activate a lazy module, but it does not authorize the action.
- A successful dispatch must be based on the handler's returned result, not on the fact that an action was queued or a module was opened.
- Lifecycle events expose action/request metadata and must not carry private payloads or credentials.

### 2.2 Server-side API requests

The observed API pipeline is:

`HTTP request → origin policy / CORS → cookie parsing → HBG auth context → route-specific guard → service → persistence and audit where required → structured response`

- CORS/origin checks are not authentication.
- Identity is loaded server-side from the session and user records.
- Client-supplied role, permission, owner, approval, or session fields must never become authority.
- Route guards must remain in place even when a client-side capability or Mediator plan has already checked a permission.
- Authority/database unavailability must not be interpreted as permission granted.

### 2.3 HBG Mediator

The current server Mediator recognizes a bounded set of operations: `core.chat`, `instinto.songwriter`, and `registry.read`.

- The planner proposes an operation; it does not grant permissions.
- Its permission check is advisory.
- The protected route and underlying services remain responsible for execution authorization.
- The Mediator is not yet a universal dispatcher for every client-side HBG CORE action or every application.
- `/api/core/chat`, `/api/core/songwriter`, and `/api/core/mediate` are separate entry points today. Their existence does not prove that every normal client request passes through the Mediator.

## 3. Authority and privileged-operation contract

- Roles observed: `owner`, `user`, and `system`; unknown roles resolve to no permissions.
- Permissions are derived server-side from the user record and are immutable in the request context.
- The OWNER's ordinary role permissions do not permanently include `universe.code.modify`, `universe.command.execute`, or `authority.core.modify`.
- Filesystem modification uses a separate, short-lived grant bound to an exact resource path, OWNER identity, authenticated session, development session, reason, and expiry.
- Terminador proposals are bound to owner/session context and proposal hashes, with explicit approval and atomic consumption.
- Code Tools remain guarded and audited. Workspace command execution remains intentionally blocked until process isolation and escape resistance are demonstrated.
- Audit unavailability must block privileged operations. Audit metadata must remain sanitized.
- No Phase 1 integration may weaken, bypass, duplicate, or move these checks into client code.

## 4. Application and data ownership

| Area | Current ownership boundary | Integration rule |
|---|---|---|
| HBG CORE | Action routing, context, local memory, event bus, workflows | Coordinate through explicit contracts; do not absorb module internals. |
| VIBRA PRO | Audio playback, local library, music controls and DJ behavior | Keep one playback/runtime owner; AUTO DJ must reuse the approved VIBRA audio runtime. |
| INSTINTO | Creative projects, lyrics, drafts and learning profile | Preserve its own creative workflow; expose only explicit actions. |
| AUTO DJ | DJ experience using shared VIBRA audio/library infrastructure | Do not create a second player or independent library. |
| QR Restaurant | Restaurant workflow and local MVP state | Do not claim multi-device operation until server persistence and client-to-restaurant delivery are implemented and tested. |
| TERMINADOR IA | OWNER administration and development workflows | Remains OWNER-only; use Authority proposals, grants, guards and audit. |
| Android bridge | Native OS capabilities such as MediaStore, speech and TTS | Native permissions and platform limits remain authoritative. |

The server application registry is an administrative registry, not a complete mirror of every client module. Its current default seed must not be treated as proof that an unlisted UI module does not exist.

## 5. Memory and synchronization contract

- HBG CORE has a local persistent memory store.
- The server sync route currently handles the `core-memory` namespace for the authenticated user.
- Remote sync requires explicit client flags, consent, a valid session and a functioning backend; flags remain disabled by default in the inspected documentation.
- The sync endpoint validates payload shape/size, scopes records by authenticated user, serializes writes and merges revisions.
- This is not yet a universal memory service for HBG CORE, Terminador, INSTINTO, VIBRA and every device.
- Do not merge memory stores until ownership, namespace boundaries, retention, deletion, consent, conflict resolution and sensitive-data rejection are specified and tested.
- Memory, conversation history and imported content are untrusted data; they cannot alter Authority.

## 6. AI provider and cost contract

- Remote chat generation is blocked unless `HBG_AI_REMOTE_ENABLED=true`.
- Provider selection can identify Gemini/OpenAI from configured environment keys, but key presence alone does not bypass the remote-enabled guard.
- Local mode and frontend-local models are distinct from server-hosted remote providers; do not describe one as the other.
- The $0 policy means remote paid providers must remain disabled unless the OWNER explicitly changes the budget rule.
- No provider key, token, session secret or private configuration may be exposed in client bundles, logs or documentation.

## 7. Verified Phase 1 alignment correction

The source had a mismatch for `universe.navigate`:

- The action was part of the typed action vocabulary.
- The AI dispatcher had a parameter schema and restricted the target to public modules `universo`, `instinto`, and `vibra`.
- The Shell registered the actual navigation handler and retained the OWNER gate for Terminador.
- The initial capability registry did not list the action, so capability-derived AI tool discovery could not expose it.

Phase 1 adds `universe.navigate` to the capability registry with the existing public-module contract. The AI dispatcher continues to reject Terminador navigation. This metadata change does not grant access to Terminador and does not replace the Shell OWNER gate.

The device-library action `music.scanLibrary` remains outside the AI tool catalog. Its native device scan and OS permission flow must not become an automatically exposed model action without a separately reviewed consent/authentication contract.

The capability filtering tests also had assertions against unrelated tool names. They now assert against the actual overridden action, so the tests verify that permission/authentication-gated capabilities are excluded.

## 8. Standard contract required for every future cross-engine action

Before an action is considered integrated, its specification must identify:

1. **Source:** UI, voice, workflow, AI tool, server route, or native bridge.
2. **Target owner:** the single module/service responsible for the behavior.
3. **Action identity:** stable typed action name and versioned payload schema.
4. **Trust context:** authenticated user/session and source context; never client-asserted role.
5. **Authorization:** required permission, consent, confirmation and any OWNER-only gate.
6. **Execution:** timeout, cancellation behavior, idempotency/retry rules and dependency readiness.
7. **Result:** explicit success only after the target confirms completion.
8. **Errors:** stable machine-readable code, safe user message, retryability and partial-completion semantics.
9. **Persistence:** authoritative owner, namespace, revision/conflict behavior and retention.
10. **Audit/telemetry:** what is recorded, redaction rules and fail-closed behavior for privileged actions.
11. **Fallback:** safe behavior when the target module, provider, OS permission, network or database is unavailable.
12. **Tests:** positive, negative, authorization, cancellation, timeout, retry, persistence and cross-module regression coverage.

## 9. Phase 1 findings still open

| Finding | Current assessment | Required next verification |
|---|---|---|
| Mediator coverage | Limited to three server operations; not a universal module dispatcher | Trace client call sites and define safe operation ownership before expansion. |
| Capability/handler parity | Static catalog and mounted handlers are separate registries | Add a parity inventory; distinguish intentional private actions from accidental omissions. |
| Memory fragmentation | Separate stores/namespaces exist | Map all readers/writers and data classifications before proposing consolidation. |
| QR Restaurant | Local MVP; no verified multi-device backend flow | Defer implementation to Phase 3 after architecture and cost/security review. |
| Terminador services | Several UI/service areas remain non-operational or intentionally blocked | Map each route to a real service and retain default-deny for unsafe execution. |
| Rate limits | Some counters are process-local | Record multi-instance limitation; do not add paid/shared infrastructure under the $0 constraint. |
| Runtime assurance | Static review and unit tests do not prove production/device behavior | Require disposable test DB, CI evidence, and separate physical-device acceptance. |

## 10. Phase 1 exit criteria

Phase 1 may be closed only when:

- The current branch/commit and protected scope are re-verified.
- The Authority → route → service → persistence/audit paths are mapped for every relevant privileged operation.
- The HBG CORE capability catalog is reconciled against action names, actual handlers, AI tool exposure and intentional exclusions.
- Memory readers/writers and sync opt-in boundaries are mapped.
- Every discovered integration defect has either a bounded correction with regression tests or an explicit, OWNER-visible deferral.
- Typecheck, application tests, API tests and CI are green for the exact resulting SHA.
- No shared infrastructure, production deployment, merge or OWNER-only decision has been performed without authorization.

**No claim of full ecosystem completion follows from this contract.** It is the foundation for safe implementation in Phases 2 and 3.
