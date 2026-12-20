# Wave 1 · Sunday baseline for P

Run `node scripts/verify_planner_baseline.cjs` from the Command checkout. For one path use `--only cleared-phone`. Each run prints a fresh temporary folder containing screenshots and `trace.json` with ordered clicks, keys, IDs, changes, wrong turns and timings. No app edits or external services are needed.

Recorded on d768254 (45.3.0), Node 22.15.0, headless Edge 159.0.4402.72. The isolated layout harness started each light-theme case at 20:00 Beirut, Sunday 20 Dec 2026. The full run took 14.8 s with eight passing paths, one separate data-loss observation and 23 screenshots.

## Opening Day

Counts are Today / Earlier / Tuesday. Positions measure the top of the indicated Day action in CSS px. The capture field is separate.

| Fixture | Counts | Planning badge | Day action | Phone 390×844 | Desktop 1440×786 |
| --- | --- | --- | --- | ---: | ---: |
| zero | 0 / 0 / 0 | 0 | Example draft | 294 | 350 |
| sunday | 0 / 20 / 2 | 10 | Review 20 plans | 291 | 353 |
| cleared | 0 / 20 / 2 | 0 | Review 20 plans | 291 | 353 |
| stress | 2 / 96 / 2 | 2 | Verify hold | 298 | 334 |

Both 22-plan cases show 6h 40 earlier, 40 min Tuesday and 4h available today. Fajr is 05:20 tomorrow. The phone lists it under Coming up. The desktop also shows it in the header.

- **Sunday** has nine overdue Earlier IDs (`file_12` through `file_20`) and one overdue Sunday prep alarm on `tue_call`. Its plan date stays Tuesday alongside `tue_visit`. All dates showed all 22 IDs once, with Due on exactly those ten. Tapping Planning returned to Day without opening that set.
- **Cleared** starts a fresh context with the same 22 IDs and no alarms. The script makes no claim about resolving the ten through the UI. Earlier contains `blind_1` through `blind_3`, `quote`, `outline`, `notes`, `audit` and `file_8` through `file_20`.
- **Stress** has one overdue Earlier ID (`file_12`) and one overdue Today ID (`late_today`). The matured transfer `hold` appears separately. Verify showed the amount and maturity. Not yet left it open. All 100 IDs reconciled.
- **Data loss on cold open** occurred in a separate phone control. Giving the three November reviews the identical title “Blind-spot review” reduced 22 to 20 before any taps. The local ledger retained `blind_1` and put `blind_2` and `blind_3` in `deletedIds` despite different dates. The main cases include the date in each title. Run `--only identical-phone` to inspect this observation independently.

## Actions and elapsed time

One measured run. Times include CDP dispatch, automatic scrolling and assertions. The harness also waits 300 ms after inserting text, 120 ms after a key and 500 ms on reload. Screenshots are outside the timed steps. Taps count hit-tested pointer clicks. Keys are separate. Wrong turns were scripted probes. **Human comprehension, five-second recognition and physical touch remain unverified.**

| From Day unless continuing a sequence | Taps | Phone ms | Desktop ms |
| --- | ---: | ---: | ---: |
| Sunday · tap badge, then All dates | 1 + 1 | 10 + 25 | 11 + 17 |
| Stress · Verify, Not yet | 2 | 31 | 36 |
| Stress · tap badge, then All dates | 1 + 1 | 18 + 43 | 15 + 35 |
| Cleared · Plan tools, Smart balance, dismiss | 2 + 1 | 24 + 12 | 16 + 6 |
| Review, Select top 3, cancel | 2 + 1 | 39 + 13 | 21 + 8 |
| Review, select quote and outline | 3 | 32 | 21 |
| Uncheck outline, check notes | 2 | 10 | 7 |
| Bring 2 to today | 1 | 35 | 27 |
| Check quote menu for Start, Escape | 1 + key | 161 | 144 |
| Undo, then scripted reload | 1 + reload | 13 + 639 | 13 + 622 |
| Plan tools, Evening close, Close the day | 3 | 45 | 39 |
| Plain capture, Enter | 1 + key | 464 | 478 |
| Zero · mixed Arabic/English capture, Enter | 1 + key | 480 | 477 |

Smart balance stopped at “nothing to balance”. Select top 3 chose three November reviews totaling 60 minutes. Cancelling preserved all plans. No 30-minute proposal or automatic Swap was available. Manually selecting, replacing and applying took **six taps** excluding those detours (77 ms phone, 55 ms desktop). The preview used the four-hour budget and showed 3h 35 free.

Only `quote` (15 min) and `notes` (10 min, mixed text) moved from Dec 19 to Dec 20. Counts went **0/20/2 → 2/18/2 → 0/20/2**. No Start appeared in Day or the row menu, so an interruption and resume could not be exercised. Undo restored the move and the layout harness's reminder comparison still matched after reload.

Evening close allowed zero additions without a direct “I'm done” button. Both undated captures saved one unchanged title without an alarm for Monday morning at this hour. Opening Tomorrow to verify each row took one additional tap.
