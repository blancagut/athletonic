const { createHash, createHmac, timingSafeEqual } = require("node:crypto");
const { handleError, json, methodNotAllowed, readRawBody, requireEnv } = require("../_lib/http");

const PAID_SESSION_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);
const MAX_EVENT_AGE_SECONDS = 7 * 24 * 60 * 60;
const ORDER_ID_PATTERN = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

function hasValidStripeSignature(body, header, secret) {
  const fields = String(header || "").split(",");
  const timestamp = fields.find((field) => /^t=\d+$/.test(field))?.slice(2);
  if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest();
  return fields.some((field) => /^v1=[a-f\d]{64}$/i.test(field) &&
    timingSafeEqual(expected, Buffer.from(field.slice(3), "hex")));
}

function paidPurchase(event, confirmationUrl) {
  const session = event?.data?.object;
  const timestamp = event?.created;
  const currency = session?.currency?.toUpperCase();
  if (!PAID_SESSION_EVENTS.has(event?.type) || event.livemode !== true ||
      session?.object !== "checkout.session" || session.mode !== "payment" || session.payment_status !== "paid" ||
      !/^cs_live_[a-z\d]+$/i.test(session.id) || !ORDER_ID_PATTERN.test(session.metadata?.order_id) ||
      session.metadata.order_id !== session.client_reference_id ||
      !Number.isSafeInteger(session.amount_total) || session.amount_total <= 0 ||
      !/^[A-Z]{3}$/.test(currency) || !Number.isSafeInteger(timestamp) ||
      timestamp < Date.now() / 1000 - MAX_EVENT_AGE_SECONDS) return null;

  let successUrl;
  try {
    successUrl = new URL(session.success_url);
  } catch {
    return null;
  }
  const normalizeHost = (host) => String(host || "").toLowerCase().replace(/^www\./, "");
  if (
    successUrl.protocol !== confirmationUrl.protocol ||
    normalizeHost(successUrl.host) !== normalizeHost(confirmationUrl.host) ||
    successUrl.pathname !== confirmationUrl.pathname
  ) return null;

  return {
    id: `stripe_${createHash("sha256").update(session.id).digest("hex")}`,
    type: "order_created",
    timestamp_ms: timestamp * 1000,
    action_source: "web",
    source_url: confirmationUrl.href,
    opt_out: true,
    data: { type: "contents", amount: session.amount_total, currency },
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);

  try {
    requireEnv(["STRIPE_ADS_WEBHOOK_SECRET"]);
    const body = await readRawBody(req);
    if (!hasValidStripeSignature(body, req.headers["stripe-signature"], process.env.STRIPE_ADS_WEBHOOK_SECRET)) {
      return json(res, 400, { error: "invalid_stripe_signature" });
    }

    let stripeEvent;
    try {
      stripeEvent = JSON.parse(body.toString("utf8"));
    } catch {
      return json(res, 400, { error: "invalid_json" });
    }

    const confirmationUrl = new URL("/order-confirmation", process.env.ATHLETONIC_SITE_URL || "https://athletonic.com");
    const event = paidPurchase(stripeEvent, confirmationUrl);
    if (!event) return json(res, 200, { received: true });

    requireEnv(["OPENAI_CONVERSIONS_API_KEY", "OPENAI_ADS_PIXEL_ID"]);
    const endpoint = new URL("https://bzr.openai.com/v1/events");
    endpoint.searchParams.set("pid", process.env.OPENAI_ADS_PIXEL_ID);
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_CONVERSIONS_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ events: [event] }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error(`OpenAI Conversions API returned HTTP ${response.status}`);
      return json(res, 502, { error: "conversion_delivery_failed" });
    }

    return json(res, 200, { received: true });
  } catch (error) {
    return handleError(res, error);
  }
};
