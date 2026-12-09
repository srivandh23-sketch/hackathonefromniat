# RLS WORKERS

> **Every supply. Every route. One swarm.**  
> **PS 02 – Autonomous Emergency Response & Supply Chain Logistics Swarm**

> **Prototype Disclaimer:** RLS WORKERS is a **rule-based prototype, not a trained AI model**; its 5 modular agents are structured for future AI/ML integration. This application is **not an official emergency service**—for urgent danger, call **112** or your local emergency number immediately. All depots, requests, relief centres, volunteers, vehicles, and hazard zones in DEMO mode are fictional (**DEMO DATA**). Fleet movement and hazard zones are **simulated**, and live weather is fetched **only via Open-Meteo**.

---

## Selected Vertical & Problem Statement

- **Vertical:** Disaster Relief & Humanitarian Supply Chain Logistics (PS 02).
- **Problem:** During floods, cyclones, or urban disruptions, relief teams struggle with fragmented supply stock, unverified shelter capacity, sudden road blockages, and slow manual dispatch across disconnected spreadsheets.
- **Solution:** RLS WORKERS provides a single browser-based operations dashboard where five modular rule-based agents evaluate weather, supplier stock, relief centre distance, and hazard detours, then propose ranked supply matches for strict **human-in-the-loop** confirmation.

## Objectives

1. Monitor real weather conditions (rain, wind, precipitation probability) using Open-Meteo with transparent offline DEMO fallback.
2. Match relief requests against regional supplier inventory (Food, Water, Clothes, First Aid) without negative stock or duplicate reservations.
3. Compute Haversine distances (`5 km`, `10 km`, `25 km`) to suppliers and verified relief centres.
4. Generate geometric hazard-avoidance detour corridors around coordinator-marked hazard circles.
5. Enforce human confirmation at every delivery milestone (`Proposed Match -> Coordinator CONFIRMS -> Volunteer ACCEPTS -> In Transit -> Delivered`).

## Technologies

- **Frontend:** Vite 5, HTML5, CSS3 (`tokens.css` design system), Vanilla ES Modules JavaScript
- **Free Keyless Public APIs (zero secrets required):**
  - **Open-Meteo Forecast API** (`api.open-meteo.com`) — live temperature, rainfall, wind, precipitation probability
  - **Open-Meteo Flood API** (`flood-api.open-meteo.com`) — live GloFAS river discharge (`m³/s`) flood indicator
  - **OSRM Driving Route API** (`router.project-osrm.org`) — live road-network geometry (with offline geometric detour fallback)
  - **OpenStreetMap + Nominatim** (`tile.openstreetmap.org`, `nominatim.openstreetmap.org`) — map tiles, forward area search, and reverse area lookup
- **Mapping:** Leaflet 1.9 + OpenStreetMap
- **Backend / Auth (Optional):** Firebase Authentication & Cloud Firestore (`firestore.rules`)
- **Testing:** Vitest + shared live in-browser test suite

## Folder Structure

```text
relieflink-swarm/
├── index.html                   # App shell, status strip, sidebar, main views, footer
├── package.json                 # Package "rls-workers" scripts (dev, build, test)
├── vite.config.js               # Vite & Vitest configuration
├── firestore.rules              # Role-based Firestore security & stock rules
├── .env.example                 # Optional Firebase & routing env template
├── .gitignore                   # Excludes node_modules, dist, .env
├── public/
│   └── favicon.svg              # Flat two-colour hexagon + RLS icon
├── src/
│   ├── main.js                  # App orchestration, event wiring, fleet ticker
│   ├── agents/
│   │   ├── weatherAgent.js      # Nimbus — Weather Monitor Agent
│   │   ├── supplyAgent.js       # Ledger — Supply Finder Agent
│   │   ├── locationAgent.js     # Locator — Location Finder Agent
│   │   ├── hazardRouteAgent.js  # Compass — Hazard & Route Safety Agent
│   │   └── coordinationAgent.js # Chief — Sequential orchestration & ranking
│   ├── components/
│   │   ├── alertsChecklistSection.js # Separated notices, reports, rules & checklist
│   │   ├── footer.js            # Prototype & emergency services disclaimer
│   │   ├── header.js            # Brand mark, role selector, EN/Tamil switcher
│   │   ├── icons.js             # Consistent 2px stroke inline SVG icon set
│   │   ├── reliefCentresSection.js # Verified centre management & capacity guard
│   │   ├── sidebar.js           # Desktop sidebar / mobile bottom tab bar
│   │   └── statusStrip.js       # Top operational strip (DEMO DATA + weather risk)
│   ├── controllers/
│   │   ├── accountController.js # Login, role switcher, DEMO reset & test triggers
│   │   ├── consoleController.js # Swarm orchestration & order proposal handlers
│   │   ├── mapController.js     # Area search, geolocation & hazard coordinates
│   │   ├── ordersController.js  # Order transitions, GPS opt-in & volunteers
│   │   └── suppliesController.js # Inventory, centres, weather & reports handlers
│   ├── data/
│   │   └── demoData.js          # Fictional DEMO DATA across all collections
│   ├── pages/
│   │   ├── swarmConsolePage.js  # Agent status cards, ranking, reasoning log
│   │   ├── tacticalMapPage.js   # Leaflet map + Accessible Location Directory
│   │   ├── ordersFleetPage.js   # Order pipeline, Fleet Tracker, Volunteer Connect
│   │   ├── suppliesWeatherPage.js # Inventory, Relief Centres, Weather, Alerts, Rules
│   │   └── rbacTestsPage.js     # Optional Firebase Login, Role Switcher, Test Runner
│   ├── services/
│   │   ├── firebaseService.js   # Optional Firebase Auth/Firestore + localStorage DEMO
│   │   ├── weatherService.js    # Open-Meteo fetch + DEMO fallback
│   │   ├── inventoryService.js  # Safe reserve, release, commit, restock
│   │   ├── orderService.js      # Human-in-the-loop order state machine
│   │   └── mapService.js        # Leaflet layers, popups, waypoint interpolation
│   ├── store/
│   │   └── appStore.js          # Central state store & localStorage snapshot
│   ├── styles/
│   │   ├── tokens.css           # Exact 10-colour palette tokens
│   │   └── main.css             # Operations UI styles (solid colours, 1px borders)
│   └── utils/
│       ├── distance.js          # Haversine km & local planar projection
│       ├── i18n.js              # English & Tamil translations
│       ├── permissions.js       # 5-role RBAC matrix
│       ├── validation.js        # Text sanitization & integer bounds
│       └── testRunner.js        # Shared automated verification suite
└── tests/
    └── agents.test.js           # Vitest unit tests
```

## Swarm Architecture Diagram

```mermaid
flowchart LR
  REQ["Relief Request (Approx. Zone)"] --> NIMBUS["1. Nimbus (Weather Monitor)"]
  NIMBUS --> LEDGER["2. Ledger (Supply Finder)"]
  LEDGER --> LOCATOR["3. Locator (Location Finder)"]
  LOCATOR --> COMPASS["4. Compass (Hazard & Route Safety)"]
  COMPASS --> CHIEF["5. Chief (Coordination & Ranking)"]
  CHIEF --> HUMAN["Coordinator CONFIRMS"]
  HUMAN --> VOL["Volunteer ACCEPTS & Delivers"]
```

## Approach, Logic & How the Agents Work Together

1. **Nimbus (Weather Monitor Agent):** Queries Open-Meteo for the selected request's coordinates and classifies weather risk (`LOW`, `MODERATE`, `HIGH`) using rainfall and wind thresholds. Falls back to labelled `DEMO DATA` if offline.
2. **Ledger (Supply Finder Agent):** Filters supplier inventory matching the requested item (`Food`, `Water`, `Clothes`, `First Aid`), calculates unreserved stock (`totalStock - reservedStock`), flags regional shortages, and blocks negative stock or duplicate `allocationId` reservations.
3. **Locator (Location Finder Agent):** Computes Haversine distances from the request zone to suppliers and relief centres, filtering within `5 km`, `10 km`, or `25 km` (with automatic `50 km` fallback notification if empty).
4. **Compass (Hazard & Route Safety Agent):** Checks straight corridors against circular hazard zones. If a segment intersects a hazard circle, Compass inserts geometric detour waypoints (`"Avoided: <zone>"`), calculates distance and weather-adjusted ETA, and labels every route `"Prototype – verify with local authorities"`.
5. **Chief (Coordination Agent):** `runOrchestration(request)` runs Nimbus -> Ledger -> Locator -> Compass in order, computes a 0–100 score weighted by stock sufficiency (45), distance (25), route safety (15), ETA (10), urgency (+15/+8/0), and weather (-5 on HIGH), and outputs a plain-language recommendation + timestamped log. No order dispatches automatically.

## How the Solution & Map Work

- **Tactical Map:** Renders 7 toggleable Leaflet layers (`Relief Centres`, `Supply Points`, `Request Areas`, `Volunteer Service Areas`, `Hazard Zones`, `Planned Routes`, `Simulated Vehicles`) with area search, manual coordinate entry, distance filter (`5/10/25 km`), category filter, optional browser geolocation with graceful denial, and a synchronized keyboard-accessible **Accessible Location Directory** table.
- **Orders & Fleet:** Enforces the sequential pipeline (`PROPOSED MATCH -> COORDINATOR CONFIRMS -> VOLUNTEER ACCEPTS -> IN TRANSIT -> DELIVERED`). Simulated vehicles move along route waypoints (`Idle`, `En Route`, `Delivered`). Volunteer GPS Opt-In shares approximate coordinates **only** during an active `IN TRANSIT` delivery and stops automatically when completed.
- **Relief Centres & Volunteers:** Coordinators verify relief centres (capacity stays hidden until verified), update status, and verify volunteer profiles.

## Database Structure & Public vs Private Data

| Collection | Public Fields | Private / Restricted Fields | Write Permissions |
| --- | --- | --- | --- |
| `users` | Display role label | UID, role claims, account email | Owner (non-role), Admin |
| `supplies` | Item name, category, depot area, stock counts | Internal supplier credentials | Supplier, Coordinator, Admin |
| `requests` | Item, qty, priority, approx. area & landmark | Never collects home address, phone, email | Public create (validated), Coordinator/Admin update |
| `reliefCentres` | Name, public address, facilities, accessibility, verified capacity | Unverified capacity hidden in UI | Coordinator, Admin |
| `volunteers` | Codename, approx. service area, category, availability | Phone, email, home address forbidden in rules | Volunteer, Coordinator, Admin |
| `hazards` | Name, category, center lat/lng, radiusKm | — | Coordinator, Admin |
| `deliveryOrders` | Order ID, route waypoints, status, history | — | Strict state transitions by Coordinator / Volunteer |
| `alerts` | Sample advisories (`SAMPLE ONLY`) | — | Admin |
| `communityReports` | Corridor observation, verified flag, flag count | — | Public create (`verified: false`), Coordinator verify |

## Setup, Firebase Configuration & DEMO Mode

```bash
cd relieflink-swarm
npm install
npm run dev       # Start Vite dev server at http://localhost:5173
npm test          # Run Vitest unit tests
npm run build     # Build production dist/ bundle
```

- **Zero-Config DEMO Mode:** Leave `.env` absent (or empty) to run completely offline/locally with `localStorage` persistence (`rls_workers_demo_v1`) and instant role switching.
- **Optional Firebase Setup:** Copy `.env.example` to `.env`, add your Firebase Web App credentials (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, etc.), deploy `firestore.rules`, and sign in from the **Account & Tests** tab.

## Testing

- **Vitest (`tests/agents.test.js`):** 16 unit tests covering Haversine distance, supply matching, zero-negative-stock, duplicate allocation prevention, stock release, radius filtering, weather risk classification, hazard intersection & detour clearance, priority ranking, multi-depot split & vehicle capacity fit, RBAC & PII privacy guard, order state transitions + fleet statuses, full `runOrchestration()` output, and OSRM offline fallback.
- **In-Browser Runner:** Mirrors all 16 checks live inside the **Account & Tests** tab.

## Assumptions, Limitations & Future Improvements

- **Simulated vs Live Data:** Fleet vehicles and hazard zones are **simulated** in this prototype; live weather is fetched **only via Open-Meteo** (falling back to labelled DEMO weather offline); road routing queries OSRM when online with automatic geometric detour fallback offline; official notices are **sample mode only**.
- **Rule-Based Scoring:** `Chief` uses transparent, deterministic weights rather than a trained ML model so every decision is auditable.
- **Firebase Sync:** When `.env` is configured, mutations sync to Cloud Firestore via `setDoc`/`onSnapshot` and the DEMO role switcher locks; without `.env`, the app persists locally via `localStorage`.
- **Future Improvements:** Add turn-by-turn hazard-aware polygon exclusion inside a self-hosted routing engine, plug ML demand-forecasting into `Chief`, and connect verified municipal CAP alert feeds.
