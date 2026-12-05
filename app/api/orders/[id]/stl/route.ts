import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { generateKeychainSTL } from "@/lib/stl-generator";
import { keychainSize } from "@/lib/keychain-geometry";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Support either full UUID or short ID prefix (e.g. from #PX-XXXXXXX)
    const cleanId = id.replace(/^PX-/, "");

    const order = await db.order.findFirst({
      where: {
        OR: [
          { id: cleanId },
          { id: { startsWith: cleanId } },
        ],
      },
      include: {
        orderItems: {
          orderBy: { id: "asc" },
          include: {
            color: true,
            baseColor: true,
            style: true,
          },
        },
      },
    });

    if (!order || order.orderItems.length === 0) {
      return NextResponse.json(
        { error: "Order or order items not found" },
        { status: 404 }
      );
    }

    // Match by explicit itemId when provided, else fall back to item index
    const searchParams = req.nextUrl.searchParams;
    const itemId = searchParams.get("itemId");
    const itemIndex = parseInt(searchParams.get("item") || "0", 10);
    const item =
      (itemId ? order.orderItems.find((i) => i.id === itemId) : undefined) ||
      order.orderItems[itemIndex] ||
      order.orderItems[0];

    const customText = item.customText || "KEY";
    const fontStyle = item.fontStyle || "helvetiker_bold";
    // Same settings the customer's preview used: the product's loop switch and "3D Sizing"
    const config = (item.style?.config ?? {}) as { hasKeychainLoop?: unknown };
    const hasKeychainLoop =
      typeof config.hasKeychainLoop === "boolean" ? config.hasKeychainLoop : !item.style?.name?.toLowerCase().includes("plate");

    // Generate physical binary STL
    const stlBuffer = generateKeychainSTL({
      text: customText,
      fontStyle,
      hasKeychainLoop,
      scale: 16.0,
      size: keychainSize(item.style?.config),
    });

    // Sanitize filename for operating systems and slicers (Bambu Studio, PrusaSlicer, Cura)
    const safeName = customText.replace(/[^a-zA-Z0-9_-]/g, "_");
    const shortCode = order.id.slice(0, 8).toUpperCase();
    const filename = `PrintX3D_${safeName}_PX-${shortCode}.stl`;

    return new Response(stlBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/sla",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": stlBuffer.byteLength.toString(),
        "Cache-Control": "public, max-age=3600, immutable",
      },
    });
  } catch (err: any) {
    console.error("Error generating STL:", err);
    return NextResponse.json(
      { error: "Failed to generate STL", details: err?.message },
      { status: 500 }
    );
  }
}

