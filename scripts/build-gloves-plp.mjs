import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const ui = require('../assets/gloves-plp.js');
const framingPath = new URL('assets/glove-photo-framing.json', root);
if (existsSync(framingPath)) ui.configureFrames(JSON.parse(readFileSync(framingPath, 'utf8')));
const catalogPath = new URL('data/glove-models.display.json', root);
const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const raw = catalog.filter(ui.isListed);
if (raw.length !== catalog.length) writeFileSync(catalogPath, JSON.stringify(raw));
const models = raw.map(ui.makeModel).filter(model => model.choices.length);
const products = models.map(model => ({ model, choiceIndex: 0, variant: model.choices[0].variants[0] })).sort(ui.featured);
const brands = ui.orderedBrands(models);
const e = ui.escape;
const counts = new Map(brands.map(brand => [brand, models.filter(model => model.brand === brand).length]));
const sizes = [...new Set(models.flatMap(model => model.weights))].sort((a, b) => parseFloat(a) - parseFloat(b));
const brandLogos = {
  'Venum': '/assets/brands/venum-logo.png',
  'Cleto Reyes': '/assets/brands/cleto-reyes-logo.png',
  'Twins Special': '/assets/brands/Twins_special_logo.png',
  'Fairtex': '/assets/brands/fairtex_logo.png',
  'Top King': '/assets/brands/Top_King_Logo.png',
  'Primo': '/assets/brands/primo-logo.png',
  'Windy': '/assets/brands/windy-logo.webp',
  'Boon': '/assets/brands/boon_logo.png'
};
const brandPills = brands.map(brand => {
  const logo = brandLogos[brand];
  const img = logo ? '<img src="' + logo + '" alt="" loading="lazy" decoding="async">' : '';
  return '<button type="button" class="plp-brand-pill" data-gloves-brand-pill="' + e(brand) + '" aria-pressed="false">' + img + '<b>' + e(brand) + '</b> <span>(' + counts.get(brand) + ')</span></button>';
}).join('\n');
const brandOptions = brands.map(brand => '<label class="plp-filter-option"><input type="checkbox" name="gloves-brand" value="' + e(brand) + '"><span>' + e(brand) + '</span><span class="plp-filter-count">' + counts.get(brand) + '</span></label>').join('\n');
const sizeOptions = sizes.map(size => '<button type="button" class="plp-size-tile" data-gloves-size="' + e(size) + '" aria-pressed="false">' + e(size) + '</button>').join('\n');
const colorOptions = Object.entries(ui.colors).map(([color, hex]) => '<button type="button" class="plp-color-swatch" data-gloves-filter-color="' + color + '" aria-pressed="false"><span class="plp-swatch-dot" style="background:' + hex + ';' + (color === 'White' ? 'border:1px solid #cbd5e1' : '') + '"></span><span class="plp-swatch-name">' + color + '</span></button>').join('\n');
const main = [
  '<main class="plp-shell glp-shell" id="gloves-collection" data-gloves-plp>',
  '<div class="plp-topbar"><div><nav class="plp-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><span>Boxing gloves</span></nav><div class="plp-title-row"><h1 class="plp-heading">Boxing &amp; Muay Thai gloves</h1><span class="plp-total-badge" data-gloves-count aria-live="polite">' + models.length + ' models</span></div></div>',
  '<div class="plp-controls-right"><label class="plp-search-inline"><span class="glp-sr-only">Search gloves</span><input type="search" data-gloves-search placeholder="Search model, brand or color…" autocomplete="off"></label><label class="plp-sort-wrap">Sort by <select data-gloves-sort><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name: A to Z</option></select></label><button class="plp-mobile-filter-btn" type="button" data-gloves-filter-open aria-controls="gloves-filters" aria-expanded="false"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 7h16M4 17h16M8 4v6M16 14v6"/></svg>Filters</button></div></div>',
  '<p class="glp-intro">Find your next pair. Compare brands, colors and weights for every round.</p>',
  '<nav class="plp-brands-strip" aria-label="Filter by brand"><button type="button" class="plp-brand-pill is-active" data-gloves-brand-pill="all" aria-pressed="true">All brands <span>(' + models.length + ')</span></button>' + brandPills + '</nav>',
  '<div class="plp-active-bar" data-gloves-active hidden></div>',
  '<div class="plp-drawer-backdrop" data-gloves-backdrop></div>',
  '<div class="plp-layout"><aside class="plp-sidebar" id="gloves-filters" data-gloves-sidebar aria-label="Filter gloves">',
  '<div class="plp-sidebar-header"><strong>Filters</strong><button type="button" class="plp-drawer-close" data-gloves-filter-close aria-label="Close filters">×</button></div>',
  '<details class="plp-filter-group" open><summary>Brand</summary><div class="plp-filter-body plp-filter-list glp-brands-list">' + brandOptions + '</div></details>',
  '<details class="plp-filter-group" open><summary>Weight</summary><div class="plp-filter-body plp-size-grid">' + sizeOptions + '</div></details>',
  '<details class="plp-filter-group" open><summary>Color</summary><div class="plp-filter-body glp-colors-grid">' + colorOptions + '</div></details>',
  '<details class="plp-filter-group" open><summary>Price</summary><div class="glp-price-presets"><button type="button" class="glp-price-preset" data-gloves-price-range="0-100" aria-pressed="false">Under $100</button><button type="button" class="glp-price-preset" data-gloves-price-range="100-150" aria-pressed="false">$100 – $150</button><button type="button" class="glp-price-preset" data-gloves-price-range="150-200" aria-pressed="false">$150 – $200</button><button type="button" class="glp-price-preset" data-gloves-price-range="200-" aria-pressed="false">$200+</button></div><div class="plp-price-inputs"><label>Min ($)<input type="number" min="0" step="1" placeholder="0" data-gloves-price-min></label><label>Max ($)<input type="number" min="0" step="1" placeholder="Any" data-gloves-price-max></label></div></details>',
  '<details class="plp-filter-group" open><summary>Availability &amp; Deals</summary><div class="plp-filter-body plp-filter-list"><label class="plp-filter-option"><input type="checkbox" name="gloves-sale"><span>On sale (up to 50% off)</span></label><label class="plp-filter-option"><input type="checkbox" name="gloves-stock"><span>In stock</span></label></div></details>',
  '<button type="button" class="glp-reset" data-gloves-clear>Reset filters</button></aside>',
  '<section class="glp-results" aria-label="Gloves"><div class="plp-grid" data-gloves-grid aria-busy="true">' + products.slice(0, 24).map(item => ui.renderCard(item.model, item)).join('\n') + '</div>',
  '<div class="plp-empty" data-gloves-empty hidden><h2>No gloves found</h2><p>Try another size, brand or price range.</p><button type="button" class="glp-reset" data-gloves-clear>Clear filters</button></div>',
  '<div class="plp-pagination"><p class="plp-pagination-status" data-gloves-progress>Showing 24 of ' + models.length + ' models</p><button type="button" class="plp-load-more" data-gloves-more>Load more gloves</button></div>',
  '</section></div></main>'
].join('\n');
const target = new URL('pages/boxing-gloves.html', root);
let html = readFileSync(target, 'utf8');
const mainPattern = /<main\b[^>]*>[\s\S]*?<\/main>/;
if (!mainPattern.test(html)) throw Error('Boxing gloves main is missing');
html = html.replace(mainPattern, main);
html = html.replace(/<script>\s*\(async function \(\) \{[\s\S]*?<\/script>/, '');
html = html.replace(/<script src="[^"]*\/assets\/(?:glove-models|glove-model-cards|glove-thumbnail-images|glove-catalog-everywhere)\.js[^"]*"[^>]*><\/script>\s*/g, '');
html = html.replace(/<link rel="stylesheet" href="\/assets\/glove-model-cards\.css[^"]*"[^>]*>\s*/g, '');
html = html.replace(/<link rel="stylesheet" href="\/assets\/gloves-plp\.css[^"]*"[^>]*>\s*/g, '');
html = html.replace(/<script src="\/assets\/gloves-plp\.js[^"]*"[^>]*><\/script>\s*/g, '');
html = html.replace(/<body class="([^"]*)"/, (_, classes) => '<body class="' + [...new Set(classes.split(' ').concat('gloves-plp-page'))].join(' ') + '"');
html = html.replace('</head>', '    <link rel="stylesheet" href="/assets/gloves-plp.css?v=20261128-fix1">\n  </head>');
html = html.replace('</body>', '    <script src="/assets/gloves-plp.js?v=20261128-fix1" defer></script>\n  </body>');
writeFileSync(target, html);
console.log('Built gloves storefront: ' + models.length + ' models, ' + brands.length + ' brands. Venum first, then Cleto Reyes.');
