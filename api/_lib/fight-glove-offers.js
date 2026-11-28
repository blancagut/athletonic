const blackFridayPrices = require("./blackfridaygear-prices.json");

const BGVL6_REGULAR_CENTS = 14900;

const blackFridayOfferMap = new Map(
  Object.entries(blackFridayPrices || {}).map(([id, entry]) => [
    String(id),
    {
      price_cents: Number(entry && entry.price_cents) || 0,
      compare_at_price_cents: Number(entry && entry.compare_at_price_cents) || 0,
    },
  ])
);

function isTwinsBgvl6(product) {
  return String(product?.brand || "") === "Twins Special" &&
    /\bBGVL[ -]?6\b/i.test(String(product?.name || ""));
}

function isCletoReyes(product) {
  return String(product?.brand || "").trim().toLowerCase() === "cleto reyes";
}

function applyPriceToProductAndVariants(product, resolveVariantPrices) {
  const variants = Array.isArray(product?.variants)
    ? product.variants.map((variant) => {
        const next = resolveVariantPrices(variant);
        return next ? { ...variant, ...next } : variant;
      })
    : [];

  const productPrices = resolveVariantPrices(product);
  const variantPriceList = variants
    .map((v) => Number(v.price_cents))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minCents = variantPriceList.length
    ? Math.min(...variantPriceList)
    : productPrices.price_cents;
  const maxCents = variantPriceList.length
    ? Math.max(...variantPriceList)
    : productPrices.price_cents;

  return {
    ...product,
    ...productPrices,
    price_min_cents: minCents,
    price_max_cents: maxCents,
    variants,
  };
}

function applyFightGloveOffers(product) {
  if (!product) return product;

  const bfEntry = blackFridayOfferMap.get(String(product.id || ""));
  if (bfEntry && bfEntry.price_cents > 0) {
    return applyPriceToProductAndVariants(product, (item) => {
      const regularCents = Number(
        item?.regular_price_cents ||
          item?.compare_at_price_cents ||
          bfEntry.compare_at_price_cents ||
          item?.price_cents ||
          0
      );
      const saleCents = bfEntry.price_cents;
      const compareCents = regularCents > saleCents ? regularCents : bfEntry.compare_at_price_cents || null;
      return {
        price_cents: saleCents,
        regular_price_cents: regularCents > 0 ? regularCents : saleCents,
        compare_at_price_cents: compareCents && compareCents > saleCents ? compareCents : null,
      };
    });
  }

  if (isCletoReyes(product)) {
    return applyPriceToProductAndVariants(product, (item) => {
      const regularCents = Number(
        item?.regular_price_cents || item?.compare_at_price_cents || item?.price_cents || 0
      );
      if (!(regularCents > 0)) return null;
      const saleCents = Math.round(regularCents * 0.5);
      return {
        price_cents: saleCents,
        regular_price_cents: regularCents,
        compare_at_price_cents: regularCents,
      };
    });
  }

  if (!isTwinsBgvl6(product)) return product;
  return {
    ...product,
    price_cents: BGVL6_REGULAR_CENTS,
    price_min_cents: BGVL6_REGULAR_CENTS,
    price_max_cents: BGVL6_REGULAR_CENTS,
    compare_at_price_cents: null,
    variants: (product.variants || []).map((variant) => ({
      ...variant,
      price_cents: BGVL6_REGULAR_CENTS,
      regular_price_cents: BGVL6_REGULAR_CENTS,
      compare_at_price_cents: null,
    })),
  };
}

module.exports = {
  BGVL6_REGULAR_CENTS,
  applyFightGloveOffers,
  isCletoReyes,
  isTwinsBgvl6,
};
