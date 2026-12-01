# Findings file

The research step writes one JSON file of findings. `node scripts/apply.mjs findings.json` applies it. The script makes every decision. The researcher only reports what a source says.

Never report a fact that is not in a source you read. Leave a field out when the source does not state it.

## Shape

```json
{
  "did": ["weekly"],
  "findings": [
    { "kind": "place", "id": "L-012", "source": { "label": "County staff report Dec 2026", "url": "https://www.frederickcountymd.gov/...", "date": "2026-12-01" },
      "evidence": "final plat filed", "evidenceDate": "2026-11-18", "facts": { "Approved units": "610" } },
    { "kind": "listing", "id": "FL-003", "found": true, "source": { "label": "Zillow", "url": "https://www.zillow.com/..." }, "facts": { "Listed price": "739990" } },
    { "kind": "listing", "id": "FL-004", "found": false, "source": { "label": "Zillow search", "url": "https://www.zillow.com/..." } },
    { "kind": "plan", "builder": "Wormald Homes", "community": "Rosehaven", "plan": "The Emerson", "source": { "label": "Wormald", "url": "https://wormald.com/...", "kind": "builder" }, "facts": { "From price": "789900" } }
  ]
}
```

`did` lists the search lists from `--due` that were finished: `weekly`, `monthly`, or both. Leave it out otherwise.

## Every finding

| Field | Meaning |
| --- | --- |
| `kind` | `place` for a community, subdivision or lot. `listing` for one home or lot for sale. `plan` for a builder floor plan |
| `source` | `label` and `url`, both required. `date` is the date of the document, as YYYY-MM-DD. Leave it out to use today. Add `"kind": "builder"` only for a builder's own website |
| `facts` | Column names and new values, as text. Use the exact column names in the CSV files |

A finding with an `id`, a `source` and nothing else means "checked, nothing new". Send one for every item on the `--due` list that you looked at, so it is not listed again tomorrow.

## Place

- For a tracked place, give its `id`.
- For a place that may be new, give `name`, `town`, `county`, `singleFamilyLots`, `ageRestricted`, `townhomeOnly`, and as many of `fileNumbers`, `taxAccounts`, `address`, `lat`, `lon` as the source states. The script checks if it is already tracked and if it qualifies.
- `evidence` is one of the names below. A new place must have one. `evidenceDate` is the date of the event.

| Evidence | Stage it proves | Source it needs |
| --- | --- | --- |
| `proposal` | Proposed | any |
| `rezoning approved`, `annexation approved` | Rezoned or annexed | county or news |
| `preliminary plan filed` | Preliminary plan filed | county |
| `preliminary plan approved` | Preliminary plan approved | county |
| `listed as approved` | Approved, stage unknown | county |
| `final plat filed`, `final plat recorded` | Plat filed | county |
| `site work` | Site work started | county, builder or news |
| `interest list` | Coming soon | builder or listing site |
| `sales open` | Selling | builder or listing site |
| `lot listed` | Lot listed | builder or listing site |
| `sold out` | Sold out | county, builder or listing site |
| `plan expired`, `application withdrawn` | Stalled | county |

## Listing

- For a tracked listing, give its `id` and `found`: `true` if it is still for sale, `false` if you could not find it.
- For a new one, give `address`, `community`, `county`, `singleFamily` (true or false), `ageRestricted`, `townhomeOnly`, and `lotOnly` (true for land with no house).
- `Status` in `facts` may be `Listed`, `Pending` or `Sold`.

## Plan

Give `builder`, `community` and `plan`. Give `leadName` if the place is tracked under a different name.

## What comes back

The script prints what it changed and what it did not.

| Key | Meaning | What to do |
| --- | --- | --- |
| `changes`, `added` | Written to the data | Nothing |
| `held` | A price change over 25%. The old value was kept | Nothing. It is accepted if it is reported again on a later day |
| `conflicts` | A weaker source disagreed. The value was kept and the disagreement recorded | Nothing |
| `skipped` | Not tracked, with the reason | Nothing |
| `notes` | A stage did not move, with the reason | Nothing |
| `errors` | A finding was malformed | Fix that finding and run the file again. Running a file twice is safe |

## Rules that are never broken

- No source on the Maryland SDAT Real Property site. The script refuses it.
- No names of private people. "Landowner or developer" accepts company names only.
- No copied photos. Use links in the form `Label|https://url`.
