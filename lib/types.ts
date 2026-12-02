export type Link = { label: string; url: string };
export type Terrain = {
  elevFt: number; heightAboveFt: number; slopePct: number; faces: string; dropFt: number; dropDir: string; gradePct: number; steepPct: number;
  openPct: number; sectors: number[]; sectorFarMi: number[]; protectedPct: number | null;
  landmarks: { name: string; group: string; distMi: number; dir: string; az?: number }[]; elevM?: number; viewAz?: number; dropAz?: number; horizon?: number[][]; viewTypes: string[]; pipelineInView: string[];
  score: number; scoreParts: Record<string, number | null>; groundSource?: string; canopyPct?: number | null; canopyViewPct?: number | null; canopyViewClearedPct?: number | null; viewOnParcelPct?: number | null; canopyOnParcelPct?: number | null;
};
export type Group = 'market' | 'soon' | 'predicted' | 'soldout';
export type Place = {
  id: string; kind: 'community' | 'home' | 'lot'; group: Group; name: string; area: string; stage: string; stageDate: string; milestone: string;
  builder: string; builderBasis: string; links: Link[]; contact: string; summary: string; viewsText: string; nextStep: string; sources: Link[];
  files: string; owner: string; lastChecked: string;
  approved: number | null; built: number | null; sfLeft: number | null;
  price: number | null; priceHigh: number | null; priceKind: 'listed' | 'projected' | null; priceCovers: string;
  priceModel: { low: number; high: number; basis: string; comps: { name: string; low: number; high: number; miles: number }[] } | null;
  timing: { start: string; end: string; overdue: boolean; basis: string } | null;
  lat: number | null; lon: number | null; precision: string; locatedBy: string; approx: boolean;
  terrain: Terrain | null; parcelAcres: number | null;
  myStatus: string; myNotes: string;
  site: { waterType: string | null; sewerType: string | null; roadFt: number | null; cost: { total: number; items: { label: string; amount: number; basis: string }[]; missing: string[]; complete: boolean } } | null;
  outline: number[][][] | null;
  sale: { date: string; price: number | null } | null;
  fit: { score: number; parts: Record<string, number>; basis: string[] } | null; conflicts: string[]; nextCheck: string;
  likelyBuilder: { name: string; confidence: string; basis: string } | null; nearbyBuilders: { builder: string; community: string; miles: number }[];
  // home and lot details
  leadId: string; leadName: string; lot: string; plan: string; sqft: number | null; planBase: number | null; acres: number | null;
  water: string; sewer: string; schools: string; listingViewType: string; listingViewFeature: string;
};
export type Builder = { name: string; area: string; links: Link[]; contact: string; summary: string; nextStep: string };
export type Plan = { builder: string; community: string; leadName: string; plan: string; type: string; beds: number | null; baths: number | null; garage: number | null; sqft: number | null; price: number | null; tour: boolean; source: Link | null };
