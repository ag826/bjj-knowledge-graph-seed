from app.ingest import load_data


def test_submission_searcher_expansion_has_provenance_and_route_edges():
    nodes, edges = load_data()
    by_id = {n["id"]: n for n in nodes}
    for technique, result in [
        ("TECH-BUTTERFLY-TO-HALF-GUARD", "POS-HALF-GUARD"),
        ("TECH-BUTTERFLY-TO-DEEP-HALF", "POS-DEEP-HALF"),
    ]:
        assert by_id[technique]["label"] == "Technique"
        for target, kind in [("POS-BUTTERFLY-GUARD", "AVAILABLE_FROM"), (result, "RESULTS_IN")]:
            matches = [e for e in edges if e["source_id"] == technique and e["target_id"] == target and e["type"] == kind]
            assert matches and all(e["source_url"].startswith("https://submissionsearcher.com/") for e in matches)
            assert all(e["verification_status"] == "source_listed" for e in matches)
    assert any(e["source_id"] == "TECH-GP-GUILLOTINE-CHOKE" and e["target_id"] == "TECH-GP-DARCE-CHOKE"
               and e["type"] == "CHAINS_TO" for e in edges)
