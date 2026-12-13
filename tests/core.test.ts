import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import type { Order } from "../src/db/schema";
import { computeDashboardSummary } from "../src/lib/admin-analytics";
import {
  signAdminSessionToken,
  verifyAdminSessionToken,
} from "../src/lib/auth";
import { verifyCashfreeWebhookSignature } from "../src/lib/cashfree";
import { handleCashfreeWebhook } from "../src/lib/cashfree-webhook";
import {
  processVerifiedCashfreePaymentEvent,
  reconcileCashfreeOrderPayment,
  type PaymentTransactionAdapter,
} from "../src/lib/payment-service";
import { parsePageRange } from "../src/lib/page-range";
import { calculateOrderPrice, formatRupees } from "../src/lib/pricing";
import {
  canPrinterHandleOrder,
  normalizePrinterCapability,
} from "../src/lib/printer-routing";
import { checkRateLimit } from "../src/lib/rate-limit";
import { signLocalFileQuery, verifyLocalFileQuery } from "../src/lib/storage";
import { getIstDateKey } from "../src/lib/timezone";

test("pricing: calculates B/W and Color totals accurately", () => {
  const bw = calculateOrderPrice({
    pages: 12,
    copies: 2,
    color: false,
    bwRatePaise: 200,
    colorRatePaise: 1000,
  });
  assert.equal(bw.ratePaise, 200);
  assert.equal(bw.amountPaise, 4800);
  assert.equal(formatRupees(bw.amountPaise), "₹48");

  const color = calculateOrderPrice({
    pages: 3,
    copies: 1,
    color: true,
    bwRatePaise: 200,
    colorRatePaise: 1000,
  });
  assert.equal(color.ratePaise, 1000);
  assert.equal(color.amountPaise, 3000);
  assert.equal(formatRupees(250), "₹2.50");
});

test("pdf-lib: counts pages accurately for generated multi-page PDF", async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.addPage();
  doc.addPage();
  const bytes = await doc.save();

  const loaded = await PDFDocument.load(bytes);
  assert.equal(loaded.getPageCount(), 3);
});

test("cashfree webhook: verifies timestamp + rawBody HMAC-SHA256 base64 signature", () => {
  const secret = "cfsk_ma_test_secret_123";
  const timestamp = "1700000000000";
  const rawBody = JSON.stringify({
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: {
      order: { order_id: "cf_123", order_amount: 48 },
      payment: { cf_payment_id: "998877", payment_status: "SUCCESS" },
    },
  });
  const validSig = crypto
    .createHmac("sha256", secret)
    .update(timestamp + rawBody)
    .digest("base64");

  assert.equal(
    verifyCashfreeWebhookSignature(rawBody, validSig, timestamp, secret),
    true
  );
  assert.equal(
    verifyCashfreeWebhookSignature(rawBody + " ", validSig, timestamp, secret),
    false
  );
  assert.equal(
    verifyCashfreeWebhookSignature(rawBody, validSig, "1700000000001", secret),
    false
  );
  assert.equal(
    verifyCashfreeWebhookSignature(rawBody, null, timestamp, secret),
    false
  );
});

test("admin auth: signs and verifies HS256 JWT tokens", async () => {
  process.env.JWT_SECRET = "unit-test-jwt-secret-key-32-chars-min";
  const token = await signAdminSessionToken(1, "admin@printkaro.in");
  assert.equal(token.split(".").length, 3);

  const verified = await verifyAdminSessionToken(token);
  assert.ok(verified);
  assert.equal(verified.adminId, 1);
  assert.equal(verified.email, "admin@printkaro.in");

  const tampered = `${token.slice(0, -4)}abcd`;
  assert.equal(await verifyAdminSessionToken(tampered), null);
  assert.equal(await verifyAdminSessionToken("invalid"), null);
});

test("rate limit: blocks requests past threshold within window", () => {
  const key = `test-ip-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, false);
});

test("local storage signature: blocks expired or tampered file URLs", () => {
  const futureExp = Math.floor(Date.now() / 1000) + 300;
  const sig = signLocalFileQuery("uploads/sample.pdf", futureExp);
  assert.equal(verifyLocalFileQuery("uploads/sample.pdf", futureExp, sig), true);
  assert.equal(verifyLocalFileQuery("uploads/other.pdf", futureExp, sig), false);
  assert.equal(
    verifyLocalFileQuery("uploads/sample.pdf", futureExp - 600, sig),
    false
  );
  assert.throws(() => signLocalFileQuery("../secret.txt", futureExp));
});

test("admin analytics: computes IST today totals, 7-day chart, and profit", () => {
  const now = new Date("2026-12-09T19:00:00.000Z"); // 2026-12-10 00:30 IST
  assert.equal(getIstDateKey(now), "2026-12-10");

  const baseOrder: Omit<
    Order,
    | "id"
    | "pickupCode"
    | "status"
    | "amountPaise"
    | "pages"
    | "copies"
    | "createdAt"
    | "paidAt"
    | "printedAt"
  > = {
    fileKey: "uploads/a.pdf",
    originalName: "notes.pdf",
    color: false,
    paymentStatus: "paid",
    cashfreeOrderId: "cf_1",
    cashfreePaymentId: "pay_1",
    paymentSessionId: "session_1",
    assignedPrinterId: null,
    targetPrinterId: null,
    errorMessage: null,
  };

  const sampleOrders: Order[] = [
    {
      ...baseOrder,
      id: "1",
      pickupCode: "PK-1111",
      status: "printed",
      pages: 10,
      copies: 2,
      amountPaise: 4000,
      createdAt: new Date("2026-12-09T18:40:00.000Z"),
      paidAt: new Date("2026-12-09T18:41:00.000Z"),
      printedAt: new Date("2026-12-09T18:42:00.000Z"),
    },
    {
      ...baseOrder,
      id: "2",
      pickupCode: "PK-2222",
      status: "paid",
      pages: 5,
      copies: 1,
      amountPaise: 1000,
      createdAt: new Date("2026-12-09T18:45:00.000Z"),
      paidAt: new Date("2026-12-09T18:46:00.000Z"),
      printedAt: null,
    },
    {
      ...baseOrder,
      id: "3",
      pickupCode: "PK-3333",
      status: "failed",
      pages: 4,
      copies: 1,
      amountPaise: 800,
      createdAt: new Date("2026-12-09T10:00:00.000Z"),
      paidAt: new Date("2026-12-09T10:01:00.000Z"),
      printedAt: null,
    },
  ];

  const summary = computeDashboardSummary(
    sampleOrders,
    { costPerPagePaise: 50 },
    now
  );

  assert.equal(summary.printsToday, 1);
  assert.equal(summary.pagesPrintedToday, 20);
  assert.equal(summary.incomeTodayPaise, 5000);
  assert.equal(summary.profitTodayPaise, 4000);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.pendingOrFailedCount, 2);
  assert.equal(summary.dailyChart.length, 7);
  assert.equal(summary.dailyChart[6].dateKey, "2026-12-10");
  assert.equal(summary.dailyChart[6].incomePaise, 5000);
  assert.equal(summary.dailyChart[5].dateKey, "2026-12-09");
  assert.equal(summary.dailyChart[5].incomePaise, 800);
});

test("printer routing: color orders only go to color or both printers", () => {
  assert.equal(normalizePrinterCapability("BW"), "bw");
  assert.equal(normalizePrinterCapability("unknown"), "both");

  assert.equal(canPrinterHandleOrder("bw", true), false);
  assert.equal(canPrinterHandleOrder("bw", false), true);
  assert.equal(canPrinterHandleOrder("color", true), true);
  assert.equal(canPrinterHandleOrder("color", false), false);
  assert.equal(canPrinterHandleOrder("both", true), true);
  assert.equal(canPrinterHandleOrder("both", false), true);
});

test("print-agent separator: generates valid 1-page separator PDF with pdf-lib", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { generateSeparatorPdfBuffer } = require("../print-agent/separator.js");
  const buf = await generateSeparatorPdfBuffer({
    pickupCode: "PK-9X2M",
    fileCount: 4,
    pendingFileCount: 2,
    totalPages: 24,
    copies: 2,
    color: true,
    printerName: "Epson Color",
    isRetry: true,
  });
  const parsed = await PDFDocument.load(buf);
  assert.equal(parsed.getPageCount(), 1);
});

test("admin analytics: tracks failed_partial orders in failedCount & partialFailedCount", () => {
  const now = new Date("2026-12-09T19:00:00.000Z");
  const sample: Order[] = [
    {
      id: "1",
      pickupCode: "PK-9001",
      fileKey: "",
      originalName: "doc1.pdf + 2 more",
      pages: 12,
      copies: 1,
      color: false,
      amountPaise: 2400,
      status: "failed_partial",
      paymentStatus: "paid",
      cashfreeOrderId: "cf_9",
      cashfreePaymentId: "pay_9",
      paymentSessionId: "sess_9",
      assignedPrinterId: "bw-1",
      targetPrinterId: null,
      errorMessage: "1/3 files printed. Paper jam",
      createdAt: new Date("2026-12-09T18:45:00.000Z"),
      paidAt: new Date("2026-12-09T18:46:00.000Z"),
      printedAt: null,
    },
  ];
  const summary = computeDashboardSummary(sample, { costPerPagePaise: 50 }, now);
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.partialFailedCount, 1);
  assert.equal(summary.incomeTodayPaise, 2400);
});

test("cashfree webhook handler: handles success, failure, idempotency, and errors safely", async () => {
  const secret = "cfsk_ma_test_handler_secret";
  const sign = (rawBody: string, ts: string) =>
    crypto
      .createHmac("sha256", secret)
      .update(ts + rawBody)
      .digest("base64");

  const seenEvents = new Set<string>();
  const mockOrder = {
    id: "ord_1",
    pickupCode: "PK-4040",
    status: "pending_payment",
    paymentStatus: "pending",
    amountPaise: 4800,
  };

  const adapter: PaymentTransactionAdapter = {
    async runInTransaction(fn) {
      return fn({
        async findOrderForUpdate(cfOrderId) {
          return cfOrderId === "cf_order_1" ? { ...mockOrder } : null;
        },
        async recordEventIfNew(event) {
          if (seenEvents.has(event.eventKey)) return false;
          seenEvents.add(event.eventKey);
          return true;
        },
        async markPaymentPaid() {
          if (mockOrder.status !== "pending_payment") return false;
          mockOrder.paymentStatus = "paid";
          return true;
        },
        async queuePrintJob() {
          if (
            mockOrder.status !== "pending_payment" ||
            mockOrder.paymentStatus !== "paid"
          ) {
            return false;
          }
          mockOrder.status = "paid";
          return true;
        },
        async markPaymentFailed() {
          if (mockOrder.status !== "pending_payment") return false;
          mockOrder.paymentStatus = "failed";
          return true;
        },
      });
    },
  };

  // 1. Invalid signature -> 401
  const badSig = await handleCashfreeWebhook(
    {
      rawBody: "{}",
      signatureHeader: "bad",
      timestampHeader: "1700000000000",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(badSig.status, 401);

  // 2. Missing fields -> 400
  const missingBody = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: {} });
  const missingRes = await handleCashfreeWebhook(
    {
      rawBody: missingBody,
      signatureHeader: sign(missingBody, "1700000000001"),
      timestampHeader: "1700000000001",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(missingRes.status, 400);

  // 3. Unsupported event -> 200 ignored
  const ignoredBody = JSON.stringify({
    type: "PAYMENT_CHARGES_WEBHOOK",
    data: { order: { order_id: "cf_order_1" } },
  });
  const ignoredRes = await handleCashfreeWebhook(
    {
      rawBody: ignoredBody,
      signatureHeader: sign(ignoredBody, "1700000000002"),
      timestampHeader: "1700000000002",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(ignoredRes.status, 200);
  assert.equal(ignoredRes.body.ignored, true);

  // 4. Amount mismatch -> 400, never queues
  const mismatchBody = JSON.stringify({
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: {
      order: { order_id: "cf_order_1", order_amount: 10, order_currency: "INR" },
      payment: {
        cf_payment_id: "pay_bad_amt",
        payment_status: "SUCCESS",
        payment_amount: 10,
        payment_currency: "INR",
      },
    },
  });
  const mismatchRes = await handleCashfreeWebhook(
    {
      rawBody: mismatchBody,
      signatureHeader: sign(mismatchBody, "1700000000003"),
      timestampHeader: "1700000000003",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(mismatchRes.status, 400);
  assert.equal(mockOrder.status, "pending_payment");

  // 5. PAYMENT_FAILED_WEBHOOK -> updates paymentStatus='failed', does NOT queue
  const failBody = JSON.stringify({
    type: "PAYMENT_FAILED_WEBHOOK",
    data: {
      order: { order_id: "cf_order_1", order_amount: 48, order_currency: "INR" },
      payment: {
        cf_payment_id: "pay_fail_1",
        payment_status: "FAILED",
        payment_amount: 48,
        payment_currency: "INR",
        payment_message: "Insufficient balance",
      },
    },
  });
  const failRes = await handleCashfreeWebhook(
    {
      rawBody: failBody,
      signatureHeader: sign(failBody, "1700000000004"),
      timestampHeader: "1700000000004",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(failRes.status, 200);
  assert.equal(failRes.body.queued, false);
  assert.equal(mockOrder.paymentStatus, "failed");
  assert.equal(mockOrder.status, "pending_payment");

  // 6. PAYMENT_SUCCESS_WEBHOOK -> queues order once
  const successBody = JSON.stringify({
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: {
      order: { order_id: "cf_order_1", order_amount: 48, order_currency: "INR" },
      payment: {
        cf_payment_id: "pay_ok_1",
        payment_status: "SUCCESS",
        payment_amount: 48,
        payment_currency: "INR",
      },
    },
  });
  const okRes = await handleCashfreeWebhook(
    {
      rawBody: successBody,
      signatureHeader: sign(successBody, "1700000000005"),
      timestampHeader: "1700000000005",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.queued, true);
  assert.equal(mockOrder.status, "paid");
  assert.equal(mockOrder.paymentStatus, "paid");

  // 7. Duplicate PAYMENT_SUCCESS_WEBHOOK -> idempotent, never queues twice
  const dupRes = await handleCashfreeWebhook(
    {
      rawBody: successBody,
      signatureHeader: sign(successBody, "1700000000006"),
      timestampHeader: "1700000000006",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(dupRes.status, 200);
  assert.equal(dupRes.body.duplicate, true);
  assert.equal(dupRes.body.queued, false);

  // 8. Database error inside transaction -> 500 for Cashfree retry
  const failingAdapter: PaymentTransactionAdapter = {
    async runInTransaction() {
      throw new Error("Simulated Postgres connection drop");
    },
  };
  const dbErrRes = await handleCashfreeWebhook(
    {
      rawBody: successBody,
      signatureHeader: sign(successBody, "1700000000007"),
      timestampHeader: "1700000000007",
      webhookSecret: secret,
    },
    failingAdapter
  );
  assert.equal(dbErrRes.status, 500);
});

test("server reconciliation + webhook share idempotency and queue paid orders once", async () => {
  const secret = "cfsk_ma_test_reconcile_secret";
  const sign = (rawBody: string, ts: string) =>
    crypto
      .createHmac("sha256", secret)
      .update(ts + rawBody)
      .digest("base64");

  const seenEvents = new Set<string>();
  let queueCount = 0;
  const mockOrder = {
    id: "ord_rec_1",
    pickupCode: "PK-8888",
    status: "pending_payment",
    paymentStatus: "pending",
    amountPaise: 200,
  };

  const adapter: PaymentTransactionAdapter = {
    async runInTransaction(fn) {
      return fn({
        async findOrderForUpdate(cfOrderId) {
          return cfOrderId === "cf_rec_1" ? { ...mockOrder } : null;
        },
        async recordEventIfNew(event) {
          if (seenEvents.has(event.eventKey)) return false;
          seenEvents.add(event.eventKey);
          return true;
        },
        async markPaymentPaid() {
          if (mockOrder.status !== "pending_payment") return false;
          mockOrder.paymentStatus = "paid";
          return true;
        },
        async queuePrintJob() {
          if (
            mockOrder.status !== "pending_payment" ||
            mockOrder.paymentStatus !== "paid"
          ) {
            return false;
          }
          mockOrder.status = "paid";
          queueCount += 1;
          return true;
        },
        async markPaymentFailed() {
          return false;
        },
      });
    },
  };

  // Reconcile via Cashfree server-to-server fetch
  const rec = await reconcileCashfreeOrderPayment("cf_rec_1", {
    skipCooldown: true,
    adapter,
    fetchFromCashfree: async () => ({
      order: {
        order_id: "cf_rec_1",
        order_status: "PAID",
        order_amount: 2,
        order_currency: "INR",
      },
      payments: [
        {
          cf_payment_id: "pay_rec_999",
          payment_status: "SUCCESS",
          payment_amount: 2,
          payment_currency: "INR",
        },
      ],
    }),
  });

  assert.equal(rec.reconciled, true);
  assert.equal(rec.queued, true);
  assert.equal(mockOrder.status, "paid");
  assert.equal(queueCount, 1);

  // Subsequent webhook for the exact same payment is idempotent and does NOT re-queue
  const webhookBody = JSON.stringify({
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: {
      order: { order_id: "cf_rec_1", order_amount: 2, order_currency: "INR" },
      payment: {
        cf_payment_id: "pay_rec_999",
        payment_status: "SUCCESS",
        payment_amount: 2,
        payment_currency: "INR",
      },
    },
  });
  const whRes = await handleCashfreeWebhook(
    {
      rawBody: webhookBody,
      signatureHeader: sign(webhookBody, "1700000000010"),
      timestampHeader: "1700000000010",
      webhookSecret: secret,
    },
    adapter
  );
  assert.equal(whRes.status, 200);
  assert.equal(whRes.body.duplicate, true);
  assert.equal(whRes.body.queued, false);
  assert.equal(queueCount, 1);
  // Keep import used cleanly
  assert.equal(typeof processVerifiedCashfreePaymentEvent, "function");
});

test("page-range parser & pdf-lib page extraction: selects exact pages", async () => {
  const all = parsePageRange("all", 10);
  assert.equal(all.count, 10);
  assert.equal(all.normalized, "all");

  const subset = parsePageRange("5, 1-3, 3, 8-9", 10);
  assert.deepEqual(subset.pages, [1, 2, 3, 5, 8, 9]);
  assert.equal(subset.count, 6);
  assert.equal(subset.normalized, "1-3, 5, 8-9");

  assert.throws(() => parsePageRange("0-3", 10));
  assert.throws(() => parsePageRange("8-12", 10));
  assert.throws(() => parsePageRange("6-2", 10));
  assert.throws(() => parsePageRange("abc", 10));

  // Verify print-agent/page-extractor extracts exact subset using pdf-lib
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const path = await import("node:path");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { preparePrintablePdf } = require("../print-agent/page-extractor.js");

  const srcDoc = await PDFDocument.create();
  for (let i = 0; i < 6; i++) srcDoc.addPage();
  const tmpIn = path.join(os.tmpdir(), `pk-test-in-${Date.now()}.pdf`);
  const tmpOut = path.join(os.tmpdir(), `pk-test-out-${Date.now()}.pdf`);
  await fs.writeFile(tmpIn, await srcDoc.save());

  try {
    const outPath = await preparePrintablePdf(tmpIn, "2-4, 6", tmpOut);
    assert.equal(outPath, tmpOut);
    const extractedBytes = await fs.readFile(outPath);
    const extractedDoc = await PDFDocument.load(extractedBytes);
    assert.equal(extractedDoc.getPageCount(), 4);
  } finally {
    await fs.unlink(tmpIn).catch(() => {});
    await fs.unlink(tmpOut).catch(() => {});
  }
});
