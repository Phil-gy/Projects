"""Short-lived Chromium worker. No application credentials or persistent browser profile."""
import sys
import time
import re
from urllib.parse import urlsplit

from app.browser_proxy import public_browser_proxy
from app.http_service import MAX_BYTES, public_target, WebsiteHTTPError
from app.browser_request_policy import browser_request_allowed

INSTAGRAM_READY = r"""() => {
  const texts = [...document.querySelectorAll('meta[property="og:description"], meta[name="description"], .Caption, [data-testid="post-caption"]')].map(node => node.content || node.textContent || "");
  return texts.some(text => /(?:zutaten|ingredients)/i.test(text) && /(?:zubereitung|instructions|method|preparation|directions)/i.test(text));
}"""


RECIPE_READY = r"""() => {
  const containsRecipe = (value) => {
    if (Array.isArray(value)) return value.some(containsRecipe);
    if (!value || typeof value !== 'object') return false;
    const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
    if (types.some((type) => typeof type === 'string' && /(?:^|[/#])Recipe$/i.test(type)))
      return Boolean(value.recipeIngredient?.length && value.recipeInstructions?.length);
    return Object.values(value).some(containsRecipe);
  };
  return [...document.querySelectorAll('script[type="application/ld+json"]')].some((script) => {
    try { return containsRecipe(JSON.parse(script.textContent)); } catch { return false; }
  }) || (document.querySelector('[itemprop="recipeIngredient"]') &&
         document.querySelector('[itemprop="recipeInstructions"]'));
}"""


def render_recipe_page(url):
    # Lazy import keeps normal imports and application startup working without Chromium.
    from playwright.sync_api import sync_playwright, TimeoutError as BrowserTimeout

    public_target(url)
    deadline = time.monotonic() + 31
    instagram = (urlsplit(url).hostname or "").lower() in {"instagram.com", "www.instagram.com", "m.instagram.com"}
    with public_browser_proxy() as proxy, sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            headless=True,
            chromium_sandbox=True,
            proxy={"server": proxy, "bypass": "<-loopback>"},
            timeout=10000,
            args=[
                "--disable-quic",
                "--disable-background-networking",
                "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
                "--proxy-bypass-list=<-loopback>",
                "--disable-dev-shm-usage",
            ],
        )
        try:
            context = browser.new_context(
                locale="de-DE", viewport={"width": 1280, "height": 900},
                accept_downloads=False, service_workers="block", ignore_https_errors=False,
            )
            requests = 0

            def restrict_request(route):
                nonlocal requests
                requests += 1
                request = route.request
                if not browser_request_allowed(request, url, requests):
                    route.abort()
                else:
                    # The loopback proxy validates and pins every actual outbound connection.
                    route.continue_()

            context.route("**/*", restrict_request)
            context.route_web_socket("**/*", lambda route: route.close())
            page = context.new_page()
            context.on("page", lambda popup: popup.close())
            page.on("dialog", lambda dialog: dialog.dismiss())
            page.set_default_timeout(5000)
            try:
                response = page.goto(url, wait_until="domcontentloaded", timeout=min(15000, max(1, int((deadline - time.monotonic()) * 1000))))
            except BrowserTimeout:
                # Slow third-party scripts need not hide recipe data already in the document.
                response = None
            if response and response.status in {401, 429}:
                raise WebsiteHTTPError(response.status)
            if instagram and (urlsplit(page.url).hostname or "").lower() in {"instagram.com", "www.instagram.com", "m.instagram.com"}:
                # This is the ordinary public cookie choice, never a login or CAPTCHA.
                decline = page.get_by_role("button", name=re.compile(r"^(?:Optionale Cookies ablehnen|Decline optional cookies|Reject optional cookies|Only allow essential cookies)$", re.I))
                if decline.count():
                    try:
                        decline.first.click(timeout=1200)
                    except BrowserTimeout:
                        pass
            try:
                # Wait for dynamically inserted recipe data, not advertisements/network-idle.
                page.wait_for_function(INSTAGRAM_READY if instagram else RECIPE_READY, timeout=min(9000 if instagram else 6000, max(1, int((deadline - time.monotonic()) * 1000))))
            except BrowserTimeout:
                pass
            public_target(page.url)
            if response and response.status >= 400 and not page.locator('script[type="application/ld+json"]').count():
                raise WebsiteHTTPError(response.status)
            html = page.content()
            if len(html.encode("utf-8")) > MAX_BYTES:
                raise ValueError("The recipe page exceeds the 5 MB limit.")
            return html
        finally:
            browser.close()


if __name__ == "__main__":
    try:
        content = render_recipe_page(sys.argv[1])
        sys.stdout.buffer.write(content.encode("utf-8"))
    except WebsiteHTTPError as error:
        raise SystemExit(4 if error.status_code == 429 else 5 if error.status_code == 401 else 1)
    except Exception as error:
        # Report categories only, without URLs, cookies or raw browser diagnostics.
        message = str(error).lower()
        if isinstance(error, ImportError) or "executable doesn't exist" in message:
            raise SystemExit(2)
        if "sandbox" in message or "namespace" in message or "operation not permitted" in message:
            raise SystemExit(6)
        raise SystemExit(1)
