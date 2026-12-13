"use client";

import type { ColorCombo, FilamentColor } from "@/types";

interface ColorDuoPickerProps {
  combos: ColorCombo[];
  colors: FilamentColor[]; // in stock in the chosen material
  selectedBaseColorId: string | null;
  selectedTextColorId: string | null;
  onApplyDuo: (baseColorId: string, textColorId: string) => void;
}

export default function ColorDuoPicker({
  combos,
  colors,
  selectedBaseColorId,
  selectedTextColorId,
  onApplyDuo,
}: ColorDuoPickerProps) {
  // A combo shows only while both its colours can be printed
  const shown = combos.flatMap((combo) => {
    const text = colors.find((c) => c.id === combo.textColorId);
    const base = colors.find((c) => c.id === combo.baseColorId);
    return text && base ? [{ id: combo.id, text, base }] : [];
  });
  if (shown.length === 0) return null;

  return (
    <div role="group" aria-labelledby="duo-label" className="space-y-2">
      <span id="duo-label" className="block text-sm font-semibold text-primary-navy">
        Popular combos
      </span>
      <div className="flex flex-wrap gap-2">
        {shown.map(({ id, text, base }) => {
          const name = `${text.name} on ${base.name}`;
          const isActive = base.id === selectedBaseColorId && text.id === selectedTextColorId;

          return (
            <button
              key={id}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={isActive}
              onClick={() => onApplyDuo(base.id, text.id)}
              className={`w-11 h-11 rounded-full p-1 transition-shadow cursor-pointer focus-visible:outline-none ${
                isActive
                  ? "ring-2 ring-primary-navy"
                  : "ring-1 ring-border hover:ring-border-subtle focus-visible:ring-2 focus-visible:ring-primary-navy/40"
              }`}
            >
              {/* Base colour ring with the letter colour in the middle */}
              <span
                className="w-full h-full rounded-full flex items-center justify-center border border-black/10"
                style={{ backgroundColor: base.hexCode }}
              >
                <span
                  className="w-4 h-4 rounded-full border border-black/10"
                  style={{ backgroundColor: text.hexCode }}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
