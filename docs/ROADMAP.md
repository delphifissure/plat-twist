# Roadmap

The goal is a service that runs itself. Each item below moves a routine decision out of the runbook and into code with a test. Do them in order. Each one should end with `npx next build` passing and a line in this file marked done.

## 1. Rules engine for routine decisions

Done 2026-12-01. The rules are in `scripts/rules/`, the findings format is in `docs/FINDINGS.md`, and `npm test` runs the tests. The pin and row-count checks live in `scripts/enrich.mjs` and `scripts/data.test.mjs`.

Create `scripts/rules/` with one small module per decision and a test file for each, run by `npm test`.

| Decision | Rule to implement |
| --- | --- |
| Is this new or already tracked? | Match by county file number, then tax account, then normalized address, then similar name within 300 m |
| Should it be tracked? | Creates at least one single-family lot in Frederick County, not age-restricted, not townhome-only |
| Which source wins? | County record, then builder page, then listing site, then news. Newest wins within a tier. Keep the losing value in a conflicts column |
| What stage is it in? | Each stage requires a named piece of evidence. Stages only move forward unless a record shows expiry or withdrawal |
| Is it still alive? | A listing missing on two runs in a row goes off the market. Built equals approved means built out. No new evidence for 24 months means stalled |
| Is the new data believable? | Hold back a price change over 25%, a pin move over 1 km, or a drop in row counts. Keep the old value and write an alert |
| How often to check it? | Close to selling daily, approved weekly, early proposals monthly. Add a "Next check" date per row |
| Is it worth an alert? | Fit score above a threshold, and an event of type sales open, builder named, price drop, or new place with a high view score |

Add `scripts/apply.mjs`, which takes a JSON file of findings from the research step and applies them through these rules. After that, the research step only gathers findings and never decides.

## 2. Ownership and builder inference from bulk data

Done 2026-12-01. The public MD iMAP data has no owner name field, so the rule works from the last sale and the owner's mailing address. See `scripts/rules/builder.mjs`. Still open: add more companies to `data/builder-entities.csv` as sources for their office addresses are found.

Download owner and last-sale fields for tracked tax accounts from the MD iMAP Maryland Property Data service in `scripts/enrich.mjs`. Keep company names only. Flag a sale to a known builder or developer company. Build `data/builder-entities.csv` mapping company names to builders. Use it to set "Likely builder" with a stated basis and confidence.

## 3. Calibrate timing

Partly done 2026-12-01. The county archive holds no past pipeline editions, and its monthly Permit Report has county totals only. So history could not be measured. Instead `scripts/enrich.mjs` now records milestone dates in `data/pipeline-history.json`, and `scripts/rules/timing.mjs` replaces each guess once 8 projects are measured. Still open: find past editions elsewhere, such as the county planning office or the Internet Archive.

Use the county Residential Development Pipeline editions over several years to measure months from each stage to first permits. Replace the guesses in `data/settings.json` under `timing`.

## 4. Fit score and criteria

Done 2026-12-01, early, because the alert rule in item 1 needs it. The rule is `scripts/rules/fit.mjs`. The weights are starting guesses.

Add a `criteria` block to `data/settings.json`: target price, ceiling, minimum view score, areas. Compute a fit score per place. Sort the site by it by default.

## 5. Favorites on the site

Done 2026-12-01, in the browser only. Still open, and a question for the owners: a small hosted database so favorites are shared between devices.

Add favorite and rule-out buttons stored in the browser first. Move to a small hosted database only if the owners want them shared between devices. Ask before adding a hosted database.

## 6. Better views

- Done 2026-12-01. Checked the 3D view in a browser. "From the site" was about 200 m in the air. It now stands 17 m above the ground at the pin. The Maryland six-inch imagery loads and now covers the whole view.
- Done 2026-12-01. The ring measurements use the Maryland 1 m LiDAR bare-earth elevation from MD iMAP, with the 30 m tiles as a fallback.
- Done 2026-12-01. Tree cover toward the view comes from the MD iMAP canopy cover layer and lowers the view score. The layer is from 2011 to 2013 at 30 m. Still open: a newer or sharper canopy source.
- Google Photorealistic 3D Tiles is the only route to true 3D with trees and buildings, and to a view from standing eye level. The free model cannot go below about 8 m. It needs a Google Cloud billing account and an API key from the owners. Do not add it without that.
- Done 2026-12-02 for the numbers and the parcel line on the 3D view. Real trees in the picture wait for the Google tiles. Was: show a wooded site two ways. As it is today, and with the trees on its own parcel cleared. Trees on neighbouring land stay. Use the county parcel outlines to split the tree cover, and count only the trees beyond the parcel against the view score.

## 7. Site development cost

Partly done 2026-12-01. County impact fee and public water and sewer connection fees are filled in with sources. Each place has its water and sewer category and distance to the nearest road from Frederick County GIS, and `scripts/rules/cost.mjs` adds up what is known. Still open: well, septic, driveway, power line, clearing and forest fee inputs. They need local quotes or a reliable published source.

Research the blank cost inputs in `data/settings.json`, with sources. Add distance to the nearest road and public water and sewer status. Compute the estimate and show its basis.

## 8. Fix approximate pins

Partly done 2026-12-01. A street address is now looked up in the MD iMAP parcel records first, which moved ten pins onto their parcels. Still approximate: The Farm at McKaig, 0 Mountain Church Rd, Simmers property, Jesse Smith Rd, the Daysville Rd lot, 2721 Pavilion Ln and 3 Stroup Ct. These need a tax account number found by research.

The Farm at McKaig, 0 Mountain Church Rd, Simmers property, Jesse Smith Rd and the listings placed on a street or community centre. Use parcel data where an account or address can be found.
