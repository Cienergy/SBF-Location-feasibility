import { useData } from "../lib/DataContext";
import type { LayerKey } from "../lib/types";

const LABELS: { key: LayerKey; label: string }[] = [
  { key: "power_plants", label: "Power plants" },
  { key: "factories", label: "Factories" },
  { key: "competitors", label: "Competitors" },
  { key: "sugar_mills", label: "Sugar mills" },
  { key: "biomass", label: "Biomass surplus" },
];

export function LayerToggles() {
  const { layers, setLayer } = useData();
  return (
    <div className="chips">
      <span className="chips-label">Layers</span>
      {LABELS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className={`chip ${layers[key] ? "active" : ""}`}
          onClick={() => setLayer(key, !layers[key])}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
