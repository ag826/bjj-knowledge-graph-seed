# Complete grappling network

The Whole graph view defaults to Complete network. It includes positions,
techniques, taxonomy, sport contexts, references and rulesets in one canvas.
Tactical links only is an optional filter and can split the graph into clusters.

## What the links mean

- CLASSIFIED_AS and SUBCATEGORY_OF describe taxonomy.
- SUBPOSITION_OF and SUPPORTED_IN describe broad context.
- SHARES_TECHNIQUE_FAMILY connects related BJJ and Judo forms without
  declaring them identical.
- COUNTERS records a specific counter named in the Kodokan definitions.
- The Judo AVAILABLE_FROM and RESULTS_IN links describe broad category-level
  possibilities. They do not establish an exact entry, landing position, or
  successful submission. These claims are marked inferred.
- HAS_RESOURCE and DOCUMENTED_BY connect registered references. Ruleset
  references do not establish legality.

The Kodokan taxonomy covers 68 throwing and 32 ground techniques. Individual
BJJ transitions, reactions and follow-ups remain partially documented. The
path finder excludes inferred claims by default. The complete network can
therefore be connected while a verified tactical route remains unavailable.

## Rebuild and import

From the repository root, run `python3 scripts/build_unified.py` to regenerate
the supplement. The generated JSON is checked in at
`data/curated/approved/unified_01.json`. The backend has a matching data copy.
After editing the supplement, copy it to
`backend/data/curated/approved/unified_01.json`, then run the usual backend
validation and import with the Neo4j environment configured. Import uses
stable claim IDs and is repeatable.
