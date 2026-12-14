import { useEffect, useLayoutEffect, useRef, useState } from "react";
import logo from "@/assets/brand/logo1.png";
import "@/styles/components/navbar.css";

const links = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "services", label: "Services" },
  { id: "gallery", label: "Gallery" },
  { id: "contact", label: "Contact" },
];

function ArrowIcon() {
  return (
    <svg
      className="arrow-icon"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 10.5 10.5 3.5M5 3.5h5.5V9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState("home");
  const [hoverId, setHoverId] = useState(null);
  const [indicator, setIndicator] = useState({
    left: 0,
    width: 0,
    visible: false,
  });

  const linkRefs = useRef({});

  const closeMenu = () => setMenuOpen(false);

  /* Smooth scroll without adding # to the URL */
  const handleSectionClick = (event, id) => {
    event.preventDefault();

    const section = document.getElementById(id);
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );

    setActiveId(id);
    closeMenu();
  };

  /* Scrolled state (the bar always stays visible) */
  useEffect(() => {
    let ticking = false;

    const update = () => {
      setScrolled(window.scrollY > 24);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(update);
        ticking = true;
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* Highlight the link of the section currently in view */
  useEffect(() => {
    const sections = links
      .map((link) => document.getElementById(link.id))
      .filter(Boolean);

    if (!sections.length) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        });
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  /* Sliding highlight behind the desktop links */
  const targetId = hoverId ?? activeId;

  useLayoutEffect(() => {
    const place = () => {
      const el = linkRefs.current[targetId];
      if (!el || !el.offsetWidth) {
        setIndicator((prev) => ({ ...prev, visible: false }));
        return;
      }
      setIndicator({
        left: el.offsetLeft,
        width: el.offsetWidth,
        visible: true,
      });
    };

    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [targetId]);

  /* Escape closes the menu, desktop resize resets it */
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeMenu();
    };
    const onResize = () => {
      if (window.innerWidth > 900) closeMenu();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  /* Lock page scroll while the mobile menu is open */
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const headerClass = [
    "site-header",
    scrolled ? "is-scrolled" : "",
    menuOpen ? "is-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={headerClass}>
      {/* Dim backdrop behind the mobile menu */}
      <button
        type="button"
        className="nav-backdrop"
        aria-label="Close menu"
        tabIndex={-1}
        onClick={closeMenu}
      />

      <div className="navbar-shell">
        <div className="navbar">
          {/* Logo */}
          <a
            href="#home"
            className="navbar-logo"
            aria-label="Infinity Pixel Studios home"
            onClick={(event) => handleSectionClick(event, "home")}
          >
            <img src={logo} alt="Infinity Pixel Studios" />
          </a>

          {/* Desktop links */}
          <nav className="nav-links" aria-label="Main navigation">
            <span
              className="nav-indicator"
              aria-hidden="true"
              style={{
                width: indicator.width,
                transform: `translate(${indicator.left}px, -50%)`,
                opacity: indicator.visible ? 1 : 0,
              }}
            />
            {links.map((link) => (
              <a
                key={link.id}
                ref={(el) => {
                  linkRefs.current[link.id] = el;
                }}
                href={`#${link.id}`}
                className={activeId === link.id ? "is-active" : ""}
                aria-current={activeId === link.id ? "true" : undefined}
                onMouseEnter={() => setHoverId(link.id)}
                onMouseLeave={() => setHoverId(null)}
                onFocus={() => setHoverId(link.id)}
                onBlur={() => setHoverId(null)}
                onClick={(event) => handleSectionClick(event, link.id)}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Desktop actions */}
          <div className="nav-actions">
            <a href="/login" className="nav-login">
              Login
            </a>
            <a
              href="#contact"
              className="nav-book"
              onClick={(event) => handleSectionClick(event, "contact")}
            >
              Book now
              <ArrowIcon />
            </a>
          </div>

          {/* Mobile toggle */}
          <button
            className={`menu-toggle ${menuOpen ? "active" : ""}`}
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-panel"
            onClick={() => setMenuOpen((previous) => !previous)}
          >
            <span></span>
            <span></span>
          </button>
        </div>

        {/* Mobile panel (always mounted so it can animate out) */}
        <nav
          id="mobile-panel"
          className={`mobile-panel ${menuOpen ? "open" : ""}`}
          aria-label="Mobile navigation"
        >
          {links.map((link, index) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              style={{ "--i": index }}
              className={activeId === link.id ? "is-active" : ""}
              onClick={(event) => handleSectionClick(event, link.id)}
            >
              {link.label}
              <ArrowIcon />
            </a>
          ))}

          <a href="/login" style={{ "--i": links.length }} onClick={closeMenu}>
            Login
            <ArrowIcon />
          </a>

          <a
            href="#contact"
            className="mobile-book"
            style={{ "--i": links.length + 1 }}
            onClick={(event) => handleSectionClick(event, "contact")}
          >
            Book your date
          </a>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
