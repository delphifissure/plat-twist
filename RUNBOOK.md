# Homecoming runbook

This is the procedure for the daily update and for an update on request. Read all of it first.

You gather findings. The code decides what to do with them. Do not decide whether something is new, worth tracking, at a new stage, off the market or worth an alert. `scripts/apply.mjs` does that.

## Ground rules

- Never report a fact that is not in a source you read during this run.
- Do not look anything up on the Maryland SDAT Real Property site.
- Do not copy photos. Do not record names of private people.
- Do not edit files in `data/` by hand.
- Do not start paid services, create accounts or change Vercel or GitHub settings.
- Write in plain English with short sentences.

## Steps

### 1. Set up

1. Clone `delphifissure/plat-twist` with push access. Run `npm ci`.
2. Run `npm test`. If it fails, stop and report the failure.
3. Open https://homecomings.vercel.app/health.json. Note it in the report if `enrichedAt` is more than 2 days old.

### 2. Get the list

Run `node scripts/apply.mjs --due`. It prints three lists.

- `check`: tracked places and listings due today, each with a question in `ask`.
- `research`: projects that appeared on or left the county pipeline map.
- `discover`: wider searches that are due. They come up weekly and monthly.

### 3. Gather findings

Work through the lists in that order. Use one lookup per item where you can. Stop after 40 lookups and leave the rest for tomorrow.

Write what you find to `findings.json` in the form given in `docs/FINDINGS.md`. For an item you checked with nothing new, write a finding with only its `id` and `source`. If you finished a `discover` list, add its name to `did`.

### 4. Apply

Run `node scripts/apply.mjs findings.json`.

If the output has `errors`, fix those findings and run it again. Everything else in the output needs no action. Do not commit `findings.json`.

### 5. Publish

1. Run `npm test`.
2. Commit the `data/` changes and push to `main`. End the commit message with the session attribution lines if the session provides them.
3. Wait for the "Enrich data" GitHub Action to finish. Then run `git pull --rebase`.
4. Run `npx next build`. If it fails, revert your commit, push, and report.
5. Open https://homecomings.vercel.app/health.json and confirm `enrichedAt` is today.

### 6. Log and report

1. Run `node scripts/data.mjs runlog '{"Kind":"Daily","Checked":"...","Changes":"...","Problems":"..."}'`. Commit and push.
2. Read `data/notify.json`. Start the report with any entry dated today. These are the things worth the owners' attention.
3. Then say in a few lines what changed and any problem. If nothing changed, say so in one line.

## Optional: the Claude Sheet

The sheet at https://claude.ai/artifact/EtH3rq1oc1bH7j6wMYE5Rd is a read-only copy. Skip this section if the session cannot reach it. Nothing depends on it.

1. Read columns A to C of **Leads** and **Future listings**. Save any status other than "To look into" and any note with `node scripts/data.mjs human '{"L-012":{"status":"Visited","notes":"..."}}'`. Never write to those two columns.
2. Read **Model settings**. Where a Value differs from `data/settings.json`, apply it with `node scripts/data.mjs setting <key> <value>`.
3. After step 5, run `node scripts/sheet-plan.mjs`. If `notes` is not empty, stop and report it. Otherwise send the edits to sheet id `706fa025-f5a4-4daa-88d3-418a8404af9c` with `applyEdits`, at most 60 per call. Copy the values exactly.
4. Run `node scripts/sheet-plan.mjs --commit`. Commit and push `data/sheet-snapshot.json`.

## When something fails

| Problem | What to do |
| --- | --- |
| `npm test` fails | Stop. Report the failing test. Do not push |
| "Enrich data" Action fails | Report its last log lines. Do not retry more than once |
| Site build fails | Revert your commit, push, report |
| Cannot push | Report it. Do not work around it |
| A source contradicts another | Report both as findings. The script picks the winner and records the other |
