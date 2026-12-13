import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    await db.colorCombo.deleteMany({ where: { id } }); // already gone counts as removed
    return NextResponse.json({ message: "Combo removed" });
  } catch (error) {
    console.error("Failed to delete combo:", error);
    return NextResponse.json({ error: "Failed to remove combo" }, { status: 500 });
  }
}
