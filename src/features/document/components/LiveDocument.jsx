import { useEffect, useRef, useState } from "react";

import InvoiceTemplate from "../templates/InvoiceTemplate";
import QuotationTemplate from "../templates/QuotationTemplate";
import AgreementTemplate from "../templates/AgreementTemplate";
import {
  A4_W,
  A4_H,
  buildDocProps,
  buildInvoiceData,
  makePdf,
  withCurrentDetails,
} from "../utils/liveDocumentUtils";

// Save as: src/features/document/components/LiveDocument.jsx
// Used by the customer dashboard AND the admin customer details page.

const DOC_LABELS = {
  INVOICE: "Invoice",
  QUOTATION: "Quotation",
  AGREEMENT: "Agreement",
};

// Gold buttons (matches the studio theme colour #B08D57).
const GOLD = "#B08D57";

const goldButtonStyle = (disabled = false) => ({
  background: GOLD,
  color: "#ffffff",
  border: `1px solid ${GOLD}`,
  borderRadius: 8,
  padding: "10px 20px",
  fontWeight: 600,
  letterSpacing: "0.03em",
  cursor: disabled ? "not-allowed" : "pointer",
  opacity: disabled ? 0.7 : 1,
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
});

// Props:
//   customer  - the full customer record (needs project, payment,
//               quotation, agreement) from GET /customers/:id
//   type      - "INVOICE" | "QUOTATION" | "AGREEMENT"
//   sharedAt  - the shared document's sharedAt value
//   snapshot  - optional frozen copy of the customer taken at share time
//               (from snapshotCustomer). When given, it is shown instead
//               of the live customer record.
//   onBack    - called by the Back button
//   classes   - optional CSS class names, so the admin page can use its own
//               styles: { section, button, error }
function LiveDocument({
  customer,
  type,
  sharedAt,
  snapshot,
  onBack,
  showHeading = true,
  classes = {},
}) {
  const sectionClass = classes.section ?? "portal-section";
  const buttonClass = classes.button ?? "dashboard-action";
  const errorClass = classes.error ?? "payment-error-message";

  const wrapRef = useRef(null);
  const pageRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [pageHeight, setPageHeight] = useState(A4_H);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const docType = String(type || "").toUpperCase();
  const validType = Boolean(DOC_LABELS[docType]);
  // The admin's content (quotation items, agreement terms) comes from the
  // copy taken at share time. The customer's details and payments are always
  // current. Documents shared before snapshots existed have no copy, so they
  // use the live record.
  const source = snapshot ? withCurrentDetails(snapshot, customer) : customer;
  const doc = buildDocProps(source, sharedAt);

  // Scale the A4 page down to fit small screens (view only; the PDF is
  // always full size).
  useEffect(() => {
    const wrap = wrapRef.current;
    const page = pageRef.current;
    if (!wrap || !page) return undefined;

    const update = () => {
      setScale(Math.min(1, wrap.clientWidth / A4_W));
      setPageHeight(page.scrollHeight);
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    ro.observe(page);
    return () => ro.disconnect();
  }, [validType]);

  // READ ONLY: nothing on the page can be typed into.
  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;

    page.querySelectorAll("input, textarea, select, button").forEach((el) => {
      el.disabled = true;
      if ("readOnly" in el) el.readOnly = true;
      el.tabIndex = -1;
    });

    page.querySelectorAll("[contenteditable]").forEach((el) => {
      el.setAttribute("contenteditable", "false");
    });
  });

  const handleDownload = async () => {
    try {
      setBusy(true);
      setError("");
      const pdf = await makePdf(pageRef.current);
      const safe = (source.name || "customer").replace(/[^a-z0-9]/gi, "_");
      pdf.save(`${docType.toLowerCase()}_${safe}.pdf`);
    } catch (err) {
      console.error(err);
      setError("Unable to create the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!validType) {
    return (
      <section className={sectionClass}>
        <div className={errorClass} role="alert">
          This document cannot be displayed.
        </div>
        <button
          type="button"
          className={buttonClass}
          style={goldButtonStyle()}
          onClick={onBack}
        >
          ← Back
        </button>
      </section>
    );
  }

  return (
    <section className={sectionClass}>
      {showHeading && (
        <div className="section-heading">
          <span className="section-eyebrow">
            {DOC_LABELS[docType].toUpperCase()}
          </span>
          <h2>
            Your <em>{DOC_LABELS[docType].toLowerCase()}.</em>
          </h2>
        </div>
      )}

      <div
        style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}
      >
        <button
          type="button"
          className={buttonClass}
          style={goldButtonStyle()}
          onClick={onBack}
        >
          ← Back
        </button>

        <button
          type="button"
          className={buttonClass}
          style={goldButtonStyle(busy)}
          onClick={handleDownload}
          disabled={busy}
        >
          {busy ? "Preparing PDF..." : "Download PDF"} <span>↓</span>
        </button>
      </div>

      {error && (
        <div className={errorClass} role="alert">
          {error}
        </div>
      )}

      <div
        ref={wrapRef}
        style={{
          width: "100%",
          background: "#e5e7eb",
          padding: "16px 0",
          borderRadius: 8,
        }}
      >
        <div
          data-pdf-fix
          style={{
            width: A4_W * scale,
            height: pageHeight * scale,
            margin: "0 auto",
            overflow: "hidden",
          }}
        >
          <div
            data-pdf-fix
            style={{
              width: A4_W,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            <div
              ref={pageRef}
              onContextMenu={(event) => event.preventDefault()}
              style={{
                width: A4_W,
                minHeight: A4_H,
                background: "#fff",
                boxSizing: "border-box",
                overflow: "hidden",
                // View only: no clicks, no focus, no editing.
                pointerEvents: "none",
                userSelect: "none",
              }}
            >
              {docType === "INVOICE" && (
                <InvoiceTemplate
                  data={buildInvoiceData(doc.data, source.payment)}
                />
              )}

              {docType === "QUOTATION" && (
                <QuotationTemplate
                  data={{
                    ...doc.data,
                    ...doc.quotationData,
                    projectAmount: doc.quotationData.quotationAmount,
                  }}
                />
              )}

              {docType === "AGREEMENT" && (
                <AgreementTemplate
                  data={{ ...doc.data, ...doc.agreement }}
                  agreement={doc.agreement}
                  quotation={doc.quotationItems}
                  customerName={source.name}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default LiveDocument;
