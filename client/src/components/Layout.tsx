import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X, Phone, MessageCircle, ChevronUp, ChevronDown } from "lucide-react";
import { submitInquiry } from "@/lib/inquiry";
import { analyticsPageLocation, trackGenerateLead } from "@/lib/conversions";
import { productCategoryRoutes, serviceRoutes } from "@/lib/landingPages";

/**
 * HLS Security — Sentinel Noir Design System
 * Layout: Sticky transparent navigation with scroll-shrink behavior
 * Dark theme with bold red accent (#CC0000)
 */

const navLinks = [
  { label: "Home", href: "/" },
  { label: "Products", href: "/products" },
  { label: "Services", href: "/services" },
  { label: "Solutions", href: "/solutions" },
  { label: "Contact", href: "/contact" },
];

const productNavLinks = productCategoryRoutes.map(({ name, landing }) => [
  name === "Security Alarm System" || name.endsWith("Systems") ? name : `${name} Systems`,
  `/products/${landing.slug}`,
] as const);

const serviceNavLinks = serviceRoutes.map(({ title, landing }) => [
  title,
  `/services/${landing.slug}`,
] as const);

const dropdownNavLabels = ["Products", "Services"] as const;
type DropdownNavLabel = (typeof dropdownNavLabels)[number];

function isDropdownNavLabel(label: string): label is DropdownNavLabel {
  return dropdownNavLabels.includes(label as DropdownNavLabel);
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<DropdownNavLabel | null>(null);
  const [mobileExpandedMenu, setMobileExpandedMenu] = useState<DropdownNavLabel | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterSubmitted, setNewsletterSubmitted] = useState(false);
  const [newsletterLoading, setNewsletterLoading] = useState(false);
  const [newsletterError, setNewsletterError] = useState("");
  const newsletterSubmissionLock = useRef(false);
  const navigationRef = useRef<HTMLElement>(null);
  const [location] = useLocation();

  const handleNewsletterSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) { event.currentTarget.reportValidity(); return; }
    if (newsletterLoading || newsletterSubmitted || newsletterSubmissionLock.current) return;
    newsletterSubmissionLock.current = true;
    setNewsletterLoading(true);
    setNewsletterError("");
    const submissionToken = {};
    const leadContext = { formName: "Newsletter Subscription", formType: "General Inquiry" as const, pageLocation: analyticsPageLocation() };

    try {
      await submitInquiry({
        formName: "Newsletter Subscription",
        pageUrl: window.location.href,
        fields: { Email: newsletterEmail },
      });
      trackGenerateLead(leadContext, submissionToken);
      setNewsletterLoading(false);
      setNewsletterSubmitted(true);
    } catch {
      newsletterSubmissionLock.current = false;
      setNewsletterLoading(false);
      setNewsletterError(
        "Unable to subscribe at this time. Please try again or contact us directly.",
      );
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 40);
      setShowScrollTop(window.scrollY > 600);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setOpenMenu(null);
    setMobileExpandedMenu(null);
    if (window.location.hash === "#inquiry") {
      const frame = window.requestAnimationFrame(() => {
        document.getElementById("inquiry")?.scrollIntoView();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    window.scrollTo(0, 0);
  }, [location]);

  useEffect(() => {
    if (!openMenu && !mobileExpandedMenu && !mobileOpen) return;

    const handleNavigationKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setMobileExpandedMenu(null);
        setMobileOpen(false);
      }
    };

    document.addEventListener("keydown", handleNavigationKeyDown);
    return () => document.removeEventListener("keydown", handleNavigationKeyDown);
  }, [openMenu, mobileExpandedMenu, mobileOpen]);

  useEffect(() => {
    if (!openMenu) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (!navigationRef.current?.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [openMenu]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Navigation */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? "bg-[#0B0B0B]/90 backdrop-blur-xl py-3 shadow-lg shadow-black/50"
            : "bg-transparent py-5"
        }`}
      >
        <nav ref={navigationRef} className="container flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center group">
            <img
              src="/images/logo/hls-logo.png"
              alt="HLS Security"
              className="h-12 w-auto transition-transform group-hover:scale-105"
            />
          </Link>

          {/* Desktop Menu */}
          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) => {
              if (isDropdownNavLabel(link.label)) {
                const menuLabel = link.label;
                const menuItems = menuLabel === "Products" ? productNavLinks : serviceNavLinks;
                const isOpen = openMenu === menuLabel;
                const toggleId = `${menuLabel.toLowerCase()}-menu`;

                return (
                  <div
                    key={link.href}
                    className="relative group"
                    onMouseEnter={() => setOpenMenu(menuLabel)}
                    onMouseLeave={() => setOpenMenu(null)}
                    onFocus={() => setOpenMenu(menuLabel)}
                  >
                    <div className="flex items-center gap-1">
                      <Link
                        href={link.href}
                        className={`text-sm font-heading font-medium transition-colors duration-200 relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0B] ${location.startsWith(link.href) ? "text-[#CC0000]" : "text-gray-300 hover:text-white"}`}
                      >
                        {link.label}
                        <span className={`absolute -bottom-1 left-0 h-0.5 bg-[#CC0000] transition-all duration-300 ${location.startsWith(link.href) ? "w-full" : "w-0 group-hover:w-full"}`} />
                      </Link>
                      <button
                        type="button"
                        aria-label={`${isOpen ? "Collapse" : "Expand"} ${link.label} menu`}
                        aria-controls={toggleId}
                        aria-expanded={isOpen}
                        onClick={() => setOpenMenu(isOpen ? null : menuLabel)}
                        className="rounded p-1 text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0B]"
                      >
                        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                      </button>
                    </div>
                    {isOpen && (
                      <div className="absolute top-full left-1/2 w-64 -translate-x-1/2 pt-4">
                        <div id={toggleId} className="rounded-xl border border-white/10 bg-[#0B0B0B]/95 p-3 shadow-2xl backdrop-blur-xl">
                          <Link href={link.href} className="block rounded-lg px-3 py-2 text-sm font-semibold text-white hover:bg-white/5 hover:text-[#CC0000] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000]">
                            {link.label} Overview
                          </Link>
                          {menuItems.map(([label, href]) => (
                            <Link key={href} href={href} className="block rounded-lg px-3 py-2 text-sm text-gray-400 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000]">
                              {label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link key={link.href} href={link.href} className={`text-sm font-heading font-medium transition-colors duration-200 relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0B] ${location === link.href ? "text-[#CC0000]" : "text-gray-300 hover:text-white"}`}>
                  {link.label}<span className={`absolute -bottom-1 left-0 h-0.5 bg-[#CC0000] transition-all duration-300 ${location === link.href ? "w-full" : "w-0 group-hover:w-full"}`} />
                </Link>
              );
            })}
          </div>

          {/* CTA Button */}
          <div className="hidden lg:block">
            <a
              href="/contact#inquiry"
              className="btn-gradient inline-flex items-center px-5 py-2.5 rounded-lg text-white text-sm font-heading font-semibold"
            >
              Get a Quote
            </a>
          </div>

          {/* Mobile Menu Button */}
          <button
            className="lg:hidden text-white p-2"
            onClick={() => setMobileOpen((isOpen) => !isOpen)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </nav>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div id="mobile-navigation" className="lg:hidden absolute top-full left-0 right-0 max-h-[calc(100vh-5rem)] overflow-y-auto border-t border-white/10 bg-[#0B0B0B]/95 backdrop-blur-xl">
            <div className="container py-6 flex flex-col gap-4">
              {navLinks.map((link) => {
                if (isDropdownNavLabel(link.label)) {
                  const menuLabel = link.label;
                  const menuItems = menuLabel === "Products" ? productNavLinks : serviceNavLinks;
                  const isExpanded = mobileExpandedMenu === menuLabel;
                  const toggleId = `mobile-${menuLabel.toLowerCase()}-menu`;

                  return (
                    <div key={link.href} className="border-b border-white/10 pb-3">
                      <div className="flex items-center justify-between gap-3">
                        <Link href={link.href} className={`text-base font-heading font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000] ${location.startsWith(link.href) ? "text-[#CC0000]" : "text-gray-300 hover:text-white"}`}>
                          {link.label}
                        </Link>
                        <button
                          type="button"
                          aria-label={`${isExpanded ? "Collapse" : "Expand"} ${link.label} menu`}
                          aria-controls={toggleId}
                          aria-expanded={isExpanded}
                          onClick={() => setMobileExpandedMenu(isExpanded ? null : menuLabel)}
                          className="rounded p-2 text-gray-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000]"
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
                        </button>
                      </div>
                      {isExpanded && (
                        <div id={toggleId} className="mt-3 flex flex-col gap-3 pl-3">
                          <Link href={link.href} className="text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000]">{link.label} Overview</Link>
                          {menuItems.map(([label, href]) => <Link key={href} href={href} className="text-sm text-gray-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000]">{label}</Link>)}
                        </div>
                      )}
                    </div>
                  );
                }

                return <Link key={link.href} href={link.href} className={`text-base font-heading font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CC0000] ${location === link.href ? "text-[#CC0000]" : "text-gray-300 hover:text-white"}`}>{link.label}</Link>;
              })}
              <a
                href="/contact#inquiry"
                className="btn-gradient inline-flex items-center justify-center px-5 py-3 rounded-lg text-white text-sm font-heading font-semibold mt-2"
              >
                Get a Quote
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 pt-20">{children}</main>

      {/* Footer */}
      <footer className="bg-[#0B0B0B] border-t border-white/5 pt-16 pb-8">
        <div className="container">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 mb-12">
            {/* Brand */}
            <div className="lg:col-span-2">
              <Link href="/" className="inline-block mb-4">
                <img
                  src="/images/logo/hls-logo.png"
                  alt="HLS Security"
                  className="h-14 w-auto"
                />
              </Link>
              <p className="text-gray-400 text-sm leading-relaxed max-w-sm mb-6">
                Complete electronic security solutions backed by professional 24/7 monitoring and rapid armed response. Protecting what matters most — for homes, businesses, and enterprises.
              </p>
              <div className="flex gap-3">
                {["Facebook", "Twitter", "LinkedIn", "Instagram"].map((social) => (
                  <a
                    key={social}
                    href="#"
                    className="w-10 h-10 rounded-lg glass flex items-center justify-center text-gray-400 hover:text-[#CC0000] hover:border-[#CC0000]/30 transition-all duration-200 text-xs font-medium"
                    aria-label={social}
                  >
                    {social[0]}
                  </a>
                ))}
              </div>
            </div>

            {/* Quick Links */}
            <div>
              <h4 className="font-display text-sm font-semibold text-white uppercase tracking-wider mb-4">Quick Links</h4>
              <ul className="space-y-3">
                {navLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-gray-400 hover:text-[#CC0000] transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Services */}
            <div>
              <h4 className="font-display text-sm font-semibold text-white uppercase tracking-wider mb-4">Services</h4>
              <ul className="space-y-3">
                {serviceNavLinks.map(([service, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-gray-400 hover:text-[#CC0000] transition-colors">
                      {service}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contact */}
            <div>
              <h4 className="font-display text-sm font-semibold text-white uppercase tracking-wider mb-4">Contact</h4>
              <ul className="space-y-3 text-sm text-gray-400">
                <li>042-111-457-911</li>
                <li>info@hls-corp.com</li>
                <li>73 Munir Road Lahore Cantt.</li>
                <li>Business Hours: 9:00 - 6:00</li>
                <li className="pt-2">
                  <a href="/contact" className="text-[#CC0000] hover:text-[#E60000] font-medium">
                    Emergency Contact →
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* Newsletter */}
          <div className="glass rounded-xl p-6 mb-8 flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <h4 className="font-display text-lg font-semibold text-white mb-1">Stay Security-Informed</h4>
              <p className="text-sm text-gray-400">Get security tips, threat alerts, and HLS updates.</p>
            </div>
            <form onSubmit={handleNewsletterSubmit} data-tracking-form-name="Newsletter Subscription" data-tracking-form-type="General Inquiry" data-tracking-handler="inquiry" className="flex gap-2 w-full md:w-auto">
              <input
                name="email"
                type="email"
                required
                value={newsletterEmail}
                onChange={event => setNewsletterEmail(event.target.value)}
                placeholder="Enter your email"
                className="flex-1 md:w-64 bg-white/5 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#CC0000]/50"
              />
              <button
                type="submit"
                disabled={newsletterLoading || newsletterSubmitted}
                className="btn-gradient px-5 py-2.5 rounded-lg text-white text-sm font-heading font-semibold whitespace-nowrap disabled:opacity-70"
              >
                {newsletterLoading
                  ? "Submitting..."
                  : newsletterSubmitted
                    ? "Subscribed"
                    : "Subscribe"}
              </button>
            </form>
          </div>
          {newsletterError && (
            <p role="alert" className="-mt-5 mb-8 text-sm text-red-400 text-right">
              {newsletterError}
            </p>
          )}

          {/* Bottom Bar */}
          <div className="border-t border-white/5 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-xs text-gray-500">© 2026 HLS Security. All rights reserved.</p>
            <div className="flex gap-6">
              <a href="#" className="text-xs text-gray-500 hover:text-[#CC0000] transition-colors">Privacy Policy</a>
              <a href="#" className="text-xs text-gray-500 hover:text-[#CC0000] transition-colors">Terms of Service</a>
              <a href="#" className="text-xs text-gray-500 hover:text-[#CC0000] transition-colors">Cookie Policy</a>
            </div>
          </div>
        </div>
      </footer>

      {/* Floating Contact Buttons */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col gap-3">
        {showScrollTop && (
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="w-12 h-12 rounded-full glass-strong flex items-center justify-center text-white hover:text-[#CC0000] hover:border-[#CC0000]/30 transition-all duration-200"
            aria-label="Scroll to top"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
        )}
        <a
          href="https://wa.me/923001457911"
          target="_blank"
          rel="noopener noreferrer"
          data-tracking-location="Floating Button"
          data-tracking-source="floating_button"
          className="w-12 h-12 rounded-full bg-[#25D366] flex items-center justify-center text-white shadow-lg shadow-[#25D366]/30 hover:scale-110 transition-transform duration-200"
          aria-label="WhatsApp"
        >
          <MessageCircle className="w-5 h-5" />
        </a>
        <a
          href="tel:042111457911"
          data-tracking-location="Floating Button"
          className="w-12 h-12 rounded-full btn-gradient flex items-center justify-center text-white shadow-lg shadow-[#CC0000]/30 hover:scale-110 transition-transform duration-200"
          aria-label="Call us"
        >
          <Phone className="w-5 h-5" />
        </a>
      </div>
    </div>
  );
}
