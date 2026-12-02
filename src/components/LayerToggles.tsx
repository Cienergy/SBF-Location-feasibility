import { useData } from "../lib/DataContext";
import type { LayerKey } from "../lib/types";

const LABELS: { key: LayerKey; label: string; swatch: string }[] = [
  { key: "power_plants", label: "Power plants", swatch: "#1f6b4a" },
  { key: "factories", label: "Factories", swatch: "#c4a35a" },
  { key: "competitors", label: "Competitors", swatch: "#c45a5a" },
  { key: "sugar_mills", label: "Sugar mills", swatch: "#4a7ab0" },
  { key: "biomass", label: "Biomass surplus", swatch: "#22c55e" },
];

export function LayerToggles() {
  const { layers, setLayer } = useData();
  return (
    <div className="chips">
      <span className="chips-label">Layers</span>
      {LABELS.map(({ key, label, swatch }) => (
        <button
          key={key}
          type="button"
          className={`chip ${layers[key] ? "active" : ""}`}
          onClick={() => setLayer(key, !layers[key])}
        >
          <i className="chip-swatch" style={{ background: swatch }} />
          {label}
        </button>
      ))}
    </div>
  );
}
