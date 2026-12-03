const { createReadStream } = require("node:fs");
const { join } = require("node:path");
const { Readable, Writable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { createGzip, createGunzip } = require("node:zlib");
const { loadCatalog } = require("../_lib/catalog-source");
const { loadProductsWithOverrides, normalizeProductId } = require("../_lib/catalog");
const { getSupabaseAdmin } = require("../_lib/supabase");
const { resolveCanonicalBrand, resolveInternalProductUrl } = require("../_lib/brand-registry");
const { brands, loadBrandSource, legacyEverlastProducts } = require("../_lib/brand-product-seo");
const { isNikeFootwearSizeAllowed } = require("../_lib/nike-footwear-policy");
const sourceCatalog = require("../_lib/source-catalog");
const { importedProducts } = require("../_lib/imported-catalog");
const { routes } = require("../../vercel.json");

const origin = "https://athletonic.com";
const maxAge = 300;
const columns = [
  "item_id", "group_id", "listing_has_variations", "variant_dict", "gtin",
  "title", "description", "url", "brand", "product_category", "image_url",
  "price", "sale_price", "availability", "seller_name", "seller_url", "return_policy",
  "target_countries", "store_country", "is_eligible_search", "is_eligible_checkout",
  "is_ads_eligible", "color", "size",
];
const productRoutes = routes.filter(({ src }) => src?.includes("product")).map((route) => ({
  ...route,
  pattern: new RegExp(route.src),
}));
const productOverrideTable = "product_overrides";
const variantOverrideTable = "product_variant_price_overrides";

let snapshot;
let refresh;
let catalog;
let importedDetails;
const brandSources = new Map();

function csvLine(values) {
  return values.map((value) => {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }).join(",") + "\r\n";
}

function positiveCents(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function usd(cents) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")} USD`;
}

function validGtin(value) {
  const gtin = String(value ?? "").trim();
  if (!/^(?:\d{8}|\d{12,14})$/.test(gtin) || /^0+$/.test(gtin)) return "";
  const sum = [...gtin].reverse().reduce((total, digit, index) =>
    total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? gtin : "";
}

const htmlEntities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", reg: "®", trade: "™" };

function plainText(value) {
  return String(value || "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name) => {
      if (name[0] !== "#") return htmlEntities[name.toLowerCase()] ?? entity;
      const codePoint = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : " ";
    })
    .replace(/[\x00-\x1f\x7f\s]+/g, " ")
    .trim();
}

function limit(text, length) {
  return text.length > length ? Array.from(text).slice(0, length).join("").trimEnd() : text;
}

function isWithdrawn(item) {
  return item.hidden === true || item.inactive === true || item.unpublished === true ||
    item.discontinued === true || item.deleted === true || item.external_only === true ||
    item.published === false || item.active === false;
}

function publicUrl(value) {
  if (!value || typeof value !== "string") return null;
  try {
    const url = new URL(value, origin);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash ? url : null;
  } catch {
    return null;
  }
}

function productDestination(raw) {
  const canonical = resolveInternalProductUrl(raw);
  const candidates = [canonical];
  if (canonical === "/winning") candidates.push(`/product/winning/${raw.id}`);
  if (canonical.startsWith("/product/everlast/")) candidates.push(`/product/everlast-gear/${raw.id}`);
  candidates.push(raw.public_product_url, raw.url, `/product/${raw.id}`);
  for (const value of candidates) {
    const url = publicUrl(value);
    if (!url || !["athletonic.com", "www.athletonic.com"].includes(url.hostname)) continue;
    url.hostname = "athletonic.com";
    url.pathname = url.pathname.replace(/\.html$/i, "").replace(/\/$/, "");
    if (!/^\/(?:product|venum|sports)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(url.pathname)) continue;
    url.search = "";
    const route = productRoutes.find((route) => !route.has && !route.missing && !route.continue &&
      route.pattern.test(url.pathname));
    if (route?.status === 410 || route?.dest?.includes("unpublished=")) continue;
    const [, brand, slug] = /^\/product\/([^/]+)\/([^/]+)$/.exec(url.pathname) || [];
    let source;
    if (brand) {
      const config = brands[brand];
      if (!config) continue;
      if (config.source) {
        if (!brandSources.has(brand)) {
          const payload = loadBrandSource(brand);
          const items = (Array.isArray(payload) ? payload : payload.products || [])
            .filter((item) => !config.slug || item.brand_slug === config.slug);
          brandSources.set(brand, new Map(items.flatMap((item) => [
            [String(item.id), item], ...(item.handle ? [[String(item.handle), item]] : []),
          ])));
        }
        source = brandSources.get(brand).get(slug);
        if (!source && !(brand === "everlast" && legacyEverlastProducts.has(slug))) continue;
      } else if (raw.brand !== config.name) continue;
    }
    const selectVariant = route?.dest?.includes("native_id=") &&
      /^(?:Twins Special|Top King|Boon|Fairtex|Primo|Windy|Raja(?: Boxing)?|Yokkao|Cleto Reyes|Hayabusa|Rival Boxing|Everlast)$/i.test(raw.brand || "");
    return { url: url.href, selectVariant, source };
  }
  return null;
}

function colorMatchedImage(color, raw, detail) {
  if (!color || typeof color !== "string") return "";
  const norm = color.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!norm) return "";
  const abbrev = {
    black: ["black", "blk", "bk"],
    brown: ["brown", "brn", "tan", "cognac"],
    white: ["white", "wht", "wh"],
    red: ["red", "rd", "crimson", "maroon"],
    blue: ["blue", "blu", "bu", "navy", "nvy"],
    green: ["green", "grn", "gn", "olive"],
    pink: ["pink", "pnk", "pk"],
    gold: ["gold", "gld", "gd"],
    silver: ["silver", "slv", "grey", "gray", "gy"],
    yellow: ["yellow", "ylw", "yw"],
    purple: ["purple", "prp", "violet"],
    orange: ["orange", "org", "or"],
  };
  const tokens = new Set(norm.split(" ").filter((t) => t.length >= 2));
  for (const [key, aliases] of Object.entries(abbrev)) {
    if (tokens.has(key)) aliases.forEach((a) => tokens.add(a));
  }
  const candidates = [
    ...(Array.isArray(raw.images) ? raw.images : []),
    ...(Array.isArray(detail?.i) ? detail.i : []),
  ];
  for (const entry of candidates) {
    const src = typeof entry === "string" ? entry : (entry?.url || entry?.src || entry?.u || "");
    const alt = typeof entry === "object" && entry ? String(entry.alt || entry.a || "") : "";
    if (!src) continue;
    const hay = `${src} ${alt}`.toLowerCase();
    for (const tok of tokens) {
      if (new RegExp(`(?:^|[^a-z0-9])${tok}(?:[^a-z0-9]|$)`).test(hay)) {
        const valid = imageUrl(src);
        if (valid) return valid;
      }
    }
  }
  return "";
}

function imageUrl(...values) {
  for (const value of values) {
    if (typeof value !== "string" || !/^(?:https:\/\/|\/assets\/)/i.test(value)) continue;
    const url = publicUrl(value);
    if (url && !/(?:placeholder|no[-_]?image|\/logo\.)/i.test(url.pathname)) return url.href;
  }
  return "";
}

function variantOptions(variant) {
  const entries = (variant.option_values || []).map(({ name, value }) => [
    plainText(name).toLowerCase(), plainText(value),
  ]).filter(([name, value]) => name && value && !/^default(?: title)?$/i.test(value));
  entries.sort(([a], [b]) => a.localeCompare(b, "en"));
  return Object.fromEntries(entries);
}

async function readOverrides(supabase, table, fields, order) {
  const byProduct = new Map();
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase.from(table).select(fields);
    for (const field of order) query = query.order(field);
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not load ${table}: ${error.message}`);
    for (const row of data) {
      const id = String(row.product_id);
      if (!byProduct.has(id)) byProduct.set(id, []);
      byProduct.get(id).push(row);
    }
    if (data.length < pageSize) return byProduct;
  }
}

async function loadOverrides() {
  const supabase = getSupabaseAdmin();
  const [products, variants] = await Promise.all([
    readOverrides(supabase, productOverrideTable, "product_id,patch,hidden", ["product_id"]),
    readOverrides(supabase, variantOverrideTable,
      "product_id,variant_id,regular_price_cents,offer_price_cents,offer_enabled", ["product_id", "variant_id"]),
  ]);
  const tables = { [productOverrideTable]: products, [variantOverrideTable]: variants };
  // Give the storefront pricing helper the same rows from one paginated database read per table.
  const snapshotClient = {
    from: (table) => ({ select: () => ({ in: (_field, ids) => ({
      data: ids.flatMap((id) => tables[table].get(id) || []),
    }) }) }),
  };
  return { products, snapshotClient };
}

async function getImportedDetails() {
  if (!importedDetails) {
    const chunks = [];
    const gunzip = createGunzip();
    gunzip.on("data", (chunk) => chunks.push(chunk));
    await pipeline(createReadStream(join(__dirname, "../_lib/imported-data/pdp-details.json.gz")), gunzip);
    importedDetails = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }
  return importedDetails;
}

function getCatalog() {
  if (!catalog) {
    const retail = loadCatalog().products;
    catalog = new Map([...retail, ...sourceCatalog.sourceProducts].map((raw) => [String(raw.id), raw]));
  }
  return catalog;
}

function availability(item, raw, staged) {
  if (item.available === false) return "out_of_stock";
  if (item.available === true && (raw.backorder_lead_time || item.backorder_lead_time)) return "backorder";
  if (item.available === true && (item._has_explicit_availability === true ||
    raw.available === true || staged?.available === true)) return "in_stock";
  return "unknown";
}

function sellableRows(raw, product, override, detail, destination, totals) {
  const rawVariants = new Map((raw.variants || []).map((variant) => [String(variant.variant_id), variant]));
  const brand = plainText(resolveCanonicalBrand(raw)?.name || raw.brand);
  const name = plainText(product.name);
  const category = plainText(raw.category_detail || raw.category || raw.section_title || raw.store_department);
  const description = limit(plainText(raw.description || raw.description_html || destination.source?.description || detail?.d) ||
    [name, brand, category].filter(Boolean).join(". "), 5000);
  if (!brand || !name || !description) return [];

  const hasVariants = product.variants.length > 0;
  if (!hasVariants && (raw.requires_variant_selection || raw.has_variants)) return [];
  const groupId = `p:${product.id}`;
  const optionSignatures = new Map();
  const itemIds = new Set();
  const rows = [];
  for (const item of hasVariants ? product.variants : [product]) {
    const rawItem = hasVariants ? rawVariants.get(String(item.variant_id)) || item : raw;
    if (isWithdrawn(rawItem) || !isNikeFootwearSizeAllowed(raw, rawItem) ||
      !positiveCents(item.price_cents) || item.currency !== "USD") continue;
    const id = hasVariants ? `v:${product.id}:${item.variant_id}` : groupId;
    if (itemIds.has(id)) continue;
    const options = hasVariants ? variantOptions(item) : {};
    const signature = JSON.stringify(options);
    const firstImage = raw.images?.[0];
    const colorImg = options.color ? colorMatchedImage(options.color, raw, detail) : "";
    const image = imageUrl(item.image_url, rawItem.image_url, rawItem.image, colorImg, product.image, raw.image,
      raw.image_url, firstImage?.url, firstImage?.src, firstImage, destination.source?.image,
      detail?.i?.[0]?.u, detail?.i?.[0]);
    if (!image) {
      totals.missingImages += 1;
      continue;
    }
    const staged = hasVariants ? override?.patch?.variant_overrides?.[item.variant_id] : override?.patch;
    const stock = product.available === false ? "out_of_stock" : availability(item, rawItem, staged);
    const sale = positiveCents(item.compare_at_price_cents) && item.compare_at_price_cents > item.price_cents;
    const gtin = validGtin(rawItem.gtin || rawItem.barcode || rawItem.upc || rawItem.ean);
    const labels = Object.values(options);
    const variantTitle = labels.length ? `${name} — ${labels.join(" / ")}` : name;
    const url = destination.selectVariant && hasVariants && stock === "in_stock"
      ? `${destination.url}?variant=${encodeURIComponent(item.variant_id)}` : destination.url;
    const row = { id, options, stock, csv: [gtin, limit(variantTitle, 150), description, url, brand, category, image,
      usd(sale ? item.compare_at_price_cents : item.price_cents), sale ? usd(item.price_cents) : "", stock,
      "Athletonic", origin, `${origin}/returns`, "US", "US", false, false, true, options.color, options.size,
    ] };
    const duplicate = signature !== "{}" ? optionSignatures.get(signature) : undefined;
    if (duplicate !== undefined) {
      totals.duplicateOptions += 1;
      if (rows[duplicate].stock === "out_of_stock" && stock !== "out_of_stock") rows[duplicate] = row;
    } else {
      if (signature !== "{}") optionSignatures.set(signature, rows.length);
      rows.push(row);
    }
    itemIds.add(id);
  }
  const optionKeys = new Set(rows.map((row) => Object.keys(row.options).join("\0")));
  const grouped = hasVariants && optionKeys.size === 1 && !optionKeys.has("");
  if (rows.length) {
    totals.products += 1;
    totals.rows += rows.length;
    if (hasVariants) totals.variants += rows.length;
    if (hasVariants && !grouped) totals.ungrouped += 1;
  }
  return rows.map(({ id, options, csv }) => csvLine([
    id, grouped ? groupId : "", grouped, grouped ? JSON.stringify(options) : "", ...csv,
  ]));
}

async function* generateRows(details, overrides, totals, now) {
  yield csvLine(columns);
  const existing = getCatalog();
  const importedIds = new Set(importedProducts.map(({ id }) => String(id)));
  const seenUrls = new Set();
  const seenIds = new Set();
  // The source catalog is sharded by ID prefix. Sorted batches keep those reads contiguous.
  const ids = [...existing.keys()].sort();
  for (let start = 0; start < ids.length; start += 250) {
    const selected = new Map();
    for (const id of ids.slice(start, start + 250)) {
      const normalizedId = normalizeProductId(id);
      const raw = existing.get(id);
      const override = overrides.products.get(normalizedId)?.[0];
      const destination = productDestination(raw);
      if (raw.purchasable === false || raw.ready_for_sale === false || isWithdrawn(raw) ||
        override?.hidden === true || isWithdrawn(override?.patch || {}) || seenIds.has(normalizedId)) continue;
      if (!destination || (/\/product\/6[0-6]\d{3}$/.test(destination.url) && !importedIds.has(id))) {
        totals.invalidUrls += 1;
        continue;
      }
      selected.set(normalizedId, { raw, override, destination });
    }
    const products = await loadProductsWithOverrides([...selected.keys()], { supabase: overrides.snapshotClient, now });
    for (const product of products) {
      const { raw, override, destination } = selected.get(product.id);
      if (!product.purchasable || seenUrls.has(destination.url)) continue;
      const source = product.id.startsWith("src-") ? sourceCatalog.sourceRecord(product.id) : null;
      if (product.id.startsWith("src-") && !source) continue;
      const rows = sellableRows(source?.product || raw, product, override,
        source?.detail || details[product.id], destination, totals);
      if (!rows.length) continue;
      seenUrls.add(destination.url);
      seenIds.add(product.id);
      yield rows.join("");
    }
  }
}

async function refreshFeed() {
  const now = Date.now();
  const [details, overrides] = await Promise.all([getImportedDetails(), loadOverrides()]);
  const loadedAt = Date.now();
  const totals = { products: 0, variants: 0, rows: 0, invalidUrls: 0, missingImages: 0, duplicateOptions: 0, ungrouped: 0 };
  const chunks = [];
  await pipeline(
    Readable.from(generateRows(details, overrides, totals, now)),
    createGzip({ level: 6 }),
    new Writable({ write(chunk, _encoding, done) { chunks.push(chunk); done(); } }),
  );
  if (!totals.rows) throw new Error("The published feed is empty");
  const csvGzip = Buffer.concat(chunks);
  console.info("Generated OpenAI product feed", { ...totals, dataMs: loadedAt - now, csvMs: Date.now() - loadedAt, gzipBytes: csvGzip.length });
  return { csvGzip, totals, expires: now + maxAge * 1000 };
}

async function getFeed() {
  if (snapshot && snapshot.expires > Date.now()) return snapshot;
  if (!refresh) refresh = refreshFeed().then((next) => { snapshot = next; return next; }).finally(() => { refresh = null; });
  return refresh;
}

module.exports = async function openAiProducts(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.statusCode = 405;
    res.end();
    return;
  }

  try {
    const feed = await getFeed();
    const seconds = Math.max(0, Math.floor((feed.expires - Date.now()) / 1000));
    const wantsGzip = (req.headers["accept-encoding"] || "").split(",").some((encoding) => {
      const [name, weight] = encoding.trim().toLowerCase().split(";");
      return name.trim() === "gzip" && (!weight || Number(weight.split("=")[1]) > 0);
    });
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="openai-products.csv"');
    res.setHeader("Cache-Control", `public, max-age=0, s-maxage=${Math.max(60, seconds)}, stale-while-revalidate=3600`);
    res.setHeader("Vary", "Accept-Encoding");
    for (const [name, value] of Object.entries(feed.totals)) res.setHeader(`X-Feed-${name}`, String(value));
    if (wantsGzip) res.setHeader("Content-Encoding", "gzip");
    if (req.method === "HEAD") res.end();
    else if (wantsGzip) await pipeline(Readable.from([feed.csvGzip]), res);
    else await pipeline(Readable.from([feed.csvGzip]), createGunzip(), res);
  } catch (error) {
    console.error("OpenAI product feed could not be generated", error);
    if (!res.headersSent && !res.destroyed) {
      res.setHeader("Cache-Control", "no-store");
      res.statusCode = 503;
      res.end("Product feed temporarily unavailable\n");
    }
  }
};
