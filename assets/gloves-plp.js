(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.AthletonicGlovesPLP = api; api.start(); }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  var brandOrder = ['Venum', 'Cleto Reyes', 'Twins Special', 'Fairtex', 'Top King', 'Primo', 'Windy', 'Boon', 'Everlast'];
  var colors = { Black: '#20252d', White: '#ffffff', Blue: '#44648b', Red: '#b74144', Green: '#62745d', Gold: '#b5995a', Grey: '#92969c', Pink: '#da8ca6', Purple: '#86669c', Brown: '#84644e', Yellow: '#e1c85c', Orange: '#d8884c' };
  var photoFrames = {};
  function configureFrames(frames) { photoFrames = frames || {}; }
  function framing(url) {
    var frame = photoFrames[url];
    return frame ? ' style="--glp-photo-scale:' + Number(frame.scale) + ';--glp-photo-x:' + Number(frame.x) + '%;--glp-photo-y:' + Number(frame.y) + '%"' : '';
  }
  function escape(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function normalized(value) { return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\bgray\b/g, 'grey').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function money(cents) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100); }
  function photo(url, width) {
    try { var parsed = new URL(url); if (parsed.hostname === 'cdn.shopify.com') parsed.searchParams.set('width', String(width || 600)); return parsed.href; }
    catch (_) { return url || '/assets/logo.png'; }
  }
  function weight(variant) { var match = String(variant.size || '').match(/(\d+(?:\.\d+)?)\s*oz/i); return match ? Number(match[1]) + ' oz' : ''; }
  function live(variant) { return variant.available !== false && Number(variant.price_cents) > 0; }
  function isListed(raw) {
    if (raw.brand !== 'Boon' || !/child|kids?|junior/i.test(raw.name || '')) return true;
    var prices = (raw.choices || []).flatMap(function (choice) { return choice.variants.map(function (variant) { return Number(variant.price_cents); }); }).filter(function (price) { return price > 0; });
    if (!prices.length && raw.reference?.price_cents) prices.push(Number(raw.reference.price_cents));
    return !prices.length || Math.min.apply(null, prices) <= 10000;
  }
  function orderedBrands(models) {
    return Array.from(new Set(models.map(function (m) { return m.brand; }))).sort(function (a, b) {
      var x = brandOrder.indexOf(a), y = brandOrder.indexOf(b);
      return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || a.localeCompare(b);
    });
  }
  function makeModel(raw) {
    var brand = brandOrder.find(function (name) { return normalized(name) === normalized(raw.brand); }) || raw.brand;
    var choices = (raw.choices || []).map(function (choice) {
      return { color: choice.color || 'Original', image: choice.image || raw.reference?.image || '', reference: choice.image_is_reference, variants: (choice.variants || []).filter(function (v) { return Number(v.price_cents) > 0; }).slice().sort(function (a, b) { return Number(!live(a)) - Number(!live(b)) || a.price_cents - b.price_cents; }) };
    }).filter(function (choice) { return choice.variants.length; });
    if (!choices.length && raw.reference) choices = [{ color: 'Original', image: raw.reference.image, variants: [{ url: raw.reference.url, price_cents: raw.reference.price_cents, available: true, size: '', variant_id: '' }] }];
    choices.sort(function (a, b) { return Number(!live(a.variants[0])) - Number(!live(b.variants[0])) || a.variants[0].price_cents - b.variants[0].price_cents; });
    var variants = choices.flatMap(function (choice) { return choice.variants; });
    var available = variants.filter(live);
    var priced = available.length ? available : variants;
    var min = Math.min.apply(null, priced.map(function (v) { return Number(v.price_cents); }));
    var prefix = String(brand || '') + ' ';
    var title = String(raw.name || ''); if (title.toLowerCase().startsWith(prefix.toLowerCase())) title = title.slice(prefix.length);
    return { key: raw.key, brand: brand, name: raw.name, title: title, choices: choices, variants: variants, min: min, max: Math.max.apply(null, priced.map(function (v) { return Number(v.price_cents); })), available: Boolean(available.length), weights: Array.from(new Set(variants.map(weight).filter(Boolean))).sort(function (a, b) { return parseFloat(a) - parseFloat(b); }), search: normalized([raw.name, brand].concat(choices.map(function (c) { return c.color; }), variants.map(function (v) { return [v.size, v.sku, v.search].join(' '); })).join(' ')) };
  }
  function href(variant) {
    var url = new URL(variant.url || '/boxing-gloves', 'https://athletonic.com');
    if (variant.variant_id) url.searchParams.set('variant', variant.variant_id);
    return url.pathname.replace(/\.html$/, '') + url.search + url.hash;
  }
  function renderCard(model, selection) {
    var choiceIndex = selection?.choiceIndex || 0;
    var choice = model.choices[choiceIndex] || model.choices[0];
    if (!choice) return '';
    var variant = selection?.variant || choice.variants[0];
    var link = href(variant);
    var sale = Number(variant.compare_at_price_cents) > Number(variant.price_cents);
    var discountPct = sale ? Math.round((1 - Number(variant.price_cents) / Number(variant.compare_at_price_cents)) * 100) : 0;
    var badgeLabel = discountPct >= 5 ? '-' + discountPct + '% OFF' : 'Sale';
    var distinctPhotos = new Set(model.choices.map(function (c) { return c.image; })).size > 1;
    var options = model.choices.length > 1 && distinctPhotos
      ? model.choices.slice(0, 5).map(function (c, i) { return '<button type="button" class="glp-color-option" data-gloves-color="' + i + '" aria-label="' + escape(c.color) + '" aria-pressed="' + (i === choiceIndex) + '" title="' + escape(c.color) + '"><img src="' + escape(photo(c.image, 80)) + '" alt="" width="30" height="30" loading="lazy"></button>'; }).join('') + (model.choices.length > 5 ? '<span class="glp-more-colors">+' + (model.choices.length - 5) + '</span>' : '')
      : '<span class="glp-color-label">' + escape(model.choices.length > 1 ? model.choices.length + ' colors available' : choice.color === 'Original' ? 'Choose your size' : choice.color) + '</span>';
    var sizes = model.weights.slice(0, 4).join(' · ') + (model.weights.length > 4 ? ' +' + (model.weights.length - 4) : '');
    return '<article class="plp-card" data-gloves-model="' + escape(model.key) + '">' +
      '<a class="plp-card-media" href="' + escape(link) + '" aria-label="View ' + escape(model.name) + '"><img src="' + escape(photo(choice.image, 600)) + '" alt="' + escape(model.name + (choice.color !== 'Original' ? ' — ' + choice.color : '')) + '" width="600" height="600" loading="lazy" decoding="async"' + framing(choice.image) + '>' + (sale ? '<span class="plp-badge plp-badge-sale">' + badgeLabel + '</span>' : '') + '</a>' +
      '<div class="plp-card-body"><div class="plp-card-meta"><span class="plp-card-brand">' + escape(model.brand) + '</span><span class="plp-card-colors">' + (model.choices.length > 1 ? model.choices.length + ' colors' : '') + '</span></div>' +
      '<h2 class="plp-card-title"><a href="' + escape(link) + '">' + escape(model.title) + '</a></h2>' +
      '<div class="glp-card-colors" role="group" aria-label="Colors for ' + escape(model.name) + '">' + options + '</div>' +
      '<div class="plp-card-price-row"><strong class="plp-card-price">' + (model.min !== model.max ? '<small>From </small>' : '') + money(variant.price_cents) + '</strong>' + (sale ? '<s class="plp-card-compare">' + money(variant.compare_at_price_cents) + '</s>' : '') + '</div>' +
      '<p class="plp-card-sizes">' + escape(sizes || 'Sizes on product page') + '</p>' +
      '<div class="plp-card-footer">' + (!model.available ? '<span class="plp-stock-note">Currently unavailable</span>' : '') + '<a class="plp-card-cta" href="' + escape(link) + '">Choose options <span aria-hidden="true">→</span></a></div></div></article>';
  }
  function featured(a, b) {
    var x = brandOrder.indexOf(a.model.brand), y = brandOrder.indexOf(b.model.brand);
    return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || a.variant.price_cents - b.variant.price_cents || a.model.name.localeCompare(b.model.name);
  }
  function start() {
    var shell = document.querySelector('[data-gloves-plp]');
    if (!shell) return;
    var grid = shell.querySelector('[data-gloves-grid]');
    var search = shell.querySelector('[data-gloves-search]');
    var sort = shell.querySelector('[data-gloves-sort]');
    var sidebar = shell.querySelector('[data-gloves-sidebar]');
    var backdrop = shell.querySelector('[data-gloves-backdrop]');
    var filterButton = shell.querySelector('[data-gloves-filter-open]');
    var closeButton = shell.querySelector('[data-gloves-filter-close]');
    var activeBar = shell.querySelector('[data-gloves-active]');
    var count = shell.querySelector('[data-gloves-count]');
    var progress = shell.querySelector('[data-gloves-progress]');
    var loadMore = shell.querySelector('[data-gloves-more]');
    var empty = shell.querySelector('[data-gloves-empty]');
    var minInput = shell.querySelector('[data-gloves-price-min]');
    var maxInput = shell.querySelector('[data-gloves-price-max]');
    var small = window.matchMedia('(max-width: 900px)');
    var state = { brands: new Set(), sizes: new Set(), colors: new Set(), min: '', max: '', stock: false, sale: false, query: '', sort: 'featured', shown: 24 };
    var rawModels = [], models = [], byKey = new Map(), previews = new Map(), timer;
    function matches(model) {
      if (state.brands.size && !state.brands.has(model.brand)) return null;
      if (state.query && !normalized(state.query).split(' ').every(function (term) { return model.search.includes(term); })) return null;
      var minVal = state.min === '' ? null : Number(state.min);
      var maxVal = state.max === '' ? null : Number(state.max);
      if (minVal !== null && !Number.isFinite(minVal)) minVal = null;
      if (maxVal !== null && !Number.isFinite(maxVal)) maxVal = null;
      var candidates = [];
      model.choices.forEach(function (choice, index) {
        if (state.colors.size && !Array.from(state.colors).some(function (color) { return normalized(choice.color).split(' ').includes(normalized(color)); })) return;
        var variant = choice.variants.find(function (v) {
          var isSale = Number(v.compare_at_price_cents) > Number(v.price_cents);
          return (!state.stock || live(v)) && (!state.sale || isSale) && (!state.sizes.size || state.sizes.has(weight(v))) && (minVal === null || Number(v.price_cents) >= minVal * 100) && (maxVal === null || Number(v.price_cents) <= maxVal * 100);
        });
        if (variant) candidates.push({ model: model, choiceIndex: index, variant: variant });
      });
      return candidates.sort(function (a, b) { return Number(!live(a.variant)) - Number(!live(b.variant)) || a.variant.price_cents - b.variant.price_cents; })[0] || null;
    }
    function chip(type, value, label) { return '<button type="button" class="plp-chip" data-gloves-chip="' + type + '" data-value="' + escape(value) + '">' + escape(label || value) + '<span aria-hidden="true">×</span></button>'; }
    function syncControls() {
      shell.querySelectorAll('[name="gloves-brand"]').forEach(function (input) { input.checked = state.brands.has(input.value); });
      shell.querySelectorAll('[data-gloves-size]').forEach(function (button) { button.setAttribute('aria-pressed', String(state.sizes.has(button.dataset.glovesSize))); });
      shell.querySelectorAll('[data-gloves-filter-color]').forEach(function (button) { button.setAttribute('aria-pressed', String(state.colors.has(button.dataset.glovesFilterColor))); });
      shell.querySelectorAll('[data-gloves-brand-pill]').forEach(function (button) { var active = button.dataset.glovesBrandPill === 'all' ? !state.brands.size : state.brands.size === 1 && state.brands.has(button.dataset.glovesBrandPill); button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); });
      shell.querySelectorAll('[data-gloves-price-range]').forEach(function (button) {
        var parts = button.dataset.glovesPriceRange.split('-');
        var active = String(state.min) === parts[0] && String(state.max) === parts[1];
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      var stockInput = shell.querySelector('[name="gloves-stock"]'); if (stockInput) stockInput.checked = state.stock;
      var saleInput = shell.querySelector('[name="gloves-sale"]'); if (saleInput) saleInput.checked = state.sale;
      if (document.activeElement !== search) search.value = state.query;
      if (document.activeElement !== minInput) minInput.value = state.min;
      if (document.activeElement !== maxInput) maxInput.value = state.max;
    }
    function render() {
      var results = models.map(matches).filter(Boolean);
      if (state.sort === 'price-asc') results.sort(function (a, b) { return a.variant.price_cents - b.variant.price_cents || a.model.name.localeCompare(b.model.name); });
      else if (state.sort === 'price-desc') results.sort(function (a, b) { return b.variant.price_cents - a.variant.price_cents || a.model.name.localeCompare(b.model.name); });
      else if (state.sort === 'name') results.sort(function (a, b) { return a.model.name.localeCompare(b.model.name); });
      else results.sort(featured);
      grid.innerHTML = results.slice(0, state.shown).map(function (result) {
        var selected = previews.get(result.model.key);
        return renderCard(result.model, selected == null ? result : { choiceIndex: selected });
      }).join('');
      grid.setAttribute('aria-busy', 'false');
      count.textContent = results.length + ' models';
      progress.textContent = 'Showing ' + Math.min(state.shown, results.length) + ' of ' + results.length + ' models';
      loadMore.hidden = results.length <= state.shown;
      empty.hidden = results.length !== 0;
      var chips = Array.from(state.brands).map(function (value) { return chip('brands', value); }).concat(Array.from(state.sizes).map(function (value) { return chip('sizes', value); }), Array.from(state.colors).map(function (value) { return chip('colors', value); }));
      if (state.query) chips.push(chip('query', '', 'Search: ' + state.query));
      if (state.min !== '' || state.max !== '') chips.push(chip('price', '', (state.min !== '' ? '$' + state.min : '$0') + ' – ' + (state.max !== '' ? '$' + state.max : 'Any')));
      if (state.stock) chips.push(chip('stock', '', 'In stock'));
      if (state.sale) chips.push(chip('sale', '', 'On sale'));
      activeBar.hidden = !chips.length;
      activeBar.innerHTML = chips.join('') + (chips.length ? '<button type="button" class="plp-clear-all" data-gloves-clear>Clear all</button>' : '');
      syncControls();
    }
    function changed() { state.shown = 24; previews.clear(); render(); }
    function clear() { state.brands.clear(); state.sizes.clear(); state.colors.clear(); state.min = ''; state.max = ''; state.stock = false; state.sale = false; state.query = ''; changed(); }
    function drawer(open) {
      sidebar.classList.toggle('is-open', open); backdrop.classList.toggle('is-open', open);
      filterButton.setAttribute('aria-expanded', String(open)); document.body.classList.toggle('glp-filter-open', open && small.matches);
      sidebar.inert = small.matches && !open;
      if (small.matches) { sidebar.setAttribute('role', 'dialog'); sidebar.setAttribute('aria-modal', String(open)); }
      else { sidebar.removeAttribute('role'); sidebar.removeAttribute('aria-modal'); }
      if (open) closeButton.focus(); else if (small.matches) filterButton.focus();
    }
    filterButton.addEventListener('click', function () { drawer(true); });
    closeButton.addEventListener('click', function () { drawer(false); });
    backdrop.addEventListener('click', function () { drawer(false); });
    small.addEventListener('change', function () { drawer(false); });
    sidebar.inert = small.matches;
    sidebar.addEventListener('keydown', function (event) {
      if (!small.matches || !sidebar.classList.contains('is-open')) return;
      if (event.key === 'Escape') drawer(false);
      if (event.key === 'Tab') {
        var focusable = Array.from(sidebar.querySelectorAll('button, input, summary')).filter(function (node) { return node.getClientRects().length && !node.disabled; });
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault(); }
        else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault(); }
      }
    });
    search.addEventListener('input', function () { state.query = search.value; clearTimeout(timer); timer = setTimeout(changed, 120); });
    sort.addEventListener('change', function () { state.sort = sort.value; changed(); });
    [minInput, maxInput].forEach(function (input) { input.addEventListener('input', function () { state.min = minInput.value; state.max = maxInput.value; clearTimeout(timer); timer = setTimeout(changed, 250); }); });
    sidebar.addEventListener('change', function (event) {
      if (event.target.name === 'gloves-brand') { if (event.target.checked) state.brands.add(event.target.value); else state.brands.delete(event.target.value); changed(); }
      if (event.target.name === 'gloves-stock') { state.stock = event.target.checked; changed(); }
      if (event.target.name === 'gloves-sale') { state.sale = event.target.checked; changed(); }
    });
    shell.addEventListener('click', function (event) {
      var target = event.target.closest('button');
      if (!target) return;
      if (target.hasAttribute('data-gloves-clear')) clear();
      if (target.hasAttribute('data-gloves-brand-pill')) { state.brands.clear(); if (target.dataset.glovesBrandPill !== 'all') state.brands.add(target.dataset.glovesBrandPill); changed(); }
      if (target.hasAttribute('data-gloves-price-range')) {
        var parts = target.dataset.glovesPriceRange.split('-');
        if (String(state.min) === parts[0] && String(state.max) === parts[1]) { state.min = ''; state.max = ''; }
        else { state.min = parts[0]; state.max = parts[1]; }
        changed();
      }
      ['size', 'filterColor'].forEach(function (type) {
        var value = target.dataset['gloves' + type[0].toUpperCase() + type.slice(1)];
        if (value == null) return;
        var selected = type === 'size' ? state.sizes : state.colors;
        if (selected.has(value)) selected.delete(value); else selected.add(value); changed();
      });
      if (target.hasAttribute('data-gloves-chip')) {
        var type = target.dataset.glovesChip;
        if (type === 'price') { state.min = ''; state.max = ''; }
        else if (state[type] instanceof Set) state[type].delete(target.dataset.value);
        else state[type] = (type === 'stock' || type === 'sale') ? false : '';
        changed();
      }
      if (target.hasAttribute('data-gloves-color')) {
        var article = target.closest('[data-gloves-model]'), model = byKey.get(article.dataset.glovesModel), index = Number(target.dataset.glovesColor);
        previews.set(model.key, index); article.outerHTML = renderCard(model, { choiceIndex: index });
        var replacement = Array.from(grid.querySelectorAll('[data-gloves-model]')).find(function (card) { return card.dataset.glovesModel === model.key; });
        replacement.querySelector('[data-gloves-color="' + index + '"]')?.focus({ preventScroll: true });
      }
    });
    loadMore.addEventListener('click', function () { state.shown += 24; render(); });
    function setModels() { models = rawModels.filter(isListed).map(makeModel).filter(function (m) { return m.choices.length; }); byKey = new Map(models.map(function (m) { return [m.key, m]; })); }
    function refreshPrices() {
      var ids = Array.from(new Set(rawModels.flatMap(function (m) { return m.choices.flatMap(function (c) { return c.variants.map(function (v) { return v.product_id; }); }); }))).filter(Boolean);
      var batches = []; for (var i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
      return Promise.all(batches.map(function (batch) { return fetch('/api/catalog/products?ids=' + encodeURIComponent(batch.join(','))).then(function (r) { if (!r.ok) throw Error('Price refresh unavailable'); return r.json(); }); })).then(function (payloads) {
        var products = new Map(payloads.flatMap(function (p) { return p.products || []; }).map(function (p) { return [String(p.id), p]; })), updated = false;
        rawModels.forEach(function (m) { m.choices.forEach(function (c) { c.variants.forEach(function (v) {
          var p = products.get(v.product_id); if (!p) return;
          var current = (p.variants || []).find(function (item) { return String(item.variant_id) === String(v.variant_id); });
          var next = current ? { price_cents: Number(current.price_cents), compare_at_price_cents: current.compare_at_price_cents, available: p.available !== false && p.purchasable !== false && current.available !== false } : { available: false };
          Object.keys(next).forEach(function (key) { if (v[key] !== next[key]) { v[key] = next[key]; updated = true; } });
        }); }); });
        if (updated) { setModels(); render(); }
      }).catch(function () { /* Published prices remain available when refresh is offline. */ });
    }
    Promise.all([
      fetch('/data/glove-models.display.json', { cache: 'no-store' }).then(function (response) { if (!response.ok) throw Error('Catalog unavailable'); return response.json(); }),
      fetch('/assets/glove-photo-framing.json').then(function (response) { return response.ok ? response.json() : {}; }).catch(function () { return {}; })
    ]).then(function (payload) {
      var data = payload[0]; configureFrames(payload[1]);
      rawModels = data; setModels();
      var params = new URLSearchParams(location.search);
      var selectedBrand = orderedBrands(models).find(function (brand) { return normalized(brand) === normalized(params.get('brand')); });
      if (selectedBrand) state.brands.add(selectedBrand);
      if (params.get('min') != null) state.min = params.get('min');
      if (params.get('max') != null) state.max = params.get('max');
      if (params.get('sale') === '1' || params.get('sale') === 'true') state.sale = true;
      state.query = params.get('q') || search.value || '';
      render(); return refreshPrices();
    }).catch(function () { grid.setAttribute('aria-busy', 'false'); progress.textContent = 'Showing the published collection. Reload to refresh filters.'; loadMore.hidden = true; });
  }
  return { makeModel: makeModel, isListed: isListed, configureFrames: configureFrames, renderCard: renderCard, featured: featured, orderedBrands: orderedBrands, colors: colors, escape: escape, start: start };
});
