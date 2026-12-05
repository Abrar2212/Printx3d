// Run: npx tsx --test lib/mail.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { sendOrderEmails } from "./mail";

const order = {
  id: "abcdef12-3456",
  customerName: "Rahim",
  customerPhone: "01700000000",
  shippingAddress: "House 1, Dhaka",
  totalPrice: 300,
  orderItems: [
    {
      customText: "RAHIM\nKHAN",
      quantity: 2,
      material: "TPU",
      style: { name: "Name Keychain" },
      color: { name: "Orange" },
      baseColor: { name: "Black" },
    },
  ],
};

function mockFetch(ok = true) {
  const sent: { to: string; subject: string; text: string }[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const b = JSON.parse(init.body as string);
    sent.push({ to: b.to[0].email, subject: b.subject, text: b.textContent });
    return new Response("{}", { status: ok ? 201 : 401 });
  }) as typeof fetch;
  return sent;
}

test("customer gets a confirmation and the shop gets the new order", async () => {
  Object.assign(process.env, { BREVO_API_KEY: "k", MAIL_FROM: "shop@x.com", SHOP_EMAIL: "owner@x.com" });
  const sent = mockFetch();
  await sendOrderEmails(order, "rahim@x.com", "https://site");
  assert.deepEqual(sent.map((m) => m.to), ["rahim@x.com", "owner@x.com"]);
  assert.match(sent[0].subject, /Order confirmation PX-ABCDEF12/);
  assert.match(sent[0].text, /https:\/\/site\/track\/PX-ABCDEF12/);
  for (const s of ["RAHIM / KHAN", "Flexible (TPU)", "base Black", "01700000000"]) assert.ok(sent[1].text.includes(s), s);
});

test("no customer email: only the shop is told; failures and missing config never throw", async () => {
  const sent = mockFetch(false);
  await sendOrderEmails(order, "", "https://site");
  assert.deepEqual(sent.map((m) => m.to), ["owner@x.com"]);
  delete process.env.BREVO_API_KEY;
  await sendOrderEmails(order, "rahim@x.com", "https://site");
  assert.equal(sent.length, 1);
});
