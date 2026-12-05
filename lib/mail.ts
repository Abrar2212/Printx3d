// Order emails, sent through Brevo's HTTP API (Render's free plan blocks SMTP).
// Without BREVO_API_KEY and MAIL_FROM no email is sent.
import { materialName } from "./materials";
import { formatPrice } from "./utils";

interface MailOrder {
  id: string;
  customerName: string;
  customerPhone: string | null;
  shippingAddress: string;
  totalPrice: unknown;
  orderItems: {
    customText: string;
    quantity: number;
    material: string | null;
    style: { name: string };
    color: { name: string };
    baseColor: { name: string } | null;
  }[];
}

async function sendMail(to: string, subject: string, text: string) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: "PrintX3D", email: process.env.MAIL_FROM },
      to: [{ email: to }],
      subject,
      textContent: text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

/** "Order confirmation" to the customer (when they gave an email) and "New order" to the shop (SHOP_EMAIL). Never throws. */
export async function sendOrderEmails(order: MailOrder, customerEmail: string | undefined, siteUrl: string) {
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) return;
  const code = `PX-${order.id.slice(0, 8).toUpperCase()}`;
  const total = formatPrice(Number(order.totalPrice));
  const items = order.orderItems
    .map(
      (i) =>
        `${i.quantity} × ${i.style.name}, ${materialName(i.material)}\n` +
        `  Text: ${i.customText.replace(/\n/g, " / ")}\n` +
        `  Colours: letters ${i.color.name}${i.baseColor ? `, base ${i.baseColor.name}` : ""}`
    )
    .join("\n");
  const details = `Order ${code}\n${items}\nTotal: ${total}\n\nDeliver to: ${order.customerName}, ${order.customerPhone}\n${order.shippingAddress}`;

  const mails: Promise<void>[] = [];
  if (customerEmail)
    mails.push(
      sendMail(
        customerEmail,
        `Order confirmation ${code}`,
        `Hi ${order.customerName},\n\nThank you, we have received your order.\n\n${details}\n\nTrack your order: ${siteUrl}/track/${code}\n\nPrintX3D`
      )
    );
  if (process.env.SHOP_EMAIL)
    mails.push(
      sendMail(
        process.env.SHOP_EMAIL,
        `New order ${code}: ${total}`,
        `A new order was placed.\n\n${details}\nEmail: ${customerEmail || "not given"}\n\nOpen the admin: ${siteUrl}/admin`
      )
    );
  for (const r of await Promise.allSettled(mails)) if (r.status === "rejected") console.error("[order email]", r.reason);
}
