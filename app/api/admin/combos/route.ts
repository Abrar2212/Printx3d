import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

const CreateComboSchema = z
  .object({
    textColorId: z.string().min(1),
    baseColorId: z.string().min(1),
  })
  .refine((c) => c.textColorId !== c.baseColorId, "Pick two different colours");

export async function POST(req: NextRequest) {
  try {
    const data = CreateComboSchema.parse(await req.json());
    const created = await db.colorCombo.create({
      data,
      select: { id: true, textColorId: true, baseColorId: true },
    });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Validation failed" }, { status: 422 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return NextResponse.json({ error: "That combo is already listed" }, { status: 409 });
      if (error.code === "P2003") return NextResponse.json({ error: "That colour no longer exists" }, { status: 422 });
    }
    console.error("Failed to create combo:", error);
    return NextResponse.json({ error: "Failed to add combo" }, { status: 500 });
  }
}
