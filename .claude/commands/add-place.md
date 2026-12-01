---
description: Add a place, home or lot to track
---
Add this to Plat Twist: $ARGUMENTS

Research it first. Find the stage, builder, price, any view description, and a source link. Decide whether it is a lead (a community, subdivision or lot) or a listing (one home or lot for sale). Check `data/leads.csv` and `data/listings.csv` so it is not a duplicate. Add it with `node scripts/data.mjs add ...`, giving a street address in "Location query" or a county file number in "Pipeline match" so it gets a map pin. Push, wait for the "Enrich data" Action, pull, run `npx next build`, and report what was added and what could not be found.
