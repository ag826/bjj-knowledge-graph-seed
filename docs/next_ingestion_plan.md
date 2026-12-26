# Next ingestion plan

## Phase 1 — Complete public BJJ inventory
1. Extract the remaining White Belt Club pages and preserve each entry's exact title, category, instructor, Gi/No-Gi and positional tags.
2. Extract Grapplepedia's publicly accessible canonical position and technique records, alias lists, start/end positions and counter links. Store page URL and per-record locator.
3. Add publicly documented BJJ technique catalogues from academy and instructor sites, deduplicating by mechanics rather than name.

## Phase 2 — Decision branches
1. Extract only publicly visible BJJFlowCharts descriptions and free app content.
2. Do not reproduce paid flowchart PDFs or paid instructional material.
3. Model opponent actions as `OpponentReaction` nodes and connect them with `RESPONDS_TO`, `SET_UPS`, `COUNTERS`, `CHAINS_TO` and `RESULTS_IN` only where a public source supports the relation.

## Phase 3 — Judo and wrestling integration
1. Preserve martial-art origin and source taxonomy.
2. Add wrestling techniques from official/public UWW and national federation sources.
3. Map cross-disciplinary techniques to BJJ contexts only when an actual BJJ application is documented.

## Phase 4 — Ruleset and validation
1. Import official dated rulebooks and updates.
2. Model legality with ruleset version, organization, age, belt, division and effective dates.
3. Run duplicate resolution, orphan checks, provenance checks and manual review.

## Required quality gates
- Every canonical technique has one primary category.
- Every source-derived claim has provenance.
- Alias merges require mechanical equivalence.
- Variations with meaningful mechanical differences remain separate nodes.
- Start/end positions and opponent-reaction edges are never inferred solely from technique names.
- Judo/wrestling origin is retained.
