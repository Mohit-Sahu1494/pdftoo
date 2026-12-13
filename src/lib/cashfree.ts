import {
  Cashfree,
  CFEnvironment,
  type OrderEntity,
  type PaymentEntity,
  type PGWebhookEvent,
} from "cashfree-pg";

export type CashfreeMode = "sandbox" | "production";

export function getCashfreeMode(): CashfreeMode {
  const raw = (
    process.env.CASHFREE_ENV ||
    process.env.NEXT_PUBLIC_CASHFREE_MODE ||
    "sandbox"
  )
    .trim()
    .toLowerCase();
  return raw === "production" || raw === "prod" ? "production" : "sandbox";
}

function getCashfreeCredentials(secretOverride?: string): {
  clientId: string;
  clientSecret: string;
  environment: CFEnvironment;
} {
  const clientId = (
    process.env.CASHFREE_CLIENT_ID ||
    process.env.CASHFREE_APP_ID ||
    ""
  ).trim();
  const clientSecret = (
    secretOverride ||
    process.env.CASHFREE_CLIENT_SECRET ||
    process.env.CASHFREE_SECRET_KEY ||
    process.env.CASHFREE_WEBHOOK_SECRET ||
    ""
  ).trim();

  if (!clientSecret) {
    throw new Error(
      "CASHFREE_CLIENT_SECRET (or CASHFREE_SECRET_KEY) must be configured in .env."
    );
  }

  const environment =
    getCashfreeMode() === "production"
      ? CFEnvironment.PRODUCTION
      : CFEnvironment.SANDBOX;

  return { clientId, clientSecret, environment };
}

const clientCache = new Map<string, Cashfree>();

export function getCashfreeClient(secretOverride?: string): Cashfree {
  const { clientId, clientSecret, environment } =
    getCashfreeCredentials(secretOverride);

  if (!clientId && !secretOverride) {
    throw new Error(
      "CASHFREE_CLIENT_ID (or CASHFREE_APP_ID) must be configured in .env."
    );
  }

  const effectiveId = clientId || "webhook-verifier";
  const cacheKey = `${environment}:${effectiveId}:${clientSecret}`;
  const existing = clientCache.get(cacheKey);
  if (existing) return existing;

  // Disable Cashfree SDK's bundled Sentry process listeners (7th arg = false)
  const instance = new Cashfree(
    environment,
    effectiveId,
    clientSecret,
    undefined,
    undefined,
    undefined,
    false
  );
  clientCache.set(cacheKey, instance);
  return instance;
}

export interface CreateCashfreeOrderInput {
  cashfreeOrderId: string;
  amountPaise: number;
  pickupCode: string;
  returnUrl: string;
  customerId: string;
  customerPhone?: string;
}

export interface CashfreeOrderResponse {
  cf_order_id: string;
  order_id: string;
  payment_session_id: string;
  order_status: string;
}

export async function createCashfreeOrder(
  input: CreateCashfreeOrderInput
): Promise<CashfreeOrderResponse> {
  const cashfree = getCashfreeClient();
  const orderAmount = Number((input.amountPaise / 100).toFixed(2));

  const response = await cashfree.PGCreateOrder({
    order_id: input.cashfreeOrderId,
    order_amount: orderAmount,
    order_currency: "INR",
    customer_details: {
      customer_id: input.customerId,
      customer_phone: input.customerPhone || "9999999999",
    },
    order_meta: {
      return_url: input.returnUrl,
    },
    order_note: `PrintKaro order ${input.pickupCode}`,
  });

  const data = response.data;
  if (!data?.payment_session_id || !data?.order_id) {
    throw new Error("Cashfree PGCreateOrder did not return payment_session_id.");
  }

  return {
    cf_order_id: String(data.cf_order_id || ""),
    order_id: data.order_id,
    payment_session_id: data.payment_session_id,
    order_status: data.order_status || "ACTIVE",
  };
}

/**
 * Verifies Cashfree webhook signature using the official cashfree-pg SDK:
 * cashfree.PGVerifyWebhookSignature(signature, rawBody, timestamp).
 */
export function verifyCashfreeWebhookEvent(
  signatureHeader: string | null,
  rawBody: string,
  timestampHeader: string | null,
  secretOverride?: string
): PGWebhookEvent {
  if (!rawBody || !signatureHeader || !timestampHeader) {
    throw new Error("Missing webhook signature headers or raw body.");
  }

  const verifier = getCashfreeClient(secretOverride);

  return verifier.PGVerifyWebhookSignature(
    signatureHeader.trim(),
    rawBody,
    timestampHeader.trim()
  );
}

export function verifyCashfreeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  timestampHeader: string | null,
  secretOverride?: string
): boolean {
  try {
    verifyCashfreeWebhookEvent(
      signatureHeader,
      rawBody,
      timestampHeader,
      secretOverride
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchCashfreeOrderAndPayments(
  cashfreeOrderId: string
): Promise<{ order: OrderEntity; payments: PaymentEntity[] }> {
  const cashfree = getCashfreeClient();
  const [orderRes, paymentsRes] = await Promise.all([
    cashfree.PGFetchOrder(cashfreeOrderId),
    cashfree.PGOrderFetchPayments(cashfreeOrderId),
  ]);
  return {
    order: orderRes.data,
    payments: Array.isArray(paymentsRes.data) ? paymentsRes.data : [],
  };
}
