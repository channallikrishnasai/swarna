import { expect, test } from "@playwright/test";

const CUSTOMER = "http://127.0.0.1:5173";
const PARTNER = "http://127.0.0.1:5174";

// Scope a locator to the card with this heading, e.g. "2 · Posted charges".
const card = (page: import("@playwright/test").Page, heading: string) =>
  page.locator("section", { has: page.getByRole("heading", { name: heading }) });

test("P0 flow: partner → live mirror → deduction review → consent → receipt → verify", async ({ browser }) => {
  const partnerCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const customerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const partner = await partnerCtx.newPage();
  const customer = await customerCtx.newPage();

  // 1. Partner creates a transaction.
  await partner.goto(`${PARTNER}/#/`);
  await partner.getByLabel("Reference").fill("E2E ring set · DEMO");
  await partner.getByRole("button", { name: "Create transaction" }).click();
  await expect(partner).toHaveURL(/#\/tx\/tx-/);
  const txId = new URL(partner.url()).hash.split("/")[2];

  // 2. Enter measurements and post a charge before deductions.
  await card(partner, "1 · Measurements").getByLabel(/Gross weight/).fill("10.000");
  await card(partner, "1 · Measurements").getByLabel(/Non-gold weight/).fill("0.500");
  await card(partner, "1 · Measurements").getByLabel(/Fineness/).fill("0.916");
  await card(partner, "1 · Measurements").getByLabel(/Reference rate/).fill("7000.00");
  await card(partner, "1 · Measurements").getByRole("button", { name: "Record measurements" }).click();
  await expect(partner.getByText("measuring", { exact: true })).toBeVisible();

  await card(partner, "2 · Posted charges").getByLabel(/Amount/).fill("150.00");
  await card(partner, "2 · Posted charges").getByRole("button", { name: "Post charge" }).click();
  await expect(card(partner, "2 · Posted charges").getByText("CHG-ASSAY-V1")).toBeVisible();

  // 3. Deduction above the posted charge is flagged on the partner side.
  await card(partner, "3 · Deductions").getByLabel(/Amount/).fill("200.00");
  await card(partner, "3 · Deductions").getByRole("button", { name: "Submit deduction" }).click();
  await expect(card(partner, "3 · Deductions").getByText("Flag: ASSAY")).toBeVisible();

  // 4. Present the offer. Inputs lock.
  await card(partner, "4 · Valuation").getByRole("button", { name: "Present offer to customer" }).click();
  await expect(partner.getByText("Inputs are now locked.")).toBeVisible();

  // 5. Customer opens the Passport; the Live Mirror shows lines with source labels.
  await customer.goto(`${CUSTOMER}/#/t/${txId}`);
  await expect(customer.getByText("Gross weight", { exact: true })).toBeVisible();
  await expect(customer.getByText("scale reading", { exact: true }).first()).toBeVisible();
  await expect(customer.getByText("placeholder voice")).toBeVisible();
  await customer.getByRole("button", { name: "Review the offer" }).click();

  // 6. Deduction Review shows the flag with posted value, timestamp and rule; customer requests review.
  await expect(customer.getByText(/above posted charge/)).toBeVisible();
  await expect(customer.getByText("CHG-ASSAY-V1")).toBeVisible();
  await customer.getByLabel(/Question about a deduction/).fill("Why is assay above the posted charge?");
  await customer.getByRole("button", { name: "Request a review" }).click();
  await expect(customer.getByRole("button", { name: "Review requested" })).toBeVisible();
  await customer.getByRole("button", { name: "Accept the offer" }).click();

  // 7. Consent is a separate screen.
  await expect(customer.getByRole("button", { name: "Yes, I consent to a signed receipt" })).toBeVisible();
  await customer.getByRole("button", { name: "Yes, I consent to a signed receipt" }).click();

  // 8. Signed receipt with a QR code.
  await expect(customer.getByText("Signed receipt", { exact: true })).toBeVisible();
  await expect(customer.locator("svg[viewBox]").first()).toBeVisible();
  await customer.getByRole("button", { name: "Verify this transaction" }).click();

  // 9. Verify screen: every row is live and the chain is intact.
  await expect(customer.getByText("Status: ok")).toBeVisible({ timeout: 10_000 });
  await expect(customer.getByText("Chain integrity")).toBeVisible();
  await expect(customer.getByText("Signature", { exact: true })).toBeVisible();

  await partnerCtx.close();
  await customerCtx.close();
});

test("3D layer is optional: canvas with ?3d=1, and the Live Mirror works with ?3d=0", async ({ page, request }) => {
  const api = "http://127.0.0.1:8000";
  const { id } = await (await request.post(`${api}/api/transactions`, { data: { reference: "3D check · DEMO" } })).json();
  await request.post(`${api}/api/transactions/${id}/measurements`, {
    data: { gross_weight_g: "5.000", non_gold_weight_g: "0", fineness: "0.750", reference_rate_per_g_fine: "7000.00" },
  });

  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(`${CUSTOMER}/?3d=1#/t/${id}`);
  await expect(page.locator("canvas")).toBeVisible({ timeout: 20_000 });

  await page.goto(`${CUSTOMER}/?3d=0#/t/${id}`);
  await expect(page.getByText("Gross weight", { exact: true })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("declined consent: no receipt, and the customer can still see the offer and its evidence", async ({ page, request }) => {
  const api = "http://127.0.0.1:8000";
  const { id } = await (await request.post(`${api}/api/transactions`, { data: { reference: "Decline check · DEMO" } })).json();
  const post = (path: string, body?: unknown) => request.post(`${api}/api/transactions/${id}${path}`, body === undefined ? {} : { data: body });
  const measured = await post("/measurements", { gross_weight_g: "4.000", non_gold_weight_g: "0.500", fineness: "0.916", reference_rate_per_g_fine: "7000.00" });
  expect(measured.ok()).toBe(true);
  await post("/offer");
  await post("/accept-offer");

  await page.goto(`${CUSTOMER}/#/t/${id}/consent`);
  await page.getByRole("button", { name: "No, not now" }).click();
  await expect(page.getByText("You did not consent. No receipt has been issued.")).toBeVisible();

  // Evidence stays reachable: the Review screen still shows the offer breakdown.
  await page.getByRole("button", { name: "Look at the offer again" }).click();
  await expect(page.getByText("Net weight", { exact: true })).toBeVisible();
  await expect(page.getByText("Offer", { exact: true })).toBeVisible();

  // No receipt exists, and the verify screen says so.
  const verify = await (await request.get(`${api}/api/verify/${id}`)).json();
  expect(verify.checks.timestamp.ok).toBe(false);
  expect(verify.checks.consent.detail).toBe("declined");
});
