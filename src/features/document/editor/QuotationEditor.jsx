import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../../../styles/pages/document/editor/QuotationEditor.css";

const defaultServices = [
  "Traditional Photography",
  "Traditional Videography",
  "Candid Photography",
  "Candid Videography",
  "Candid Videography x2",
  "Pre Wedding Shoot",
  "Pre & Post Wedding Shoot",
  "QR Photo Sharing",
  "Drone",
  "LED Wall",
  "Engagement Photo & Video",
];

const defaultDeliverables = [
  "Premium Box Synthetic Album - 80 Sheets",
  "Wooden Synthetic Album - 90 Sheets",
  "Couple Photos Magazine - 20 Sheets",
  "Engagement Album - 30 Sheets",
  "Pre Wedding Edited Photos & Videos",
  "Pre & Post Wedding Edited Photos & Videos",
  "Cinematic Highlights Video",
  "Event Edited Photos & Videos",
  "Photo Frames x4",
  "Photo Frames x6",
  "Polaroid Prints x10",
  "Wall Calendar x1",
  "Pendrive x1",
];

const createItems = (items) =>
  items.map((text, index) => ({
    id: `${Date.now()}-${index}-${Math.random()}`,
    text,
    selected: false,
  }));

// This function is also used by DocumentCreator.
// eslint-disable-next-line react-refresh/only-export-components
export const createInitialQuotation = () => ({
  description: "Wedding Photography & Videography",
  quotationAmount: "",
  services: createItems(defaultServices),
  deliverables: createItems(defaultDeliverables),
});

const SECTIONS = [
  {
    type: "services",
    title: "Services",
    singular: "service",
    hint: "What we will shoot and cover",
  },
  {
    type: "deliverables",
    title: "Deliverables",
    singular: "deliverable",
    hint: "What the customer will receive",
  },
];

const formatINR = (value) => {
  const amount = Number(value);

  if (!value || Number.isNaN(amount)) return "";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
};

const countSelected = (items = []) =>
  items.filter((item) => item.selected).length;

/* One column: Services or Deliverables */
function ItemPanel({
  section,
  items,
  onToggle,
  onText,
  onRemove,
  onAdd,
  onBulk,
}) {
  const [search, setSearch] = useState("");
  const [newText, setNewText] = useState("");

  const selected = countSelected(items);
  const query = search.trim().toLowerCase();

  const visible = query
    ? items.filter((item) => item.text.toLowerCase().includes(query))
    : items;

  const submitNew = () => {
    const text = newText.trim();

    if (!text) return;

    onAdd(text);
    setNewText("");
  };

  return (
    <div className="qe-panel">
      <div className="qe-panel-head">
        <div>
          <h3>{section.title}</h3>
          <p>{section.hint}</p>
        </div>

        <span className={`qe-badge ${selected ? "has-items" : ""}`}>
          {selected} of {items.length}
        </span>
      </div>

      <div className="qe-toolbar">
        <input
          type="search"
          className="qe-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`Search ${section.title.toLowerCase()}…`}
          aria-label={`Search ${section.title}`}
        />

        <button
          type="button"
          className="qe-link-button"
          onClick={() => onBulk(true, query)}
        >
          Select all
        </button>

        <button
          type="button"
          className="qe-link-button muted"
          onClick={() => onBulk(false, query)}
          disabled={!selected}
        >
          Clear
        </button>
      </div>

      <div className="qe-items" role="group" aria-label={section.title}>
        {visible.length === 0 && (
          <div className="qe-empty">
            {query
              ? `No ${section.title.toLowerCase()} match “${search}”.`
              : `No ${section.title.toLowerCase()} yet. Add one below.`}
          </div>
        )}

        {visible.map((item) => (
          <div
            key={item.id}
            className={`qe-item ${item.selected ? "is-selected" : ""}`}
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={item.selected}
              aria-label={`${item.selected ? "Remove" : "Include"} ${
                item.text || section.singular
              }`}
              className="qe-check"
              onClick={() => onToggle(item.id)}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3.5 8.5l3 3 6-7" />
              </svg>
            </button>

            <input
              type="text"
              className="qe-item-text"
              value={item.text}
              placeholder={`Enter ${section.singular}`}
              onChange={(event) => onText(item.id, event.target.value)}
              aria-label={`${section.singular} name`}
            />

            {item.custom && (
              <button
                type="button"
                className="qe-remove"
                onClick={() => onRemove(item.id)}
                aria-label={`Delete ${item.text || section.singular}`}
                title="Delete this custom item"
              >
                &times;
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="qe-add-row">
        <input
          type="text"
          value={newText}
          onChange={(event) => setNewText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitNew();
            }
          }}
          placeholder={`Add your own ${section.singular}…`}
          aria-label={`Add custom ${section.singular}`}
        />

        <button
          type="button"
          className="qe-add-button"
          onClick={submitNew}
          disabled={!newText.trim()}
        >
          + Add
        </button>
      </div>
    </div>
  );
}

/**
 * Props:
 * - value: saved quotation (null/undefined = new)
 * - onChange: called when quotation is saved or customer changes
 * - customerId: selected customer ID
 */
function QuotationEditor({ value, onChange, customerId }) {
  const [isOpen, setIsOpen] = useState(false);

  // Create the fallback quotation once using state.
  const [fallback, setFallback] = useState(createInitialQuotation);

  const saved = value || fallback;

  // Work on a draft: nothing changes until Save is pressed.
  const [draft, setDraft] = useState(saved);
  const [justSaved, setJustSaved] = useState(false);

  // Keep the latest callback without updating refs during rendering.
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Track customer changes.
  const lastCustomerRef = useRef(customerId);

  useEffect(() => {
    if (lastCustomerRef.current === customerId) return;

    lastCustomerRef.current = customerId;

    const fresh = createInitialQuotation();

    setFallback(fresh);
    setDraft(fresh);
    setJustSaved(false);
    setIsOpen(false);

    // Reset the parent's saved quotation too.
    if (onChangeRef.current) {
      onChangeRef.current(fresh);
    }
  }, [customerId]);

  const isDirty = isOpen && JSON.stringify(draft) !== JSON.stringify(saved);

  const openModal = () => {
    setDraft(saved);
    setJustSaved(false);
    setIsOpen(true);
  };

  const requestClose = useCallback(() => {
    if (
      isDirty &&
      !window.confirm("You have unsaved changes. Close without saving?")
    ) {
      return;
    }

    setIsOpen(false);
  }, [isDirty]);

  // Handle Escape key and prevent background scrolling.
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        requestClose();
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, requestClose]);

  const setField = (field, newValue) => {
    setDraft((current) => ({
      ...current,
      [field]: newValue,
    }));
  };

  const updateItems = (type, updater) => {
    setDraft((current) => ({
      ...current,
      [type]: updater(current[type]),
    }));
  };

  const toggleItem = (type, id) =>
    updateItems(type, (items) =>
      items.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item,
      ),
    );

  const setItemText = (type, id, text) =>
    updateItems(type, (items) =>
      items.map((item) => (item.id === id ? { ...item, text } : item)),
    );

  const removeItem = (type, id) =>
    updateItems(type, (items) => items.filter((item) => item.id !== id));

  const addItem = (type, text) =>
    updateItems(type, (items) => [
      ...items,
      {
        id: `${Date.now()}-${Math.random()}`,
        text,
        selected: true,
        custom: true,
      },
    ]);

  // Select all / clear, limited to the search results.
  const bulkSelect = (type, selected, query) =>
    updateItems(type, (items) =>
      items.map((item) =>
        !query || item.text.toLowerCase().includes(query)
          ? { ...item, selected }
          : item,
      ),
    );

  const handleSave = () => {
    // Remove blank rows before saving.
    const clean = {
      ...draft,
      services: draft.services.filter((item) => item.text.trim()),
      deliverables: draft.deliverables.filter((item) => item.text.trim()),
    };

    onChange(clean);
    setJustSaved(true);
    setIsOpen(false);
  };

  const draftServices = countSelected(draft.services);
  const draftDeliverables = countSelected(draft.deliverables);
  const draftTotal = draftServices + draftDeliverables;
  const amountLabel = formatINR(draft.quotationAmount);

  const savedServices = countSelected(saved.services);
  const savedDeliverables = countSelected(saved.deliverables);

  const hasSavedQuotation =
    savedServices + savedDeliverables > 0 || Number(saved.quotationAmount) > 0;

  const problems = [];

  if (!draft.quotationAmount) problems.push("price");
  if (draftServices === 0) problems.push("a service");
  if (draftDeliverables === 0) problems.push("a deliverable");

  return (
    <>
      {/* Launcher */}
      <button
        type="button"
        className={`open-quotation-button ${
          hasSavedQuotation ? "is-saved" : ""
        }`}
        onClick={openModal}
      >
        <span className="open-quotation-icon" aria-hidden="true">
          {hasSavedQuotation ? "✎" : "+"}
        </span>

        <span className="open-quotation-text">
          {hasSavedQuotation ? "Edit Quotation" : "Create Quotation"}

          {hasSavedQuotation && (
            <small>
              {savedServices} services · {savedDeliverables} deliverables
              {formatINR(saved.quotationAmount)
                ? ` · ${formatINR(saved.quotationAmount)}`
                : ""}
            </small>
          )}
        </span>
      </button>

      {/* Popup */}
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
              aria-labelledby="quotation-modal-title"
            >
              {/* Header */}
              <div className="quotation-modal-header">
                <div>
                  <span className="qe-eyebrow">QUOTATION CREATOR</span>
                  <h2 id="quotation-modal-title">Quotation Details</h2>
                </div>

                <button
                  type="button"
                  className="quotation-modal-close"
                  onClick={requestClose}
                  aria-label="Close quotation form"
                >
                  &times;
                </button>
              </div>

              {/* Scrollable body */}
              <div className="quotation-modal-body">
                <ol className="qe-steps">
                  <li>
                    <b>1</b> Describe &amp; price
                  </li>
                  <li>
                    <b>2</b> Tick what is included
                  </li>
                  <li>
                    <b>3</b> Save
                  </li>
                </ol>

                {/* Description + price */}
                <div className="qe-fields">
                  <div className="qe-field">
                    <label htmlFor="quotation-description">Description</label>

                    <input
                      id="quotation-description"
                      type="text"
                      value={draft.description}
                      onChange={(event) =>
                        setField("description", event.target.value)
                      }
                      placeholder="e.g. Wedding Photography & Videography"
                    />
                  </div>

                  <div className="qe-field">
                    <label htmlFor="quotation-amount">
                      Total quotation price
                    </label>

                    <div className="qe-money">
                      <span aria-hidden="true">₹</span>

                      <input
                        id="quotation-amount"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        value={draft.quotationAmount}
                        onChange={(event) =>
                          setField("quotationAmount", event.target.value)
                        }
                        placeholder="0"
                      />
                    </div>

                    <small className="qe-field-note">
                      {amountLabel
                        ? `Shown on the quotation as ${amountLabel}`
                        : "Enter the full amount for this customer"}
                    </small>
                  </div>
                </div>

                {/* Services and deliverables */}
                <div className="qe-lists">
                  {SECTIONS.map((section) => (
                    <ItemPanel
                      key={section.type}
                      section={section}
                      items={draft[section.type]}
                      onToggle={(id) => toggleItem(section.type, id)}
                      onText={(id, text) => setItemText(section.type, id, text)}
                      onRemove={(id) => removeItem(section.type, id)}
                      onAdd={(text) => addItem(section.type, text)}
                      onBulk={(selected, query) =>
                        bulkSelect(section.type, selected, query)
                      }
                    />
                  ))}
                </div>
              </div>

              {/* Sticky footer */}
              <div className="quotation-editor-footer">
                <div className="qe-summary" aria-live="polite">
                  <strong>
                    {draftTotal} item{draftTotal === 1 ? "" : "s"} selected
                  </strong>

                  <span>
                    {draftServices} services · {draftDeliverables} deliverables
                    {amountLabel ? ` · ${amountLabel}` : ""}
                  </span>

                  {problems.length > 0 && (
                    <em>Still missing: {problems.join(", ")}</em>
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
                    Save Quotation
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {justSaved && !isOpen && (
        <span className="qe-saved-note" role="status">
          ✓ Quotation saved
        </span>
      )}
    </>
  );
}

export default QuotationEditor;
