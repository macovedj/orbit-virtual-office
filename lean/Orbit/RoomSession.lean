/-!
# Orbit Durable Object Session ↔ Peer Bijection Verification

Formal model of `OfficeRoom`'s `sessions` and `peersById` maps in `src/worker.ts`,
proving that `acceptSocket`, `dropSession`, and `upsertAvatar` (including
duplicate-session takeover) all preserve the bijection invariant.
-/

namespace Orbit.RoomSession

abbrev SocketId := Nat
abbrev AvatarId := Nat

structure RoomState where
  sessions  : SocketId → Option (Option AvatarId)
  peersById : AvatarId → Option SocketId

/--
Core structural invariant of `OfficeRoom` (`src/worker.ts:177-193`):
1. Every session with an attached avatar `a` is mapped back by `peersById a = some s`.
2. Every entry `peersById a = some s` corresponds to an active session `s` holding `some a`.
-/
def BijectionInv (st : RoomState) : Prop :=
  (∀ s a, st.sessions s = some (some a) → st.peersById a = some s) ∧
  (∀ a s, st.peersById a = some s → st.sessions s = some (some a))

def emptyRoom : RoomState :=
  { sessions := fun _ => none, peersById := fun _ => none }

theorem emptyRoom_inv : BijectionInv emptyRoom := by
  constructor <;> intro _ _ h <;> cases h

def setFun {α β : Type} [DecidableEq α] (f : α → β) (k : α) (v : β) : α → β :=
  fun x => if x = k then v else f x

@[simp] theorem setFun_self {α β : Type} [DecidableEq α] (f : α → β) (k : α) (v : β) :
    setFun f k v k = v := by
  simp [setFun]

@[simp] theorem setFun_ne {α β : Type} [DecidableEq α] (f : α → β) (k x : α) (v : β)
    (h : x ≠ k) : setFun f k v x = f x := by
  simp [setFun, h]

/-- Models `dropSession(ws)` from `src/worker.ts:440-450`. -/
def dropSession (st : RoomState) (ws : SocketId) : RoomState :=
  match st.sessions ws with
  | none => st
  | some none =>
      { st with sessions := setFun st.sessions ws none }
  | some (some a) =>
      { sessions  := setFun st.sessions ws none
        peersById := setFun st.peersById a none }

/-- Models accepting a fresh WebSocket in `fetch()` (`src/worker.ts:216-219`). -/
def acceptSocket (st : RoomState) (ws : SocketId) : RoomState :=
  match st.sessions ws with
  | some _ => st
  | none   => { st with sessions := setFun st.sessions ws (some none) }

def clearOldPeer (st : RoomState) (oldAv : Option AvatarId) (a : AvatarId) : RoomState :=
  match oldAv with
  | some oldA =>
      if oldA = a then st else { st with peersById := setFun st.peersById oldA none }
  | none => st

def evictDuplicate (st1 : RoomState) (ws : SocketId) (a : AvatarId) : RoomState :=
  match st1.peersById a with
  | some existingWs => if existingWs = ws then st1 else dropSession st1 existingWs
  | none => st1

/--
Models `upsertAvatar(ws, avatar)` (`src/worker.ts:304-322`), including evicting any
previous socket holding `a` (`duplicate_session`) or rebinding `ws` from an old avatar.
-/
def upsertAvatar (st : RoomState) (ws : SocketId) (a : AvatarId) : RoomState :=
  match st.sessions ws with
  | none => st
  | some oldAv =>
      let st1 := clearOldPeer st oldAv a
      let st2 := evictDuplicate st1 ws a
      { sessions  := setFun st2.sessions ws (some (some a))
        peersById := setFun st2.peersById a (some ws) }

/-- Uniqueness corollary: under `BijectionInv`, two distinct sockets never own the same avatar ID. -/
theorem unique_avatar_owner (st : RoomState) (hinv : BijectionInv st)
    (s1 s2 : SocketId) (a : AvatarId)
    (h1 : st.sessions s1 = some (some a))
    (h2 : st.sessions s2 = some (some a)) : s1 = s2 := by
  have p1 := hinv.1 s1 a h1
  have p2 := hinv.1 s2 a h2
  rw [p1] at p2
  exact Option.some.inj p2

theorem acceptSocket_preserves (st : RoomState) (ws : SocketId)
    (hinv : BijectionInv st) : BijectionInv (acceptSocket st ws) := by
  rcases hinv with ⟨h1, h2⟩
  unfold acceptSocket
  cases hs : st.sessions ws with
  | some _ => exact ⟨h1, h2⟩
  | none =>
      dsimp only
      constructor
      · intro s a h
        dsimp only at h ⊢
        by_cases hsws : s = ws
        · subst hsws; simp at h
        · rw [setFun_ne _ _ _ _ hsws] at h
          exact h1 s a h
      · intro a s h
        dsimp only at h ⊢
        have hs' := h2 a s h
        have hsws : s ≠ ws := by
          intro heq; subst heq; rw [hs] at hs'; cases hs'
        rw [setFun_ne _ _ _ _ hsws]
        exact hs'

theorem dropSession_preserves (st : RoomState) (ws : SocketId)
    (hinv : BijectionInv st) : BijectionInv (dropSession st ws) := by
  rcases hinv with ⟨h1, h2⟩
  unfold dropSession
  cases hs : st.sessions ws with
  | none => exact ⟨h1, h2⟩
  | some av =>
      cases av with
      | none =>
          dsimp only
          constructor
          · intro s a h
            dsimp only at h ⊢
            by_cases hsws : s = ws
            · subst hsws; simp at h
            · rw [setFun_ne _ _ _ _ hsws] at h
              exact h1 s a h
          · intro a s h
            dsimp only at h ⊢
            have hs' := h2 a s h
            have hsws : s ≠ ws := by
              intro heq; subst heq; rw [hs] at hs'; cases hs'
            rw [setFun_ne _ _ _ _ hsws]
            exact hs'
      | some oldA =>
          dsimp only
          constructor
          · intro s a h
            dsimp only at h ⊢
            by_cases hsws : s = ws
            · subst hsws; simp at h
            · rw [setFun_ne _ _ _ _ hsws] at h
              have hne : a ≠ oldA := by
                intro haeq; subst haeq
                have := unique_avatar_owner st ⟨h1, h2⟩ s ws a h hs
                exact hsws this
              rw [setFun_ne _ _ _ _ hne]
              exact h1 s a h
          · intro a s h
            dsimp only at h ⊢
            by_cases haeq : a = oldA
            · subst haeq; simp at h
            · rw [setFun_ne _ _ _ _ haeq] at h
              have hs' := h2 a s h
              have hsws : s ≠ ws := by
                intro heq; subst heq; rw [hs] at hs'
                cases hs'; exact haeq rfl
              rw [setFun_ne _ _ _ _ hsws]
              exact hs'

private theorem bind_preserves (st2 : RoomState) (ws : SocketId) (a : AvatarId)
    (hf1 : ∀ s x, s ≠ ws → st2.sessions s = some (some x) → st2.peersById x = some s)
    (hf2 : ∀ x s, x ≠ a → st2.peersById x = some s → st2.sessions s = some (some x) ∧ s ≠ ws)
    (hnoa : ∀ s, s ≠ ws → st2.sessions s ≠ some (some a)) :
    BijectionInv { sessions := setFun st2.sessions ws (some (some a)),
                   peersById := setFun st2.peersById a (some ws) } := by
  constructor
  · intro s x hsx
    dsimp only at hsx ⊢
    by_cases hsws : s = ws
    · subst hsws; simp at hsx; subst hsx; simp
    · rw [setFun_ne _ _ _ _ hsws] at hsx
      have hxa : x ≠ a := fun h => hnoa s hsws (h ▸ hsx)
      rw [setFun_ne _ _ _ _ hxa]
      exact hf1 s x hsws hsx
  · intro x s hpx
    dsimp only at hpx ⊢
    by_cases hxa : x = a
    · subst hxa; simp at hpx; subst hpx; simp
    · rw [setFun_ne _ _ _ _ hxa] at hpx
      have ⟨hsx, hsws⟩ := hf2 x s hxa hpx
      rw [setFun_ne _ _ _ _ hsws]
      exact hsx

theorem upsertAvatar_preserves (st : RoomState) (ws : SocketId) (a : AvatarId)
    (hinv : BijectionInv st) : BijectionInv (upsertAvatar st ws a) := by
  rcases hinv with ⟨h1, h2⟩
  unfold upsertAvatar
  cases hws : st.sessions ws with
  | none => exact ⟨h1, h2⟩
  | some oldAv =>
      dsimp only
      generalize hst1_def : clearOldPeer st oldAv a = st1
      have hst1_sess : st1.sessions = st.sessions := by
        rw [← hst1_def]; unfold clearOldPeer
        cases oldAv with
        | none => rfl
        | some oldA => by_cases hold : oldA = a <;> simp [hold]
      have hp1_other : ∀ s x, s ≠ ws → st1.sessions s = some (some x) → st1.peersById x = some s := by
        intro s x hsws hsx
        rw [hst1_sess] at hsx
        have hpx := h1 s x hsx
        rw [← hst1_def]; unfold clearOldPeer
        cases oldAv with
        | none => exact hpx
        | some oldA =>
            by_cases hold : oldA = a
            · simp [hold, hpx]
            · simp only [hold, ↓reduceIte]
              have hxold : x ≠ oldA := by
                intro heq; subst heq
                exact hsws (unique_avatar_owner st ⟨h1, h2⟩ s ws x hsx hws)
              exact (setFun_ne _ _ _ _ hxold).trans hpx
      have hp1_rev : ∀ x s, x ≠ a → st1.peersById x = some s → st1.sessions s = some (some x) ∧ s ≠ ws := by
        intro x s hxa hpx
        rw [hst1_sess]
        rw [← hst1_def] at hpx; unfold clearOldPeer at hpx
        cases oldAv with
        | none =>
            have hsx := h2 x s hpx
            refine ⟨hsx, fun heq => by subst heq; rw [hws] at hsx; cases hsx⟩
        | some oldA =>
            by_cases hold : oldA = a
            · simp only [hold, ↓reduceIte] at hpx
              have hsx := h2 x s hpx
              refine ⟨hsx, fun heq => by subst heq; rw [hws] at hsx; cases hsx; exact hxa hold⟩
            · simp only [hold, ↓reduceIte] at hpx
              by_cases hxold : x = oldA
              · subst hxold; simp at hpx
              · rw [setFun_ne _ _ _ _ hxold] at hpx
                have hsx := h2 x s hpx
                refine ⟨hsx, fun heq => by subst heq; rw [hws] at hsx; cases hsx; exact hxold rfl⟩
      unfold evictDuplicate
      cases hpa : st1.peersById a with
      | none =>
          apply bind_preserves st1 ws a hp1_other hp1_rev
          intro s hsws hsa
          have := hp1_other s a hsws hsa
          rw [hpa] at this; cases this
      | some exWs =>
          by_cases hex : exWs = ws
          · simp only [hex, ↓reduceIte]
            apply bind_preserves st1 ws a hp1_other hp1_rev
            intro s hsws hsa
            have hp := hp1_other s a hsws hsa
            rw [hpa, hex] at hp
            exact hsws (Option.some.inj hp).symm
          · simp only [hex, ↓reduceIte]
            have hpa_orig : st.peersById a = some exWs := by
              rw [← hst1_def] at hpa; unfold clearOldPeer at hpa
              cases oldAv with
              | none => exact hpa
              | some oldA =>
                  by_cases hold : oldA = a
                  · simp only [hold, ↓reduceIte] at hpa
                    exact hpa
                  · simp only [hold, ↓reduceIte] at hpa
                    rw [setFun_ne _ _ _ _ (Ne.symm hold)] at hpa
                    exact hpa
            have hex_av : st1.sessions exWs = some (some a) := by
              rw [hst1_sess]; exact h2 a exWs hpa_orig
            have hdrop_eq : dropSession st1 exWs =
                { sessions := setFun st1.sessions exWs none,
                  peersById := setFun st1.peersById a none } := by
              unfold dropSession
              rw [hex_av]
            rw [hdrop_eq]
            apply bind_preserves
            · intro s x hsws hsx
              dsimp only at hsx ⊢
              by_cases hsex : s = exWs
              · subst hsex; simp at hsx
              · rw [setFun_ne _ _ _ _ hsex] at hsx
                have hxa : x ≠ a := by
                  intro h
                  have hsx' : st1.sessions s = some (some a) := h ▸ hsx
                  have hp := hp1_other s a hsws hsx'
                  rw [hpa] at hp
                  exact hsex (Option.some.inj hp).symm
                rw [setFun_ne _ _ _ _ hxa]
                exact hp1_other s x hsws hsx
            · intro x s hxa hpx
              dsimp only at hpx ⊢
              rw [setFun_ne _ _ _ _ hxa] at hpx
              have ⟨hsx, hsws⟩ := hp1_rev x s hxa hpx
              have hsex : s ≠ exWs := by
                intro h; subst h; rw [hex_av] at hsx; cases hsx; exact hxa rfl
              rw [setFun_ne _ _ _ _ hsex]
              exact ⟨hsx, hsws⟩
            · intro s hsws hsa
              dsimp only at hsa
              by_cases hsex : s = exWs
              · subst hsex; simp at hsa
              · rw [setFun_ne _ _ _ _ hsex] at hsa
                have hp := hp1_other s a hsws hsa
                rw [hpa] at hp
                exact hsex (Option.some.inj hp).symm

end Orbit.RoomSession
