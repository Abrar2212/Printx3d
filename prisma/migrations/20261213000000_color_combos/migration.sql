-- CreateTable
CREATE TABLE "color_combos" (
    "id" TEXT NOT NULL,
    "text_color_id" TEXT NOT NULL,
    "base_color_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "color_combos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "color_combos_text_color_id_base_color_id_key" ON "color_combos"("text_color_id", "base_color_id");

-- AddForeignKey
ALTER TABLE "color_combos" ADD CONSTRAINT "color_combos_text_color_id_fkey" FOREIGN KEY ("text_color_id") REFERENCES "colors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "color_combos" ADD CONSTRAINT "color_combos_base_color_id_fkey" FOREIGN KEY ("base_color_id") REFERENCES "colors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep the combos the shop showed while they were hard-coded, matched to filaments by hex
-- (one filament per hex; pairs whose colours aren't on the rack are skipped).
INSERT INTO "color_combos" ("id", "text_color_id", "base_color_id", "created_at")
SELECT 'combo-preset-' || p.ord, t."id", b."id", CURRENT_TIMESTAMP + p.ord * INTERVAL '1 millisecond'
FROM (VALUES
    (1, '#FFD000', '#111111'),
    (2, '#FF6600', '#111111'),
    (3, '#E50914', '#111111'),
    (4, '#00A3FF', '#111111'),
    (5, '#F8FAFC', '#111111'),
    (6, '#E50914', '#F8FAFC'),
    (7, '#00A3FF', '#F8FAFC'),
    (8, '#F8FAFC', '#FF2E93'),
    (9, '#F8FAFC', '#FF6600')
) AS p(ord, text_hex, base_hex)
JOIN LATERAL (SELECT "id" FROM "colors" WHERE upper("hex_code") = p.text_hex ORDER BY "in_stock" DESC, "id" LIMIT 1) t ON true
JOIN LATERAL (SELECT "id" FROM "colors" WHERE upper("hex_code") = p.base_hex ORDER BY "in_stock" DESC, "id" LIMIT 1) b ON true;
