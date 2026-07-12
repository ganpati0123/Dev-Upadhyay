# Riviera Fest 2026 — glb-viewer

A futuristic event website for **Riviera Fest 2026**, built with React + Three.js. It renders an interactive 3D low-poly city as the main backdrop, with a scrollable waypoint system and an in-page DSA (coding challenges) terminal.

## Stack

- **React 18** + **Vite 5** (dev server on port 5000)
- **Three.js** via `@react-three/fiber` and `@react-three/drei`
- Single-page app — all UI in `src/App.jsx`, entry via `src/main.jsx`
- 3D model: `futuristic_low-poly_city.glb` (22 MB, loaded via `useGLTF`)

## Key features

- Scroll-driven camera flythrough over the 3D city
- Waypoint system linking city locations to event sections (Activities, Sponsors, Gallery, Schedule)
- DSA coding terminal (open with the bar at the bottom) — split-screen with the 3D view
- Navbar with 2D/3D toggle
- Mobile-responsive layout

## How to run

```bash
npm run dev   # starts Vite dev server on port 5000
npm run build # builds to dist/
```

## User preferences

*(Add any preferences here)*
