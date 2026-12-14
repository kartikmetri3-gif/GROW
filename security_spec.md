# Security Specification — GROW Cloud Sync

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`dailyGoals`, `sessions`, `urges`, `marks`, `questionPapers`) is strictly owned by `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. Unauthenticated requests and cross-user reads/writes are denied everywhere by default.
3. All document IDs (`userId`, `dateKey`, `sessionId`, `urgeId`, `markId`, `paperId`) match strict length and regex bounds (`^[a-zA-Z0-9_\\-]+$`).
4. `uid` and `createdAt` / `serverCreatedAt` are immutable after creation, and creation/update timestamps match `request.time`.
5. No ghost/shadow fields may be injected into any document (`keys().hasOnly(...)` + `affectedKeys().hasOnly(...)`).
6. Numeric metrics (`actualMinutes`, `scoredMarks`, `maxMarks`, `hour`, `waitedSeconds`) and enum strings (`track`, `mode`, `quality`, `subject`, `urgeType`, `trigger`, `outcome`) are strictly range- and enum-validated (including `questionPapers` limited strictly to `jee`/`pu1` and `physics`/`maths`/`chemistry`/`computer_science`/`english`/`hindi`).

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Signed-in `userB` attempting `get` on `/users/userA` (PII email leak attempt).
3. Signed-in `userA` with `email_verified: false` creating `/users/userA`.
4. `userB` attempting `list` on `/users/userA/sessions`.
5. `userA` creating `/users/userA` with a ghost field `isAdmin: true` (shadow field).
6. `userA` creating `/users/userA/sessions/s1` with `uid: "userB"` (identity spoofing).
7. `userA` creating `/users/userA/sessions/s1` with `actualMinutes: 9999` (bounds violation).
8. `userA` creating `/users/userA/sessions/s1` with `track: "invalid"` (enum injection).
9. `userA` updating `/users/userA` while trying to mutate `createdAt` (immutable field violation).
10. `userA` creating `/users/userA/marks/m1` with `scoredMarks: 120, maxMarks: 100` (impossible score).
11. `userA` creating `/users/userA/urges/u1` with `hour: 32` (invalid hour).
12. `userA` creating `/users/userA` with a 1500-character ID or unverified client timestamp instead of `request.time`.
