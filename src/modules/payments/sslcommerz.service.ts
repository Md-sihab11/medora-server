import { AppError } from "../../application/errors/app-error.js";
import { env } from "../../config/env.js";

const sandboxBaseUrl = "https://sandbox.sslcommerz.com";
const liveBaseUrl = "https://securepay.sslcommerz.com";

const baseUrl = (): string =>
  env.SSLCOMMERZ_IS_LIVE ? liveBaseUrl : sandboxBaseUrl;

interface SslCommerzSessionResponse {
  status?: string;
  failedreason?: string;
  sessionkey?: string;
  GatewayPageURL?: string;
}

export interface SslCommerzValidationResponse {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  bank_tran_id?: string;
  card_type?: string;
  risk_level?: string;
  store_id?: string;
  APIConnect?: string;
}

interface SslCommerzTransactionQuery {
  APIConnect?: string;
  status?: string;
  element?: SslCommerzValidationResponse[];
}

const credentials = () => {
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
    throw new AppError(503, "SSLCommerz payments are not configured");
  }

  return {
    storeId: env.SSLCOMMERZ_STORE_ID,
    storePassword: env.SSLCOMMERZ_STORE_PASSWORD,
  };
};

const fetchJson = async <T>(url: URL, init?: RequestInit): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(15_000),
      headers: {
        accept: "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new AppError(502, "Could not connect to SSLCommerz. Please retry");
  }

  if (!response.ok) {
    throw new AppError(502, "SSLCommerz returned an unsuccessful response");
  }

  try {
    return await response.json() as T;
  } catch {
    throw new AppError(502, "SSLCommerz returned an invalid response");
  }
};

export const createSslCommerzSession = async (input: {
  amount: number;
  transactionId: string;
  paymentId: string;
  appointmentId: string;
  patientId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress?: string;
  customerCity?: string;
  customerPostalCode?: string;
}): Promise<{ sessionKey: string; checkoutUrl: string }> => {
  const auth = credentials();
  const form = new URLSearchParams({
    store_id: auth.storeId,
    store_passwd: auth.storePassword,
    total_amount: input.amount.toFixed(2),
    currency: "BDT",
    tran_id: input.transactionId,
    success_url: `${env.API_BASE_URL}/api/payments/sslcommerz/success`,
    fail_url: `${env.API_BASE_URL}/api/payments/sslcommerz/fail`,
    cancel_url: `${env.API_BASE_URL}/api/payments/sslcommerz/cancel`,
    ipn_url: `${env.API_BASE_URL}/api/payments/sslcommerz/ipn`,
    product_category: "healthcare",
    product_name: "Specialist consultation",
    product_profile: "general",
    shipping_method: "NO",
    num_of_item: "1",
    cus_name: input.customerName.slice(0, 80),
    cus_email: input.customerEmail.slice(0, 50),
    cus_phone: input.customerPhone.slice(0, 20),
    cus_country: "Bangladesh",
    ...(input.customerAddress ? { cus_add1: input.customerAddress.slice(0, 50) } : {}),
    ...(input.customerCity ? { cus_city: input.customerCity.slice(0, 50) } : {}),
    ...(input.customerPostalCode ? { cus_postcode: input.customerPostalCode.slice(0, 30) } : {}),
    value_a: input.paymentId,
    value_b: input.appointmentId,
    value_c: input.patientId,
  });

  const url = new URL("/gwprocess/v4/api.php", baseUrl());
  const result = await fetchJson<SslCommerzSessionResponse>(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });

  if (result.status !== "SUCCESS" || !result.sessionkey || !result.GatewayPageURL) {
    throw new AppError(502, result.failedreason || "SSLCommerz could not create a checkout session");
  }

  let checkoutUrl: URL;
  try {
    checkoutUrl = new URL(result.GatewayPageURL);
  } catch {
    throw new AppError(502, "SSLCommerz returned an invalid checkout URL");
  }

  if (
    checkoutUrl.protocol !== "https:" ||
    !(checkoutUrl.hostname === "sslcommerz.com" || checkoutUrl.hostname.endsWith(".sslcommerz.com"))
  ) {
    throw new AppError(502, "SSLCommerz returned an untrusted checkout URL");
  }

  return {
    sessionKey: result.sessionkey,
    checkoutUrl: checkoutUrl.toString(),
  };
};

export const validateSslCommerzTransaction = async (
  validationId: string
): Promise<SslCommerzValidationResponse> => {
  const auth = credentials();
  const url = new URL("/validator/api/validationserverAPI.php", baseUrl());
  url.search = new URLSearchParams({
    val_id: validationId,
    store_id: auth.storeId,
    store_passwd: auth.storePassword,
    format: "json",
  }).toString();

  return fetchJson<SslCommerzValidationResponse>(url);
};

export const querySslCommerzTransaction = async (
  transactionId: string
): Promise<SslCommerzValidationResponse | null> => {
  const auth = credentials();
  const url = new URL("/validator/api/merchantTransIDvalidationAPI.php", baseUrl());
  url.search = new URLSearchParams({
    tran_id: transactionId,
    store_id: auth.storeId,
    store_passwd: auth.storePassword,
    format: "json",
  }).toString();

  const response = await fetchJson<SslCommerzTransactionQuery>(url);

  if (response.APIConnect !== "DONE" || !Array.isArray(response.element)) {
    return null;
  }

  return response.element.find((item) => item.tran_id === transactionId) ?? null;
};
