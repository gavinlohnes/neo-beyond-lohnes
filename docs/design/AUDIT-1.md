# Design 1 audit

Baseline for GRAYSON-DESIGN-002 slice A. Source is master `b8ca70e` after the five-tab navigation cleanup in #807. Gavin assigned slice A to Codex and waived the L6b prerequisite for this slice alone. Slice A records the current interface for later Design 1 work.

## Inventory and evidence

Start with the [approved navigation map](../agent/GRAYSON-NAV-MAP-001.md) for the full screen and panel inventory. The [capture index](../agent/screenshots/GRAYSON-DESIGN-002/before/INDEX.md) lists each rendered baseline surface, the screenshot at 360 px viewport width, and its findings. The JSON alongside each screenshot contains the relevant axe selectors and contrast messages, including checks axe leaves for manual inspection.

- **TODAY:** the landing and the contextual tools reached through the catalog, including check-in and shift controls.
- **FUEL:** the landing, food lookup, meal and protein forms, barcode scan, meal tools, water and a seeded meal correction.
- **+LOG:** the chooser, its individual entry forms, and the current Ask Alfred sheet. The set entry opens TRAIN.
- **TRAIN:** the landing, active workout, routines, library, history, records, progress, Garmin and home workout surfaces.
- **YOU:** the landing, directory destinations, settings entry points, the eight Cave views, health and record history, weight trend and an older weight window, Weekly check-in, Shot log, its mover and doctor page.

The audit walks deterministic synthetic fixtures. It captures the rendered state associated with each index row. The navigation map also lists conditional states and record-level variants. Separate device-only flows such as camera permissions, share targets, lock-screen actions, and live Garmin sync require their own checks. Treat any map entry without a capture as outside the captured baseline.

## Reproduce and interpret

Run `scripts/design-audit` from the repository after installing dependencies and Playwright Chromium. To use installed Chromium set `BEYOND_BROWSER_EXECUTABLE` to its path. An optional first argument selects an output directory within the checkout. Use a fresh directory when comparing runs so earlier screenshots do not mix with new output.

Each surface runs through 320, 360 and 412 px Chromium viewports at default text size and at 200% of rendered text size. The larger profile doubles computed font sizes, including pixel-sized text. It is a stress test for text enlargement. Actual device font settings and mobile browser behavior still need a device check. Axe runs WCAG A and AA rules, including text contrast. Control borders, icons, chart marks and focus indicators require separate manual checks against 3:1. Contrast entries axe cannot resolve require visual inspection. Horizontal overflow is recorded separately.

The script counts rendered font sizes, foreground/background color literals, nonzero padding/gap values and shared component matches. Rendered color counts reflect the current cascade. Page captures include visible page chrome and neighboring sections. Modal captures audit the active dialog. Use the [source ledger](../agent/screenshots/GRAYSON-DESIGN-002/before/AUTHORED-CSS.json) to locate authored color declarations, font sizes and spacing by UI stylesheet, selector and line.

## Tap baseline

Counts begin on TODAY unless the row names another starting point. Opening a sheet counts as an action tap. Text entry, scrolling and typing a search query are excluded.

| Task | Action taps | Current path |
| --- | ---: | --- |
| Log water | 3 | +LOG → Water → +8 oz |
| Log a weigh-in | 3 | +LOG → Bodyweight → Log bodyweight, after entering the amount |
| Start a workout | 2 | TRAIN → Start workout, with a ready check-in fixture |
| Log a set | 1 after opening the workout | Enter weight and reps → Done set |
| Log a meal with Delta | 3 | Ask Alfred → Send → Save, with a mocked meal proposal |
| See today's food totals | 1 | FUEL |
| See weight trend | 2 | YOU → Weight |
| Ask Delta | 1 | Ask Alfred, its current label |
| Open former MORE destinations | 2 action taps from TODAY via directory search | YOU → select catalog result after entering the name. The catalog suite asserts each destination. |

The baseline records the taps before repeat logging, the design system and the later presentation changes. Later slices own their respective pass conditions.

## Findings to carry into later slices

- **Drive home:** red `#d0141b` text on black measured 3.79:1 at every width. The contrast target for this text is 4.5:1.
- **Cave → Brief:** one run measured small gray text at 3.61:1 on the dark surface at 320 px; the next run didn't reproduce it. Check it by hand.
- **Shot log:** the horizontally scrolling table needs a keyboard-focusable region at 200% text size.
- **Larger text:** the capture index identifies where horizontal overflow appears at 200%. Start with forms, focusable tables and primary actions.
- **Manual contrast:** check the listed selectors where axe could not reliably determine the background or foreground. The report preserves the automated findings and their measured profiles.
