const fs = require('node:fs');
const path = require('node:path');
const {gunzipSync}=require('node:zlib');
const {sportsById, sportsByPath, sportsManifest,resolveSportsProductId,sportsLegacyPath} = require('./sports-catalog');
const {campaignCacheControl, priceProduct} = require('./bfcm-2026-campaign');
const campaignPriced = raw => priceProduct(raw);
const compareHtml = p => (Number(p.compare_at_price_cents) > Number(p.price_cents) ? `<s class="pdp-compare" data-sports-compare>${money(p.compare_at_price_cents)}</s><span class="deal-pct" data-sports-badge>-${Math.round((1 - p.price_cents / p.compare_at_price_cents) * 100)}%</span>` : '');
const {resolveCanonicalBrand} = require('./brand-registry');
const storefrontHeader = require('./sports-header');
const mobileNavigation = require('./sports-mobile-navigation');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
const money = cents => new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'}).format(cents/100);
const origin = 'https://www.athletonic.com';

function shell(title, description, canonical, content, schema) {
  return `<!doctype html><html lang="en"><head><script async src="https://www.googletagmanager.com/gtag/js?id=AW-18412663554"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','AW-18412663554');</script><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Athletonic</title><meta name="description" content="${esc(description)}"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="${origin+esc(canonical)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:url" content="${origin+esc(canonical)}"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/assets/sports-storefront.css?v=20261105-ui2"><link rel="icon" href="/favicon.ico"><script type="application/ld+json">${json(schema)}</script></head><body class="pdp-body sports-store"><a id="top" tabindex="-1" aria-hidden="true"></a>${storefrontHeader}<main class="pdp-main sports-main">${content}</main><footer class="sports-footer"><a href="/sports">Sports collections</a><a href="/shipping">Shipping</a><a href="/returns">Returns</a><a href="/help">Help</a></footer>${mobileNavigation}<script src="/assets/sports-storefront.js?v=20261105-ui2" defer></script><script src="/assets/cart.js" defer></script></body></html>`;
}

function details(product) {
  const relative = sportsManifest.products[product.id];
  if (!relative || !/^[a-z0-9-]+\/\d+\.json\.gz$/.test(relative)) throw new Error('Sports product data unavailable');
  const chunk = JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname,'../../assets/sports-catalog',relative))));
  return chunk[product.id];
}

function productPage(rawProduct) {
  const product = campaignPriced(rawProduct);
  const d = details(product);
  const description = d.description_html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,155) || `${product.name}. Browse photos and choose your size and color at Athletonic.`;
  const selects = Object.entries(d.options).map(([name, values]) => `<label class="pdp-variant"><span class="pdp-variant-label">${esc(name)}</span><select data-sports-option="${esc(name)}" required><option value="">Select ${esc(name)}</option>${values.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('')}</select></label>`).join('');
  const canonicalBrand = resolveCanonicalBrand(product);
  const brandName = canonicalBrand ? canonicalBrand.name : product.brand;
  const brandHref = canonicalBrand ? '/' + canonicalBrand.slug : '';
  const defaultVariant = !product.requires_variant_selection ? product.variants[0] : null;
  const button = `<button class="pdp-cta sports-add" type="button" data-add-to-cart data-cart-id="${esc(product.id)}" data-cart-product-id="${esc(product.id)}" data-cart-name="${esc(product.name)}" data-cart-brand="${esc(brandName)}" data-cart-price="${(product.price_cents/100).toFixed(2)}" data-cart-price-cents="${product.price_cents}" data-cart-currency="USD" data-cart-image="${esc(product.image)}" data-cart-variant-id="${esc(defaultVariant?.variant_id || '')}" data-cart-selected-options="{}" ${product.requires_variant_selection?'disabled':''}>${product.requires_variant_selection?'Select options':'Add to cart'}</button>`;
  const content = `<nav class="pdp-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><a href="/sports">Sports</a><span aria-hidden="true">›</span><a href="/sports/${product.collection}">${esc(sportsManifest.collections[product.collection].name)}</a>${brandHref?`<span aria-hidden="true">›</span><a href="${esc(brandHref)}">${esc(brandName)}</a>`:''}</nav><article class="pdp-wrap sports-detail"><div class="pdp-gallery"><div class="pdp-gallery-main"><img data-sports-image src="${esc(d.images[0])}" alt="${esc(product.name)}" fetchpriority="high"></div><div class="pdp-thumbs sports-thumbs">${d.images.map((image,i)=>`<button class="pdp-thumb${i===0?' is-active':''}" type="button" data-sports-photo="${esc(image)}" aria-label="View photo ${i+1}"><img src="${esc(image)}" alt="${esc(product.name)} — photo ${i+1}" loading="lazy"></button>`).join('')}</div></div><div class="pdp-info"><p class="pdp-brand">${brandHref?`<a href="${esc(brandHref)}">${esc(brandName)}</a>`:esc(brandName)}</p><h1 class="pdp-title">${esc(product.name)}</h1><div class="pdp-price-row"><strong class="pdp-price" data-sports-price>${money(product.price_cents)}</strong>${compareHtml(product)}</div><p class="pdp-availability" data-sports-stock>Available</p><div class="pdp-variants sports-options">${selects}</div><div class="pdp-cta-row">${button}</div><p class="pdp-cta-note sports-selection" data-sports-selection aria-live="polite"></p><p class="sports-service-links"><a href="/shipping">Shipping information</a><span aria-hidden="true">·</span><a href="/returns">Returns</a></p><section class="pdp-section sports-description"><h2>Product details</h2><div class="pdp-desc">${d.description_html || `<p>${esc(product.name)}</p>`}</div></section></div></article><script type="application/json" id="sports-product-data">${json({id:product.id,name:product.name,variants:product.variants,options:d.options,image:product.image})}</script>`;
  const breadcrumbItems = [{name:'Home',item:origin+'/'},{name:'Sports collections',item:origin+'/sports'},{name:sportsManifest.collections[product.collection].name,item:origin+'/sports/'+product.collection},...(brandHref?[{name:brandName,item:origin+brandHref}]:[]),{name:product.name,item:origin+product.url}];
  const breadcrumb = {'@type':'BreadcrumbList',itemListElement:breadcrumbItems.map((x,i)=>({'@type':'ListItem',position:i+1,...x}))};
  const schema = {'@context':'https://schema.org','@graph':[breadcrumb,{'@type':'Product',name:product.name,description,image:d.images,sku:product.sku || product.id,url:origin+product.url,brand:{'@type':'Brand',name:brandName},offers:product.variants.map(v=>({'@type':'Offer',sku:v.sku||v.variant_id,priceCurrency:'USD',price:(v.price_cents/100).toFixed(2),availability:'https://schema.org/InStock',url:origin+product.url,seller:{'@type':'Organization',name:'Athletonic'}}))}]};
  return shell(product.name,description,product.url,content,schema);
}

function collectionPage(collection, query) {
  const c = collection ? sportsManifest.collections[collection] : null;
  if (collection && !c) return null;
  const q = String(query.q||'').trim().slice(0,180);
  const section = ['shoes','apparel','training-gear'].includes(query.category) ? query.category : '';
  const tokens = q.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').split(/\s+/).filter(Boolean);
  const ids = c?.ids || Object.values(sportsManifest.collections).flatMap(x=>x.ids);
  let products = ids.map(id=>sportsById.get(id)).filter(p=>(!section || p.section_id===section) && tokens.every(token=>(p.name+' '+p.brand+' '+p.section_title).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').includes(token)));
  if(query.sort==='price-asc') products.sort((a,b)=>a.price_cents-b.price_cents);
  else if(query.sort==='price-desc') products.sort((a,b)=>b.price_cents-a.price_cents);
  const pages = Math.max(1,Math.ceil(products.length/48));
  const page = Math.min(pages,Math.max(1,parseInt(query.page,10)||1));
  const shown = products.slice((page-1)*48,page*48);
  const base = '/sports'+(collection?'/'+collection:'');
  const pageLink = n => {const params=new URLSearchParams();if(q)params.set('q',q);if(section)params.set('category',section);if(query.sort)params.set('sort',query.sort);if(n>1)params.set('page',n);return base+(params.size?'?'+params.toString():'');};
  const title = c ? c.name+' sports collection' : 'Sports collections';
  const directory = !collection ? `<div class="sports-collections">${Object.entries(sportsManifest.collections).map(([slug,x])=>`<a href="/sports/${slug}"><strong>${esc(x.name)}</strong><span>${x.ids.length.toLocaleString('en-US')} products →</span></a>`).join('')}</div>` : '';
  const cards = shown.map(campaignPriced).map(p=>{const cb=resolveCanonicalBrand(p);const bName=cb?cb.name:p.brand;return `<article class="sports-card"><a href="${esc(p.url)}"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"><p>${esc(bName)}</p><h2>${esc(p.name)}</h2><strong>${p.price_max_cents>p.price_min_cents?'From ':''}${money(p.price_cents)}</strong>${Number(p.compare_at_price_cents)>Number(p.price_cents)?`<s>${money(p.compare_at_price_cents)}</s> <span class="deal-pct">-${Math.round((1-p.price_cents/p.compare_at_price_cents)*100)}%</span>`:''}<span>View sizes & options →</span></a></article>`;}).join('');
  const content = `<nav class="sports-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/sports">Sports collections</a>${c?' / '+esc(c.name):''}</nav><h1>${esc(title)}</h1><p>Shop sports apparel, footwear and training equipment. Explore product photos and choose from the listed sizes and colors.</p>${directory}<form class="sports-filters" action="${base}"><label>Search<input type="search" name="q" value="${esc(q)}" placeholder="Model, team or product"></label><label>Category<select name="category"><option value="">All categories</option>${[['apparel','Apparel'],['shoes','Footwear'],['training-gear','Equipment']].map(([v,l])=>`<option value="${v}" ${v===section?'selected':''}>${l}</option>`).join('')}</select></label><label>Sort<select name="sort">${[['','Featured'],['price-asc','Price: low to high'],['price-desc','Price: high to low']].map(([v,l])=>`<option value="${v}" ${v===(query.sort||'')?'selected':''}>${l}</option>`).join('')}</select></label><button>Apply</button></form><p>${products.length.toLocaleString('en-US')} products · Page ${page} of ${pages}</p><div class="sports-grid">${cards||'<p>No matching products. Try another search.</p>'}</div><nav class="sports-pagination" aria-label="Product pages">${page>1?`<a rel="prev" href="${esc(pageLink(page-1))}">← Previous</a>`:''}${page<pages?`<a rel="next" href="${esc(pageLink(page+1))}">Next →</a>`:''}</nav>`;
  const canonical = base+(page>1?'?page='+page:'');
  return shell(title,'Shop sports apparel, footwear and training equipment at Athletonic.',canonical,content,{'@context':'https://schema.org','@type':'CollectionPage',name:title,url:origin+canonical,mainEntity:{'@type':'ItemList',itemListElement:shown.map((p,i)=>({'@type':'ListItem',position:(page-1)*48+i+1,name:p.name,url:origin+p.url}))}});
}

function sportsStorefront(req,res) {
  const query = req.query || {};
  const collection=String(query.collection||'');const handle=String(query.handle||'');
  const oldPath='/sports/'+collection+(handle?'/'+handle:'');
  const redirected=sportsLegacyPath(oldPath);
  if(redirected){res.statusCode=308;res.setHeader('Location',redirected);res.end();return;}
  let product = query.sports_id ? sportsById.get(resolveSportsProductId(String(query.sports_id))) : handle ? sportsByPath.get('/sports/'+collection+'/'+handle) : null;
  if(query.sports_id && product) {res.statusCode=308;res.setHeader('Location',product.url);res.end();return;}
  const body = (handle || query.sports_id) ? product && productPage(product) : collectionPage(collection,query);
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if(!body){res.statusCode=404;res.setHeader('X-Robots-Tag','noindex');res.end(pageShell({title:'Product Not Found',description:'This sports product is no longer available on Athletonic.',canonical:'/sports',schema:{'@context':'https://schema.org','@type':'WebPage',name:'Product Not Found'},content:'<section class="sports-not-found" style="max-width:640px;margin:48px auto;text-align:center;padding:0 16px"><h1>Product not found</h1><p>This item may have moved or been retired.</p><p><a class="pdp-add-btn" style="display:inline-block;text-decoration:none;padding:12px 24px" href="/sports">Browse sports collections</a></p></section>'}));return;}
  res.setHeader('Cache-Control',require('./bfcm-2026-campaign').campaignCacheControl('public, s-maxage=3600, stale-while-revalidate=86400'));
  res.statusCode=200;res.end(body);
}
module.exports={sportsStorefront,productPage,collectionPage};
