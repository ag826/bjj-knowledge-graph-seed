from app.ingest import load_data, validate
from app.main import PathRequest, find_routes

def test_seed_integrity():
    nodes, edges = load_data()
    report = validate(nodes, edges)
    assert not report["errors"]
    assert len(nodes) > 165
    assert any("Missing starting position" in x for x in report["review_queue"])
    assert all(e["source_url"] and e["claim_id"] for e in edges)

def test_duplicates_and_missing_endpoints_are_reported():
    nodes, edges = load_data()
    report = validate(nodes + [nodes[0]], edges + [{**edges[0], "target_id": "missing"}])
    assert any("Duplicate id" in e for e in report["errors"])
    assert any("Missing endpoint" in e for e in report["errors"])

def example():
    reviewed = {"verification_status": "Reviewed"}
    return [
        {"tech":{"id":"T1","applicability":"both","category":"Sweep"},
         "start_edge":reviewed,"end":{"id":"P2","label":"Position","applicability":"both"},
         "end_edge":reviewed,"legal":[],"defenses":[]},
        {"tech":{"id":"T2","applicability":"both","category":"Submission"},
         "start_edge":reviewed,"end":{"id":"O","label":"Outcome","applicability":"both"},
         "end_edge":reviewed,"legal":[],"defenses":[]}
    ]

def test_routes_require_supported_edges_and_bound_depth():
    a,b=example()
    expand=lambda p: [a] if p=="P1" else [b] if p=="P2" else []
    req=PathRequest(start="P1",target="O",max_depth=2)
    assert find_routes(req,expand)[0]["transitions"]==2
    assert not find_routes(req.model_copy(update={"max_depth":1}),expand)
    assert not find_routes(req.model_copy(update={"excluded":["T1"]}),expand)
    assert not find_routes(req.model_copy(update={"mode":"ruleset"}),expand)
    a["start_edge"]={"verification_status":"Unverified"}
    assert not find_routes(req,expand)
    assert find_routes(req.model_copy(update={"include_unverified":True}),expand)

def test_context_and_cycles():
    a,b=example()
    a["tech"]["applicability"]="gi"
    req=PathRequest(start="P1",target="O",context="nogi")
    assert not find_routes(req,lambda p:[a] if p=="P1" else [b])
    a["tech"]["applicability"]="both"
    b["end"]={"id":"P1","label":"Position","applicability":"both"}
    assert not find_routes(req,lambda p:[a] if p=="P1" else [b])

def test_follow_up_results_do_not_shortcut_routes():
    row = example()[0]
    row["end_edge"] = {"verification_status":"Reviewed", "outcome_stage":"follow_up"}
    req = PathRequest(start="P1", target="P2", include_unverified=True)
    assert not find_routes(req, lambda p: [row] if p == "P1" else [])
    row["end_edge"].pop("outcome_stage")
    assert find_routes(req, lambda p: [row] if p == "P1" else [])
