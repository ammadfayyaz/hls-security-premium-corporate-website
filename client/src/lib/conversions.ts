import { trackGAEvent } from "@/lib/analytics";

export type LeadFormType =
  | "General Inquiry"
  | "Product Inquiry"
  | "Service Inquiry"
  | "Quote Request";

/** Do not send query strings, fragments, URL credentials, or form field values. */
export function analyticsPageLocation(href?: string): string {
  try {
    const url = new URL(href ?? window.location.href);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

const completedSubmissions = new WeakSet<object>();

/** Call only after the existing backend confirms success, using one token per attempt. */
export function trackGenerateLead(
  context: { formName: string; formType: LeadFormType; pageLocation: string },
  submissionToken: object
) {
  if (typeof window === "undefined" || completedSubmissions.has(submissionToken)) return;
  const payload = {
    event: "generate_lead",
    form_name: context.formName,
    form_type: context.formType,
    page_location: analyticsPageLocation(context.pageLocation),
  };
  const runtime = window as Window & {
    dataLayer?: unknown[];
    __HLS_TRACKING__?: { mode?: string };
  };
  try {
    // Queue the actual success event even if the optional site config is missing.
    // Reuse GTM's array and push handler; never initialize another tag/container.
    runtime.dataLayer = runtime.dataLayer || [];
    runtime.dataLayer.push(payload);
    completedSubmissions.add(submissionToken);
    // Preserve the site's supported direct-GA4 mode without a second GTM event.
    if (runtime.__HLS_TRACKING__?.mode === "direct") {
      trackGAEvent("generate_lead", {
        form_name: payload.form_name,
        form_type: payload.form_type,
        page_location: payload.page_location,
      });
    }
  } catch {
    // A tracking failure must not turn an accepted inquiry into a form error.
  }
}

export function contactLinkKind(href: string): "whatsapp" | "phone" | null {
  if (/^tel:/i.test(href)) return "phone";
  if (/^whatsapp:\/\/send(?:[/?]|$)/i.test(href)) return "whatsapp";
  try {
    const url = new URL(href);
    if (!/^https?:$/.test(url.protocol)) return null;
    return [
      "wa.me",
      "www.wa.me",
      "api.whatsapp.com",
      "web.whatsapp.com",
      "whatsapp.com",
      "www.whatsapp.com",
    ].includes(url.hostname.toLowerCase())
      ? "whatsapp"
      : null;
  } catch {
    return null;
  }
}

/** Also used by the existing WhatsApp-only quote form's imperative window.open. */
export function trackWhatsAppInteraction(
  buttonLocation: string,
  source?: string,
  productName?: string
) {
  trackGAEvent("whatsapp_click", {
    button_location: buttonLocation,
    page_location: analyticsPageLocation(),
    source,
    product_name: productName,
  });
}

function buttonLocation(link: Element): string {
  const explicit = link.getAttribute("data-tracking-location");
  if (explicit) return explicit;
  if (link.closest("header")) return "Header";
  if (link.closest("footer")) return "Footer";
  if (link.closest('[role="dialog"]')) return "Modal";
  const path = window.location.pathname;
  if (path.startsWith("/products")) return "Product Page";
  if (path.startsWith("/services")) return "Service Page";
  if (path.startsWith("/contact")) return "Contact Page";
  if (path.startsWith("/solutions")) return "Solutions Page";
  return path === "/" ? "Homepage" : "Page Content";
}

let activeDocument: Document | undefined;
let subscribers = 0;
const seenClicks = new WeakSet<Event>();

function onContactClick(event: MouseEvent) {
  // Primary/touch/keyboard activation is click; middle activation is auxclick only.
  if (
    (event.type === "click" && event.button !== 0) ||
    (event.type === "auxclick" && event.button !== 1) ||
    seenClicks.has(event)
  )
    return;
  const target = event.target;
  const element =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  const link = element?.closest("a[href]");
  if (!link) return;
  const kind = contactLinkKind(link.getAttribute("href") ?? "");
  if (!kind) return;
  seenClicks.add(event);
  const location = buttonLocation(link);
  if (kind === "whatsapp") {
    trackWhatsAppInteraction(
      location,
      link.getAttribute("data-tracking-source") ?? undefined,
      link.getAttribute("data-tracking-product") ?? undefined
    );
  } else {
    trackGAEvent("phone_click", {
      button_location: location,
      page_location: analyticsPageLocation(),
    });
  }
  // Never cancel navigation, modify destinations, or wait for analytics delivery.
}

/** One capture listener catches current, future, mobile, and portal links across SPA routes. */
export function installContactClickTracking(): () => void {
  if (typeof document === "undefined") return () => {};
  if (!activeDocument) {
    activeDocument = document;
    activeDocument.addEventListener("click", onContactClick, true);
    activeDocument.addEventListener("auxclick", onContactClick, true);
  }
  subscribers += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    subscribers -= 1;
    if (subscribers === 0 && activeDocument) {
      activeDocument.removeEventListener("click", onContactClick, true);
      activeDocument.removeEventListener("auxclick", onContactClick, true);
      activeDocument = undefined;
    }
  };
}
