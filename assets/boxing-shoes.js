(function () {
  "use strict";
  var grid = document.getElementById("boxing-shoes-grid");
  var search = document.getElementById("boxing-shoes-search");
  var brandSelect = document.getElementById("boxing-shoes-brand");
  var count = document.getElementById("boxing-shoes-count");
  if (!grid || !search || !brandSelect || !count) return;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character];
    });
  }
  function priceLabel(product) {
    if (product.price_min == null) return "U.S. price being confirmed";
    var low = "$" + Number(product.price_min).toFixed(2);
    var price = low + (Number(product.price_max) > Number(product.price_min) ? "–$" + Number(product.price_max).toFixed(2) : "");
    var compare = Number(product.compare_at_price_min);
    if (Number.isFinite(compare) && compare > Number(product.price_min)) {
      var pct = Math.round(((compare - Number(product.price_min)) / compare) * 100);
      var cmpMax = Number(product.compare_at_price_max);
      var cmpStr = "$" + compare.toFixed(2) + (Number.isFinite(cmpMax) && cmpMax > compare ? "–$" + cmpMax.toFixed(2) : "");
      return '<del>' + cmpStr + '</del> <span class="boxing-shoe-sale">' + escapeHtml(price) + '</span>' + (pct >= 1 ? ' <span class="deal-pct">-' + pct + '%</span>' : '');
    }
    return escapeHtml(price);
  }
  // These source labels describe the same physical colorway. Keep the catalog
  // and its size/price options intact; consolidate only the listing previews.
  var colorAliases = {
    "Everlast Elite 2.0": { "black/gold": "black", "white/black": "white", "navy blue": "navy" },
    "Nike HyperKO 2": { "black": "black/white/smoke grey", "white": "white/black/football grey", "red": "uni red/black/red orbit" },
    "Nike Tawa": { "black": "black/silver", "black/metallic silver": "black/silver", "white/metallic silver": "white/silver" },
    "Nike HyperKO 3": { "black/pink": "black/light magenta", "white/metallic gold": "white/gold/black", "white/gold": "white/gold/black" },
    "Nike Machomai 3": { "royal/white": "royal blue/white", "university red/black": "red/black", "white/gold": "white/metallic gold" },
    "Nike Machomai 2": { "white/white-wolf grey": "white/black-wolf grey" },
    "Nike HyperKO Limited Edition": { "white/metallic gold": "white/gold" },
    "Adidas Box Hog 4": { "black": "core black" },
    "Nike Inflict 4": { "black/white/wolf grey": "black/white" }
  };
  function previewColors(product) {
    var aliases = colorAliases[product.name] || {};
    var seen = new Set();
    return (Array.isArray(product.colors) ? product.colors : []).reduce(function (previews, color) {
      var key = String(color.name || "").toLowerCase().replace(/\s*\/\s*/g, "/").trim();
      key = aliases[key] || key;
      var images = Array.isArray(color.images) ? color.images.filter(function (image) { return image && image.url; }) : [];
      // Introductory photos can be a collage or a different color. Shopify's
      // explicit variant association is the reliable color preview when present.
      var image = images.find(function (image) { return Array.isArray(image.variant_ids) && image.variant_ids.length; }) || images[0];
      if (image && !seen.has(key)) {
        seen.add(key);
        previews.push({ name: color.name, image: image });
      }
      return previews;
    }, []);
  }
  function productSearchBlob(product) {
    if (!product._searchBlob) {
      var raw = [
        product.search || "",
        product.brand || "",
        product.name || "",
        product.model || "",
        (product.color_names || []).join(" "),
        (product.sizes || []).join(" "),
        (product.aliases || []).join(" ").replace(/-/g, " "),
        "boxing shoes boxing boots wrestling shoes footwear ring shoes sneakers"
      ].join(" ").toLowerCase();
      product._searchBlob = raw.replace(/[^a-z0-9.]+/g, " ").trim();
      product._searchSquashed = product._searchBlob.replace(/\s+/g, "");
    }
    return product._searchBlob;
  }
  function renderCard(product,index) {
    var images = Array.isArray(product.images) ? product.images : [];
    var first = images[0];
    var colors = previewColors(product);
    var hero = first
      ? '<a class="boxing-shoe-image" href="' + escapeHtml(product.url) + '"><img src="' + escapeHtml(first.url) + '" alt="' + escapeHtml(first.alt || product.name) + '" loading="' + (index < 4 ? 'eager' : 'lazy') + '" fetchpriority="' + (index === 0 ? 'high' : 'auto') + '" decoding="async" /></a>'
      : '<div class="boxing-shoe-image" aria-label="No photo available"></div>';
    var colorThumbs = colors.map(function (color) {
      var image = color.image;
      var label = String(color.name || "Color");
      var title = escapeHtml(label + " — preview color");
      var thumbnailUrl = image.url.replace("/assets/products/boxing-shoes/", "/assets/boxing-shoes/thumbnails/");
      var thumb = '<img src="' + escapeHtml(thumbnailUrl) + '" alt="' + escapeHtml(label) + '" width="36" height="36" loading="lazy" decoding="async" />';
      return '<button type="button" class="boxing-shoe-color-thumb" data-preview-src="' + escapeHtml(image.url) + '" data-preview-alt="' + escapeHtml(product.name + " — " + label) + '" title="' + title + '" aria-label="' + title + '" aria-pressed="false">' + thumb + '</button>';
    }).join("");
    var action = product.price_min != null
      ? '<button class="boxing-shoe-ask" type="button" data-quick-add data-product-id="official-' + escapeHtml(product.slug) + '" data-product-href="' + escapeHtml(product.url) + '">Add to cart</button>'
      : '<a class="boxing-shoe-ask" href="/contact?' + escapeHtml(new URLSearchParams({ topic: "boxing-shoes", product: product.name }).toString()) + '">Ask for price</a>';
    return '<article class="boxing-shoe-card" data-product-id="official-' + escapeHtml(product.slug) + '" data-search="' + escapeHtml(productSearchBlob(product)) + '" data-brand="' + escapeHtml(product.brand) + '">' +
      hero + '<div class="boxing-shoe-body"><span class="boxing-shoe-brand">' + escapeHtml(product.brand) + '</span>' +
      '<h2 class="boxing-shoe-title"><a href="' + escapeHtml(product.url) + '">' + escapeHtml(product.name) + '</a></h2><p class="boxing-shoe-price">' + priceLabel(product) + '</p>' +
      '<div class="boxing-shoe-colors"><span>Colors</span><div class="boxing-shoe-color-thumbs">' + colorThumbs + '</div></div>' +
      '<div class="boxing-shoe-actions">' + action + '<a class="boxing-shoe-details" href="' + escapeHtml(product.url) + '">View details</a></div></div></article>';
  }
  var sizeSelect=document.getElementById('boxing-shoes-size');
  var colorSelect=document.getElementById('boxing-shoes-color');
  var minPrice=document.getElementById('boxing-shoes-min');
  var maxPrice=document.getElementById('boxing-shoes-max');
  var sortSelect=document.getElementById('boxing-shoes-sort');
  var activeProducts=[];
  function applyFilters(products) {
    var term=search.value.trim().toLowerCase().replace(/[^a-z0-9.]+/g,' ').trim();
    var tokens=term?term.split(/\s+/).filter(Boolean):[];
    var brand=brandSelect.value, size=sizeSelect.value, color=colorSelect.value;
    var low=minPrice.value===''?null:Number(minPrice.value),high=maxPrice.value===''?null:Number(maxPrice.value);
    var visible=products.filter(function(product){
      if(brand!=='all'&&product.brand!==brand)return false;
      var colors=Array.isArray(product.colors)?product.colors:[];
      if(color!=='all'&&!colors.some(function(c){return c.name===color;}))return false;
      // A combined size and color filter must describe a real source option pair.
      if(size!=='all'&&color!=='all'&&!colors.some(function(c){return c.name===color&&(c.sizes||[]).includes(size);}))return false;
      if(size!=='all'&&!(product.sizes||[]).includes(size))return false;
      var price=Number(product.price_min),top=Number(product.price_max==null?product.price_min:product.price_max);
      if(low!==null&&(!Number.isFinite(top)||top<low))return false;
      if(high!==null&&(!Number.isFinite(price)||price>high))return false;
      var blob=productSearchBlob(product),squashed=product._searchSquashed||'';
      return tokens.every(function(t){return blob.includes(t)||squashed.includes(t);});
    });
    if(sortSelect.value==='price-asc')visible.sort(function(a,b){return (a.price_min==null?Infinity:a.price_min)-(b.price_min==null?Infinity:b.price_min);});
    if(sortSelect.value==='price-desc')visible.sort(function(a,b){return (b.price_max==null?-Infinity:b.price_max)-(a.price_max==null?-Infinity:a.price_max);});
    if(sortSelect.value==='name-asc')visible.sort(function(a,b){return a.name.localeCompare(b.name);});
    grid.innerHTML=visible.length?visible.map(renderCard).join(''):'<div class="boxing-shoes-empty"><h2>No matching shoes</h2><p>Try another size, color or price range.</p><button type="button" data-boxing-filters-reset>Clear filters</button></div>';
    count.textContent=visible.length+' of '+products.length+' models';
    var apply=document.querySelector('.boxing-filter-apply');if(apply)apply.textContent='View '+visible.length+' models';
  }
  function populateFacet(select,values){
    values=[...new Set(values.filter(Boolean))].sort(function(a,b){return a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});});
    select.querySelectorAll('option:not([value="all"])').forEach(function(o){o.remove();});
    values.forEach(function(value){var o=document.createElement('option');o.value=value;o.textContent=value;select.appendChild(o);});
  }
  function resetFilters(){search.value='';brandSelect.value='all';sizeSelect.value='all';colorSelect.value='all';minPrice.value='';maxPrice.value='';sortSelect.value='featured';applyFilters(activeProducts);}
  document.addEventListener('click',function(e){if(e.target.closest('[data-boxing-filters-reset]'))resetFilters();});
  var sidebar=document.getElementById('boxing-collection-filters'),opener=document.querySelector('[data-boxing-filters-open]'),backdrop=document.querySelector('.boxing-filter-backdrop'),previousFocus;
  function setFiltersOpen(open){
    if(!sidebar)return;
    sidebar.classList.toggle('is-open',open);
    if(opener)opener.setAttribute('aria-expanded',String(open));
    if(backdrop)backdrop.hidden=!open;
    document.documentElement.classList.toggle('boxing-filters-open',open);
    if(open){previousFocus=document.activeElement;sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');var firstBtn=sidebar.querySelector('button');if(firstBtn)firstBtn.focus();}
    else {sidebar.removeAttribute('role');sidebar.removeAttribute('aria-modal');if(previousFocus)previousFocus.focus();}
  }
  if(opener){opener.addEventListener('click',function(){setFiltersOpen(true);});}
  document.querySelectorAll('[data-boxing-filters-close]').forEach(function(b){b.addEventListener('click',function(){setFiltersOpen(false);});});
  document.addEventListener('keydown',function(e){if(!sidebar||!sidebar.classList.contains('is-open'))return;if(e.key==='Escape')setFiltersOpen(false);if(e.key==='Tab'){var f=[...sidebar.querySelectorAll('a,button,input,select')].filter(function(x){return !x.disabled&&x.getClientRects().length;});if(!f.length)return;if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus();}}});
  window.matchMedia('(min-width: 901px)').addEventListener('change',function(e){if(e.matches)setFiltersOpen(false);});
  grid.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-preview-src]");
    if (!button || !grid.contains(button)) return;
    var card = button.closest(".boxing-shoe-card");
    var hero = card.querySelector(".boxing-shoe-image img");
    if (!hero) return;
    hero.src = button.dataset.previewSrc;
    hero.alt = button.dataset.previewAlt;
    card.querySelectorAll(".boxing-shoe-color-thumb").forEach(function (thumb) {
      thumb.setAttribute("aria-pressed", thumb === button ? "true" : "false");
    });
  });
  function applyDomFallback() {
    var domCards = Array.from(grid.querySelectorAll(".boxing-shoe-card"));
    if (!domCards.length) return false;
    var term = search.value.trim().toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
    var tokens = term ? term.split(/\s+/).filter(Boolean) : [];
    var brand = brandSelect.value;
    var visibleCount = 0;
    domCards.forEach(function (cardNode) {
      var cardBrand = cardNode.getAttribute("data-brand") || "";
      var blob = String(cardNode.getAttribute("data-search") || cardNode.textContent || "").toLowerCase();
      var squashed = blob.replace(/\s+/g, "");
      var matchesBrand = brand === "all" || cardBrand === brand;
      var matchesTokens = !tokens.length || tokens.every(function (t) {
        return blob.indexOf(t) !== -1 || squashed.indexOf(t) !== -1;
      });
      var show = matchesBrand && matchesTokens;
      cardNode.hidden = !show;
      if (show) visibleCount += 1;
    });
    count.textContent = visibleCount + " of " + domCards.length + " models";
    return true;
  }
  fetch("/assets/boxing-shoes/catalog.json?v=20261004-9", { cache: "no-store" }).then(function (response) {
    if (!response.ok) throw new Error("Could not load the boxing shoes collection.");
    return response.json();
  }).then(function (catalog) {
    var rawProducts = Array.isArray(catalog.products) ? catalog.products : [];
    var products = window.AthletonicBFCM ? window.AthletonicBFCM.applyToList(rawProducts) : rawProducts;
    activeProducts=products;
    populateFacet(sizeSelect,products.flatMap(function(p){return p.sizes||[];}));
    populateFacet(colorSelect,products.flatMap(function(p){return (p.colors||[]).map(function(c){return c.name;});}));
    [sizeSelect,colorSelect,sortSelect].forEach(function(el){el.addEventListener('change',function(){applyFilters(products);});});
    [minPrice,maxPrice].forEach(function(el){el.addEventListener('input',function(){applyFilters(products);});});

    brandSelect.querySelectorAll("option:not([value='all'])").forEach(function (opt) { opt.remove(); });
    Array.from(new Set(products.map(function (product) { return product.brand; }))).sort().forEach(function (brand) {
      var option = document.createElement("option"); option.value = brand; option.textContent = brand; brandSelect.appendChild(option);
    });
    search.addEventListener("input", function () { applyFilters(products); });
    brandSelect.addEventListener("change", function () { applyFilters(products); });
    applyFilters(products);
  }).catch(function () {
    var domCards = Array.from(grid.querySelectorAll(".boxing-shoe-card"));
    if (domCards.length) {
      brandSelect.querySelectorAll("option:not([value='all'])").forEach(function (opt) { opt.remove(); });
      Array.from(new Set(domCards.map(function (c) { return c.getAttribute("data-brand"); }).filter(Boolean))).sort().forEach(function (brand) {
        var option = document.createElement("option"); option.value = brand; option.textContent = brand; brandSelect.appendChild(option);
      });
      search.addEventListener("input", applyDomFallback);
      brandSelect.addEventListener("change", applyDomFallback);
      applyDomFallback();
      return;
    }
    count.textContent = "0 models";
  });
}());
