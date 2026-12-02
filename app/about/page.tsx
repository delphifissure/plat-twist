import { loadData } from '@/lib/data';

export const metadata = { title: 'How it works | Plat Twist' };

export default function About() {
  const { places, builders, plans, generatedAt, settings } = loadData();
  const byBuilder = [...new Set(plans.map(p => p.builder))].map(b => { const ps = plans.filter(p => p.builder === b && p.sqft && p.price); return { b, n: plans.filter(p => p.builder === b).length, sq: [Math.min(...ps.map(p => p.sqft!)), Math.max(...ps.map(p => p.sqft!))], pr: [Math.min(...ps.map(p => p.price!)), Math.max(...ps.map(p => p.price!))], where: [...new Set(plans.filter(p => p.builder === b).map(p => p.community))].join(', ') }; });
  const pinned = places.filter(p => p.lat != null).length, measured = places.filter(p => p.terrain).length;
  const lag = settings.timing.monthsToFirstSales as Record<string, [number, number]>;
  const c = settings.criteria, r = settings.rules; const money = (n: number) => '$' + n.toLocaleString('en-US');
  return (
    <main className="prose">
      <h1>How Plat Twist works</h1>
      <p>Plat Twist is a map of homes near Frederick, Maryland that are not listed yet. A plat is the recorded map of a new subdivision. A new community shows up in county plans and land records years before its first home reaches Zillow or Redfin. This site tracks those early records and estimates what will be for sale, when, for how much, and with what view.</p>
      <p>It shows {places.length} places. {pinned} are on the map and {measured} have a measured view. {generatedAt ? `The location and terrain data was last rebuilt on ${generatedAt.slice(0, 10)}.` : 'The location and terrain data has not been built yet.'}</p>

      <h2>The three groups</h2>
      <ul>
        <li><b>Predicted.</b> Land that is proposed, rezoned, annexed or approved for homes. Nothing is for sale. The builder is often not announced.</li>
        <li><b>Coming soon.</b> A final plat is filed, site work has started, or a builder has an interest list.</li>
        <li><b>On the market.</b> New homes and lots that can be bought now. They are here for comparison and as price evidence.</li>
      </ul>

      <h2>Where the pins come from</h2>
      <p>Each place page says how its pin was placed. In order of preference:</p>
      <ol>
        <li>The Frederick County Residential Development Pipeline map layer, matched by county file number or project name. The pin is the center of the project outline.</li>
        <li>MD iMAP Maryland Property Data parcel points from the Maryland Department of Planning, matched by tax account number.</li>
        <li>MD iMAP Maryland Property Data again, matched by street address when exactly one parcel has that address.</li>
        <li>The US Census geocoder for other street addresses. This gives a position along the street, which can be a few hundred feet from the house site on a large lot.</li>
        <li>OpenStreetMap Nominatim when only a street name is known. These pins have a dashed outline and are approximate.</li>
        <li>The town center when nothing else is found. These pins have a dashed outline and no view is measured.</li>
      </ol>

      <h2>How the view is measured</h2>
      <p>Elevation comes from AWS Terrain Tiles, which are built from USGS 3DEP data, at about 30 meters per pixel. From each exact pin the site measures:</p>
      <ul>
        <li>How high the site sits above the ground {settings.view.ringMeters} meters away. This and the next two measures use the Maryland 1 meter LiDAR bare-earth elevation from MD iMAP where it answers.</li>
        <li>How much of the first {settings.view.ringMeters} meters toward the most open view is under trees, from the Maryland canopy cover layer (NASA and the University of Maryland, mapped 2011 to 2013 at 30 meters). Trees on the site's own parcel can be cleared, so only trees beyond the parcel count. The parcel outline is from Frederick County GIS. Full tree cover beyond the parcel takes {-settings.score.treesTowardView} points off the score, and {settings.view.woodedCanopyPct}% or more adds the label Wooded. A site that is wooded today but would open up when cleared is labelled Wooded lot.</li>
        <li>The biggest drop within {settings.view.ringMeters} meters and the grade in that direction. A steep drop makes it less likely that something is built in front of the view.</li>
        <li>How much ground within {settings.view.viewshedRadiusKm} km is in line of sight from {settings.view.eyeHeightMeters} meters above the ground, which is standing eye level.</li>
        <li>Whether Sugarloaf Mountain, South Mountain, Catoctin Mountain or Lake Linganore is in line of sight.</li>
        <li>How much of the visible ground is protected land in the MD iMAP Maryland Protected Lands layers. These include farm preservation easements, forest conservation easements, parks and federal land.</li>
        <li>Which other tracked projects with at least 10 homes still to build are in line of sight within {settings.view.pipelineInViewRadiusKm} km.</li>
      </ul>
      <p>The view longevity score starts at {settings.score.base}. It adds up to {settings.score.dropOff} points for the drop-off, {settings.score.downslopeGrade} for the grade, {settings.score.protectedInView} for protected land in view and {settings.score.unbuildableForeground} for steep ground nearby. It subtracts {-settings.score.perPipelineProjectInView} points for each planned project in view, up to {settings.score.maxPipelineProjectsCounted}. Every weight is a starting guess and lives in <code>data/settings.json</code>.</p>
      <p><b>Limits.</b> The elevation data is bare ground. Trees and buildings are not in it, so a wooded lot can score well and still have no view. Large communities are measured at one point near the center, and individual lots will differ. Floodplain, wetlands, water table, zoning and tree cover are not included yet.</p>

      <h2>How the fit score works</h2>
      <p>The fit score says how well a place matches the search. It runs from 0 to 100 and the list is sorted by it. Each place page shows how its score adds up.</p>
      <ul>
        <li><b>Price, up to 30 points.</b> Full points when homes near {money(c.targetPrice)} are in the price range. Fewer points between {money(c.targetPrice)} and the {money(c.ceilingPrice)} ceiling. None above the ceiling. A lot has {money(c.houseBudgetOnALot)} added for building a house, which is a guess. An unknown price gets 15.</li>
        <li><b>View, up to 45 points.</b> The largest part. From the view longevity score. A score under {c.minViewScore} earns 8 points at most, so a place with a weak view cannot score well. A view that is not measured gets 10.</li>
        <li><b>Kind of opportunity, up to 15 points.</b> Full points for a lot, a subdivision of {c.smallSubdivisionMaxLots} lots or fewer, or a community that is not selling yet. Fewer for a community that is well into selling or a single finished home.</li>
        <li><b>Area, up to 10 points.</b> {c.areas.length ? `Full points in ${c.areas.join(', ')}.` : 'Every place in Frederick County gets these until preferred areas are set.'}</li>
      </ul>
      <p>A place that is sold out, stalled or off the market scores 0.</p>

      <h2>How routine decisions are made</h2>
      <p>Research gathers findings. Fixed rules in the code decide what to do with them. Every rule has tests.</p>
      <ul>
        <li><b>New or already tracked.</b> Matched by county file number, then tax account, then street address, then a similar name within {r.nameMatchMeters} meters.</li>
        <li><b>Tracked or not.</b> It must create at least one single-family lot in Frederick County. Age-restricted and townhome-only projects are left out.</li>
        <li><b>Which source wins.</b> A county record beats a builder page, which beats a listing site, which beats news. The newest wins within a kind. The losing value is kept and shown on the place page.</li>
        <li><b>Stage.</b> Each stage needs a named piece of evidence from a source that can prove it. A stage only moves forward, unless a county record shows a plan expired or was withdrawn.</li>
        <li><b>Still alive.</b> A listing not found on {r.missesBeforeOffMarket} checks in a row goes off the market. A community whose built homes equal its approved homes is sold out. No new evidence for {r.stalledAfterMonths} months means stalled.</li>
        <li><b>Believable.</b> A price change over {r.priceChangeHoldPct}% or a pin move over {r.pinMoveHoldMeters / 1000} km is held back. The old value stays until the new one is seen again on a later day.</li>
        <li><b>How often.</b> Places close to selling are checked daily, approved places weekly and early proposals monthly.</li>
        <li><b>Alerts.</b> Raised when the fit score is at least {settings.alerts.minFit} and sales open, a builder is named or a price drops. A new place also needs a view score of at least {settings.alerts.highViewScore}.</li>
      </ul>

      <h2>Site development cost</h2>
      <p>Each place page adds up the costs of making a site ready for a house, on top of the land and the house. Only costs with a published source are counted. Today that is the county impact fee of {money(settings.cost.countyImpactFeeSingleFamily)} for a single-family home and, where public service exists or is due within 3 years, the county water connection fee of {money(settings.cost.publicWaterTap)} and sewer connection fee of {money(settings.cost.publicSewerTap)}. The water and sewer category comes from the Frederick County Water and Sewerage Plan map. The distance to the nearest road comes from the county road centerlines.</p>
      <p>Well, septic, driveway, power line and tree clearing costs are listed as not included. No reliable local price source has been found for them yet, and they are not guessed.</p>

      <h2>Who owns the land</h2>
      <p>For places with a tax account number, the service reads the parcel record in the MD iMAP Maryland Property Data. That public data has no owner name. It has the last sale date and price and the owner's mailing address. The mailing address is used only to recognise companies, from a short sourced list in <code>data/builder-entities.csv</code> or from a "care of" company on the record. Names and addresses of private people are never kept.</p>
      <p>When the land belongs to a builder, that builder is shown as the likely builder with high confidence. When it belongs to a developer, the likely builders are the ones selling at that developer's other tracked places, with medium confidence. The place page states the basis each time.</p>

      <h2>How timing is estimated</h2>
      <p>Each stage has a rule of thumb for the months until first home sales, counted from the stage date. These are starting guesses. The county does not publish past editions of its pipeline, so they could not be checked against history. The service now records the day each project on the county pipeline map first shows recorded lots and first shows permits. Once {r.timingMinSamples} tracked projects have gone from a stage to their first permit, that stage's guess is replaced by the measured range. {Object.keys(settings.timing.measured ?? {}).length ? `Measured so far: ${Object.keys(settings.timing.measured).join(', ')}.` : 'None is measured yet.'}</p>
      <table className="kv"><tbody>{Object.entries(lag).map(([k, v]) => <tr key={k}><th>{k}</th><td>{v[0]} to {v[1]} months</td></tr>)}</tbody></table>

      <h2>How prices are estimated</h2>
      <p>A place with no published price gets the range of current new single-family prices at the {settings.price.compsToUse} nearest priced communities within {settings.price.compsMaxKm} km. The estimate is not adjusted for lot size, home size or future price changes. Site development cost is not calculated yet because the cost inputs are still blank.</p>

      <h2>What each builder sells</h2>
      <p>Plan names, sizes and starting prices come from listing sites and builder pages and are in <code>data/plans.csv</code>. Each place page shows the plans for its builder. Where the builder is not announced, it shows plans from the nearest communities as a guide. Photos and tours stay on the source sites and are linked.</p>
      <table className="kv"><tbody>{byBuilder.map(x => <tr key={x.b}><th>{x.b}<br /><span className="muted">{x.where}</span></th><td>{x.n} plans, {x.sq[0].toLocaleString()} to {x.sq[1].toLocaleString()} sq ft, from ${x.pr[0].toLocaleString()} to ${x.pr[1].toLocaleString()}</td></tr>)}</tbody></table>

      <h2>Custom builders</h2>
      <p>These builders work on individual lots and have no pin on the map.</p>
      <table className="kv"><tbody>{builders.map(b => (
        <tr key={b.name}><th>{b.links[0] ? <a href={b.links[0].url} target="_blank" rel="noreferrer">{b.name}</a> : b.name}<br /><span className="muted">{b.area}</span></th><td>{b.summary} {b.contact}</td></tr>
      ))}</tbody></table>

      <h2>Favorites</h2>
      <p>The star marks a favorite and the cross rules a place out. Both are kept in your browser only, so they do not follow you to another phone or computer. Ruled-out places are hidden from the list until you untick "Hide ruled out".</p>

      <h2>Data and updates</h2>
      <p>The site reads <code>data/leads.csv</code> and <code>data/listings.csv</code>. When either file changes, a GitHub Action finds locations, measures terrain and rebuilds the estimates. Facts in the CSV files come from county planning documents, builder pages and listings, and each place page links its sources. Owner lookups on the Maryland SDAT site are done by hand because its terms do not allow automated collection.</p>
      <p className="muted">This is a personal research tool. Estimates are rough and can be wrong. Check everything with the county, the builder or an agent before acting on it.</p>
    </main>
  );
}
