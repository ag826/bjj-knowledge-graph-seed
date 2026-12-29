# Public graph audit

The report covers all 301 nodes and 1,249 claims in the bundled public snapshot.
It mirrors the default Gi and No-Gi context filters with unclassified entries
included, before category and relationship toggles. Views overlap by design.

## Findings

- 437 claims are inferred or taxonomy-based.
- 682 claims do not have a Reviewed or Verified status.
- 1 counter points from a node to itself (TECH-JUDO-030).
- 22 positions lack direct source IDs and URLs.
- 76 of 78 distinct citation URLs were accessible during the check. One URL
  returned HTTP 403 and one is a non-web seed identifier.
- 61 node names and 776 edge endpoint pairs were not found by the exact-name
  matching heuristic on their cited pages.

These counts overlap. A missing name match can result from aliases, broad
references or dynamic pages. A match establishes only that text was present.
Neither result proves the technical claim. Stored Reviewed status is not
independent expert verification. The report is an audit, not certification of
every grappling transition.

## Reproduce

From the repository root run

```sh
python3 scripts/audit-static.py
python3 scripts/audit-static.py --check-urls
```

The second command checks cited public pages and may take a minute. The JSON
report lists each node and claim, its flags, citation status and applicable
views. A source-level review should compare the specific relationship, roles,
conditions and direction against its locator. Keep inferred claims marked as
inferred until reviewed. No graph data was modified by this audit.

The audit covers the bundled snapshot. A separately edited Neo4j instance can
differ from it.
