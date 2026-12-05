// Order emails, sent through Brevo's HTTP API (Render's free plan blocks SMTP).
// Without BREVO_API_KEY and MAIL_FROM no email is sent.
import { materialName } from "./materials";
import { formatPrice } from "./utils";

interface MailOrder {
  id: string;
  createdAt: Date;
  customerName: string;
  customerPhone: string | null;
  shippingAddress: string;
  totalPrice: unknown;
  orderItems: {
    customText: string;
    quantity: number;
    unitPrice: unknown;
    material: string | null;
    style: { name: string };
    color: { name: string };
    baseColor: { name: string } | null;
  }[];
}

async function sendMail(to: string, replyTo: string, subject: string, html: string) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: "PrintX3D", email: process.env.MAIL_FROM },
      to: [{ email: to }],
      replyTo: { email: replyTo },
      subject,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

// Customer input goes into HTML: escape it.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cell = "padding:12px 0;border-bottom:1px solid #E2E8F0;vertical-align:top";

/** The email body: brand bar, heading, order table, delivery details, one button. */
function layout(order: MailOrder, code: string, heading: string, intro: string, contact: string, button: [string, string]) {
  const date = order.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
  const rows = order.orderItems
    .map(
      (i) => `<tr>
  <td style="${cell}">
    <div style="font-weight:bold">${esc(i.style.name)} &times; ${i.quantity}</div>
    <div style="color:#64748B;font-size:13px;line-height:1.6">
      Text: &ldquo;${esc(i.customText).replace(/\n/g, " / ")}&rdquo;<br>
      ${esc(materialName(i.material))} &middot; letters ${esc(i.color.name)}${i.baseColor ? `, base ${esc(i.baseColor.name)}` : ""}
    </div>
  </td>
  <td style="${cell};text-align:right;white-space:nowrap">${formatPrice(Number(i.unitPrice) * i.quantity)}</td>
</tr>`
    )
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#F1F5F9">
<div style="padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#0F172A;font-size:15px">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:12px;overflow:hidden">
  <tr><td style="background:#0F172A;color:#FFFFFF;padding:20px 28px;font-size:20px;font-weight:bold">PrintX3D</td></tr>
  <tr><td style="padding:28px">
    <h1 style="margin:0 0 8px;font-size:22px">${heading}</h1>
    <p style="margin:0 0 24px;color:#475569;line-height:1.5">${intro}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#F8FAFC;border-radius:8px;margin-bottom:24px">
      <tr><td style="padding:14px 16px;font-size:13px;color:#64748B">Order number<div style="font-size:17px;font-weight:bold;color:#0F172A;font-family:monospace">${code}</div></td>
      <td style="padding:14px 16px;font-size:13px;color:#64748B;text-align:right">Order date<div style="font-size:15px;color:#0F172A">${date}</div></td></tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
      ${rows}
      <tr><td style="padding:14px 0;font-weight:bold">Total (cash on delivery)</td>
      <td style="padding:14px 0;text-align:right;font-weight:bold;font-size:17px;white-space:nowrap">${formatPrice(Number(order.totalPrice))}</td></tr>
    </table>
    <h2 style="margin:24px 0 8px;font-size:15px">Delivery details</h2>
    <p style="margin:0;color:#475569;line-height:1.6">${esc(order.customerName)}<br>${contact}<br>${esc(order.shippingAddress).replace(/\n/g, "<br>")}</p>
    <p style="margin:28px 0 0;text-align:center"><a href="${button[1]}" style="display:inline-block;background:#B53F3F;color:#FFFFFF;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px">${button[0]}</a></p>
  </td></tr>
  <tr><td style="padding:18px 28px;border-top:1px solid #E2E8F0;color:#64748B;font-size:12px;text-align:center">PrintX3D &middot; Custom 3D-printed keychains</td></tr>
</table>
</div></body></html>`;
}

/** "Order confirmation" to the customer and "New order" to the shop (SHOP_EMAIL). Never throws. */
export async function sendOrderEmails(order: MailOrder, customerEmail: string, siteUrl: string) {
  const shop = process.env.SHOP_EMAIL;
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) return;
  const code = `PX-${order.id.slice(0, 8).toUpperCase()}`;
  const phone = esc(order.customerPhone ?? "");
  const mails = [
    sendMail(
      customerEmail,
      shop || process.env.MAIL_FROM,
      `Order confirmation ${code}`,
      layout(
        order,
        code,
        "Thank you for your order",
        `Hi ${esc(order.customerName)}, we have received your order and will start printing it soon. We will call you before delivery.`,
        phone,
        ["Track your order", `${siteUrl}/track/${code}`]
      )
    ),
  ];
  if (shop)
    mails.push(
      sendMail(
        shop,
        customerEmail, // replying reaches the customer
        `New order ${code}: ${formatPrice(Number(order.totalPrice))}`,
        layout(order, code, "New order received", `${esc(order.customerName)} placed an order.`, `${phone}<br>${esc(customerEmail)}`, [
          "Open the admin",
          `${siteUrl}/admin`,
        ])
      )
    );
  for (const r of await Promise.allSettled(mails)) if (r.status === "rejected") console.error("[order email]", r.reason);
}
