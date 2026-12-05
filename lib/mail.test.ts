// Run: npx tsx --test lib/mail.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { sendOrderEmails } from "./mail";

const order = {
  id: "abcdef12-3456",
  createdAt: new Date("2026-12-05T10:00:00Z"),
  customerName: "Rahim <b>",
  customerPhone: "01700000000",
  shippingAddress: "House 1, Dhaka",
  totalPrice: 300,
  orderItems: [
    {
      customText: "RAHIM\nKHAN",
      quantity: 2,
      unitPrice: 150,
      material: "TPU",
      style: { name: "Name Keychain" },
      color: { name: "Orange" },
      baseColor: { name: "Black" },
    },
  ],
};

function mockFetch(ok = true) {
  const sent: { to: string; replyTo: string; subject: string; html: string }[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const b = JSON.parse(init.body as string);
    sent.push({ to: b.to[0].email, replyTo: b.replyTo.email, subject: b.subject, html: b.htmlContent });
    return new Response("{}", { status: ok ? 201 : 401 });
  }) as typeof fetch;
  return sent;
}

test("customer gets a confirmation and the shop gets the new order", async () => {
  Object.assign(process.env, { BREVO_API_KEY: "k", MAIL_FROM: "shop@x.com", SHOP_EMAIL: "owner@x.com" });
  const sent = mockFetch();
  await sendOrderEmails(order, "rahim@x.com", "https://site");
  assert.deepEqual(sent.map((m) => [m.to, m.replyTo]), [["rahim@x.com", "owner@x.com"], ["owner@x.com", "rahim@x.com"]]);
  assert.match(sent[0].subject, /Order confirmation PX-ABCDEF12/);
  assert.ok(sent[0].html.includes('href="https://site/track/PX-ABCDEF12"'));
  for (const s of ["RAHIM / KHAN", "Flexible (TPU)", "base Black", "01700000000", "5 December 2026", "Rahim &#60;b&#62;"])
    assert.ok(sent[1].html.includes(s), s);
  assert.ok(!sent[1].html.includes("<b>"), "customer input is escaped");
});

test("failures and missing config never throw", async () => {
  const sent = mockFetch(false);
  await sendOrderEmails(order, "rahim@x.com", "https://site");
  assert.equal(sent.length, 2);
  delete process.env.BREVO_API_KEY;
  await sendOrderEmails(order, "rahim@x.com", "https://site");
  assert.equal(sent.length, 2);
});
