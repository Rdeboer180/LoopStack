# Phone and Mac: what each has, and the plan to connect them

Nov 27, 2026. LoopStack is one product on two surfaces (phone: the in-the-moment glance; Mac: review and build). This maps what exists on each today and the order to connect them. Nothing here is built yet.

## What each has

### On both (shared or close)

| Feature | Phone | Mac | Shared today |
|---|---|---|---|
| Glance (period TLDR) | Trends home | Top of dashboard | One component, `src/components/Glance/GlanceView.tsx` |
| Glucose now | Hero on Trends | Glucose now tile | Separate code |
| Time in range, key numbers | Overview tab | Tiles | Separate code |
| Daily trend heads-ups (PROD-2) | Notifications + Weekday hours | Pinned tile | `src/lib/alerts/trendHeadsUp.ts` |
| Day tracker (PROD-2) | Weekday hours | Pinned tile | `dayHourGrid` |
| Hour by hour | Insights → Hourly | Tile | Separate code |
| Tracked suggestions | Fix Log → Tracked | Suggestions view | Same record (`src/lib/tracking/transfer.ts`), moved by copy and paste |
| Targets, what we've learned | Profile | Settings → You | Same fields and storage keys, but each device keeps its own copy |
| Notifications | 7 categories, through iOS | 3 categories, only while the app is open (`desktop/src/data/notify.ts`) | Same alert engine and preferences |
| Food absorption | Insights → Absorption (by preset and food) | Favorite foods tile | `absorptionProfile.ts` |
| Report for the care team | Clinic report, Brief and Full PDF | Care-team review, fixed AGP order, PDF and Mail | Two separate builders |
| Claude | API key for Ask data and the clinic report | API key for Build, plus the MCP connection | Separate keys (correct: keys never travel) |

### Phone only

- **Apple Health as a data source**, alone or combined with Nightscout. The Mac reads Nightscout or the sample patient only, so someone without Nightscout can't use the Mac with their own data.
- **Activity and recovery:** steps, sleep, workouts, and glucose after exercise.
- **Insulin today** ledger and the Treatment tab (extra insulin, observed carb ratio).
- **Loop mode:** closed loop against manual time.
- **Insights:** Basal (quiet stretches), Tuning (Sensitivity today), Day of week report.
- **Recurring lows and highs** (`RiskWindowList`, "4 of the last 6 weeks"). The Mac passes `riskWindows: []` to the alert engine.
- **Inbox:** the record of every finding.
- **Notification settings** with the live queue.
- **Fix Log and Commit Log:** staged changes with the Claude hand-off, and outcomes after a commit (tracking, positive, neutral, negative). This is a second lifecycle beside the portable tracked record.
- **Loop settings entered by hand** with a "last confirmed" date (`loopTherapyStore.ts`).
- **Ask data:** an evidence report for one question, a Claude answer, and export.

### Mac only

- **Dashboard you arrange:** a 12-column grid, presets, edit layout, drag with a keyboard twin.
- **Care-team review:** a fixed clinician read, report styles, PDF and Mail.
- **Care-team thread and Email**, and **Notes** sorted "for my endo" or "for LoopStack".
- **Suggestions → Next build → Loop proposals** (SAFE-5a), and **Build notes**.
- **Feature library:** personal patches on and off, Loop and Learn customizations.
- **Build:** chat, ask, and Claude-drafted Loop features as reviewed diffs. **AI connection** through the MCP server.
- **Your Loop:** reads the GitHub fork, starts builds, knows build expiry.
- **Tiles:** Device life (pod age, sensor day, Loop build expiry), What Loop did (14 days × 24 hours), Before and after, Weekday by hour evidence, Daily glucose, Review queue.
- **Favorite foods → Add to Loop favorites.**
- **Sync folder** (`desktop/electron/foldersync.cjs`), first-run setup.

### Picks from Nov 22 that aren't built yet

- "Insulin today" as a second view on the Mac, and "What Loop did" as a second view on the phone.
- Phone Ask data linking to continue in the Mac's chat.
- iCloud sync for tracked suggestions. Copy and paste is the interim path.

## How data moves today

- **Code:** the Mac imports about 20 phone modules through the `@` alias (engines, Glance, alert engine, therapy limits, the tracked record).
- **Tracked suggestions:** copy and paste on the phone. On the Mac: copy and paste, the sync folder, and the build-notes file for MCP.
- **Nothing else crosses.** Notes, Loop settings, targets, Apple Health data, build status, the care-team packet and chat all stay on the device they were made on.

## The plan

The rules:
- One record per thing, carried in the person's own folder.
- No LoopStack server, and keys and tokens never travel.
- The phone stays the glance and the alert surface; the Mac stays review and build (LAYOUT-1).
- Nothing on either side writes to Loop outside SAFE-3's reviewed fork, build and TestFlight path.

### Phase 1. The pipe (everything else depends on it)

1. **Give the phone the Mac's sync folder.**
   - Add the iCloud capability and a ubiquity container to `com.ryandeboer.loopstack`, plus a small Capacitor plugin. Today `App.entitlements` has HealthKit only.
   - The folder appears on the Mac under iCloud Drive → LoopStack, and the Mac's sync folder points at it.
   - Fallback with no entitlement: the phone shares a `.loopstack` file through the Share sheet (AirDrop or Files), and the Mac opens it. `@capacitor/share` and `@capacitor/filesystem` are already installed.
2. **Generalize `transfer.ts` into `src/lib/sync/`.**
   - One file per record, with a versioned header and a pure clean-and-merge where the later item wins.
   - Keep foldersync's rule: an unreadable file is never written over.
   - Build the main-process copy from the TypeScript at build time instead of hand-mirroring it the way `tracked.cjs` is now.
3. **The records:**

   | Record | Direction | Carries |
   |---|---|---|
   | tracked | both ways | Exists today |
   | profile | both ways | Targets, what we've learned, foundations, Loop settings on file, notification preferences |
   | notes | both ways | Notes and who each is for |
   | build | Mac → phone | Loop version, build expiry, staged and built items |
   | health | phone → Mac | Phase 3 |

**Done when** a suggestion tracked on the Mac shows on the phone without copy and paste, and back.

### Phase 2. The same you on both

- **Profile record.** When the Nightscout profile has a Loop setting, it wins, because that is what Loop runs. Hand-entered phone values fill the gaps. Each value says where it came from ("From Nightscout" or "Entered on your phone, Nov 20").
- **One change lifecycle on the phone.** Fold the Fix Log and Commit Log into the tracked → staged → built record, with the Commit Log outcome carried as a field. The Mac's Before and after reads it.
  - Outcome words must stay observations, never causes (SAFE-4): "glucose after lunch ran 12 mg/dL lower in the 14 days since", never "the change worked".

### Phase 3. Phone data on the Mac (the biggest unlock)

- The phone writes a rolling Apple Health snapshot to the folder: CGM, insulin, carbs, workouts, steps and sleep, 90 days, compressed.
- The Mac adds "Apple Health, from your iPhone" as a data source beside Nightscout, with the phone's combined-source rules.
- **What it unlocks:**
  - Loopers without Nightscout can use the Mac with their own data.
  - The Mac gets activity and recovery.
- **Limits to show:**
  - Apple Health doesn't carry Loop's active insulin, carbs on board, predictions or temp-basal schedule.
  - Tiles that need Nightscout say so. What Loop did takes scheduled basal from the profile record.
- **Privacy:** off by default. The setting says plainly that health data goes to the person's own iCloud Drive, and that it is end-to-end encrypted only with Advanced Data Protection.

### Phase 4. Close the gaps with engines that already exist (no new math)

These can start now; they don't wait on sync.

- **Mac gains:**
  - Insulin today, as a second view on What Loop did (the Nov 22 pick). Port it in Loop-adjusted and you-started terms (DATA-1, DATA-2), not the phone's "Bolus share" tile.
  - Loop mode.
  - Basal quiet stretches.
  - Sensitivity today.
  - Recurring lows and highs: feed `riskWindows` into `notify.ts`.
  - The Inbox, as a record.
  - Activity, after Phase 3.
- **Phone gains:**
  - What Loop did, as a second view on Insulin today (the Nov 22 pick).
  - Device life with Loop build expiry, from the build record, plus a heads-up 7 days before the build expires.
  - "Note this" on any screen, which lands in the Mac's Notes. A "For my endo" note shows in the care-team review.
- **Notifications have one owner.**
  - When the two are linked, the phone fires and the Mac shows the Inbox, so nothing buzzes twice.
  - The Mac fires only when no phone is linked.

### Phase 5. One report, one chat

- **One care-team packet builder.** The Mac's review order is the spine (PROD-1, VIS-10). The phone's Brief is page one and its Full adds the settings overview. Both share the same PDF.
- **Chat lives on the Mac** (the Nov 22 pick). Phone Ask data gets "Continue on Mac":
  - The evidence report goes to the folder, and Build opens with it.
  - It shows exactly what's sent first (SAFE-7).
  - Each device keeps its own Claude key.

### Stays on one side by design

- **Mac only:** arranging the dashboard, the feature library, Build, patches, commits, GitHub, MCP. The phone shows build status, but never starts a build or commits, because SAFE-3's diff read and dosing confirmation belong on the big screen.
- **Phone only:** reading Apple Health, iOS notifications, the live glance.

## Order

| | Depends on | Ships in |
|---|---|---|
| Phase 4, Mac side | nothing | Mac app |
| Phase 1 | Apple developer account: iCloud capability | Phone (TestFlight) + Mac |
| Phase 2 | Phase 1 | Both |
| Phase 3 | Phase 1 | Both |
| Phase 4, phone side | Phase 1 (build record, notes) | Phone |
| Phase 5 | Phases 1 and 2 | Both |

## Decisions for Ryan

1. **The pipe:** an iCloud Drive folder (needs the capability and a new TestFlight build), AirDrop files only, or pairing over the local network.
2. **Health data in iCloud:** OK as an opt-in, or keep the Mac on Nightscout only?
3. **Notifications:** the phone owns them when linked (recommended), or both fire.
4. **The report:** the Mac's care-team review as the one packet (recommended), or keep the phone's Clinic report separate.
