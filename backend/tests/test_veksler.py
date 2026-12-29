from app.ingest import load_data


def test_curriculum_escape_and_chains_are_sourced():
    nodes, edges = load_data()
    ids = {n["id"] for n in nodes}
    source = "SRC-VEKSLER-BJJ-CURRICULUM"
    assert source in ids and "TECH-KNEE-ON-BELLY-ESCAPE" in ids
    claims = [e for e in edges if e.get("source_ref") == source]
    assert len(claims) >= 27
    assert all(e["source_url"].startswith("https://cheatsheets.davidveksler.com/") for e in claims)
    assert any(e["source_id"] == "TECH-KNEE-ON-BELLY-ESCAPE" and e["target_id"] == "POS-KNEE-SHIELD"
               and e["type"] == "RESULTS_IN" for e in claims)
    assert sum(e["type"] == "CHAINS_TO" for e in claims) >= 4
