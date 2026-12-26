# Expansion 01

The supplement adds 42 starting-position claims, 41 possible outcome claims and 42 defensive-response claims from publicly accessible Grapplepedia technique pages. It reuses the existing mount armbar ID. It adds explicit bottom/defender positions for selected escapes to distinguish them from top control.

Each claim carries its source page and locator. Reviewed means the page lists the claim. Outcomes are possible outcomes, not guaranteed transitions. The source's competition legality statements were not imported. Gi/No-Gi classifications reflect the linked page and do not establish legality.

The generator is `scripts/build_expansion_01.py`. It writes the same batch to the root data tree. Copy that file to the backend data tree before building containers. Import with `python -m app.ingest import` from the backend directory after loading the project environment.
