# Surface brief: Waterline app (all pages)

Scope: the whole web app (index.html + app.js), every page. Mode: Operate.
Audience and job: see PRODUCT.md. Constraints: keep every feature, page, control and data path; static, strict CSP, light + dark.

## Direction contract

THESIS: Waterline is a forecast, so it reads like the weather forecast people check every morning: today's conditions, the next seven days, a warning when trouble is coming. It refuses the category default of a grey card dashboard with one accent and a generic line chart.

OWN-WORLD: Clear-sky blue (#1764c4 band, #0d2e57 navy shell bar) over a cool white ground (#f3f6fa); amber (#f2a93b ground, ink text) for tight; storm red (#b3261e) for under. Inter only, tabular figures, a tight 1.2 scale, 600 for headings and big numbers. Flat white panels with a hairline and 12px corners; one coloured band per page at most.

STORY: The visitor opens the app, sees from the band's colour and one sentence whether they are fine, scans the seven-day strip for the low day, then drills into Forecast, logs spending or edits bills.

FIRST VIEWPORT: Overview: navy shell bar; page title; the Today band full width: balance today (48px), a one-line condition ("Clear ahead", "Tight around Dec 27", "Under on Jan 3"), the seven-day strip of daily low balances with the lowest day marked, link to the full forecast; Spending money below.

FORM: Seven-day forecast strip with a status-coloured conditions band; seed: none (unavailable) (concept-seed could not run; direction chosen by the user from three presented: "Money forecast").

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
