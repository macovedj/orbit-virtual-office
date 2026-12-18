# Orbit Lean 4 Formal Verification

Zero-dependency Lean 4 (`v4.36.0`, pure core Lean — no Mathlib required) formal proofs covering Orbit's spatial privacy algebra and Durable Object session invariants.

## Build & Check

```bash
cd lean
lake build
```

Or open `lean/Orbit/Acoustic.lean` and `lean/Orbit/RoomSession.lean` directly in your Lean 4 editor/Infoview extension.

## Modules & Proved Theorems

### 1. `Orbit/Acoustic.lean` (models `src/model.ts` & `src/worker.ts` nearby chat)
- **Zone Disjointness:** `meeting_focus_disjoint`, `lounge_meeting_disjoint`, `lounge_focus_disjoint`, `meeting_cafe_disjoint`, `focus_cafe_disjoint`, `lounge_cafe_disjoint` — all 4 floorplan zones are pairwise disjoint.
- **Signal Algebra:**
  - `signal_self`: `∀ a, signal a a = 0`
  - `signal_symm`: `∀ a b, signal a b = signal b a`
  - `signal_le_100`: `∀ a b, signal a b ≤ 100`
- **Privacy & Non-Interference:**
  - `cross_floor_isolation`: avatars on different floors have `signal = 0`
  - `acoustic_noninterference`: avatars in different acoustic zones have `signal = 0`
  - `meeting_room_wall_isolation`: no audio leak across the Meeting Room wall (even 1px apart)
  - `focus_pod_isolation`: distinct Focus Pods never overhear each other
  - `nearby_chat_noninterference`: `'nearby'` chat (`src/worker.ts:389-396`) never crosses acoustic zones
- **Formal Witnesses of Current `src/model.ts:25` Focus Pod Quirks:**
  - `focus_aisle_boundary_quirk`: `(100, 405)` and `(200, 405)` share `.focus` (`signal = 33`), while stepping 1px south to `(100, 406)` drops into `.pod 0` (`signal = 0`).
  - `current_pod_x_intervals`: proves the current `71 < x && x < 429` bounds give unequal pod widths (`89`, `90`, `90`, `88` integer coords).
- **Cleaned-Up Spec (`acousticFixed`):**
  - `fixed_pod_x_intervals`: proves every pod `k : Fin 4` in `acousticFixed` covers an exact `90`-pixel interval `[71 + 90*k, 71 + 90*k + 89]`.

### 2. `Orbit/RoomSession.lean` (models `OfficeRoom` in `src/worker.ts`)
- Defines `BijectionInv`: `sessions s = some (some a) ↔ peersById a = some s`.
- Proves:
  - `emptyRoom_inv`
  - `unique_avatar_owner` (no two distinct sockets own the same avatar ID)
  - `acceptSocket_preserves`
  - `dropSession_preserves`
  - `upsertAvatar_preserves` (including duplicate-session eviction & avatar rebinding)
