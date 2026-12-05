// GET  /api/orders     — list all orders (admin)
// POST /api/orders     — create a new order

import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { sendOrderEmails } from "@/lib/mail";
import { MATERIAL_IDS, materialName, priceFor } from "@/lib/materials";
import { FONT_STYLE_OPTIONS } from "@/types";
import { keychainText, lineLimit, MAX_LINE_CHARS, MAX_LINES } from "@/lib/keychain-text";

const FONT_IDS = new Set(FONT_STYLE_OPTIONS.map((f) => f.id));

// ─── Zod validation schemas ───────────────────────────────────
const OrderItemInputSchema = z.object({
  customText: z
    .string()
    .min(1, "Custom text is required")
    .refine((t) => t.split(/\r?\n/).filter((l) => l.trim()).length > 0, "Custom text is required")
    .refine(
      (t) => t.split(/\r?\n/).filter((l) => l.trim()).length <= MAX_LINES,
      `At most ${MAX_LINES} lines`
    )
    .refine(
      (t) => t.split(/\r?\n/).every((l) => l.trim().length <= MAX_LINE_CHARS),
      `At most ${MAX_LINE_CHARS} characters per line`
    ),
  styleId: z.string().min(1, "Style is required"),
  colorId: z.string().min(1, "Text color is required"),
  baseColorId: z.string().optional().nullable(),
  // Must be a known font: the STL generator turns this into a file path.
  fontStyle: z
    .string()
    .refine((id) => FONT_IDS.has(id), "Unknown font")
    .optional()
    .default("helvetiker_bold"),
  material: z.enum(MATERIAL_IDS).optional().default("PLA"),
  quantity: z.number().int().min(1).max(20).default(1),
});

const CustomerFieldsSchema = z.object({
  customerName: z.string().max(100).optional().default("Customer"),
  customerEmail: z.string().trim().email("Please enter a valid email address"),
  customerPhone: z.string().min(5, "Phone number is required"),
  shippingAddress: z.string().min(5, "Please enter a full delivery address"),
});

const CreateSingleOrderSchema = OrderItemInputSchema.merge(CustomerFieldsSchema);
const CreateCartOrderSchema = CustomerFieldsSchema.extend({
  items: z.array(OrderItemInputSchema).min(1, "Cart is empty").max(50, "Too many items in cart"),
});

// ─── GET ──────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const orders = await db.order.findMany({
      where: status ? { status: status as any } : undefined,
      include: {
        orderItems: {
          orderBy: { id: "asc" },
          include: {
            style: { select: { id: true, name: true, fontFamily: true } },
            color: { select: { id: true, name: true, hexCode: true } },
            baseColor: { select: { id: true, name: true, hexCode: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(orders);
  } catch (error) {
    console.error("[GET /api/orders]", error);
    return NextResponse.json({ error: "Failed to fetch orders" }, { status: 500 });
  }
}

// ─── POST ─────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const isCartPayload = body && typeof body === "object" && Array.isArray((body as { items?: unknown }).items);

    const parsedCustomer = isCartPayload
      ? CreateCartOrderSchema.parse(body)
      : CreateSingleOrderSchema.parse(body);
    const rawItems = isCartPayload
      ? (parsedCustomer as z.infer<typeof CreateCartOrderSchema>).items
      : [parsedCustomer as z.infer<typeof CreateSingleOrderSchema>];

    // Fetch all referenced active styles and stocked colors in bulk
    const styleIds = [...new Set(rawItems.map((i) => i.styleId))];
    const allColorIds = [
      ...new Set(rawItems.flatMap((i) => [i.colorId, ...(i.baseColorId ? [i.baseColorId] : [])])),
    ];

    const [styles, colors] = await Promise.all([
      db.style.findMany({ where: { id: { in: styleIds }, isActive: true } }),
      db.color.findMany({ where: { id: { in: allColorIds }, inStock: true } }),
    ]);

    const styleMap = new Map(styles.map((s) => [s.id, s]));
    const colorMap = new Map(colors.map((c) => [c.id, c]));

    let totalPrice = 0;
    const orderItemsToCreate: {
      styleId: string;
      colorId: string;
      baseColorId: string | null;
      fontStyle: string;
      material: string;
      customText: string;
      quantity: number;
      unitPrice: number;
    }[] = [];

    for (const item of rawItems) {
      const style = styleMap.get(item.styleId);
      if (!style) {
        return NextResponse.json(
          { error: rawItems.length > 1 ? "One of the items in your cart is no longer available." : "This product is no longer available." },
          { status: 422 }
        );
      }

      const limit = lineLimit(style.config);
      if (item.customText.split(/\r?\n/).filter((l) => l.trim()).length > limit) {
        return NextResponse.json(
          { error: `${style.name} allows at most ${limit} line${limit > 1 ? "s" : ""} of text.` },
          { status: 422 }
        );
      }
      const customText = keychainText(item.customText, limit);

      const textColor = colorMap.get(item.colorId);
      const baseColor = item.baseColorId ? colorMap.get(item.baseColorId) : null;
      const colorsValid =
        !!textColor &&
        textColor.materials.includes(item.material) &&
        (!item.baseColorId || (!!baseColor && baseColor.materials.includes(item.material)));

      if (!colorsValid) {
        return NextResponse.json(
          { error: `A chosen colour is not available in ${materialName(item.material)}. Please pick another.` },
          { status: 422 }
        );
      }

      const unitPrice = priceFor(style, item.material);
      totalPrice += unitPrice * item.quantity;

      orderItemsToCreate.push({
        styleId: item.styleId,
        colorId: item.colorId,
        baseColorId: item.baseColorId || null,
        fontStyle: item.fontStyle || "helvetiker_bold",
        material: item.material,
        customText,
        quantity: item.quantity,
        unitPrice,
      });
    }

    const sanitizedPhone = parsedCustomer.customerPhone.trim();
    const sanitizedEmail = parsedCustomer.customerEmail;

    const order = await db.order.create({
      data: {
        customerName: parsedCustomer.customerName?.trim() || "Customer",
        customerEmail: sanitizedEmail,
        customerPhone: sanitizedPhone,
        shippingAddress: parsedCustomer.shippingAddress.trim(),
        totalPrice,
        status: "PENDING",
        paymentStatus: "PENDING",
        orderItems: {
          create: orderItemsToCreate,
        },
      },
      include: {
        orderItems: {
          orderBy: { id: "asc" },
          include: {
            style: { select: { id: true, name: true } },
            color: { select: { id: true, name: true, hexCode: true } },
            baseColor: { select: { id: true, name: true, hexCode: true } },
          },
        },
      },
    });

    const orderCode = `PX-${order.id.slice(0, 8).toUpperCase()}`;
    // Behind Render's proxy the request origin is the internal localhost:10000; Render sets the public URL.
    const siteUrl = process.env.RENDER_EXTERNAL_URL ?? req.nextUrl.origin;
    after(() => sendOrderEmails(order, sanitizedEmail, siteUrl)); // after the response: the customer doesn't wait

    return NextResponse.json({ ...order, orderCode }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", issues: error.issues },
        { status: 422 }
      );
    }
    console.error("[POST /api/orders]", error);
    return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
  }
}
