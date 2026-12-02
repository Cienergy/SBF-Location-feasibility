import { useEffect, useRef } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useData } from "../lib/DataContext";

type MarkerFocus = { lat: number; lon: number; label?: string } | null;

type Props = {
  height?: number;
  focus?: MarkerFocus;
  radiusKm?: number;
  highlightDistrictIds?: string[];
};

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

export function FeasibilityMap({
  height = 560,
  focus = null,
  radiusKm,
  highlightDistrictIds = [],
}: Props) {
  const { biomass, demand, competitors, sugarMills, layers } = useData();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<Record<string, L.LayerGroup>>({});
  const focusRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const map = L.map(hostRef.current, {
      center: [22.5, 79],
      zoom: 5,
      zoomControl: true,
      attributionControl: true,
    });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: "abcd",
      maxZoom: 18,
    }).addTo(map);

    layersRef.current = {
      power_plants: L.layerGroup().addTo(map),
      factories: L.layerGroup().addTo(map),
      competitors: L.layerGroup().addTo(map),
      sugar_mills: L.layerGroup().addTo(map),
      biomass: L.layerGroup().addTo(map),
    };
    focusRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Populate data layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !biomass || !demand || !competitors || !sugarMills) return;

    const groups = layersRef.current;
    for (const g of Object.values(groups)) g.clearLayers();

    if (layers.power_plants) {
      for (const p of demand.plants.filter((x) => x.layer === "power_plants" && x.lat && x.lon)) {
        L.circleMarker([p.lat!, p.lon!], {
          radius: 6,
          color: "#0f3d2e",
          weight: 1,
          fillColor: "#1f6b4a",
          fillOpacity: 0.85,
        })
          .bindPopup(
            `<strong>${esc(p.company)}</strong><br/>${esc(p.plantType)} · ${esc(p.district)}, ${esc(p.state)}<br/>Biomass req ${p.biomassReqKtpa.toFixed(0)} KTPA`
          )
          .addTo(groups.power_plants);
      }
    }

    if (layers.factories) {
      for (const p of demand.plants.filter((x) => x.layer === "factories" && x.lat && x.lon)) {
        L.circleMarker([p.lat!, p.lon!], {
          radius: 5,
          color: "#5b3a14",
          weight: 1,
          fillColor: "#c4a35a",
          fillOpacity: 0.8,
        })
          .bindPopup(
            `<strong>${esc(p.company)}</strong><br/>${esc(p.sector)} · ${esc(p.plantType)}<br/>${esc(p.district)}, ${esc(p.state)}`
          )
          .addTo(groups.factories);
      }
    }

    if (layers.competitors) {
      for (const c of competitors.competitors.filter((x) => x.lat && x.lon)) {
        L.circleMarker([c.lat!, c.lon!], {
          radius: 5,
          color: "#7a1f1f",
          weight: 1,
          fillColor: "#c45a5a",
          fillOpacity: 0.85,
        })
          .bindPopup(
            `<strong>${esc(c.name)}</strong><br/>${esc(c.role)} · ${esc(c.state)}<br/>${esc(c.capacityAsPublished || "capacity n/a")}`
          )
          .addTo(groups.competitors);
      }
    }

    if (layers.sugar_mills) {
      for (const m of sugarMills.mills) {
        L.circleMarker([m.lat, m.lon], {
          radius: 4,
          color: "#1a3a5c",
          weight: 1,
          fillColor: "#4a7ab0",
          fillOpacity: 0.75,
        })
          .bindPopup(
            `<strong>${esc(m.factory)}</strong><br/>${esc(m.district)}, ${esc(m.state)}<br/>Bagasse surplus ${m.bagasseSurplusKtpa.toFixed(1)} KTPA`
          )
          .addTo(groups.sugar_mills);
      }
    }

    if (layers.biomass) {
      const max = Math.max(...biomass.districts.map((d) => d.totalSurplusKtpa), 1);
      for (const d of biomass.districts) {
        if (d.totalSurplusKtpa <= 0) continue;
        const t = Math.min(1, d.totalSurplusKtpa / max);
        const highlight = highlightDistrictIds.includes(d.id);
        L.circleMarker([d.lat, d.lon], {
          radius: 3 + t * 10,
          color: highlight ? "#0b3d2c" : "#9fc5b3",
          weight: highlight ? 2 : 1,
          fillColor: `rgba(31,107,74,${0.15 + t * 0.55})`,
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<strong>${esc(d.district)}, ${esc(d.state)}</strong><br/>Surplus ${d.totalSurplusKtpa.toFixed(0)} KTPA`
          )
          .addTo(groups.biomass);
      }
    }
  }, [biomass, demand, competitors, sugarMills, layers, highlightDistrictIds]);

  // Focus marker + radius
  useEffect(() => {
    const map = mapRef.current;
    const group = focusRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!focus) return;

    const icon = L.divIcon({
      className: "facility-pin",
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    L.marker([focus.lat, focus.lon], { icon })
      .bindPopup(esc(focus.label || "Selected site"))
      .addTo(group);

    if (radiusKm && radiusKm > 0) {
      L.circle([focus.lat, focus.lon], {
        radius: radiusKm * 1000,
        color: "#1f6b4a",
        weight: 1.5,
        fillColor: "#1f6b4a",
        fillOpacity: 0.06,
      }).addTo(group);
      map.fitBounds(
        L.latLng(focus.lat, focus.lon).toBounds(radiusKm * 1000 * 2.2),
        { padding: [40, 40] }
      );
    } else {
      map.setView([focus.lat, focus.lon], 8);
    }
  }, [focus, radiusKm]);

  return (
    <div className="map-host" style={{ height }}>
      <div ref={hostRef} className="map-canvas" />
      <div className="map-legend">
        <span className="lg power">Power</span>
        <span className="lg factory">Factory</span>
        <span className="lg comp">Competitor</span>
        <span className="lg mill">Sugar mill</span>
      </div>
    </div>
  );
}
