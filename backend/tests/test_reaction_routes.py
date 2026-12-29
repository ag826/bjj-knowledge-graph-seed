from app.main import PathRequest, find_routes
from app.ingest import load_data


def test_scoped_reaction_branches_are_connected_and_sourced():
    nodes, edges = load_data()
    labels = {n["id"]: n["label"] for n in nodes}
    triggers = {(e["source_id"], e["target_id"]) for e in edges
                if e["type"] in ("HAS_DEFENSIVE_RESPONSE", "ON_REACTION")}
    branches = [e for e in edges if e["type"] == "RESPONDED_TO_BY" and e.get("trigger_technique_id")]
    assert len(branches) >= 10
    for e in branches:
        assert (e["trigger_technique_id"], e["source_id"]) in triggers
        assert labels[e["source_id"]] == "OpponentReaction"
        assert labels[e["target_id"]] == "Technique"
        assert e.get("condition") and e.get("source_url")


def test_reaction_route_uses_only_trigger_scoped_branches():
    tech = {"id": "T", "label": "Technique", "applicability": "both"}
    wrong = {"id": "W", "label": "Technique", "applicability": "both"}
    response = {"id": "R", "label": "Technique", "applicability": "both"}
    reaction = {"id": "O", "label": "OpponentReaction"}
    end = {"id": "P2", "label": "Position", "applicability": "both"}
    evidence = {"verification_status": "Reviewed"}
    row = dict(tech=tech, start_edge=evidence, end=None, end_edge={}, legal=[], defenses=[])
    branch = dict(reaction=reaction, response=response, reaction_edge=evidence,
                  response_edge={**evidence, "trigger_technique_id": "T"},
                  end=end, end_edge=evidence)
    req = PathRequest(start="P", target="R", reaction="O", max_depth=1)
    routes = find_routes(req, lambda _: [row], {"T": [branch]})
    assert routes[0]["steps"][0]["response"]["id"] == "R"
    assert not find_routes(req, lambda _: [{**row, "tech": wrong}], {"T": [branch]})
    unverified = {**branch, "response_edge": {"verification_status": "source_listed"}}
    assert not find_routes(req, lambda _: [row], {"T": [unverified]})
    assert find_routes(req.model_copy(update={"include_unverified": True}), lambda _: [row], {"T": [unverified]})
