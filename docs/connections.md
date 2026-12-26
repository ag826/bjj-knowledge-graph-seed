# Cross-sport connections

The supplement connects listed throws and takedowns to possible landings,
positions to submission options, and techniques to situational counters and
follow-ups. It also connects related BJJ and Judo families and positions.
These relationships describe possibilities that depend on the exchange.

TRANSITIONS_TO records the intermediate technique in the via_technique property.
These derived edges are marked inferred because position roles and timing may
vary. OFFERS_SUBMISSION describes a possible option, not a guaranteed finish.
CORRESPONDS_TO and SHARES_TECHNIQUE_FAMILY do not assert exact equivalence.
The path finder still excludes inferred start and result claims by default.

Public references used include the Kodokan technique list, the IJF technique
library, Grapplepedia position and technique entries, and Judo Info's published
combination and counter charts. Individual claims carry source URLs and
locators. This is a partial catalogue, and not every possible exchange is mapped.

To regenerate from the repository root, run
`python3 scripts/build_connections.py`. Copy
`data/curated/approved/connections_01.json` into
`backend/data/curated/approved/` before running the backend import.
