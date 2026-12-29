# Grappling Graph

An interactive BJJ and grappling knowledge workspace. Explore positions, techniques, reactions and outcomes in a connected 2D or 3D graph, inspect their relationships, and find supported routes between nodes. Judo techniques are included with their own classifications and links to related BJJ techniques.

## Publish on GitHub Pages

The Pages build uses a bundled public graph snapshot. Visitors do not need Neo4j, Python or an API server.

1. Push the repository to GitHub.
2. In the repository, open **Settings → Pages** and select **GitHub Actions** as the source.
3. Open **Actions → Publish graph to GitHub Pages** and run the workflow, or push a commit to `main`.

The site is published at [https://ag826.github.io/bjj-knowledge-graph-seed/](https://ag826.github.io/bjj-knowledge-graph-seed/). The workflow rebuilds on pushes to `main`.

The snapshot at `frontend/src/data/public-graph.json` is generated from the canonical repository seed. To refresh it after editing the seed, run

```sh
python3 scripts/export-static.py
node scripts/test-static.cjs
```

Run `npm ci --prefix frontend` first if frontend dependencies are missing. Commit the updated snapshot along with your seed changes. Changes made only inside a live Neo4j instance are not included in this export.

## Run locally with npm

You need Node.js 22+, Python 3, and a running Neo4j 5.26 instance. Neo4j Desktop works. Docker is not required.

From the project folder

```sh
npm run setup
```

Open `.env` and set `NEO4J_PASSWORD` to your Neo4j password. The default connection is `bolt://localhost:7687`. Start your Neo4j instance, then run

```sh
npm run seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Stop the app with Ctrl+C. Run `npm run seed` once for a new database or after changing the seed data. For subsequent sessions, start Neo4j and run `npm run dev`.

## What you can do

- **Explore the graph** in 2D or 3D. Select a node to inspect it, double-click to explore its neighbors, and zoom or orbit to navigate.
- **Adjust the view** with gi/no-gi filters, relationship filters, label visibility and a label-size slider. Shared techniques remain visible in either training context.
- **Explore decision trees** to inspect available branches and outcomes.
- **Find routes** between positions and techniques using stored start and result relationships. Context and evidence settings narrow the search.
- **Browse the technique library** and keep training notes and proficiency in your browser.

## Optional hand gestures

Select **Hand gestures** in the graph, then **Enable camera**. Allow camera access when the browser asks. The camera remains off until enabled.

With two hands visible, controls switch automatically after a short delay.

- Hold both palms open and move them together to pan.
- Spread the palms apart to zoom in or bring them together to zoom out.
- Turn the line between the palms to rotate the view in 3D.
- Point at a node with one hand and pinch with the other to focus it.

With one hand visible, the original controls remain available.

- Open palm and move to orbit in 3D or pan in 2D.
- Pinch thumb and index finger and move to pan.
- Make a fist and move vertically to zoom.
- Point at a node and hold still for about a second to focus it.

Use the sensitivity slider if needed. **Stop camera** or close the panel to stop tracking. Camera frames are processed in the browser. Camera access requires localhost or HTTPS and a compatible browser. Mouse, keyboard and touch controls remain available.

The frontend bundles Google's MediaPipe hand landmark model and generates its local WebAssembly files during `npm run dev` and `npm run build`. After pulling this change, run `npm install --prefix frontend` before starting the app.

## How it works

The Next.js frontend renders the graph. Local development uses a FastAPI backend that queries Neo4j for nodes, relationships and routes. The GitHub Pages build uses the bundled snapshot and runs search, filtering and route finding in the browser. The API documentation is available at [http://localhost:8000/docs](http://localhost:8000/docs) while the app is running.

The seed includes positions, techniques, categories, reactions, outcomes and source records. Relationships carry provenance and verification information. The catalogue is partial, so a missing route can reflect missing graph connections. Ruleset legality requires verified division-specific evidence.

## Project data

- `backend/data/` contains the files imported into Neo4j.
- `data/` contains the working seed, curated additions and validation reports.
- `ontology/` and `neo4j/` describe the graph model and schema.
- `docs/` explains canonical names, connections and data expansion.

The importer uses stable IDs and merges matching records. It does not delete existing records missing from the seed. Personal training data stays in browser local storage.
