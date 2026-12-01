# Plat Twist runbook

This is the procedure the daily update follows. It is also what to follow for an update on request. Read all of it before starting.

## What the service is

Plat Twist tracks homes near Frederick, Maryland that are not for sale yet. It has three parts that must always agree.

| Part | Where | What it is for |
| --- | --- | --- |
| Data sheet | Claude Sheet https://claude.ai/artifact/EtH3rq1oc1bH7j6wMYE5Rd | Where Dane and Kim read everything and give input |
| Data files | `data/` in github.com/delphifissure/plat-twist | The machine copy. The website is built from these |
| Website | https://plat-twist.vercel.app | Map, place pages, updates feed |

Rules for who writes what:

- People own four things in the sheet: the **My status** and **My notes** columns on Leads and Future listings, the **Requests** sheet, and the **Value** column on Model settings. Never overwrite these.
- The service owns every other cell. It changes facts only through `node scripts/data.mjs`, which writes the data files and records the change in the change log. It then copies the result into the sheet.
- If a person has typed over a service-owned cell, do not silently overwrite it. Treat it as a request, apply it with `data.mjs` if it is sound, and say so in the report.

## Ground rules

- Never state a fact that is not in a source you read during this run. Write "Not found" or "Not stated" where a fact is missing. Every change needs a source link.
- Do not run automated lookups on the Maryland SDAT Real Property site. Its terms forbid it. Owner lookups stay manual.
- Do not copy builder or listing photos. Link to them.
- Do not put private individuals' names in the data. Company and project names are fine.
- Write everything in plain English with short sentences.
- Never delete a row. A place that is gone gets Stage "Sold out" or a note, and stays.
- Do not start paid services, create accounts or change Vercel or GitHub settings.

## Setup for a run

1. Attach and clone the repository `delphifissure/plat-twist` with push access. Run `npm ci`.
2. Find the sheet's node with the Claude Docs connector, then read its sheets list. Every call uses the sheet id `706fa025-f5a4-4daa-88d3-418a8404af9c` and engine `workbook`.
3. Check health before changing anything:
   - The last "Enrich data" GitHub Action run succeeded (`gh api repos/delphifissure/plat-twist/actions/runs`).
   - `data/enrichment-report.json` shows no new errors and every entry under `steps.tileServers` has status 200.
   - https://plat-twist.vercel.app/health.json loads and its `enrichedAt` is under 2 days old.
   Record any failure in the run log and the report. Carry on with what still works.

## The loop

### Step 1. Take in what people entered

Nobody is expected to enter anything. Read these cells once and move on if they are empty or unchanged.

- Read columns A to C of **Leads** and **Future listings** (My status, My notes, ID). Save any status other than "To look into" and any note with `node scripts/data.mjs human '{"L-012":{"status":"Visited","notes":"..."}}'`.
- Read **Requests**. For each row with nothing in Done, do what it asks if it is within these rules, then fill Done with the date and Result with one line. If it is unclear or outside the rules, write why in Result and leave Done blank.
- Read **Model settings** columns B, C and G. Where a Value differs from `data/settings.json`, apply it with `node scripts/data.mjs setting <key> <value>`.

### Step 2. Review automatic alerts

Read `data/alerts.json`. The GitHub Action fills it when the county pipeline map adds a project or changes a unit count. For each alert, update the matching lead or add a new one, then run `node scripts/data.mjs alerts-clear`.

### Step 3. Check sources

Do the daily checks every run. Do the weekly checks on Mondays and the monthly checks on the first run of each month. An update on request does all three.

Keep the daily run light. Use at most 15 web searches on a normal day, 30 on a Monday and 45 on a monthly run. If a check finds nothing new, record nothing and move on. Do not re-research facts that have not changed.

**Daily**
- Each row of Future listings with Status "Listed" or "Pending": is it still for sale, and at what price? Search by address. Update Status and Listed price.
- Each lead with Stage "Coming soon", "Plat filed" or "Site work started": any sign that sales opened or a builder was named?
- News search for the names of the unannounced communities: Cherry Run, Gordon Mill, Calumet, Winpenny Tell, Christoff, Mayne Property or Upland Woods, Lake Linganore Alpine, The Ridges at Long Branch.

**Weekly**
- New single-family construction and lot listings in Frederick County up to about $1.3M, especially ones that mention views. Add new ones.
- Each builder in `data/plans.csv`: plan list and starting prices at its community. Update or add plans.
- Frederick County Planning Commission agenda and staff reports for the newest meeting, and the City of Frederick Planning Commission agenda.

**Monthly**
- Frederick County "Development Review Projects" monthly list in the county archive. Note every preliminary plan, final plat, combined plat or agricultural cluster plan that creates single-family lots.
- A newer edition of the county Residential Development Pipeline document.
- Town news for New Market, Middletown, Myersville, Thurmont, Walkersville and Brunswick.

### Step 4. Record changes

Use `node scripts/data.mjs`. See the top of that file for every command.

- Change a fact: `node scripts/data.mjs set L-012 "Stage" "Plat filed" --source "County filings Dec 2026|https://..."`. When Stage changes, set "Stage date" too.
- New place: `node scripts/data.mjs add leads '{...}'`. Fill Name, Kind, Area, Builder, Price and stage, Views, Next step, Source, Stage, Town, and a Location query (street address) or Pipeline match (county file number) so it can be put on the map.
- New home or lot: `node scripts/data.mjs add listings '{...}'`.
- New builder plan: `node scripts/data.mjs add plans '{...}'`.
- Link columns use the form `Label|https://url`. Use ` ;; ` between two links.

### Step 5. Publish

1. Run `node scripts/enrich.mjs --selftest`, then commit and push to `main`. End the commit message with the session attribution lines if the session provides them.
2. A push that changes data starts the "Enrich data" Action. Wait for it to finish, then `git pull --rebase`. It adds locations, views, timing and price estimates.
3. Run `npx next build` to confirm the site still builds. If it fails, fix it or revert your change before going on.
4. Confirm https://plat-twist.vercel.app/health.json shows today's `enrichedAt` and the expected counts. Vercel can take a few minutes.

### Step 6. Bring the sheet in line

The sheet is a read-only export for convenience. If this session cannot reach it, skip this step and say so. The data files and the website are what matter.

1. Run `node scripts/sheet-plan.mjs`. It prints the exact cell writes needed, as edits for the sheet.
2. If `notes` is not empty, stop and report what it says.
3. Send the edits to the sheet with `applyEdits`, at most 60 edits per update, each update using the revision the last one returned. Copy the values exactly. Do not retype or reword them.
4. Run `node scripts/sheet-plan.mjs --commit`, then commit and push `data/sheet-snapshot.json`.
5. New rows get "To look into" in My status. Existing My status and My notes cells are never written.

### Step 7. Log and report

1. `node scripts/data.mjs runlog '{"Kind":"Daily","Checked":"...","Changes":"...","Problems":"..."}'`, then repeat step 6 so the Run log sheet has the new row, and push.
2. Report in a few lines: what changed, what needs Dane's attention, and any problem. If nothing changed, say so in one line.
3. Something is time-sensitive when sales open, an interest list opens, a builder is named, a price drops, or a tracked home goes pending. Lead the report with it.

## When something fails

| Problem | What to do |
| --- | --- |
| Cannot reach the sheet | Do steps 2 to 5 and 7. Say the sheet is behind. The next run catches up, because step 6 always compares against the last snapshot |
| Cannot reach the repository | Update the sheet's Requests results only. Report it. Do not edit service-owned cells by hand |
| Enrich Action fails | Read its log, fix the script if the cause is clear, otherwise revert the data change that broke it and report |
| A map or elevation server is down | Leave existing values. The script keeps old locations only if the server answers, so do not commit a result that lost pins. Compare `summary.located` with the previous report first |
| Site build fails | Revert to the last commit that built. Report |
| A source contradicts itself | Record the more official source, and put the conflict in "Price and stage" in plain words |

## Checks that keep it honest

- `summary.located` and `summary.withTerrain` in `data/enrichment-report.json` should not drop from one run to the next without a reason.
- The number of rows in each sheet equals the number in the matching table from `sheet-plan.mjs --csv`.
- Every row added in this run has a source link that opens.
