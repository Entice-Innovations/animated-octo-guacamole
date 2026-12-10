import { LOGO_DARK, SIGNATURE } from "../assets/agreementAssets";
import {
  STUDIO,
  formatAmountOnly,
  formatDate,
  formatTime,
  getPayment,
  selectedTexts,
} from "../utils/agreementUtils";
import "../../../styles/pages/document/templates/AgreementTemplate.css";

const TOTAL_PAGES = 3;

/* Fixed legal wording, copied from the current agreement. */
const TERMS = [
  {
    num: "4.1.",
    text: "The Client agrees to provide a meal for the Photographer if the Photographer’s attendance is required for greater than five (5) hours.",
  },
  {
    num: "4.2.",
    text: "The Client agrees to give/have someone give the Photographer sufficient warning of key events at the wedding to give the Photographer time to prepare (i.e., bouquet toss, cake cutting, speeches, etc.)",
  },
  {
    num: "4.3.",
    text: "The Photographer will endeavour to get photographs of as many guests as possible, which may be limited by guests’ cooperation in having their photo taken.",
  },
  {
    num: "4.4.",
    text: "The Client agrees that the Photographer shall be given precedence in taking photographs over guests with cell phone cameras and other devices.",
  },
  {
    num: "4.5.",
    text: "The Client acknowledges the Photographer may be limited in scope by rules of the location of the ceremony and/or reception. (i.e., flash photography may not be allowed within the venue that you have booked).",
  },
  {
    num: "4.6.",
    text: "The Photographer cannot be held responsible for lack of photographs or poor quality of photographs if guests are interfering with the Photographer’s work.",
  },
];

function Row({ label, children }) {
  const empty = children === undefined || children === null || children === "";

  return (
    <div className="ag-row">
      <span className="ag-row-label">{label}</span>
      <span className={`ag-row-value ${empty ? "is-empty" : ""}`}>
        {empty ? "-" : children}
      </span>
    </div>
  );
}

function Footer({ page, eventType }) {
  return (
    <>
      <div className="ag-footer">
        <span>INFINITY PIXEL STUDIOS © &nbsp;- {eventType} Contract</span>
        <span>
          Page {page} of {TOTAL_PAGES}
        </span>
      </div>
      <div className="ag-footer-rule" />
    </>
  );
}

function AgreementTemplate({ agreement = {}, quotation = {}, customerName }) {
  const clientName = agreement.clientName || customerName || "Client Name";
  const eventType = (agreement.eventType || "Wedding").trim();
  const studioAddress = agreement.studioAddress || STUDIO.address;

  const payment = getPayment(quotation, agreement);
  const services = selectedTexts(quotation.services);
  const deliverables = selectedTexts(quotation.deliverables);

  const startTime = formatTime(agreement.startTime);
  const startPlace = [startTime, agreement.startLocation]
    .filter(Boolean)
    .join(" @ ");

  const contactLine = [agreement.clientPhone, agreement.clientEmail]
    .filter(Boolean)
    .join("  |  ");

  const agreementDate = formatDate(agreement.agreementDate);

  return (
    <div className="ag-document">
      {/* ============ PAGE 1 ============ */}
      <section className="ag-page">
        <img
          className="ag-logo-top"
          src={LOGO_DARK}
          alt="Infinity Pixel Studios"
        />

        <h1 className="ag-title">
          <span className="ag-title-type">{eventType}</span> PHOTOGRAPHY
          CONTRACT
        </h1>

        <p className="ag-paragraph ag-intro">
          This {eventType} Photography Contract is entered into{" "}
          <b>{agreementDate}</b>, by and between <b>{clientName}</b>, with an
          address of <b>{agreement.clientAddress || "—"}</b> and{" "}
          <b>{STUDIO.name}</b>, with an address of <b>{studioAddress}</b>.
        </p>

        {/* 1. EVENT */}
        <div className="ag-section">
          <div className="ag-heading">
            <span className="ag-num">1.</span>
            <b>Event Date &amp; Description.</b>
          </div>

          <div className="ag-rows ag-rows-event">
            <Row label="Event Date:">{formatDate(agreement.eventDate)}</Row>
            <Row label="Start Time & Location:">{startPlace}</Row>
            <Row label="Ceremony Time & Location:">{agreement.ceremony}</Row>
            <Row label="Event Time & Location:">{agreement.eventDuration}</Row>
            <Row label="End Time:">{agreement.endTime}</Row>
          </div>

          {services.length > 0 && (
            <p className="ag-note">
              Services Included: <b>{services.join(", ")}</b>
            </p>
          )}

          <p className="ag-note">
            Additional Information and/or Services Requested:{" "}
            {deliverables.length ? deliverables.join(", ") : "-"}
          </p>
        </div>

        {/* 2. CONTACT */}
        <div className="ag-section">
          <div className="ag-heading">
            <span className="ag-num">2.</span>
            <b>Contact Information.</b>
          </div>

          <div className="ag-rows ag-rows-wide">
            <Row label="Client Telephone Number & Email:">{contactLine}</Row>
            <Row label="Wedding Day Additional Contact 1 Name:">
              {agreement.contact1Name}
            </Row>
            <Row label="Wedding Day Additional Contact 1 Telephone Number:">
              {agreement.contact1Phone}
            </Row>
            <Row label="Wedding Day Additional Contact 2 Name:">
              {agreement.contact2Name}
            </Row>
            <Row label="Wedding Day Additional Contact 2 Telephone Number:">
              {agreement.contact2Phone}
            </Row>
          </div>
        </div>

        {/* 3. PAYMENT */}
        <div className="ag-section">
          <div className="ag-heading">
            <span className="ag-num">3.</span>
            <b>Payment.</b> The Parties agree to the following Payment and
            Payment Terms:
          </div>

          <div className="ag-rows ag-rows-wide">
            <Row label="Total Fee for Services:">
              {payment.total ? formatAmountOnly(payment.total) : ""}
            </Row>
            <Row label="Non-Refundable Deposit @ Execution of Agreement:">
              {payment.deposit
                ? `${formatAmountOnly(payment.deposit)}${
                    payment.total ? `  (${payment.depositPercent}%)` : ""
                  }`
                : ""}
            </Row>
            <Row label="Balance Due on Day of Event:">
              {payment.total
                ? `${formatAmountOnly(payment.balance)}  (${
                    payment.balancePercent
                  }%)`
                : ""}
            </Row>
            <Row label="Payment upon album Printing:">
              {agreement.albumPayment}
            </Row>
          </div>
        </div>

        <Footer page={1} eventType={eventType} />
      </section>

      {/* ============ PAGE 2 ============ */}
      <section className="ag-page">
        <div className="ag-section ag-section-first">
          <div className="ag-heading">
            <span className="ag-num">4.</span>
            <b>Additional Terms and Conditions.</b>
          </div>
        </div>

        <div className="ag-terms">
          {TERMS.map((term) => (
            <p className="ag-paragraph ag-term" key={term.num}>
              <span className="ag-term-num">{term.num}</span>
              {term.text}
            </p>
          ))}
        </div>

        <p className="ag-paragraph ag-clause">
          <span className="ag-num">5.</span>
          <b>Copyright.</b> The Photographer shall maintain the copyright of all
          photographs. The Photographer grants the Client permission to make
          copies of the images for personal use by the Client and the Client’s
          family and friends. Sale, publication, or any other commercial use is
          specifically prohibited without the prior written consent of the
          Photographer.
        </p>

        <div className="ag-clause">
          <span className="ag-num">6.</span>
          <p className="ag-paragraph ag-clause-line">
            <b>Cancellation.</b>
          </p>
          <p className="ag-paragraph ag-clause-line">
            <b>By Client.</b> The Client may cancel this Agreement at any time
            prior to the event. Upon cancellation, the Client will be entitled
            to a refund of any monies paid, except for the non-refundable
            deposit.
          </p>
          <p className="ag-paragraph ag-clause-line">
            <b>By Photographer.</b> The Photographer may cancel this Agreement
            at any time prior to the event. If the Photographer cancels, the
            Photographer must provide a suitable, replacement photographer,
            subject to the Client’s approval, which shall be obtained in
            writing. In the alternative, the Photographer shall refund all
            monies previously paid by the Client, including the non-refundable
            deposit. In the event the Photographer finds a suitable replacement
            photographer, the Photographer shall forward all monies already paid
            by the Client to the replacement photographer
          </p>
        </div>

        <p className="ag-paragraph ag-clause">
          <span className="ag-num">7.</span>
          <b>Governing Law and Jurisdiction.</b> The Parties agree that this
          Contract shall be governed by the State and/or Country in which the
          wedding will be held.
        </p>

        <p className="ag-paragraph ag-clause">
          <span className="ag-num">8.</span>
          <b>Entire Agreement.</b> The Parties acknowledge and agree that this
          Contract represents the entire agreement between the Parties. In the
          event that the Parties desire to change, add, or otherwise modify any
          terms, they shall do so in writing to be signed by both Parties.
        </p>

        <p className="ag-paragraph ag-closing">
          The Parties agree to the terms and conditions set forth above as
          demonstrated by their signatures as follows:
        </p>

        <Footer page={2} eventType={eventType} />
      </section>

      {/* ============ PAGE 3 ============ */}
      <section className="ag-page">
        <div className="ag-sign-block ag-sign-client">
          <h2>Client</h2>
          <div className="ag-sign-row">
            <span>Signed:</span>
            <span />
          </div>
          <div className="ag-sign-row">
            <span>Name:</span>
            <b>{clientName}</b>
          </div>
          <div className="ag-sign-row">
            <span>Date:</span>
            <b>{agreementDate}</b>
          </div>
        </div>

        <div className="ag-sign-block ag-sign-studio">
          <h2>Photographer</h2>
          <div className="ag-sign-row">
            <span>Signed:</span>
            <span className="ag-signature-cell">
              <img src={SIGNATURE} alt="Photographer signature" />
            </span>
          </div>
          <div className="ag-sign-row">
            <span>Name:</span>
            <b>{STUDIO.name}</b>
          </div>
          <div className="ag-sign-row">
            <span>Date:</span>
            <b>{agreementDate}</b>
          </div>
        </div>

        <img className="ag-logo-bottom" src={LOGO_DARK} alt="" />

        <Footer page={3} eventType={eventType} />
      </section>
    </div>
  );
}

export default AgreementTemplate;
