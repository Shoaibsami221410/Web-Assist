export interface SslCommerzConfig {
  storeId: string;
  storePassword: string;
  sandbox: boolean;
}

export interface SslCommerzInitInput {
  transactionReference: string;
  amountBdt: number;
  productName: string;
  customerName: string;
  customerEmail: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
}

export interface SslCommerzInitResult {
  gatewayPageUrl: string;
  sessionKey: string;
}

export interface SslCommerzValidationResult {
  valid: boolean;
  status: string;
  tranId: string;
  amount: number;
  currency: string;
  bankTranId: string | null;
}

export function getSslCommerzConfig(
  env: Record<string, string | undefined> = process.env,
): SslCommerzConfig | null {
  const storeId = env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = env.SSLCOMMERZ_STORE_PASSWORD?.trim();
  if (!storeId || !storePassword) return null;
  const sandbox = env.SSLCOMMERZ_SANDBOX?.trim().toLowerCase() !== "false";
  return { storeId, storePassword, sandbox };
}

function sslCommerzBaseUrl(sandbox: boolean): string {
  return sandbox ? "https://sandbox.sslcommerz.com" : "https://securepay.sslcommerz.com";
}

export async function initiateSslCommerzCheckout(
  config: SslCommerzConfig,
  input: SslCommerzInitInput,
  fetchImpl: typeof fetch = fetch,
): Promise<SslCommerzInitResult> {
  const body = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: String(input.amountBdt),
    currency: "BDT",
    tran_id: input.transactionReference,
    success_url: input.successUrl,
    fail_url: input.failUrl,
    cancel_url: input.cancelUrl,
    ipn_url: input.ipnUrl,
    shipping_method: "NO",
    product_name: input.productName,
    product_category: "SaaS Subscription",
    product_profile: "non-physical-goods",
    cus_name: input.customerName || "WebAssist Merchant",
    cus_email: input.customerEmail || "billing@webassist.local",
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    cus_phone: "01700000000",
  });

  const response = await fetchImpl(`${sslCommerzBaseUrl(config.sandbox)}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`SSLCommerz session initiation failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    status?: string;
    GatewayPageURL?: string;
    sessionkey?: string;
    failedreason?: string;
  };

  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new Error(data.failedreason || "SSLCommerz did not return a checkout URL");
  }

  return {
    gatewayPageUrl: data.GatewayPageURL,
    sessionKey: data.sessionkey ?? "",
  };
}

export async function validateSslCommerzPayment(
  config: SslCommerzConfig,
  valId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SslCommerzValidationResult> {
  const params = new URLSearchParams({
    val_id: valId,
    store_id: config.storeId,
    store_passwd: config.storePassword,
    format: "json",
  });

  const response = await fetchImpl(
    `${sslCommerzBaseUrl(config.sandbox)}/validator/api/validationserverAPI.php?${params.toString()}`,
    { method: "GET" },
  );

  if (!response.ok) {
    throw new Error(`SSLCommerz validation failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    status?: string;
    tran_id?: string;
    amount?: string | number;
    currency_type?: string;
    currency?: string;
    bank_tran_id?: string;
  };

  const normalizedStatus = String(data.status ?? "").toUpperCase();
  const valid = normalizedStatus === "VALID" || normalizedStatus === "VALIDATED";

  return {
    valid,
    status: normalizedStatus,
    tranId: String(data.tran_id ?? ""),
    amount: Number(data.amount ?? 0),
    currency: String(data.currency_type ?? data.currency ?? "BDT").toUpperCase(),
    bankTranId: data.bank_tran_id ? String(data.bank_tran_id) : null,
  };
}
