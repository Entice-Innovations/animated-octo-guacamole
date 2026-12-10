import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  createInitialAgreement,
  formatDate,
  formatINR,
  getPayment,
  selectedTexts,
} from "../utils/agreementUtils";
// The popup shell (overlay, header, footer, buttons) is shared with the quotation popup.

import "../../../styles/pages/document/editor/AgreementEditor.css";

const EVENT_TYPES = [
  "Wedding",
  "Engagement",
  "Baby Shower",
  "Birthday",
  "Baptism",
  "Corporate",
];
const DEPOSIT_SHORTCUTS = [10, 20, 30, 50];

function Field({ id, label, note, wide, children }) {
  return (
    <div className={`qe-field ae-field ${wide ? "is-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {note && <small className="qe-field-note">{note}</small>}
    </div>
  );
}

function Section({ step, title, hint, children }) {
  return (
    <section className="ae-section">
      <header className="ae-section-head">
        <span className="ae-step">{step}</span>
        <div>
          <h3>{title}</h3>
          {hint && <p>{hint}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

/**
 * Props
 *  value       saved agreement details (object from createInitialAgreement)
 *  onChange    called with the cleaned details when the admin presses Save
 *  quotation   the saved quotation (fee, services, deliverables are read from it)
 *  customerName  used to pre-fill the client name
 */
function AgreementEditor({
  value,
  onChange,
  quotation = {},
  customerName = "",
}) {
  const [isOpen, setIsOpen] = useState(false);

  // Fallback is created once (lazy state init), so ids stay stable between renders.
  const [fallback] = useState(createInitialAgreement);
  const saved = value || fallback;

  const [draft, setDraft] = useState(saved);

  const isDirty = useMemo(
    () => isOpen && JSON.stringify(draft) !== JSON.stringify(saved),
    [isOpen, draft, saved],
  );

  const openModal = () => {
    setDraft({
      ...saved,
      clientName: saved.clientName || customerName || "",
    });
    setIsOpen(true);
  };

  const requestClose = () => {
    if (
      isDirty &&
      !window.confirm("You have unsaved changes. Close without saving?")
    ) {
      return;
    }
    setIsOpen(false);
  };

  // Keep the latest close handler available to the Escape listener.
  // This effect must stay above the Escape effect so it runs first.
  const closeRef = useRef(requestClose);
  useEffect(() => {
    closeRef.current = requestClose;
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === "Escape") closeRef.current();
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const set = (field) => (event) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));

  const handleSave = () => {
    const trimmed = Object.fromEntries(
      Object.entries(draft).map(([key, val]) => [
        key,
        typeof val === "string" ? val.trim() : val,
      ]),
    );

    onChange(trimmed);
    setIsOpen(false);
  };

  const payment = getPayment(quotation, draft);
  const services = selectedTexts(quotation.services);
  const deliverables = selectedTexts(quotation.deliverables);

  const setDepositPercent = (percent) =>
    setDraft((current) => ({
      ...current,
      depositAmount: String(Math.round((payment.total * percent) / 100)),
    }));

  const savedHasDetails = Boolean(
    saved.clientAddress || saved.clientPhone || saved.eventDate,
  );

  const missing = [];
  if (!draft.clientAddress.trim()) missing.push("client address");
  if (!draft.clientPhone.trim()) missing.push("phone");
  if (!draft.eventDate) missing.push("event date");
  if (!payment.total) missing.push("quotation price");

  return (
    <>
      {/* Launcher */}
      <button
        type="button"
        className={`open-quotation-button ${savedHasDetails ? "is-saved" : ""}`}
        onClick={openModal}
      >
        <span className="open-quotation-icon" aria-hidden="true">
          {savedHasDetails ? "✎" : "+"}
        </span>

        <span className="open-quotation-text">
          {savedHasDetails ? "Edit Agreement Details" : "Add Agreement Details"}

          {savedHasDetails && (
            <small>
              {saved.clientName || customerName || "Client"}
              {saved.eventDate ? ` · ${formatDate(saved.eventDate)}` : ""}
            </small>
          )}
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            className="quotation-modal-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isDirty) {
                setIsOpen(false);
              }
            }}
          >
            <div
              className="quotation-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="agreement-modal-title"
            >
              <div className="quotation-modal-header">
                <div>
                  <span className="qe-eyebrow">AGREEMENT CREATOR</span>
                  <h2 id="agreement-modal-title">Agreement Details</h2>
                </div>

                <button
                  type="button"
                  className="quotation-modal-close"
                  onClick={requestClose}
                  aria-label="Close agreement form"
                >
                  &times;
                </button>
              </div>

              <div className="quotation-modal-body">
                {/* 1. CLIENT */}
                <Section
                  step="1"
                  title="Client"
                  hint="Who the agreement is with."
                >
                  <div className="ae-grid">
                    <Field id="ag-client-name" label="Client name">
                      <input
                        id="ag-client-name"
                        type="text"
                        value={draft.clientName}
                        onChange={set("clientName")}
                        placeholder="e.g. Rajitha"
                      />
                    </Field>

                    <Field id="ag-agreement-date" label="Agreement date">
                      <input
                        id="ag-agreement-date"
                        type="date"
                        value={draft.agreementDate}
                        onChange={set("agreementDate")}
                      />
                    </Field>

                    <Field
                      id="ag-client-address"
                      label="Client address"
                      wide
                      note="Printed in the first paragraph of the agreement."
                    >
                      <textarea
                        id="ag-client-address"
                        rows={2}
                        value={draft.clientAddress}
                        onChange={set("clientAddress")}
                        placeholder="Door no., street, area, city"
                      />
                    </Field>

                    <Field id="ag-client-phone" label="Client telephone">
                      <input
                        id="ag-client-phone"
                        type="tel"
                        value={draft.clientPhone}
                        onChange={set("clientPhone")}
                        placeholder="+91 98765 43210"
                      />
                    </Field>

                    <Field id="ag-client-email" label="Client email (optional)">
                      <input
                        id="ag-client-email"
                        type="email"
                        value={draft.clientEmail}
                        onChange={set("clientEmail")}
                        placeholder="name@example.com"
                      />
                    </Field>
                  </div>
                </Section>

                {/* 2. EVENT */}
                <Section step="2" title="Event" hint="Date, timings and venue.">
                  <div className="ae-grid">
                    <Field id="ag-event-type" label="Event type">
                      <input
                        id="ag-event-type"
                        type="text"
                        list="ag-event-types"
                        value={draft.eventType}
                        onChange={set("eventType")}
                        placeholder="Wedding"
                      />
                      <datalist id="ag-event-types">
                        {EVENT_TYPES.map((type) => (
                          <option key={type} value={type} />
                        ))}
                      </datalist>
                    </Field>

                    <Field id="ag-event-date" label="Event date">
                      <input
                        id="ag-event-date"
                        type="date"
                        value={draft.eventDate}
                        onChange={set("eventDate")}
                      />
                    </Field>

                    <Field id="ag-start-time" label="Start time">
                      <input
                        id="ag-start-time"
                        type="time"
                        value={draft.startTime}
                        onChange={set("startTime")}
                      />
                    </Field>

                    <Field id="ag-start-location" label="Start location">
                      <input
                        id="ag-start-location"
                        type="text"
                        value={draft.startLocation}
                        onChange={set("startLocation")}
                        placeholder="e.g. Anakaputhur"
                      />
                    </Field>

                    <Field
                      id="ag-ceremony"
                      label="Ceremony time & location"
                      note="Type NIL if there is none."
                    >
                      <input
                        id="ag-ceremony"
                        type="text"
                        value={draft.ceremony}
                        onChange={set("ceremony")}
                        placeholder="e.g. 10:30AM @ Church name"
                      />
                    </Field>

                    <Field
                      id="ag-event-duration"
                      label="Event time & location"
                      note="For example: Half day, Full day."
                    >
                      <input
                        id="ag-event-duration"
                        type="text"
                        value={draft.eventDuration}
                        onChange={set("eventDuration")}
                        placeholder="Half day"
                      />
                    </Field>

                    <Field id="ag-end-time" label="End time">
                      <input
                        id="ag-end-time"
                        type="text"
                        value={draft.endTime}
                        onChange={set("endTime")}
                        placeholder="e.g. 02:00PM or Half day"
                      />
                    </Field>
                  </div>
                </Section>

                {/* 3. CONTACTS */}
                <Section
                  step="3"
                  title="Wedding day contacts"
                  hint="Two extra people the photographer can call on the day (optional)."
                >
                  <div className="ae-grid">
                    <Field id="ag-c1-name" label="Contact 1 name">
                      <input
                        id="ag-c1-name"
                        type="text"
                        value={draft.contact1Name}
                        onChange={set("contact1Name")}
                      />
                    </Field>

                    <Field id="ag-c1-phone" label="Contact 1 telephone">
                      <input
                        id="ag-c1-phone"
                        type="tel"
                        value={draft.contact1Phone}
                        onChange={set("contact1Phone")}
                      />
                    </Field>

                    <Field id="ag-c2-name" label="Contact 2 name">
                      <input
                        id="ag-c2-name"
                        type="text"
                        value={draft.contact2Name}
                        onChange={set("contact2Name")}
                      />
                    </Field>

                    <Field id="ag-c2-phone" label="Contact 2 telephone">
                      <input
                        id="ag-c2-phone"
                        type="tel"
                        value={draft.contact2Phone}
                        onChange={set("contact2Phone")}
                      />
                    </Field>
                  </div>
                </Section>

                {/* 4. PAYMENT */}
                <Section
                  step="4"
                  title="Payment"
                  hint="The total fee comes from the quotation. Choose the deposit and the balance is worked out for you."
                >
                  <div className="ae-payment">
                    <div className="ae-payment-total">
                      <span>Total fee (from quotation)</span>
                      <strong>
                        {payment.total ? formatINR(payment.total) : "Not set"}
                      </strong>
                      {!payment.total && (
                        <small>Set the price in the quotation first.</small>
                      )}
                    </div>

                    <div className="ae-payment-deposit">
                      <Field
                        id="ag-deposit"
                        label="Non-refundable deposit (₹)"
                        note={
                          payment.depositTooHigh
                            ? "Deposit is more than the total fee, so it will be capped."
                            : payment.total && payment.deposit
                              ? `${payment.depositPercent}% of the total`
                              : "Amount paid when the agreement is signed"
                        }
                      >
                        <div className="qe-money">
                          <span aria-hidden="true">₹</span>
                          <input
                            id="ag-deposit"
                            type="number"
                            min="0"
                            inputMode="numeric"
                            value={draft.depositAmount}
                            onChange={set("depositAmount")}
                            placeholder="0"
                          />
                        </div>
                      </Field>

                      {payment.total > 0 && (
                        <div className="ae-chips" aria-label="Quick deposit">
                          {DEPOSIT_SHORTCUTS.map((percent) => (
                            <button
                              key={percent}
                              type="button"
                              className="ae-chip"
                              onClick={() => setDepositPercent(percent)}
                            >
                              {percent}%
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="ae-payment-balance">
                      <span>Balance due on day of event</span>
                      <strong>
                        {payment.total ? formatINR(payment.balance) : "—"}
                      </strong>
                      {payment.total > 0 && (
                        <small>{payment.balancePercent}% of the total</small>
                      )}
                    </div>
                  </div>

                  <div className="ae-grid ae-grid-single">
                    <Field
                      id="ag-album-payment"
                      label="Payment upon album printing (optional)"
                      note="Leave empty to print “-”."
                    >
                      <input
                        id="ag-album-payment"
                        type="text"
                        value={draft.albumPayment}
                        onChange={set("albumPayment")}
                        placeholder="e.g. ₹5,000/- Only"
                      />
                    </Field>
                  </div>
                </Section>

                {/* 5. FROM QUOTATION */}
                <Section
                  step="5"
                  title="Included from the quotation"
                  hint="Read-only. Change these in the quotation and they update here."
                >
                  <div className="ae-included">
                    <div>
                      <h4>Services ({services.length})</h4>
                      {services.length ? (
                        <ul>
                          {services.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="ae-none">None selected yet.</p>
                      )}
                    </div>

                    <div>
                      <h4>Deliverables ({deliverables.length})</h4>
                      {deliverables.length ? (
                        <ul>
                          {deliverables.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="ae-none">None selected yet.</p>
                      )}
                    </div>
                  </div>
                </Section>

                {/* STUDIO */}
                <Section
                  step="6"
                  title="Studio"
                  hint="Printed as the studio address in the first paragraph."
                >
                  <div className="ae-grid ae-grid-single">
                    <Field id="ag-studio-address" label="Studio address">
                      <input
                        id="ag-studio-address"
                        type="text"
                        value={draft.studioAddress}
                        onChange={set("studioAddress")}
                      />
                    </Field>
                  </div>
                </Section>
              </div>

              <div className="quotation-editor-footer">
                <div className="qe-summary" aria-live="polite">
                  <strong>
                    {draft.clientName || customerName || "Client"}
                    {draft.eventDate ? ` · ${formatDate(draft.eventDate)}` : ""}
                  </strong>

                  <span>
                    {payment.total
                      ? `Fee ${formatINR(payment.total)} · Deposit ${formatINR(
                          payment.deposit,
                        )} · Balance ${formatINR(payment.balance)}`
                      : "No quotation price yet"}
                  </span>

                  {missing.length > 0 && (
                    <em>Still missing: {missing.join(", ")}</em>
                  )}
                </div>

                <div className="qe-actions">
                  <button
                    type="button"
                    className="quotation-cancel-button"
                    onClick={requestClose}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="quotation-save-button"
                    onClick={handleSave}
                  >
                    Save Details
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export default AgreementEditor;
