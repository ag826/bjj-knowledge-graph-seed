# Grappling Graph

An interactive Brazilian Jiu-Jitsu knowledge workspace built on the supplied `bjj-knowledge-graph-seed`. The canonical graph lives in Neo4j. The interface uses Next.js, React, TypeScript and Cytoscape. FastAPI serves bounded graph neighborhoods and route searches.

## Start with Docker Compose

Requirements are Docker with Compose and free local ports 3000, 8000, 7474 and 7687.

```sh
cp .env.example .env
# Edit .env and set NEO4J_PASSWORD to a local password.
docker compose up --build -d
docker compose logs -f api
```

Open [http://localhost:3000](http://localhost:3000). API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs). The API container imports the graph on startup. Neo4j data persists in the `neo4j_data` volume. Stop with `docker compose down` to retain it.

## Run the components separately

Requirements are Python 3.12, Node.js 22 or newer, and Neo4j Community 5.26. Start Neo4j locally or use the Compose database service.

```sh
cp .env.example .env
# Set the password to the same value used by your local Neo4j instance.
set -a
source .env
set +a
docker compose up -d neo4j

cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m app.ingest validate --report ../data/validation/coverage.json
python -m app.ingest import
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, from the repository root

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For a production frontend build use `npm run build` followed by `npm start`. The public API URL is set by `NEXT_PUBLIC_API_URL` at build time. The default is `http://localhost:8000`. The local API also accepts an optional `WEB_ORIGIN` for a different development origin.

## Whole-graph view

The app opens on a dark, adjustable graph overview. The default Grappling network scope shows structural links across the database. Choose All entities and links to include source, category and other reference connections. Separate components remain separate when no documented link exists. The General panel controls node and link appearance, Info inspects the selected node, and Analysis reports component counts. Use Neighborhood to return to the focused explorer.

The overview endpoint is `GET /api/graph/universe`. It returns up to 5,000 public nodes and 25,000 links per request and reports truncation. Restart the FastAPI process if it was launched without reload.

## Using the workspace

- Graph Explorer starts with a bounded closed-guard neighborhood. Select nodes to inspect connections, double-click to expand, drag to reposition, and use the zoom and fit controls. Search includes aliases and source names. Filters apply to the loaded graph.
- Decision Tree expands graph-backed starting techniques, branches, reactions and outcomes. Returns to an earlier node are marked as cycles.
- Path Finder searches actual start and result edges with a bounded depth. Choose a target position or technique, context, exclusions, categories and optimization mode. Unverified evidence is excluded by default. A target technique can be reached even when its outcome is unknown.
- Technique Library provides paginated browsing and filters. Select an entry for its inspector.
- My Training stores proficiency, attempts and game-plan node lists in browser local storage. Records stay on that browser and device. Clearing browser data removes them. There is no account synchronization or server-side personal record API in this build.

## Data and provenance

The original seed is retained in `data/processed`. Its IDs and relationship semantics are preserved, including legacy `DOCUMENTS` and `ASSOCIATED_WITH_POSITION` claims. Judo entries remain tagged as Judo and are not automatically treated as BJJ applications. `data/curated/supplement.json` adds a small manually source-located supplement and a position description override. The reviewed expansion in `data/curated/approved/expansion_01.json` adds source-located start states, possible outcomes and defensive responses. Its reproducible generator is `scripts/build_expansion_01.py`. The source registry includes public discovery references for IBJJF, ADCC and USA Wrestling.

The current import has **271 nodes and 654 relationships**. This is a partial catalogue. Most seed techniques have no documented starting position or result, and no division-specific legality claims have been established. The review queue and counts are in `data/validation/coverage.json`. The initial supplement uses public pages from Grapplepedia and independently written summaries. Source-listed seed records have not all been independently verified. A source reference is evidence of the listed claim, not a guarantee of universal applicability.

Useful references include [White Belt Club](https://www.whitebeltclub.com/technique-library), [Grapplepedia](https://jiujitsuauthority.com/grapplepedia/), [Closed Guard](https://jiujitsuauthority.com/grapplepedia/positions/closed-guard/), [Triangle Choke](https://jiujitsuauthority.com/grapplepedia/techniques/triangle-choke/), [Armbar from Closed Guard](https://jiujitsuauthority.com/grapplepedia/techniques/armbar-from-closed-guard/), [IBJJF books](https://ibjjf.com/books-videos/) and [ADCC rules](https://adcombat.com/adcc-rules-regulations/).

### Import and review

```sh
# From repository root
python3 scripts/curate.py
cp data/curated/supplement.json backend/data/curated/
PYTHONPATH=backend python3 -m app.ingest validate --report data/validation/coverage.json
```

The backend carries an import copy in `backend/data` for container builds. When changing seed files, copy the updated files into that directory too. Imports use stable entity IDs and claim IDs with `MERGE`. Repeating an import updates matching records. Existing records absent from a later input are retained.

For a new structured source batch, supply JSON with `nodes` and `relationships`. Nodes need an ID, label, name and canonical name. Techniques also need a category. Claims need source and target IDs, type, source reference, source URL, locator, extraction method and verification status. Preserve the source's context and mark inference explicitly. Stage a batch for review with

```sh
python3 scripts/stage.py path/to/batch.json
# After reviewing the records and resolving errors:
python3 scripts/stage.py path/to/batch.json --approve
cd backend
python -m app.ingest import
```

For a public HTML snapshot obtained with permission, extract headings and source metadata for review with

```sh
python3 scripts/extract.py page.html --url https://example.org/page --source-id SRC-EXAMPLE --technique-headings h3
```

The extractor preserves the snapshot and discovered links. Its candidates require category assignment, alias resolution and human review. Match candidates to existing canonical IDs before approving a batch.

Raw batches and validation reports are retained under `data/staging`. Approved batches are copied into both import trees. The importer validates IDs, endpoints, labels, categories and provenance. Potential duplicate names and missing transitions enter the review queue. It never automatically deletes duplicates. Add source nodes and URLs with the batch when introducing a new source. Keep source-specific public extraction and human review ahead of approval.

## Architecture

- All canonical nodes have the `Entity` label and a domain label. `neo4j/schema.cypher` and `neo4j/migrations/001_initial.cypher` document the initial constraints. The importer applies them automatically.
- Typed relationships retain claim-level provenance. The ontology and legacy seed scripts remain in `ontology` and `neo4j/legacy`. No APOC or GDS installation is required.
- Legality uses `PERMITTED_UNDER` claims with organization, version, age, belt, division, status and verification metadata. Only an exact verified permitted match is accepted by constrained routing. The seed has no such claims.
- Path search bounds depth at six and limits explored states. It follows `AVAILABLE_FROM` and `RESULTS_IN` edges. Defensive ranking favors documented defensive responses. Personal ranking uses the proficiency values supplied by the browser. Alternative searches are bounded and may not enumerate every possible route.
- Public graph endpoints exclude personal node labels. Browser-local learning remains separate from the graph. Account authentication, isolated server-side learning endpoints and cross-device synchronization remain future work.

## Tests

```sh
cd backend
source .venv/bin/activate
python -m pytest -q
cd ../frontend
npm run test
npm run build
```

The Python tests cover seed validation, duplicate detection, route depth, exclusions, evidence, context and cycles. Live integration checks can be run after starting Neo4j with the environment variables loaded.

```sh
cd backend
RUN_NEO4J_TESTS=1 python -m pytest -q
```

## API

Graph reads include `/api/graph/neighborhood/{id}`, `/api/graph/node/{id}`, `/api/graph/relationships/{id}` and `/api/graph/search?q=...`. Catalogue endpoints are `/api/techniques`, `/api/positions` and `/api/sources`. Submit route requests to `POST /api/paths/find`. The interactive OpenAPI page documents parameters and response examples.
