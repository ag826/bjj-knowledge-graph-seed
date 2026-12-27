# Canonical names and merges

The import pipeline consolidates the three duplicate technique pairs and
three explicit alias records in `backend/app/canonical.py`. Original IDs
and source IDs are retained on the surviving records. Relationship endpoints
and `via_technique` references are remapped. Identical claims are deduplicated.
Alias relationships that become self-links are removed.

Position states, techniques and related Judo families remain distinct.
English-first labels use descriptive English translations for Kodokan names.
These translations are display labels, not official English terminology.
The original Japanese spelling remains in `alternate_names`.

Japanese names were checked against the Kodokan technique catalogue:
https://www.kodokan.org/en/techniques/names-of-judo-techniques/

## Existing Neo4j database

Run from the repository root with Neo4j running. These commands load the
project's .env using the python-dotenv CLI installed in the backend venv.

```sh
cd backend
.venv/bin/dotenv -f ../.env run -- .venv/bin/python -m app.merge_live
```

This first command is a dry run. To apply the merge, choose a new backup
filename. The script saves affected nodes and relationships before committing
the transaction. It refuses to overwrite an existing backup.

```sh
.venv/bin/dotenv -f ../.env run -- .venv/bin/python -m app.merge_live --apply --backup ../canonical-merge-backup.json
.venv/bin/dotenv -f ../.env run -- .venv/bin/python -m app.ingest import
```

The import updates all display names and remapped claims. Keep the backup
until you have checked the graph. The script does not delete unrelated nodes.

## Cross-catalogue review

Rear naked choke / Hadaka-jime is consolidated into the BJJ canonical
record. The Judo ID, source URL, category and martial-art origin are retained.
Related families with different scope, including generic cross collar choke
and Nami-juji-jime, remain separate. Their display names distinguish the
named Judo variant. Tsurikomi-goshi and Tsuri-goshi also retain separate IDs.

For an existing database, run `python -m app.merge_duplicates` from the
backend with the project environment loaded. Applying requires
`--apply --backup /path/to/new-backup.json`. The backup includes the affected
nodes and relationships. Reimport the seed afterward to synchronize labels.
