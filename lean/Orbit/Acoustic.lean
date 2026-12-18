/-!
# Orbit Spatial Signal & Acoustic Privacy Verification

Formal model of `src/model.ts` (`zones`, `acoustic`, `signal`) and
`src/worker.ts` (`handleChat` nearby gating).

Proves (with zero `sorry` and zero external dependencies):
1. Pairwise geometric disjointness of all 4 floorplan zones.
2. Signal algebra: irreflexivity, symmetry, and `[0, 100]` bounds.
3. Strict acoustic & cross-floor non-interference for audio/WebRTC and `'nearby'` chat.
4. Concrete witnesses & exact interval characterizations exposing the Focus Pods
   boundary quirks currently in `src/model.ts:25`.
5. A cleaned-up `acousticFixed` spec whose 4 Focus Pods all have exact width `90px`.
-/

namespace Orbit.Acoustic

inductive Floor where
  | office
  | rooftop
  | hall
  deriving DecidableEq, Repr

inductive ZoneId where
  | lounge
  | meeting
  | focus
  | cafe
  deriving DecidableEq, Repr

inductive AcousticZone where
  | openSpace
  | meeting
  | focus
  | pod (idx : Fin 4)
  deriving DecidableEq, Repr

structure Zone where
  id : ZoneId
  x : Int
  y : Int
  w : Int
  h : Int
  isPrivate : Bool
  deriving DecidableEq, Repr

structure Avatar where
  id : Nat
  x : Int
  y : Int
  floor : Floor
  deriving DecidableEq, Repr

def WIDTH : Nat := 1000
def HEIGHT : Nat := 620
def RADIUS : Nat := 150

-- Exact coordinates from `src/model.ts:16-21`
def loungeZone  : Zone := { id := .lounge,  x := 48,  y := 64,  w := 405, h := 224, isPrivate := false }
def meetingZone : Zone := { id := .meeting, x := 547, y := 64,  w := 405, h := 224, isPrivate := true  }
def focusZone   : Zone := { id := .focus,   x := 48,  y := 332, w := 405, h := 224, isPrivate := true  }
def cafeZone    : Zone := { id := .cafe,    x := 547, y := 332, w := 405, h := 224, isPrivate := false }

def inZone (z : Zone) (x y : Int) : Bool :=
  decide (z.x ≤ x) && decide (x ≤ z.x + z.w) && decide (z.y ≤ y) && decide (y ≤ z.y + z.h)

theorem inZone_iff (z : Zone) (x y : Int) :
    inZone z x y = true ↔ z.x ≤ x ∧ x ≤ z.x + z.w ∧ z.y ≤ y ∧ y ≤ z.y + z.h := by
  simp [inZone, Bool.and_eq_true, decide_eq_true_eq, and_assoc]

def inMeetingRoom (a : Avatar) : Prop :=
  a.floor = .office ∧ inZone meetingZone a.x a.y = true

def inFocusArea (a : Avatar) : Prop :=
  a.floor = .office ∧ inZone focusZone a.x a.y = true

/-! ## 1. Pairwise Disjointness of All 4 Floorplan Zones -/

theorem meeting_focus_disjoint (x y : Int) :
    ¬ (inZone meetingZone x y = true ∧ inZone focusZone x y = true) := by
  rw [inZone_iff, inZone_iff]
  simp only [meetingZone, focusZone]
  omega

theorem lounge_meeting_disjoint (x y : Int) :
    ¬ (inZone loungeZone x y = true ∧ inZone meetingZone x y = true) := by
  rw [inZone_iff, inZone_iff]
  simp only [loungeZone, meetingZone]
  omega

theorem lounge_focus_disjoint (x y : Int) :
    ¬ (inZone loungeZone x y = true ∧ inZone focusZone x y = true) := by
  rw [inZone_iff, inZone_iff]
  simp only [loungeZone, focusZone]
  omega

theorem meeting_cafe_disjoint (x y : Int) :
    ¬ (inZone meetingZone x y = true ∧ inZone cafeZone x y = true) := by
  rw [inZone_iff, inZone_iff]
  simp only [meetingZone, cafeZone]
  omega

theorem focus_cafe_disjoint (x y : Int) :
    ¬ (inZone focusZone x y = true ∧ inZone cafeZone x y = true) := by
  rw [inZone_iff, inZone_iff]
  simp only [focusZone, cafeZone]
  omega

theorem lounge_cafe_disjoint (x y : Int) :
    ¬ (inZone loungeZone x y = true ∧ inZone cafeZone x y = true) := by
  rw [inZone_iff, inZone_iff]
  simp only [loungeZone, cafeZone]
  omega

/-! ## 2. Exact Acoustic Zone Partition (mirroring `src/model.ts:22-27`) -/

def podIndex (x : Int) : Fin 4 :=
  let raw : Nat := ((x - 71).toNat) / 90
  if h : raw < 4 then ⟨raw, h⟩ else ⟨3, by decide⟩

/-- Faithful model of `acoustic(a)` from `src/model.ts:22-27`. -/
def acoustic (a : Avatar) : AcousticZone :=
  if a.floor != .office then
    .openSpace
  else if inZone meetingZone a.x a.y then
    .meeting
  else if inZone focusZone a.x a.y then
    if decide (405 < a.y) && decide (a.y < 510) && decide (71 < a.x) && decide (a.x < 429) then
      .pod (podIndex a.x)
    else
      .focus
  else
    .openSpace

theorem acoustic_meeting_iff (a : Avatar) :
    acoustic a = .meeting ↔ inMeetingRoom a := by
  constructor
  · intro h
    unfold acoustic at h
    cases hf : a.floor
    · simp only [hf, bne_self_eq_false, Bool.false_eq_true, ↓reduceIte] at h
      by_cases hm : inZone meetingZone a.x a.y = true
      · exact ⟨hf, hm⟩
      · simp only [hm, Bool.false_eq_true, ↓reduceIte] at h
        split at h
        · split at h <;> cases h
        · cases h
    · simp [hf] at h
    · simp [hf] at h
  · rintro ⟨hf, hm⟩
    simp [acoustic, hf, hm]

/-! ## 3. Exact Spatial Signal Function (mirroring `src/model.ts:28-31`) -/

def distSq (a b : Avatar) : Nat :=
  (a.x - b.x).natAbs * (a.x - b.x).natAbs +
  (a.y - b.y).natAbs * (a.y - b.y).natAbs

def distNat (a b : Avatar) : Nat :=
  Nat.sqrt (distSq a b)

/-- Integer attenuation in `[0, 100]` matching `Math.max(0, Math.round((1 - d/150) * 100))`. -/
def attenuation (d : Nat) : Nat :=
  if d ≥ RADIUS then 0
  else ((RADIUS - d) * 100 + (RADIUS / 2)) / RADIUS

def signal (a b : Avatar) : Nat :=
  if a.id == b.id || a.floor != b.floor || acoustic a != acoustic b then
    0
  else
    attenuation (distNat a b)

private theorem natAbs_sub_comm (u v : Int) : (u - v).natAbs = (v - u).natAbs := by
  omega

theorem distSq_symm (a b : Avatar) : distSq a b = distSq b a := by
  simp only [distSq, natAbs_sub_comm a.x b.x, natAbs_sub_comm a.y b.y]

theorem distNat_symm (a b : Avatar) : distNat a b = distNat b a := by
  simp only [distNat, distSq_symm]

theorem attenuation_le_100 (d : Nat) : attenuation d ≤ 100 := by
  unfold attenuation RADIUS
  split <;> omega

theorem signal_self (a : Avatar) : signal a a = 0 := by
  simp [signal]

theorem signal_symm (a b : Avatar) : signal a b = signal b a := by
  unfold signal
  have heq : (a.id == b.id) = (b.id == a.id) := by
    by_cases h : a.id = b.id
    · simp [h]
    · simp [beq_eq_false_iff_ne.mpr h, beq_eq_false_iff_ne.mpr (Ne.symm h)]
  have hfl : (a.floor != b.floor) = (b.floor != a.floor) := by
    by_cases h : a.floor = b.floor
    · simp [h]
    · simp [bne_iff_ne.mpr h, bne_iff_ne.mpr (Ne.symm h)]
  have hac : (acoustic a != acoustic b) = (acoustic b != acoustic a) := by
    by_cases h : acoustic a = acoustic b
    · simp [h]
    · simp [bne_iff_ne.mpr h, bne_iff_ne.mpr (Ne.symm h)]
  rw [heq, hfl, hac, distNat_symm]

theorem signal_le_100 (a b : Avatar) : signal a b ≤ 100 := by
  unfold signal
  split
  · omega
  · exact attenuation_le_100 _

/-! ## 4. Privacy & Isolation Theorems -/

theorem cross_floor_isolation (a b : Avatar) (h : a.floor ≠ b.floor) :
    signal a b = 0 := by
  have hne : (a.floor != b.floor) = true := bne_iff_ne.mpr h
  simp [signal, hne]

theorem acoustic_noninterference (a b : Avatar) (h : acoustic a ≠ acoustic b) :
    signal a b = 0 := by
  have hne : (acoustic a != acoustic b) = true := bne_iff_ne.mpr h
  simp [signal, hne]

/-- Nobody outside the Meeting Room can hear anyone inside it, even 1px across the wall. -/
theorem meeting_room_wall_isolation (a b : Avatar)
    (ha : inMeetingRoom a) (hb : ¬ inMeetingRoom b) :
    signal a b = 0 := by
  apply acoustic_noninterference
  intro heq
  have ha' : acoustic a = .meeting := (acoustic_meeting_iff a).mpr ha
  have hb' : acoustic b = .meeting := heq.symm.trans ha'
  exact hb ((acoustic_meeting_iff b).mp hb')

/-- Two avatars in distinct Focus Pods can never hear each other. -/
theorem focus_pod_isolation (a b : Avatar) (i j : Fin 4)
    (ha : acoustic a = .pod i) (hb : acoustic b = .pod j) (hij : i ≠ j) :
    signal a b = 0 := by
  apply acoustic_noninterference
  rw [ha, hb]
  intro heq
  exact hij (AcousticZone.pod.inj heq)

/-- Mirrors `worker.ts:389-396`: sender receives own echo; others only if `signal > 0`. -/
def canReceiveNearbyChat (sender recipient : Avatar) : Prop :=
  sender.id = recipient.id ∨ signal sender recipient > 0

theorem nearby_chat_noninterference (sender recipient : Avatar)
    (hdiff : sender.id ≠ recipient.id)
    (hzone : acoustic sender ≠ acoustic recipient) :
    ¬ canReceiveNearbyChat sender recipient := by
  rintro (hid | hsig)
  · exact hdiff hid
  · rw [acoustic_noninterference sender recipient hzone] at hsig
    omega

/-! ## 5. Formal Witnesses of Current `src/model.ts:25` Focus Pod Quirks -/

/--
Quirk 1: Standing 1px above the Focus Pods booths (`y = 405`) puts both Alice
and Bob in the shared `.focus` aisle zone so they hear each other (`signal = 33%`),
while stepping 1px south to `y = 406` isolates Carol into `.pod 0` (`signal = 0`).
-/
theorem focus_aisle_boundary_quirk :
    let alice : Avatar := { id := 1, x := 100, y := 405, floor := .office }
    let bob   : Avatar := { id := 2, x := 200, y := 405, floor := .office }
    let carol : Avatar := { id := 3, x := 100, y := 406, floor := .office }
    acoustic alice = .focus ∧
    acoustic bob = .focus ∧
    signal alice bob = 33 ∧
    acoustic carol = .pod ⟨0, by decide⟩ ∧
    signal alice carol = 0 := by
  dsimp only
  have halice : acoustic { id := 1, x := 100, y := 405, floor := .office } = .focus := by decide
  have hbob   : acoustic { id := 2, x := 200, y := 405, floor := .office } = .focus := by decide
  have hcarol : acoustic { id := 3, x := 100, y := 406, floor := .office } = .pod ⟨0, by decide⟩ := by decide
  refine ⟨halice, hbob, ?_, hcarol, ?_⟩
  · have hdsq : distSq { id := 1, x := 100, y := 405, floor := .office }
                       { id := 2, x := 200, y := 405, floor := .office } = 10000 := by decide
    have hsqrt : Nat.sqrt 10000 = 100 := by
      have h1 := Nat.sqrt_le 10000
      have h2 := Nat.lt_succ_sqrt 10000
      have hge : 100 ≤ Nat.sqrt 10000 := by
        cases Nat.lt_or_ge (Nat.sqrt 10000) 100 with
        | inr h => exact h
        | inl hlt =>
            have hle : (Nat.sqrt 10000).succ ≤ 100 := by omega
            have hmul : (Nat.sqrt 10000).succ * (Nat.sqrt 10000).succ ≤ 100 * 100 := Nat.mul_le_mul hle hle
            omega
      have hle : Nat.sqrt 10000 ≤ 100 := by
        cases Nat.lt_or_ge 100 (Nat.sqrt 10000) with
        | inr h => exact h
        | inl hgt =>
            have hge1 : 101 ≤ Nat.sqrt 10000 := by omega
            have hmul : 101 * 101 ≤ Nat.sqrt 10000 * Nat.sqrt 10000 := Nat.mul_le_mul hge1 hge1
            omega
      omega
    have hd : distNat { id := 1, x := 100, y := 405, floor := .office }
                      { id := 2, x := 200, y := 405, floor := .office } = 100 := by
      unfold distNat
      rw [hdsq, hsqrt]
    unfold signal
    rw [halice, hbob, hd]
    decide
  · apply acoustic_noninterference
    rw [halice, hcarol]
    decide

/--
Quirk 2: Exact x-coordinate characterization of each pod in `src/model.ts:25`
(`71 < x && x < 429` with `Math.floor((x - 71) / 90)`):
- Pod 0: `72 ≤ x ≤ 160` (width **89** integer coords)
- Pod 1: `161 ≤ x ≤ 250` (width **90** integer coords)
- Pod 2: `251 ≤ x ≤ 340` (width **90** integer coords)
- Pod 3: `341 ≤ x ≤ 428` (width **88** integer coords)
-/
theorem current_pod_x_intervals (x : Int) :
    (acoustic { id := 1, x := x, y := 450, floor := .office } = .pod ⟨0, by decide⟩ ↔ 72 ≤ x ∧ x ≤ 160) ∧
    (acoustic { id := 1, x := x, y := 450, floor := .office } = .pod ⟨1, by decide⟩ ↔ 161 ≤ x ∧ x ≤ 250) ∧
    (acoustic { id := 1, x := x, y := 450, floor := .office } = .pod ⟨2, by decide⟩ ↔ 251 ≤ x ∧ x ≤ 340) ∧
    (acoustic { id := 1, x := x, y := 450, floor := .office } = .pod ⟨3, by decide⟩ ↔ 341 ≤ x ∧ x ≤ 428) := by
  have hm : inZone meetingZone x 450 = false := by
    cases h : inZone meetingZone x 450
    · rfl
    · rw [inZone_iff] at h; simp only [meetingZone] at h; omega
  simp only [acoustic, hm, podIndex, bne_self_eq_false, Bool.false_eq_true, ↓reduceIte]
  by_cases hf : inZone focusZone x 450 = true
  · have hf' := (inZone_iff focusZone x 450).mp hf
    simp only [focusZone] at hf'
    simp only [hf, ↓reduceIte]
    by_cases hpod : (decide (405 < (450 : Int)) && decide ((450 : Int) < 510) && decide (71 < x) && decide (x < 429)) = true
    · have hpod' := hpod
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hpod'
      simp only [hpod, ↓reduceIte]
      split
      · simp [Fin.ext_iff]; omega
      · omega
    · simp only [Bool.not_eq_true] at hpod
      simp only [hpod, Bool.false_eq_true, ↓reduceIte, reduceCtorEq, false_iff]
      simp only [Bool.and_eq_false_iff, decide_eq_false_iff_not] at hpod
      omega
  · simp only [Bool.not_eq_true] at hf
    simp only [hf, Bool.false_eq_true, ↓reduceIte, reduceCtorEq, false_iff]
    have hnf : ¬ (48 ≤ x ∧ x ≤ 48 + 405 ∧ (332 : Int) ≤ 450 ∧ (450 : Int) ≤ 332 + 224) := by
      intro h
      have : inZone focusZone x 450 = true := (inZone_iff focusZone x 450).mpr h
      rw [hf] at this; cases this
    omega

/-! ## 6. Uniform-Width `acousticFixed` Spec -/

/--
Uniform 90px pods (`71 ≤ x ∧ x < 431` gives 4 × 90 = 360px exactly:
`[71,160]`, `[161,250]`, `[251,340]`, `[341,430]`, all strictly inside `focusZone` `[48, 453]`).
-/
def acousticFixed (a : Avatar) : AcousticZone :=
  if a.floor != .office then
    .openSpace
  else if inZone meetingZone a.x a.y then
    .meeting
  else if inZone focusZone a.x a.y then
    if decide (405 ≤ a.y) && decide (a.y < 510) && decide (71 ≤ a.x) && decide (a.x < 431) then
      .pod (podIndex a.x)
    else
      .focus
  else
    .openSpace

/-- Every pod in `acousticFixed` has exact width `90` (`[71 + 90*k, 71 + 90*k + 89]`). -/
theorem fixed_pod_x_intervals (x : Int) (k : Fin 4) :
    acousticFixed { id := 1, x := x, y := 450, floor := .office } = .pod k ↔
    71 + 90 * (k.val : Int) ≤ x ∧ x ≤ 71 + 90 * (k.val : Int) + 89 := by
  have hk : k.val < 4 := k.isLt
  have hm : inZone meetingZone x 450 = false := by
    cases h : inZone meetingZone x 450
    · rfl
    · rw [inZone_iff] at h; simp only [meetingZone] at h; omega
  simp only [acousticFixed, hm, podIndex, bne_self_eq_false, Bool.false_eq_true, ↓reduceIte]
  by_cases hf : inZone focusZone x 450 = true
  · have hf' := (inZone_iff focusZone x 450).mp hf
    simp only [focusZone] at hf'
    simp only [hf, ↓reduceIte]
    by_cases hpod : (decide (405 ≤ (450 : Int)) && decide ((450 : Int) < 510) && decide (71 ≤ x) && decide (x < 431)) = true
    · have hpod' := hpod
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hpod'
      simp only [hpod, ↓reduceIte]
      split
      · simp [Fin.ext_iff]; omega
      · omega
    · simp only [Bool.not_eq_true] at hpod
      simp only [hpod, Bool.false_eq_true, ↓reduceIte, reduceCtorEq, false_iff]
      simp only [Bool.and_eq_false_iff, decide_eq_false_iff_not] at hpod
      omega
  · simp only [Bool.not_eq_true] at hf
    simp only [hf, Bool.false_eq_true, ↓reduceIte, reduceCtorEq, false_iff]
    have hnf : ¬ (48 ≤ x ∧ x ≤ 48 + 405 ∧ (332 : Int) ≤ 450 ∧ (450 : Int) ≤ 332 + 224) := by
      intro h
      have : inZone focusZone x 450 = true := (inZone_iff focusZone x 450).mpr h
      rw [hf] at this; cases this
    omega

end Orbit.Acoustic
