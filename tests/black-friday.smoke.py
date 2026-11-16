"""Browser regression checks. Requires Python Playwright and /usr/bin/chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "label price/label-price.js"
STYLE = ROOT / "label price/label-price.css"


def load(page, html, variants=None):
    page.evaluate("window.KeraphoBlackFriday?.destroy()")
    page.set_content(html)
    page.evaluate("v => { window.Static = {SQUARESPACE_CONTEXT: {product: {variants: v}}}; }", variants or [])
    page.add_style_tag(path=str(STYLE))
    page.add_script_tag(path=str(SCRIPT))


def wait_price(page, expected, scope=".kbf-display--detail"):
    page.wait_for_function(
        "([s,t]) => document.querySelector(s+' .kbf-price')?.textContent === t",
        arg=[scope, expected],
    )


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/chromium", headless=True,
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    requests = []
    page.on("request", lambda request: requests.append(request.url))
    sale = {"attributes": {}, "onSale": True,
            "price": {"decimalValue": "65.90"},
            "salePrice": {"value": 5490, "fractionalDigits": 2}}
    load(page, '''<div class="ProductItem-details" hidden></div>
      <div class="ProductItem-details"><div class="product-price">confezione
      <span class="visually-hidden">Sale Price:</span>54,90 €
      <span class="visually-hidden">Original Price:</span><span class="original-price">65,90 €</span></div>
      <div class="ag-product-unit-price">Al m²: 24,30 €</div>
      <table id="extractor"><tbody><tr><td>Non modificare</td></tr></tbody></table></div>''', [sale])
    table = page.locator("#extractor").evaluate("el => el.outerHTML")
    native = page.locator(".product-price").evaluate("el => el.outerHTML")
    wait_price(page, "49,41 € / confezione")
    assert page.locator(".kbf-badge").inner_text() == "BLACK FRIDAY −10% EXTRA"
    assert "21,87" in page.locator(".kbf-unit-price").inner_text()
    for selector in [".kbf-price", ".kbf-unit-price"]:
        assert page.locator(selector).evaluate("el => getComputedStyle(el).fontSize") == "14px"
        assert page.locator(selector).evaluate("el => getComputedStyle(el).fontWeight") == "600"
    assert page.locator(".product-price").evaluate("el => el.nextElementSibling.className") == "ag-product-unit-price"
    assert page.locator("#extractor").evaluate("el => el.outerHTML") == table
    assert page.locator(".product-price").evaluate("el => el.outerHTML") == native
    print("PASS: real sale markup, hidden duplicate, units, native price/table preserved")

    load(page, '<div class="ProductItem-details"><div class="product-price">34,99 €</div></div>',
         [{"attributes": {}, "onSale": False, "price": {"decimalValue": "34.99"}, "salePrice": {"decimalValue": "12"}}])
    wait_price(page, "31,49 €")
    assert page.locator(".kbf-unit-price").count() == 0
    assert "EXTRA" not in page.locator(".kbf-badge").inner_text()
    print("PASS: simple object without units, inactive residual sale price ignored")

    variants = [
        {"attributes": {"Formato": "A"}, "onSale": False, "price": {"decimalValue": "100"}},
        {"attributes": {"Formato": "B"}, "onSale": True,
         "price": {"decimalValue": "100"}, "salePrice": {"decimalValue": "80"}},
    ]
    load(page, '''<div class="ProductItem-details"><div class="product-price">Da 80,00 €</div>
      <div class="product-variants"><select data-variant-option-name="Formato">
      <option value="">Scegli</option><option>A</option><option>B</option></select></div></div>''', variants)
    assert page.locator(".kbf-badge").inner_text() == "BLACK FRIDAY −10%"
    assert page.locator(".kbf-price").count() == 0
    page.select_option("select", "B")
    page.locator(".product-price").evaluate("el => el.innerHTML = '80,00 € <span class=original-price>100,00 €</span>'")
    wait_price(page, "72,00 €")
    assert "EXTRA" in page.locator(".kbf-badge").inner_text()
    page.select_option("select", "A")
    page.locator(".product-price").evaluate("el => el.textContent = '100,00 €'")
    wait_price(page, "90,00 €")
    assert "EXTRA" not in page.locator(".kbf-badge").inner_text()
    print("PASS: incomplete selection, mixed variants, sale selection and return to regular price")

    load(page, '''<div class="ProductList-item" id="regular"><div class="product-price">Da 100,00 €</div></div>
      <div class="ProductList-item on-sale" id="sale"><div class="product-price">confezione
      <span class="visually-hidden">Sale Price:</span>54,90 €
      <span class="original-price">65,90 €</span></div></div>''')
    assert page.locator("#regular .kbf-price").inner_text() == "Da 90,00 €"
    assert page.locator("#sale .kbf-price").inner_text() == "49,41 € / confezione"
    assert "EXTRA" in page.locator("#sale .kbf-badge").inner_text()
    page.evaluate('''() => {
      document.querySelector('#sale .product-price').insertAdjacentHTML('afterend',
      '<div class="ag-vengine-card-info"><div class="ag-vengine-card-price-mq">38,13 € / m²</div></div>');
      document.body.insertAdjacentHTML('beforeend',
      '<div class="ProductList-item" id="late"><div class="ProductList-item-price">25,00 €</div></div>');
    }''')
    page.wait_for_function("document.querySelector('#late .kbf-price')?.textContent === '22,50 €'")
    assert page.locator("#sale .kbf-unit-price").inner_text() == "Da circa 34,32 € / m²"
    for selector in ["#sale .kbf-price", "#sale .kbf-unit-price"]:
        assert page.locator(selector).evaluate("el => getComputedStyle(el).fontSize") == "14px"
        assert page.locator(selector).evaluate("el => getComputedStyle(el).fontWeight") == "600"
    assert page.locator("#sale .kbf-display").evaluate("el => getComputedStyle(el).marginLeft") == "10px"
    assert page.locator("#sale .ag-vengine-card-info").evaluate("el => el.nextElementSibling.classList.contains('kbf-display')")
    page.add_script_tag(path=str(SCRIPT))
    assert page.locator(".kbf-display").count() == 3
    page.locator("#late").evaluate("el => el.remove()")
    page.evaluate("window.KeraphoBlackFriday.refresh()")
    assert page.locator(".kbf-display").count() == 2
    page.evaluate("window.KeraphoBlackFriday.destroy()")
    assert page.locator(".kbf-display").count() == 0
    assert page.locator(".product-price").count() == 2
    assert page.locator(".ag-vengine-card-info").count() == 1
    print("PASS: catalog prices, EXTRA, asynchronous V Card/cards, duplicate load and cleanup")

    assert not errors, errors
    assert not requests, requests
    page.set_viewport_size({"width": 375, "height": 812})
    load(page, '<div class="ProductItem-details"><div class="product-price">1.195,00 €</div></div>')
    expected = page.evaluate("new Intl.NumberFormat('it-IT', {style:'currency',currency:'EUR'}).format(1075.5)")
    wait_price(page, expected)
    assert page.locator(".kbf-price").evaluate("el => getComputedStyle(el).fontSize") == "14px"
    assert page.locator(".kbf-price").evaluate("el => getComputedStyle(el).fontWeight") == "600"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.evaluate("window.KeraphoBlackFriday.destroy()")
    page.evaluate("window.KeraphoBlackFridayConfig = {enabled:false}")
    page.add_script_tag(path=str(SCRIPT))
    assert page.locator(".kbf-display").count() == 0
    assert not page.evaluate("Boolean(window.KeraphoBlackFriday)")
    assert not errors, errors
    assert not requests, requests
    browser.close()
    print("PASS: mobile layout and thousands parsing; no network requests or browser errors")
