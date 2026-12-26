from app.ingest import load_data

def test_cross_connections_have_provenance_and_valid_endpoints():
    nodes, edges = load_data()
    by_id = {n["id"]: n for n in nodes}
    cross = [e for e in edges if e.get("extraction_method") == "cross_connection_build"]
    assert len(cross) >= 150
    assert {"TRANSITIONS_TO", "OFFERS_SUBMISSION", "COUNTERS", "CHAINS_TO",
            "SHARES_TECHNIQUE_FAMILY", "CORRESPONDS_TO"} <= {e["type"] for e in cross}
    for e in cross:
        assert e["source_id"] in by_id and e["target_id"] in by_id
        assert e["source_url"] and e["source_locator"]
        if e.get("via_technique"):
            assert by_id[e["via_technique"]]["label"] == "Technique"
        if e["type"] == "OFFERS_SUBMISSION":
            assert by_id[e["source_id"]]["label"] == "Position"
            assert by_id[e["target_id"]]["label"] == "Technique"
