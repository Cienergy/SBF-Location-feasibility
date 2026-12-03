import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useData } from "../lib/DataContext";
import {
  indiaHeatBounds,
  pointsBounds,
  renderSurplusHeat,
  type HeatPoint,
} from "../lib/biomassHeat";
import { areaDistanceKm } from "../lib/boundaries";
import { feedstockPopupHtml } from "../lib/feedstocks";
import { INDIA_BOUNDS, INDIA_CENTER, circleRing, statesMatch } from "../lib/geo";
import type { LayerKey } from "../lib/types";

type MarkerFocus = { lat: number; lon: number; label?: string } | null;

type Props = {
  height?: number;
  focus?: MarkerFocus;
  radiusKm?: number;
  /** Fit / highlight a state, or "PAN India" for the national frame. */
  region?: string | null;
  highlightDistrictIds?: string[];
  /** Show floating layer chips over the map (biomass-intel panel feel). */
  showLayerPanel?: boolean;
};

const LAYER_META: { key: LayerKey; label: string; swatch: string }[] = [
  { key: "power_plants", label: "Power plants", swatch: "#1f6b4a" },
  { key: "factories", label: "Factories", swatch: "#c4a35a" },
  { key: "competitors", label: "Competitors", swatch: "#c45a5a" },
  { key: "sugar_mills", label: "Sugar mills", swatch: "#4a7ab0" },
  { key: "biomass", label: "Biomass surplus", swatch: "#22c55e" },
];

const facilityIcon = L.divIcon({
  className: "facility-pin",
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[ch] ?? ch;
  });
}

/** Same Voyager pattern as biomass-intelligence-platform CatchmentMap.cartoTiles. */
function cartoTiles(): L.TileLayer {
  const key = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim();
  const q = key ? `?key=${encodeURIComponent(key)}` : "";
  return L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png${q}`, {
    subdomains: "abc",
    maxZoom: 20,
    attribution:
      'Leaflet · &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
  });
}

function fitIndia(map: L.Map) {
  const container = map.getContainer();
  if (!container.isConnected || container.offsetWidth === 0 || container.offsetHeight === 0) {
    map.setView(INDIA_CENTER, 5);
    return;
  }
  map.invalidateSize();
  map.fitBounds(INDIA_BOUNDS, { padding: [24, 24], maxZoom: 6 });
}

export function FeasibilityMap({
  height = 560,
  focus = null,
  radiusKm,
  region = null,
  highlightDistrictIds = [],
  showLayerPanel = true,
}: Props) {
  const { biomass, units, boundaries, demand, competitors, sugarMills, layers, setLayer } =
    useData();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<Record<string, L.LayerGroup>>({});
  const focusRef = useRef<L.LayerGroup | null>(null);
  const statesRef = useRef<L.GeoJSON | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [statesGeo, setStatesGeo] = useState<GeoJSON.FeatureCollection | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}data/india-states.geojson`);
        if (!res.ok) return;
        const geo = (await res.json()) as GeoJSON.FeatureCollection;
        if (!cancelled) setStatesGeo(geo);
      } catch {
        /* outline is optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    try {
      const map = L.map(hostRef.current, {
        center: INDIA_CENTER,
        zoom: 5,
        zoomControl: false,
        attributionControl: true,
      });
      L.control.zoom({ position: "topright" }).addTo(map);
      L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
      cartoTiles().addTo(map);
      map.createPane("heat");
      const heatPane = map.getPane("heat");
      if (heatPane) {
        heatPane.style.zIndex = "350";
        heatPane.style.pointerEvents = "none";
      }

      layersRef.current = {
        states: L.layerGroup().addTo(map),
        biomass: L.layerGroup().addTo(map),
        power_plants: L.layerGroup().addTo(map),
        factories: L.layerGroup().addTo(map),
        competitors: L.layerGroup().addTo(map),
        sugar_mills: L.layerGroup().addTo(map),
      };
      focusRef.current = L.layerGroup().addTo(map);

      const fit = () => fitIndia(map);
      requestAnimationFrame(fit);
      // Container can mount at 0×0 inside panels; refit once layout settles.
      const ro =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(() => {
              map.invalidateSize({ animate: false });
            })
          : null;
      if (hostRef.current && ro) ro.observe(hostRef.current);
      const t1 = window.setTimeout(fit, 50);
      const t2 = window.setTimeout(fit, 250);

      (map as L.Map & { __cleanup?: () => void }).__cleanup = () => {
        ro?.disconnect();
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
      mapRef.current = map;
    } catch (err) {
      setMapError(String(err));
    }

    return () => {
      const map = mapRef.current as (L.Map & { __cleanup?: () => void }) | null;
      map?.__cleanup?.();
      map?.remove();
      mapRef.current = null;
      statesRef.current = null;
    };
  }, []);

  // State outlines (India framing + optional region highlight)
  useEffect(() => {
    const map = mapRef.current;
    const group = layersRef.current.states;
    if (!map || !group || !statesGeo) return;
    group.clearLayers();
    statesRef.current = null;

    const highlightRegion = region && region !== "PAN India" ? region : null;

    const layer = L.geoJSON(statesGeo as GeoJSON.GeoJsonObject, {
      style: (feature) => {
        const name = String(feature?.properties?.NAME_1 ?? "");
        const active = highlightRegion ? statesMatch(name, highlightRegion) : false;
        return {
          color: active ? "#14532d" : "#94a3b8",
          weight: active ? 2.2 : 0.8,
          opacity: active ? 1 : 0.55,
          fillColor: active ? "#15803d" : "#cbd5e1",
          fillOpacity: active ? 0.12 : 0.03,
        };
      },
      interactive: false,
    });
    layer.addTo(group);
    statesRef.current = layer;

    if (highlightRegion && !focus) {
      const matched = layer
        .getLayers()
        .filter((l) => {
          const f = (l as L.GeoJSON & { feature?: GeoJSON.Feature }).feature;
          const name = String(f?.properties?.NAME_1 ?? "");
          return statesMatch(name, highlightRegion);
        }) as L.Layer[];
      if (matched.length) {
        const bounds = L.featureGroup(matched).getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 8 });
        }
      }
    } else if (region === "PAN India" && !focus) {
      fitIndia(map);
    }
  }, [statesGeo, region, focus]);

  // Populate data layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !biomass || !demand || !competitors || !sugarMills) return;

    const groups = layersRef.current;
    for (const key of ["power_plants", "factories", "competitors", "sugar_mills", "biomass"] as const) {
      groups[key]?.clearLayers();
    }

    const regionFilter = (state: string) => {
      if (!region || region === "PAN India") return true;
      return state.toLowerCase() === region.toLowerCase();
    };

    if (layers.power_plants) {
      for (const p of demand.plants.filter(
        (x) => x.layer === "power_plants" && x.lat && x.lon && regionFilter(x.state)
      )) {
        L.circleMarker([p.lat!, p.lon!], {
          radius: 6,
          color: "#ffffff",
          weight: 1.5,
          fillColor: "#1f6b4a",
          fillOpacity: 0.92,
        })
          .bindPopup(
            `<strong>${esc(p.company)}</strong><br/>${esc(p.plantType)} · ${esc(p.district)}, ${esc(p.state)}<br/>Biomass req ${p.biomassReqKtpa.toFixed(0)} KTPA`
          )
          .addTo(groups.power_plants);
      }
    }

    if (layers.factories) {
      for (const p of demand.plants.filter(
        (x) => x.layer === "factories" && x.lat && x.lon && regionFilter(x.state)
      )) {
        L.circleMarker([p.lat!, p.lon!], {
          radius: 5,
          color: "#ffffff",
          weight: 1.5,
          fillColor: "#c4a35a",
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<strong>${esc(p.company)}</strong><br/>${esc(p.sector)} · ${esc(p.plantType)}<br/>${esc(p.district)}, ${esc(p.state)}`
          )
          .addTo(groups.factories);
      }
    }

    if (layers.competitors) {
      for (const c of competitors.competitors.filter(
        (x) => x.lat && x.lon && regionFilter(x.state)
      )) {
        L.circleMarker([c.lat!, c.lon!], {
          radius: 5,
          color: "#ffffff",
          weight: 1.5,
          fillColor: "#c45a5a",
          fillOpacity: 0.92,
        })
          .bindPopup(
            `<strong>${esc(c.name)}</strong><br/>${esc(c.role)} · ${esc(c.state)}<br/>${esc(c.capacityAsPublished || "capacity n/a")}`
          )
          .addTo(groups.competitors);
      }
    }

    if (layers.sugar_mills) {
      for (const m of sugarMills.mills.filter((x) => regionFilter(x.state))) {
        L.circleMarker([m.lat, m.lon], {
          radius: 4,
          color: "#ffffff",
          weight: 1.25,
          fillColor: "#4a7ab0",
          fillOpacity: 0.88,
        })
          .bindPopup(
            `<strong>${esc(m.factory)}</strong><br/>${esc(m.district)}, ${esc(m.state)}<br/>Bagasse surplus ${m.bagasseSurplusKtpa.toFixed(1)} KTPA`
          )
          .addTo(groups.sugar_mills);
      }
    }

    if (layers.biomass) {
      const catalog = biomass.feedstocks;
      // Heat stays district-based (stable national surface). Catchment anchors use
      // taluka units where available so popups match Analyze crop-by-taluka lists.
      const heatRows = biomass.districts.filter((d) => regionFilter(d.state) && d.totalSurplusKtpa > 0);
      const areaPool = units.length ? units : biomass.districts;
      const scoped = areaPool.filter((d) => regionFilter(d.state) && d.totalSurplusKtpa > 0);
      const points: HeatPoint[] = heatRows.map((d) => ({
        lat: d.lat,
        lon: d.lon,
        surplusKtpa: d.totalSurplusKtpa,
      }));
      const useIndia = !region || region === "PAN India";
      const heatBounds = useIndia ? indiaHeatBounds() : pointsBounds(points, 0.8);
      const clip =
        focus && radiusKm && radiusKm > 0
          ? { lat: focus.lat, lon: focus.lon, radiusKm: radiusKm / 1.3 }
          : undefined;
      const heat = renderSurplusHeat(points, heatBounds, {
        size: useIndia ? 448 : 384,
        clipCircle: clip,
      });
      if (heat.url) {
        L.imageOverlay(
          heat.url,
          L.latLngBounds([heat.south, heat.west], [heat.north, heat.east]),
          { opacity: 1, interactive: false, pane: "heat" }
        ).addTo(groups.biomass);
      }
      const highlightSet = new Set(highlightDistrictIds);
      const stateScoped = Boolean(region && region !== "PAN India");
      const catchmentActive = Boolean(focus && radiusKm && radiusKm > 0);
      const roadFactor = biomass.defaults.roadFactor ?? 1.3;
      const inFocusCatchment = (d: { id: string; lat: number; lon: number }) => {
        if (!catchmentActive || !focus || !radiusKm) return false;
        return areaDistanceKm(focus, d, boundaries, roadFactor) <= radiusKm;
      };
      // Avoid blanketing PAN India with hundreds of dots; state / catchment / highlights only.
      const anchorRows = scoped.filter((d) => {
        if (highlightSet.has(d.id) || (d.parentId ? highlightSet.has(d.parentId) : false)) {
          return true;
        }
        if (catchmentActive) return inFocusCatchment(d);
        if (stateScoped) return !d.taluka; // state overview: district centres, not every taluka
        return false;
      });
      for (const d of anchorRows) {
        const highlighted =
          highlightSet.has(d.id) || (d.parentId ? highlightSet.has(d.parentId) : false);
        const name = d.taluka ? `${d.taluka}, ${d.district}` : d.district;
        const distLabel =
          catchmentActive && focus
            ? `<br/>Distance ${areaDistanceKm(focus, d, boundaries, roadFactor).toFixed(1)} km`
            : "";
        L.circleMarker([d.lat, d.lon], {
          radius: highlighted ? 7 : catchmentActive && d.taluka ? 5 : 4,
          color: highlighted ? "#2563eb" : "#166534",
          weight: highlighted ? 2.5 : 1,
          fillColor: highlighted ? "#2563eb" : "#22c55e",
          fillOpacity: highlighted ? 0.85 : 0.3,
          opacity: highlighted ? 1 : 0.55,
        })
          .bindPopup(
            `<strong>${esc(name)}, ${esc(d.state)}</strong><br/>Surplus ${d.totalSurplusKtpa.toFixed(1)} KTPA${distLabel}${feedstockPopupHtml(d.feedstocks, catalog, esc)}`,
            { maxWidth: 280, className: "biomass-popup" }
          )
          .bindTooltip(`${name}: ${d.totalSurplusKtpa.toFixed(0)} KTPA`, {
            direction: "top",
            opacity: 0.9,
          })
          .addTo(groups.biomass);
      }
    }
  }, [
    biomass,
    units,
    boundaries,
    demand,
    competitors,
    sugarMills,
    layers,
    highlightDistrictIds,
    region,
    focus,
    radiusKm,
  ]);

  // Focus marker + catchment polygon ring
  useEffect(() => {
    const map = mapRef.current;
    const group = focusRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!focus) {
      if (!region || region === "PAN India") {
        requestAnimationFrame(() => fitIndia(map));
      }
      return;
    }

    L.marker([focus.lat, focus.lon], {
      icon: facilityIcon,
      interactive: false,
      keyboard: false,
    })
      .bindPopup(esc(focus.label || "Selected site"))
      .addTo(group);

    if (radiusKm && radiusKm > 0) {
      const geoRadiusKm = radiusKm / 1.3;
      const ring = circleRing(focus.lon, focus.lat, geoRadiusKm);
      L.polygon(ring, {
        color: "#14532d",
        weight: 3,
        opacity: 1,
        fillColor: "#15803d",
        fillOpacity: 0.06,
        interactive: false,
      }).addTo(group);

      const bounds = L.latLngBounds(ring);
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 9 });
    } else {
      map.setView([focus.lat, focus.lon], 8);
    }
  }, [focus, radiusKm, region]);

  return (
    <div className="map-shell" style={{ height }}>
      {mapError ? (
        <div className="state error">Map failed to load: {mapError}</div>
      ) : (
        <div ref={hostRef} className="map-canvas" />
      )}

      {showLayerPanel && (
        <div className="map-layer-panel" role="group" aria-label="Map layers">
          <span className="map-layer-title">Layers</span>
          {LAYER_META.map(({ key, label, swatch }) => (
            <button
              key={key}
              type="button"
              className={`map-layer-chip ${layers[key] ? "active" : ""}`}
              onClick={() => setLayer(key, !layers[key])}
            >
              <i style={{ background: swatch }} />
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="map-legend">
        <span>
          <i className="dot facility" /> Facility
        </span>
        <span>
          <i className="dot power" /> Power
        </span>
        <span>
          <i className="dot factory" /> Factory
        </span>
        <span>
          <i className="dot comp" /> Competitor
        </span>
        <span>
          <i className="dot mill" /> Sugar mill
        </span>
        {layers.biomass ? (
          <span className="scale">
            Low <i className="ramp" /> High surplus
          </span>
        ) : null}
        {radiusKm && radiusKm > 0 && focus ? (
          <span>
            <i className="ring" /> Catchment (~{Math.round(radiusKm / 1.3)} km geo)
          </span>
        ) : null}
      </div>
    </div>
  );
}
