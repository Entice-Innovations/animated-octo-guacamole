import logo from "@/assets/brand/logo1.png";

function Footer() {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <footer className="footer">
      <div className="footer-container">
        <div className="footer-brand">
          <a href="#home" className="footer-logo">
            <img src={logo} alt="Infinity Pixel Studios" />
          </a>

          <p>
            We capture authentic emotions, beautiful details, and unforgettable
            moments — turning your story into timeless memories.
          </p>

          <div className="footer-socials">
            <a
              href="https://www.instagram.com/infinitypixel_studios/"
              target="_blank"
              rel="noreferrer"
            >
              Instagram
            </a>

            <a href="#">Facebook</a>

            <a
              href="https://wa.me/918925056981"
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp
            </a>
          </div>
        </div>

        <div className="footer-column">
          <span className="footer-column-title">EXPLORE</span>
          <a href="#home">Home</a>
          <a href="#about">About</a>
          <a href="#services">Services</a>
          <a href="#gallery">Gallery</a>
          <a href="#contact">Contact</a>
        </div>

        <div className="footer-column">
          <span className="footer-column-title">SERVICES</span>
          <a href="#services">Wedding Photography</a>
          <a href="#services">Engagements</a>
          <a href="#services">Maternity</a>
          <a href="#services">Events & Celebrations</a>
          <a href="#contact">Enquire Now</a>
        </div>

        <div className="footer-column footer-contact">
          <span className="footer-column-title">GET IN TOUCH</span>
          <a href="tel:+918925056981">+91 89250 56981</a>
          <a href="mailto:infinitypixelngl@gmail.com">
            infinitypixelngl@gmail.com
          </a>

          <p>
            Chidambara Nagar, Kottar,
            <br />
            Nagercoil, Tamil Nadu 629002
          </p>
        </div>
      </div>

      <div className="footer-bottom">
        <p>
          © {new Date().getFullYear()} Infinity Pixel Studios. All rights
          reserved.
        </p>

        <button
          className="footer-top-button"
          onClick={scrollToTop}
          type="button"
        >
          BACK TO TOP
          <span>↑</span>
        </button>
      </div>

      <div className="footer-company">
        <span>WEBSITE BY</span>

        <a
          href="https://enticeinnovations.com/"
          target="_blank"
          rel="noreferrer"
        >
          Entice Innovations
          <span>↗</span>
        </a>
      </div>

      {/* FLOATING BACK TO TOP */}
      <button
        className="floating-top-button"
        onClick={scrollToTop}
        type="button"
        aria-label="Back to top"
      >
        ↑
      </button>

      {/* FLOATING WHATSAPP */}
      <a
        href="https://wa.me/918925056981"
        className="footer-whatsapp"
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
      >
        <svg
          viewBox="0 0 24 24"
          width="29"
          height="29"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.34 4.97L2 22l5.25-1.38a9.9 9.9 0 0 0 4.78 1.22h.01c5.46 0 9.91-4.45 9.91-9.91A9.86 9.86 0 0 0 19.05 4.9 9.84 9.84 0 0 0 12.04 2Zm0 18.16h-.01a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.4c0-4.55 3.7-8.25 8.25-8.25a8.2 8.2 0 0 1 5.83 2.42 8.2 8.2 0 0 1 2.41 5.84c0 4.55-3.7 8.24-8.25 8.24Zm4.53-6.18c-.25-.12-1.47-.73-1.7-.81-.23-.08-.4-.12-.56.12-.17.25-.65.81-.8.98-.15.16-.3.19-.56.06-.25-.12-1.06-.39-2.02-1.24-.75-.67-1.25-1.5-1.4-1.75-.15-.25-.02-.39.11-.52.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.48-.4-.41-.56-.42h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.08s.9 2.42 1.02 2.59c.13.16 1.76 2.69 4.27 3.77.6.26 1.07.42 1.43.54.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.19.21-.58.21-1.08.15-1.19-.06-.1-.23-.16-.48-.29Z" />
        </svg>
      </a>
    </footer>
  );
}

export default Footer;
