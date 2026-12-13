declare module "@cashfreepayments/cashfree-js" {
  export interface CashfreeCheckoutOptions {
    paymentSessionId: string;
    redirectTarget?: "_self" | "_blank" | "_modal" | HTMLElement | string;
    returnUrl?: string;
  }

  export interface CashfreeCheckoutResult {
    error?: {
      message?: string;
      code?: string;
    };
    redirect?: boolean;
    paymentDetails?: Record<string, unknown>;
  }

  export interface Cashfree {
    checkout: (
      options: CashfreeCheckoutOptions
    ) => Promise<CashfreeCheckoutResult>;
  }

  export function load(options: {
    mode: "sandbox" | "production";
  }): Promise<Cashfree>;
}
