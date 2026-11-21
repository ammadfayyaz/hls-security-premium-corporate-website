import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyticsPageLocation,
  contactLinkKind,
  trackGenerateLead,
  trackWhatsAppInteraction,
} from "@/lib/conversions";

type TrackingRuntime = {
  __HLS_TRACKING__: {
    ga4MeasurementId: string;
    gtmContainerId: string;
    mode: "gtm";
  };
  dataLayer: unknown[];
  location: { href: string; pathname?: string };
};

const GTM_ID = "GTM-TEST1234";

function gtmRuntime(
  dataLayer: unknown[] = [],
  href = "https://hls.example/products?source=nav#details"
): TrackingRuntime {
  return {
    __HLS_TRACKING__: {
      ga4MeasurementId: "",
      gtmContainerId: GTM_ID,
      mode: "gtm",
    },
    dataLayer,
    location: {
      href,
      pathname: new URL(href).pathname,
    },
  };
}

function lastEvent(dataLayer: unknown[]) {
  return dataLayer.at(-1) as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("conversion analytics helpers", () => {
  it("strips query strings, fragments, and userinfo from page locations", () => {
    expect(
      analyticsPageLocation(
        "https://alice:secret@hls.example/contact?email=visitor%40example.com#form"
      )
    ).toBe("https://hls.example/contact");
  });

  it("dispatches generate_lead with the approved form fields and sanitized page location", () => {
    const dataLayer: unknown[] = [];
    vi.stubGlobal(
      "window",
      gtmRuntime(
        dataLayer,
        "https://hls.example/quote?email=private@example.com#success"
      )
    );

    trackGenerateLead(
      {
        formName: "Product Quote",
        formType: "Quote Request",
        pageLocation:
          "https://visitor:password@hls.example/quote?phone=%2B923001234567#success",
      },
      {}
    );

    expect(lastEvent(dataLayer)).toEqual({
      form_name: "Product Quote",
      form_type: "Quote Request",
      page_location: "https://hls.example/quote",
      event: "generate_lead",
    });
  });

  it("dispatches once for the same submission token and for both distinct tokens", () => {
    const dataLayer: unknown[] = [];
    vi.stubGlobal("window", gtmRuntime(dataLayer));
    const context = {
      formName: "General Contact",
      formType: "General Inquiry" as const,
      pageLocation: "https://hls.example/contact?from=hero#form",
    };
    const firstToken = {};
    const secondToken = {};

    trackGenerateLead(context, firstToken);
    trackGenerateLead(context, firstToken);
    trackGenerateLead(context, secondToken);

    expect(dataLayer).toHaveLength(2);
    expect(
      dataLayer.map(entry => (entry as Record<string, unknown>).event)
    ).toEqual(["generate_lead", "generate_lead"]);
  });

  it.each([
    undefined,
    { mode: "off", ga4MeasurementId: "", gtmContainerId: "" },
    { mode: "gtm", ga4MeasurementId: "", gtmContainerId: "INVALID" },
  ])("queues a confirmed Contact lead without valid optional runtime metadata: %j", config => {
    const dataLayer: unknown[] = [{ event: "gtm.js" }];
    const runtime = { dataLayer, __HLS_TRACKING__: config };
    vi.stubGlobal("window", runtime);
    trackGenerateLead({ formName: "Contact Page Form", formType: "General Inquiry", pageLocation: "https://hls.example/contact" }, {});
    expect(runtime.dataLayer).toBe(dataLayer);
    expect(dataLayer).toHaveLength(2);
    expect(lastEvent(dataLayer)).toEqual({ event: "generate_lead", form_name: "Contact Page Form", form_type: "General Inquiry", page_location: "https://hls.example/contact" });
  });

  it("creates only the missing queue and leaves existing queued events and GTM push handler intact", () => {
    const runtime: { dataLayer?: unknown[] } = {};
    vi.stubGlobal("window", runtime);
    const context = { formName: "Contact Page Form", formType: "General Inquiry" as const, pageLocation: "https://hls.example/contact" };
    trackGenerateLead(context, {});
    expect(runtime.dataLayer).toHaveLength(1);
    const queue = runtime.dataLayer!;
    const push = vi.spyOn(queue, "push");
    trackGenerateLead(context, {});
    expect(runtime.dataLayer).toBe(queue);
    expect(queue.push).toBe(push);
    expect(push).toHaveBeenCalledOnce();
    expect(queue).toHaveLength(2);
  });

  it("contains a tracking exception without consuming an unsuccessful queue attempt", () => {
    const queue: unknown[] = [];
    const push = vi.spyOn(queue, "push").mockImplementationOnce(() => { throw new Error("Broken third-party listener"); });
    vi.stubGlobal("window", { dataLayer: queue });
    const context = { formName: "Contact Page Form", formType: "General Inquiry" as const, pageLocation: "https://hls.example/contact" };
    const token = {};
    expect(() => trackGenerateLead(context, token)).not.toThrow();
    trackGenerateLead(context, token);
    trackGenerateLead(context, token);
    expect(push).toHaveBeenCalledTimes(2);
    expect(queue).toHaveLength(1);
  });

  it("preserves direct GA4 dispatch without a second plain generate_lead event", () => {
    const dataLayer: unknown[] = [];
    const gtag = vi.fn();
    vi.stubGlobal("window", { dataLayer, gtag, __HLS_TRACKING__: { mode: "direct", ga4MeasurementId: "G-ABCDEFGHIJ", gtmContainerId: "" } });
    const token = {};
    const context = { formName: "Contact Page Form", formType: "General Inquiry" as const, pageLocation: "https://hls.example/contact" };
    trackGenerateLead(context, token);
    trackGenerateLead(context, token);
    expect(dataLayer).toHaveLength(1);
    expect(gtag).toHaveBeenCalledOnce();
    expect(gtag).toHaveBeenCalledWith("event", "generate_lead", { form_name: "Contact Page Form", form_type: "General Inquiry", page_location: "https://hls.example/contact", send_to: "G-ABCDEFGHIJ" });
  });

  it("retains a configured dataLayer and tracking container instead of creating a second one", () => {
    const existingEvent = { event: "gtm.js", "gtm.start": 123 };
    const dataLayer: unknown[] = [existingEvent];
    const runtime = gtmRuntime(dataLayer);
    vi.stubGlobal("window", runtime);

    trackWhatsAppInteraction("Header", "header_cta", "Motion Detector");

    expect((window as unknown as TrackingRuntime).dataLayer).toBe(dataLayer);
    expect(dataLayer[0]).toBe(existingEvent);
    expect(dataLayer).toHaveLength(2);
    expect((window as unknown as TrackingRuntime).__HLS_TRACKING__).toBe(
      runtime.__HLS_TRACKING__
    );
    expect(runtime.__HLS_TRACKING__.gtmContainerId).toBe(GTM_ID);
  });

  it.each([
    "https://wa.me/923001234567",
    "https://www.wa.me/923001234567",
    "https://api.whatsapp.com/send?phone=923001234567",
    "https://web.whatsapp.com/send?phone=923001234567",
    "https://whatsapp.com/send?phone=923001234567",
    "https://www.whatsapp.com/send?phone=923001234567",
    "whatsapp://send?phone=923001234567",
    "WHATSAPP://SEND?phone=923001234567",
  ])("recognizes legitimate WhatsApp link %s", href => {
    expect(contactLinkKind(href)).toBe("whatsapp");
  });

  it.each([
    "https://evilwa.me/923001234567",
    "https://wa.me.evil.example/923001234567",
    "https://www.whatsapp.com.evil.example/send",
    "https://whatsapp.example/send",
    "https://whatsapp.com@evil.example/send",
    "javascript:window.open('https://wa.me')",
    "javascript://send?phone=923001234567",
  ])("rejects lookalike or executable contact link %s", href => {
    expect(contactLinkKind(href)).toBeNull();
  });

  it("recognizes tel links case-insensitively", () => {
    expect(contactLinkKind("TEL:+923001234567")).toBe("phone");
    expect(contactLinkKind("tEl:+923001234567;ext=4")).toBe("phone");
  });

  it("dispatches WhatsApp interactions with button, source, product, and sanitized location", () => {
    const dataLayer: unknown[] = [];
    vi.stubGlobal(
      "window",
      gtmRuntime(
        dataLayer,
        "https://hls.example/products?secret=1#motion-detector"
      )
    );

    trackWhatsAppInteraction("Product Card", "product_card", "Motion Detector");

    expect(lastEvent(dataLayer)).toEqual({
      source: "product_card",
      product_name: "Motion Detector",
      method: undefined,
      form_name: undefined,
      form_type: undefined,
      button_location: "Product Card",
      page_title: undefined,
      page_location: "https://hls.example/products",
      page_path: undefined,
      event: "whatsapp_click",
    });
  });

  it("does not interrupt UI code when the configured runtime throws", () => {
    const push = vi.fn(() => {
      throw new Error("dataLayer unavailable");
    });
    const dataLayer: unknown[] = [];
    Object.defineProperty(dataLayer, "push", { value: push });
    vi.stubGlobal("window", gtmRuntime(dataLayer));

    expect(() =>
      trackWhatsAppInteraction("Header", "header_cta", "Motion Detector")
    ).not.toThrow();
    expect(push).toHaveBeenCalledOnce();
  });

  it("is safe during SSR when window is absent", () => {
    vi.stubGlobal("window", undefined);

    expect(analyticsPageLocation()).toBe("");
    expect(() =>
      trackGenerateLead(
        {
          formName: "SSR Form",
          formType: "General Inquiry",
          pageLocation: "https://hls.example/contact?from=ssr#form",
        },
        {}
      )
    ).not.toThrow();
    expect(() => trackWhatsAppInteraction("Header")).not.toThrow();
  });
});
