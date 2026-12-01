# Plat Twist

A map of homes near Frederick, Maryland that are not listed yet. A plat is the recorded map of a new subdivision. New communities show up in county plans and land records years before their first home reaches Zillow or Redfin. Plat Twist tracks those records and estimates what will be for sale, when, for how much, and with what view.

## What is in the repository

| Path | What it is |
| --- | --- |
| `data/leads.csv` | Communities, small subdivisions, lots and builders being tracked. One row each. |
| `data/listings.csv` | Individual homes and lots, listed or predicted. |
| `data/settings.json` | Every number the estimates use. All are starting guesses to tune. |
| `data/enriched.json` | Built by the script. Map locations, terrain, view scores, timing and price estimates. |
| `data/enrichment-report.json` | Built by the script. How each place was located and any errors. |
| `data/pipeline-features.json` | Built by the script. A copy of the county pipeline map layer. |
| `scripts/enrich.mjs` | The script that builds the three files above. |
| `app/`, `components/`, `lib/` | The Next.js website. |

## Updating the data

1. Write what you found to a findings file. The form is in `docs/FINDINGS.md`.
2. Run `node scripts/apply.mjs findings.json`. Fixed rules in `scripts/rules/` decide what changes. Every change is logged with its source.
3. Run `npm test`, then push to `main`.
4. The "Enrich data" GitHub Action runs the tests and the script and commits the results. Vercel then redeploys the site.

`RUNBOOK.md` has the full daily procedure.

To set a pin by hand, fill in the Latitude and Longitude columns for that row. The script uses them as given.

To run the script yourself: `npm install`, then `npm run enrich`. It needs open internet access.

## Running the site

```
npm install
npm run dev
```

To deploy, import this repository in Vercel. It is a standard Next.js project and needs no settings.

Optional: to show Google Street View inside each place page, create a Google Maps Platform API key limited to the Maps Embed API and to this site's address, then add it in Vercel as the environment variable `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` and redeploy. Without the key the page shows a link to Street View instead.

## Data sources

- Frederick County Residential Development Pipeline map layer (Frederick County GIS) for project locations and unit counts.
- MD iMAP Maryland Property Data parcel points (Maryland Department of Planning) for parcel locations by tax account number.
- MD iMAP Maryland Protected Lands (MDP, DNR, MDA) for protected land in view.
- AWS Terrain Tiles, built from USGS 3DEP, for elevation at about 30 meters per pixel.
- US Census geocoder and OpenStreetMap Nominatim for street addresses.
- OpenStreetMap and OpenTopoMap for the base maps.
- County planning documents, builder pages and listings for the facts in the CSV files. Each row links its source.

Owner lookups on the Maryland SDAT Real Property site are done by hand. Its terms do not allow automated collection, and this project does not scrape it.

## Limits

- Elevation is bare ground. Trees and buildings are not included, so a wooded lot can score well and still have no view.
- Large communities are measured at one point near the center. Individual lots will differ.
- Timing rules and score weights are starting guesses and have not been checked against past projects.
- Price estimates are the range of nearby new-home prices today, with no adjustment.
- Site development cost counts county fees only. Well, septic, driveway, power and clearing costs have no source yet.
- Floodplain, wetlands, water table and zoning are not included yet. Tree cover is from 2011 to 2013.
