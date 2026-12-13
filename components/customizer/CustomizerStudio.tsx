"use client";

import { useState, useRef } from "react";
import dynamic from "next/dynamic";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faBagShopping, faCheck } from "@fortawesome/free-solid-svg-icons";
import HeroSection from "@/components/HeroSection";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import TextInput from "./TextInput";
import StyleSelector from "./StyleSelector";
import FontStyleSelector from "./FontStyleSelector";
import MaterialSelector from "./MaterialSelector";
import ColorPicker from "./ColorPicker";
import ColorDuoPicker from "./ColorDuoPicker";
import OrderModal from "./OrderModal";
import { FONT_STYLE_OPTIONS, type Style, type FilamentColor, type StyleConfig, type ColorCombo } from "@/types";
import { lineLimit } from "@/lib/keychain-text";
import { MATERIALS, colorsFor, priceFor } from "@/lib/materials";
import { keychainSize } from "@/lib/keychain-geometry";
import { useCart } from "@/lib/cart";

// Load 3D canvas only on client (no SSR)
const StudioCanvas = dynamic(() => import("@/components/3d/StudioCanvas"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex flex-col items-center justify-center text-secondary-slate text-sm gap-3 min-h-[220px]">
      <div className="w-6 h-6 border-2 border-primary-navy border-t-transparent rounded-full animate-spin" />
      <span>Loading 3D preview…</span>
    </div>
  ),
});

// Suppress false-positive hydration warnings caused by browser extensions mutating the DOM (e.g. Bitwarden bis_skin_checked)
if (typeof window !== "undefined") {
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    const fullText = args
      .map((a) => {
        if (typeof a === "string") return a;
        try {
          return JSON.stringify(a) ?? "";
        } catch {
          return String(a);
        }
      })
      .join(" ");

    if (
      fullText.includes("bis_skin_checked") ||
      fullText.includes("hydration-mismatch") ||
      fullText.includes("A tree hydrated but some attributes") ||
      fullText.includes("did not match. Server:") ||
      fullText.includes("Text content did not match")
    ) {
      return;
    }
    origError(...args);
  };
}

interface Props {
  styles: (Style & { config: StyleConfig })[];
  colors: FilamentColor[];
  combos: ColorCombo[];
}

export default function CustomizerStudio({ styles, colors, combos }: Props) {
  const studioRef = useRef<HTMLDivElement>(null);

  // Default text and selections
  const [text, setText] = useState("Imran");
  const [selectedStyleId, setSelectedStyleId] = useState<string>(styles[0]?.id ?? "");

  // Text Color (Foreground) & Base Color (Key Background Plate)
  const materials = MATERIALS.filter((m) => colors.some((c) => c.materials.includes(m.id)));
  const [material, setMaterial] = useState<string>(materials[0]?.id ?? "PLA");
  const [pickedTextColorId, setSelectedTextColorId] = useState("");
  const [pickedBaseColorId, setSelectedBaseColorId] = useState("");
  const [selectedFontStyle, setSelectedFontStyle] = useState<string>("helvetiker_bold");
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const { addItem, openCart } = useCart();

  const pricedStyles = styles.map((s) => ({ ...s, basePrice: priceFor(s, material) })); // in the chosen material
  const selectedStyle = pricedStyles.find((s) => s.id === selectedStyleId) ?? null;
  const { available, text: textColor, base: baseColor } = colorsFor(colors, material, pickedTextColorId, pickedBaseColorId);
  const selectedTextColor = textColor ?? null;
  const selectedBaseColor = baseColor ?? null;
  const selectedTextColorId = selectedTextColor?.id ?? "";
  const selectedBaseColorId = selectedBaseColor?.id ?? "";
  const price = selectedStyle?.basePrice ?? 5.99;
  const maxLines = lineLimit(selectedStyle?.config);
  const canOrder = Boolean(text.trim() && selectedStyle && selectedTextColor);

  const handleAddToCart = () => {
    if (!selectedStyle || !selectedTextColor || !text.trim()) return;
    const fontName =
      FONT_STYLE_OPTIONS.find((f) => f.id === selectedFontStyle)?.name ?? selectedFontStyle;
    addItem({
      customText: text.trim(),
      styleId: selectedStyle.id,
      styleName: selectedStyle.name,
      colorId: selectedTextColor.id,
      colorName: selectedTextColor.name,
      colorHex: selectedTextColor.hexCode,
      baseColorId: selectedBaseColor?.id ?? null,
      baseColorName: selectedBaseColor?.name ?? "Matte Black",
      baseColorHex: selectedBaseColor?.hexCode ?? "#111111",
      fontStyle: selectedFontStyle,
      fontName,
      material,
      unitPrice: price,
      maxLines,
    });
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
    openCart();
  };

  const selectStyle = (id: string) => {
    setSelectedStyleId(id);
    // drop extra lines if the new product allows fewer
    const limit = lineLimit(styles.find((s) => s.id === id)?.config);
    setText((t) => t.split("\n").slice(0, limit).join("\n"));
  };

  const scrollToStudio = () => {
    studioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen bg-cream text-primary-navy flex flex-col" suppressHydrationWarning>
      <SiteHeader />

      <main className="flex-1">
        <HeroSection onScrollToStudio={scrollToStudio} />

        {/* ── 3D Studio ── */}
        <section id="studio" ref={studioRef} className="scroll-mt-16 py-14 md:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight">Design your keychain</h2>
            <p className="text-primary-navy/70 mt-2 mb-7">What you see here is exactly what we print.</p>

            {/* overflow-hidden only on desktop: on phones it would trap the sticky preview and order bar inside the card */}
            <div className="bg-surface border border-border rounded-3xl lg:overflow-hidden shadow-xl shadow-primary-navy/5 flex flex-col lg:flex-row lg:h-[600px]">
              {/* Preview stays in view on phones while scrolling the options */}
              <div className="flex-1 bg-linear-to-b from-brand-tint to-cream h-[320px] sm:h-[380px] lg:h-full sticky top-16 lg:static z-20 overflow-hidden rounded-t-3xl lg:rounded-none border-b lg:border-b-0 lg:border-r border-border">
                <StudioCanvas
                  text={text || "Key"}
                  textColor={selectedTextColor?.hexCode ?? "#FF6600"}
                  baseColor={selectedBaseColor?.hexCode ?? "#111111"}
                  fontStyle={selectedFontStyle}
                  size={keychainSize(selectedStyle?.config)}
                  hasKeychainLoop={selectedStyle?.config?.hasKeychainLoop ?? true}
                />
              </div>

              <aside className="w-full lg:w-[420px] flex flex-col">
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                  <TextInput value={text} onChange={setText} maxLines={maxLines} />
                  <FontStyleSelector selectedId={selectedFontStyle} onSelect={setSelectedFontStyle} />
                  <MaterialSelector materials={materials} selectedId={material} onSelect={setMaterial} />
                  <ColorDuoPicker
                    combos={combos}
                    colors={available}
                    selectedBaseColorId={selectedBaseColorId}
                    selectedTextColorId={selectedTextColorId}
                    onApplyDuo={(baseId, textId) => {
                      setSelectedBaseColorId(baseId);
                      setSelectedTextColorId(textId);
                    }}
                  />
                  <ColorPicker
                    label="Letter colour"
                    colors={available}
                    selectedId={selectedTextColorId}
                    onSelect={setSelectedTextColorId}
                  />
                  <ColorPicker
                    label="Base colour"
                    colors={available}
                    selectedId={selectedBaseColorId}
                    onSelect={setSelectedBaseColorId}
                  />
                  <StyleSelector styles={pricedStyles} selectedId={selectedStyleId} onSelect={selectStyle} />
                </div>

                <div className="p-4 sm:p-5 sm:px-6 border-t border-border bg-surface space-y-3 sticky bottom-0 lg:static z-20 rounded-b-3xl lg:rounded-none">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-display text-2xl font-extrabold leading-tight tabular-nums">
                      ৳{price.toFixed(2)}
                    </div>
                    <div className="text-xs font-semibold text-secondary-slate">
                      Keyring included · Pay on delivery
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleAddToCart}
                      disabled={!canOrder}
                      className={`h-12 px-4 rounded-full font-bold text-sm sm:text-base whitespace-nowrap transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 ${
                        justAdded
                          ? "bg-tertiary-sage text-white focus-visible:ring-tertiary-sage/30"
                          : "border-2 border-primary-navy text-primary-navy hover:bg-primary-navy hover:text-white focus-visible:ring-primary-navy/20"
                      }`}
                    >
                      <FontAwesomeIcon icon={justAdded ? faCheck : faBagShopping} className="text-xs" />
                      {justAdded ? "Added" : "Add to cart"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOrderModalOpen(true)}
                      disabled={!canOrder}
                      className="h-12 px-4 bg-brand hover:bg-brand-hover disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-full font-bold text-sm sm:text-base whitespace-nowrap transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
                    >
                      Order now
                      <FontAwesomeIcon icon={faArrowRight} className="text-xs" />
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />

      <OrderModal
        isOpen={isOrderModalOpen}
        onClose={() => setIsOrderModalOpen(false)}
        customText={text}
        selectedStyle={selectedStyle}
        selectedTextColor={selectedTextColor}
        selectedBaseColor={selectedBaseColor}
        selectedFontStyle={selectedFontStyle}
        material={material}
      />
    </div>
  );
}
