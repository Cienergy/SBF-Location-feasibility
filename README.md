# Location Feasibility Tool

PAN-India pellet / briquette plant location screening: biomass supply, industrial & power demand, competition, and sugar mills on a map.

**Live (GitHub Pages):** https://cienergy.github.io/SBF-Location-feasibility/

**Repo:** https://github.com/Cienergy/SBF-Location-feasibility

## Flows

1. **Map** — PAN-India Leaflet map (CARTO Voyager, India framing) with toggles for power plants, factories, competitors, sugar mills, and biomass surplus. State / catchment views expose crop–residue mix in biomass popups.
2. **Analyze** — score by **coordinates** or **place** (State incl. **PAN India** → District → **Taluka** where MH/TN/UP/GJ/MP workbook coverage exists). Catchment results show **crop biomass available** (mix) and **surplus in nearby talukas** (per-taluka surplus + crops). Nearby-taluka distances use **GADM L3** polygons (not HQ points) when matched. State/PAN without a district uses a region inventory screen; district/taluka/coords use catchment scoring.
3. **Suggest** — rank best talukas (or districts where taluka data is missing) in a selected state or PAN India, including top crops per site.

## Scoring (first pass)

Weighted pillars: **biomass surplus (40%)**, **demand / offtake (35%)**, **competition whitespace (25%)**. The UI shows **High / Med / Low** only (High ≥90, Med 65–89, Low &lt;65); numeric scores stay internal for ranking. Demand comes from Master Pipeline entities (power + factories); competition from the pellet/briquette competitor CSV; biomass from the district surplus layer shared with Biomass Intelligence.

Basemap uses CARTO Voyager (same as Biomass Intelligence) via `VITE_CARTO_API_KEY`; without a key the app falls back to Esri World Street Map.

## Data

See inventory in the Project store doc once published; in-repo raw inputs live under `data/raw/`:

| Layer | Source |
| --- | --- |
| Biomass districts / talukas / sugar mills | `Cienergy/biomass-intelligence-platform` processed JSON + Excel |
| Admin L3 boundaries (catchment distance) | GADM 4.1 `gadm41_IND_3` (simplified) → `public/data/admin-boundaries.json` |
| Demand (power + factories) | Project upload `Master Pipeline v3` |
| Competitors | Project upload `biomass_pellet_briquette_competitors_mh_tn_up_mp.csv` |
| State biomass workbooks | Project uploads (MH/MP/TN/UP/GJ) — also in `Biomass-availability-tool` |
| Boiler catalog (state-level) | `Biomass-availability-tool` `data_pipelines/boilers/catalog.py` (unit CSV not committed upstream) |

```bash
npm install
npm run data    # builds public/data/*.json
npm run dev
npm run build   # data + tsc + vite (local base /)
```

Pages builds use `VITE_BASE=/SBF-Location-feasibility/` via `.github/workflows/deploy-pages.yml`.

## Deploy

Public repo + GitHub Pages (Actions). After the first push to `main`:

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**
2. Push (or re-run the workflow) deploys to  
   https://cienergy.github.io/SBF-Location-feasibility/

## Stack

Vite + React + TypeScript + Leaflet (same family as biomass-intelligence-platform / cbg-opportunity-tool). Static, no backend secrets required for the first-pass UI.
