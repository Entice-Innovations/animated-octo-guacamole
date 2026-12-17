import { useCallback, useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

import "../../../styles/pages/DocumentCreator.css";

import { API_URL } from "@/services/adminService";

import InvoiceTemplate from "../../document/templates/InvoiceTemplate";
import QuotationTemplate from "../../document/templates/QuotationTemplate";
import AgreementTemplate from "../../document/templates/AgreementTemplate";

import QuotationEditor, {
  createInitialQuotation,
} from "../../document/editor/QuotationEditor";

// AgreementEditor sits next to QuotationEditor. If your file names or folders
// differ, adjust these two paths.
import AgreementEditor from "../../document/editor/AgreementEditor";
import { createInitialAgreement } from "../../document/utils/agreementUtils";
import {
  buildInvoiceData,
  snapshotCustomer,
} from "../../document/utils/liveDocumentUtils";

// Same server root that AdminDashboard uses (it calls "/api/..." on API_URL),
// so every admin request in this file goes to the same place.
const API_BASE_URL = `${String(API_URL || "").replace(/\/+$/, "")}/api`;

const DOCUMENT_TYPES = [
  { value: "AGREEMENT", label: "Agreement" },
  { value: "INVOICE", label: "Invoice" },
  { value: "QUOTATION", label: "Quotation" },
];

// Document types that can be downloaded as a PDF.
const PDF_SUPPORTED_TYPES = ["INVOICE", "QUOTATION", "AGREEMENT"];

// Minimum length for a password set by the admin.
const MIN_PASSWORD_LENGTH = 6;

// A4 at 96 DPI
const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;

// If content overflows A4 by less than this, shrink it to one page
// instead of adding a second page.
const SINGLE_PAGE_TOLERANCE_PX = 200;

// JPEG keeps the PDF far smaller than PNG. Pages are always painted on a
// white background first, so there is no transparency to lose.
const PDF_IMAGE_FORMAT = "JPEG";
const PDF_IMAGE_MIME = "image/jpeg";
const PDF_IMAGE_QUALITY = 0.92;

const emptyDocument = {
  customerId: "",
  customerName: "",
  clientId: "",
  projectName: "",
  projectType: "",
  eventDate: "",
  packageName: "",
  projectAmount: "",
  paidAmount: "",
  balanceAmount: "",
};

const emptyCustomerForm = {
  name: "",
  phone: "",
  email: "",
  password: "",
  confirmPassword: "",
  projectName: "",
  projectType: "",
  eventDate: "",
  packageName: "",
  projectAmount: "",
  paidAmount: "",
  balanceAmount: "",
};

// Fonts used by the templates. They must be loaded before html2canvas runs.
const DOCUMENT_FONTS = [
  '46px "Pinyon Script"',
  '15px "Open Sans"',
  '10px "Montserrat"',
];

const getAdminToken = () => localStorage.getItem("adminToken");

const getHeaders = () => ({
  Authorization: `Bearer ${getAdminToken()}`,
  "Content-Type": "application/json",
});

// <input type="date"> only accepts YYYY-MM-DD, but the API may return a full
// ISO timestamp (e.g. 2026-12-07T00:00:00.000Z).
const toDateInputValue = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

// Returns `next` with balanceAmount recalculated from amount and paid.
const withRecalculatedBalance = (next) => {
  const hasAmount = next.projectAmount !== "" && next.projectAmount != null;
  const hasPaid = next.paidAmount !== "" && next.paidAmount != null;

  if (!hasAmount && !hasPaid) {
    return { ...next, balanceAmount: "" };
  }

  const total = Number(next.projectAmount) || 0;
  const paid = Number(next.paidAmount) || 0;

  return { ...next, balanceAmount: String(total - paid) };
};

// True when a canvas contains only white (or transparent) pixels.
// Every pixel is checked (with an early exit) so thin lines or small text
// on an otherwise empty slice are never missed.
const isCanvasBlank = (ctx, width, height) => {
  const { data } = ctx.getImageData(0, 0, width, height);

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];

    // Fully transparent pixels are treated as empty.
    if (alpha === 0) continue;

    if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) {
      return false;
    }
  }

  return true;
};

/* =========================================================
   QUOTATION / AGREEMENT  <->  CUSTOMER RECORD
========================================================= */

// Saves only what is needed (the selected items), not the whole checklist.
const serializeQuotation = (quotation, packageName = "") => ({
  description: quotation.description || "",
  quotationAmount:
    quotation.quotationAmount === "" || quotation.quotationAmount == null
      ? null
      : Number(quotation.quotationAmount),
  packageName: packageName || "",
  services: (quotation.services || [])
    .filter((item) => item.selected && item.text.trim())
    .map((item) => item.text.trim()),
  deliverables: (quotation.deliverables || [])
    .filter((item) => item.selected && item.text.trim())
    .map((item) => item.text.trim()),
});

// Rebuilds the editor state: the default checklist with the saved items
// ticked, plus any custom items the admin added earlier.
const hydrateQuotation = (saved, fallbackAmount = 0) => {
  const base = createInitialQuotation();

  // With nothing saved yet, start from the customer's project amount.
  if (!saved) {
    return {
      ...base,
      quotationAmount: fallbackAmount > 0 ? String(fallbackAmount) : "",
    };
  }

  const merge = (items, chosen = []) => {
    const chosenSet = new Set(chosen);
    const known = new Set(items.map((item) => item.text));

    const extras = chosen
      .filter((text) => !known.has(text))
      .map((text, index) => ({
        id: `saved-${Date.now()}-${index}-${Math.random()}`,
        text,
        selected: true,
        custom: true,
      }));

    return [
      ...items.map((item) => ({
        ...item,
        selected: chosenSet.has(item.text),
      })),
      ...extras,
    ];
  };

  return {
    ...base,
    description: saved.description || base.description,
    quotationAmount:
      saved.quotationAmount != null ? String(saved.quotationAmount) : "",
    services: merge(base.services, saved.services),
    deliverables: merge(base.deliverables, saved.deliverables),
  };
};

// Builds the agreement from what the admin saved (terms, extra contacts),
// then puts the customer's CURRENT name, phone, email, event type and date
// on top, so an old saved copy never overrides the customer's record.
const hydrateAgreement = (saved, customer) => {
  const project = customer?.project || {};
  const merged = { ...createInitialAgreement() };

  const fromCustomer = {
    clientName: customer?.name || "",
    clientPhone: customer?.phone || "",
    clientEmail: customer?.email || "",
    eventType: project.type || "",
    eventDate: toDateInputValue(project.eventDate),
  };

  // Saved agreement values go in first (terms, extra contacts, etc.).
  Object.entries(saved || {}).forEach(([key, val]) => {
    if (val !== "" && val != null) merged[key] = val;
  });

  // The customer's current details go in last, so they always win.
  Object.entries(fromCustomer).forEach(([key, val]) => {
    if (val) merged[key] = val;
  });

  return merged;
};

function DocumentCreator({ onCustomerUpdated, initialCustomerId = "" }) {
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [documentData, setDocumentData] = useState(emptyDocument);

  // Quotation and agreement details belong to ONE customer. Both are loaded
  // from the customer's record when selected, and reset to a brand-new state
  // when another customer is selected.
  const [quotationData, setQuotationData] = useState(createInitialQuotation);
  const [agreementData, setAgreementData] = useState(createInitialAgreement);

  const [showCreateCustomer, setShowCreateCustomer] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [customerForm, setCustomerForm] = useState(emptyCustomerForm);

  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingCustomer, setLoadingCustomer] = useState(false);
  const [generatingPDF, setGeneratingPDF] = useState(false);
  const [sharingPDF, setSharingPDF] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [createError, setCreateError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // The payment numbers exactly as the server last returned them.
  const [serverPayment, setServerPayment] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Small pop-up that disappears by itself.
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 3500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  // Reference to the A4 sheet that is captured for the PDF.
  const documentPreviewRef = useRef(null);

  // Incremented for every customer-details request. A response is applied
  // only if it belongs to the latest request, so a slow older response can
  // never overwrite a newer one.
  const customerRequestRef = useRef(0);

  // The full customer record as last loaded or saved. Used to see what the
  // Edit modal actually changed and to keep fields it does not edit (email,
  // phone, project status and progress) intact when saving.
  const customerRecordRef = useRef(null);

  const closeEditModal = useCallback(() => {
    setShowEditModal(false);
    setEditError("");
  }, []);

  const fetchCustomers = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/customers`, {
        method: "GET",
        headers: getHeaders(),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch customers.");
      }

      setCustomers(result.customers || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load customers.");
    } finally {
      setLoadingCustomers(false);
    }
  }, []);

  useEffect(() => {
    const loadCustomers = async () => {
      await fetchCustomers();
    };

    loadCustomers();
  }, [fetchCustomers]);

  // Back to a brand-new quotation and agreement.
  const resetCustomerDocuments = () => {
    setQuotationData(createInitialQuotation());
    setAgreementData(createInitialAgreement());
  };

  const handleCustomerFormChange = (field, value) => {
    setCustomerForm((previous) => {
      const next = { ...previous, [field]: value };

      // Keep the balance in step with amount and paid.
      if (field === "projectAmount" || field === "paidAmount") {
        return withRecalculatedBalance(next);
      }

      return next;
    });
  };

  const closeCreateCustomer = useCallback(() => {
    setShowCreateCustomer(false);
    setCustomerForm(emptyCustomerForm);
    setCreateError("");
    setShowPassword(false);
  }, []);

  const openCreateCustomer = () => {
    setError("");
    setSuccess("");
    setCustomerForm(emptyCustomerForm);
    setCreateError("");
    setShowPassword(false);
    setShowCreateCustomer(true);
  };

  // Loads a customer into the document. `overrides` lets the caller supply
  // document-only values (like the package) so they are set in the same
  // state update instead of flashing empty first.
  // `silent` refreshes in the background without the loading screen.
  const loadCustomerDetails = async (
    customerId,
    overrides = {},
    { silent = false } = {},
  ) => {
    const requestId = ++customerRequestRef.current;
    const isLatest = () => requestId === customerRequestRef.current;

    try {
      if (!silent) {
        setLoadingCustomer(true);
        setError("");
      }

      const response = await fetch(
        `${API_BASE_URL}/admin/customers/${customerId}`,
        {
          method: "GET",
          headers: getHeaders(),
        },
      );

      const result = await response.json();

      // A newer request has started; drop this response.
      if (!isLatest()) return;

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch customer details.");
      }

      const customer = result.customer;
      const project = customer.project || {};
      const payment = customer.payment || {};

      customerRecordRef.current = customer;
      setServerPayment(payment);

      if (silent) {
        // Background refresh: only update the customer-derived agreement
        // fields, so nothing the admin is typing in the editors is lost.
        const fresh = hydrateAgreement(customer.agreement, customer);
        const keys = [
          "clientName",
          "clientPhone",
          "clientEmail",
          "eventType",
          "eventDate",
        ];

        setAgreementData((previous) =>
          keys.every((key) => previous[key] === fresh[key])
            ? previous
            : {
                ...previous,
                ...Object.fromEntries(keys.map((k) => [k, fresh[k]])),
              },
        );
      } else {
        // Load the quotation and agreement saved on this customer.
        setQuotationData(
          hydrateQuotation(customer.quotation, Number(payment.total) || 0),
        );
        setAgreementData(hydrateAgreement(customer.agreement, customer));
      }

      setDocumentData({
        customerId: customer.id || customer._id || "",
        customerName: customer.name || "",
        clientId: customer.clientId || "",
        projectName: project.name || "",
        projectType: project.type || "",
        eventDate: toDateInputValue(project.eventDate),
        packageName:
          overrides.packageName ?? customer.quotation?.packageName ?? "",
        projectAmount: payment.total ?? 0,
        paidAmount: payment.paid ?? 0,
        // Always total minus paid, never a stored balance that may be stale.
        balanceAmount: Math.max(
          (Number(payment.total) || 0) - (Number(payment.paid) || 0),
          0,
        ),
      });
    } catch (err) {
      if (!isLatest()) return;
      if (!silent) setError(err.message || "Unable to load customer details.");
    } finally {
      if (isLatest()) {
        setLoadingCustomer(false);
      }
    }
  };

  // Creates a real customer record. The admin sets the password; the
  // customer logs in with their mobile number or email plus that password.
  const handleCreateCustomer = async (event) => {
    event.preventDefault();

    const name = customerForm.name.trim();
    const phone = customerForm.phone.trim();
    const email = customerForm.email.trim();

    if (!name) {
      setCreateError("Customer name is required.");
      return;
    }

    if (!phone && !email) {
      setCreateError("Enter a mobile number or an email for login.");
      return;
    }

    // Passwords are sent exactly as typed (never trimmed).
    const { password, confirmPassword } = customerForm;

    if (password.length < MIN_PASSWORD_LENGTH) {
      setCreateError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      );
      return;
    }

    if (password !== confirmPassword) {
      setCreateError("Password and confirm password do not match.");
      return;
    }

    try {
      setCreatingCustomer(true);
      setCreateError("");

      const response = await fetch(`${API_BASE_URL}/admin/customers`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          name,
          phone,
          email,
          password,
          project: {
            name: customerForm.projectName.trim(),
            type: customerForm.projectType.trim(),
            eventDate: customerForm.eventDate,
          },
          payment: {
            total: Number(customerForm.projectAmount) || 0,
            paid: Number(customerForm.paidAmount) || 0,
            balance: Number(customerForm.balanceAmount) || 0,
          },
          // The new customer starts with the amount and package already
          // saved on their quotation.
          quotation: {
            description:
              customerForm.projectType.trim() ||
              "Wedding Photography & Videography",
            quotationAmount: Number(customerForm.projectAmount) || null,
            packageName: customerForm.packageName.trim(),
            services: [],
            deliverables: [],
          },
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create customer.");
      }

      const created = result.customer || {};
      const newId = created.id || created._id || "";
      const packageName = customerForm.packageName.trim();

      await fetchCustomers();
      closeCreateCustomer();

      if (newId) {
        resetCustomerDocuments(); // new customer = new quotation + agreement
        setSelectedCustomerId(newId);
        // Package is also kept on the quotation, so pass it through here in
        // case the server response does not include it yet.
        await loadCustomerDetails(newId, { packageName });
      }

      setSuccess(
        `Customer "${name}" created and saved. They can log in with their ${
          phone ? "mobile number" : "email"
        } and the password you set.`,
      );
    } catch (err) {
      setCreateError(err.message || "Unable to create customer.");
    } finally {
      setCreatingCustomer(false);
    }
  };

  const handleCustomerChange = async (value) => {
    setError("");
    setSuccess("");
    setSelectedCustomerId(value);
    setDocumentData(emptyDocument);
    resetCustomerDocuments(); // back to a new quotation + agreement

    if (!value) {
      // Invalidate any request still in flight so it can't fill the form.
      customerRequestRef.current += 1;
      setLoadingCustomer(false);
      return;
    }

    await loadCustomerDetails(value);
  };

  const handleFieldChange = (field, value) => {
    setDocumentData((previous) => {
      const next = { ...previous, [field]: value };

      // Keep the balance in step with amount and paid, as in the create form.
      // Editing the balance field directly still overrides it.
      if (field === "projectAmount" || field === "paidAmount") {
        return withRecalculatedBalance(next);
      }

      return next;
    });
  };

  // When opened from a customer's workspace, pre-select that customer.
  const initialCustomerAppliedRef = useRef(false);

  useEffect(() => {
    if (!initialCustomerId || initialCustomerAppliedRef.current) return;

    initialCustomerAppliedRef.current = true;
    handleCustomerChange(initialCustomerId);
    // Runs once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCustomerId]);

  // html2canvas ignores CSS filters. For the invoice, the white logo is built
  // from the live (already loaded) image and swapped into the cloned document,
  // because images inside the clone may not have finished loading yet.
  const createWhiteLogoDataUrl = (rootElement) => {
    try {
      const img = rootElement.querySelector(".invoice-logo");

      if (!img || !img.naturalWidth || !img.naturalHeight) return null;

      const logoCanvas = document.createElement("canvas");
      logoCanvas.width = img.naturalWidth;
      logoCanvas.height = img.naturalHeight;

      const context = logoCanvas.getContext("2d");
      context.drawImage(img, 0, 0);
      context.globalCompositeOperation = "source-in";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, logoCanvas.width, logoCanvas.height);

      return logoCanvas.toDataURL("image/png");
    } catch (logoError) {
      // If the canvas is blocked by CORS, leave the logo as it is.
      console.warn("Unable to recolor invoice logo:", logoError);
      return null;
    }
  };

  const whitenLogosInClone = (clonedDocument, whiteLogoUrl) => {
    if (!whiteLogoUrl) return;

    clonedDocument.querySelectorAll(".invoice-logo").forEach((img) => {
      img.src = whiteLogoUrl;
      img.style.filter = "none";
    });
  };

  // Sends a JSON request with the admin token and throws on failure.
  const sendJson = async (path, method, body) => {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: getHeaders(),
      body: JSON.stringify(body),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
      throw new Error(result.message || "Unable to save the changes.");
    }

    return result;
  };

  /* =========================================================
     SAVE QUOTATION / AGREEMENT ON THE CUSTOMER
     Only the parts that are passed in are sent, so saving a quotation
     never overwrites the agreement (and the other way round).
  ========================================================= */

  const persistDocumentData = async (
    customerId,
    { quotation, agreement, packageName = documentData.packageName } = {},
  ) => {
    if (!customerId) return;

    const body = {};

    if (quotation) body.quotation = serializeQuotation(quotation, packageName);
    if (agreement) body.agreement = agreement;

    if (Object.keys(body).length === 0) return;

    await sendJson(`/admin/customers/${customerId}/document-data`, "PUT", body);
  };

  // Called when "Save Quotation" is pressed in the editor.
  const handleQuotationSaved = async (quotation) => {
    setQuotationData(quotation);

    if (!selectedCustomerId) return;

    try {
      await persistDocumentData(selectedCustomerId, { quotation });
      showToast("Quotation saved to customer");
    } catch (err) {
      setError(err.message || "Unable to save the quotation.");
    }
  };

  // Called when the agreement editor changes.
  const handleAgreementSaved = async (agreement) => {
    setAgreementData(agreement);

    if (!selectedCustomerId) return;

    try {
      await persistDocumentData(selectedCustomerId, { agreement });
      showToast("Agreement saved to customer");
    } catch (err) {
      setError(err.message || "Unable to save the agreement.");
    }
  };

  // Saves whatever belongs to the document type being downloaded or shared.
  // The invoice reads from the customer's own project and payment records,
  // so it has nothing extra to save here.
  const persistForDocumentType = async () => {
    if (documentType === "QUOTATION") {
      await persistDocumentData(selectedCustomerId, {
        quotation: quotationData,
      });
    } else if (documentType === "AGREEMENT") {
      await persistDocumentData(selectedCustomerId, {
        agreement: agreementData,
      });
    }
  };

  // The customer sees the document built from THEIR SAVED RECORD, not from
  // this page. So edits made with "Use for Document Only" would never reach
  // them. This tells the admin before sharing a document that would differ.
  const hasUnsavedDocumentEdits = () => {
    const record = customerRecordRef.current;
    if (!record) return false;

    const project = record.project || {};
    const payment = record.payment || {};

    const differs =
      documentData.customerName.trim() !== (record.name || "") ||
      documentData.projectName.trim() !== (project.name || "") ||
      documentData.projectType.trim() !== (project.type || "") ||
      documentData.eventDate !== toDateInputValue(project.eventDate) ||
      (Number(documentData.projectAmount) || 0) !==
        Number(payment.total || 0) ||
      (Number(documentData.paidAmount) || 0) !== Number(payment.paid || 0);

    // The package is saved together with the quotation, so only the other
    // document types need it to be saved already.
    const packageDiffers =
      documentType !== "QUOTATION" &&
      documentData.packageName.trim() !== (record.quotation?.packageName || "");

    return differs || packageDiffers;
  };

  // Saves the Edit modal's values to the customer's real records, so they
  // show in the admin dashboard and the customer's own dashboard.
  // Customer ID is document-only and is not saved. Package is saved on the
  // quotation. Balance is always calculated by the server as amount minus paid.
  const handleSaveEdits = async () => {
    const record = customerRecordRef.current || {};
    const listItem =
      customers.find(
        (item) => String(item.id || item._id) === String(selectedCustomerId),
      ) || {};

    const project = record.project || {};
    const payment = record.payment || {};

    const name = documentData.customerName.trim();

    if (!name) {
      setEditError("Customer name is required.");
      return;
    }

    const next = {
      projectName: documentData.projectName.trim(),
      projectType: documentData.projectType.trim(),
      eventDate: documentData.eventDate,
      total: Number(documentData.projectAmount) || 0,
      paid: Number(documentData.paidAmount) || 0,
      packageName: documentData.packageName.trim(),
    };

    const nameChanged = name !== (record.name || "");

    const projectChanged =
      next.projectName !== (project.name || "") ||
      next.projectType !== (project.type || "") ||
      next.eventDate !== toDateInputValue(project.eventDate);

    const paymentChanged =
      next.total !== Number(payment.total || 0) ||
      next.paid !== Number(payment.paid || 0);

    const packageChanged =
      next.packageName !== (record.quotation?.packageName || "");

    try {
      setSavingEdit(true);
      setEditError("");
      setError("");
      setSuccess("");

      if (nameChanged) {
        await sendJson(`/admin/customers/${selectedCustomerId}`, "POST", {
          name,
          email: record.email ?? listItem.email ?? "",
          phone: record.phone ?? listItem.phone ?? "",
        });
      }

      if (projectChanged) {
        await sendJson(
          `/admin/customers/${selectedCustomerId}/project`,
          "PUT",
          {
            name: next.projectName,
            type: next.projectType,
            eventDate: next.eventDate,
            status: project.status || "NOT STARTED",
            progress: Number(project.progress || 0),
          },
        );
      }

      if (paymentChanged) {
        await sendJson(
          `/admin/customers/${selectedCustomerId}/payment`,
          "PUT",
          { total: next.total, paid: next.paid },
        );
      }

      // The package lives on the customer's quotation.
      if (packageChanged) {
        await persistDocumentData(selectedCustomerId, {
          quotation: quotationData,
          packageName: next.packageName,
        });
      }

      // Remember what is now saved, so the next save only sends real changes.
      customerRecordRef.current = {
        ...record,
        name,
        project: {
          ...project,
          name: next.projectName,
          type: next.projectType,
          eventDate: next.eventDate,
        },
        payment: {
          ...payment,
          total: next.total,
          paid: next.paid,
          balance: next.total - next.paid,
        },
        quotation: {
          ...(record.quotation || {}),
          packageName: next.packageName,
        },
      };

      // Keep the document in step with what the server will calculate.
      setDocumentData((previous) => ({
        ...previous,
        balanceAmount: String(next.total - next.paid),
      }));

      await fetchCustomers();
      if (onCustomerUpdated) await onCustomerUpdated();

      setShowEditModal(false);

      setSuccess(
        nameChanged || projectChanged || paymentChanged || packageChanged
          ? "Changes saved to the customer's records and the document updated."
          : "No changes to save. The document is up to date.",
      );
    } catch (err) {
      console.error("Save customer edits error:", err);
      setEditError(err.message || "Unable to save the changes.");
    } finally {
      setSavingEdit(false);
    }
  };

  // Checks the selection before a document is downloaded or shared.
  // Returns true when it is fine.
  const validateBeforePdf = () => {
    if (!selectedCustomerId || !documentType) {
      setError("Please select a customer and document type.");
      return false;
    }

    if (!documentData.customerName.trim()) {
      setError("Please enter the customer name.");
      return false;
    }

    if (!PDF_SUPPORTED_TYPES.includes(documentType)) {
      setError("PDF download is not available for this document type.");
      return false;
    }

    if (documentType === "QUOTATION") {
      const amount = Number(quotationData.quotationAmount);

      if (
        quotationData.quotationAmount === "" ||
        !Number.isFinite(amount) ||
        amount < 0
      ) {
        setError("Please enter a valid quotation price.");
        return false;
      }

      const hasSelection =
        quotationData.services.some(
          (item) => item.selected && item.text.trim(),
        ) ||
        quotationData.deliverables.some(
          (item) => item.selected && item.text.trim(),
        );

      if (!hasSelection) {
        setError("Please select at least one service or deliverable.");
        return false;
      }
    }

    return true;
  };

  // Renders the preview sheet to an A4 PDF. It only builds the PDF; the
  // caller decides what to do with it (here: download for the admin).
  const buildPdf = async () => {
    const documentElement = documentPreviewRef.current;

    if (!documentElement) {
      throw new Error("Document preview not found. Please try again.");
    }

    // Make sure each custom font is actually loaded before capture.
    if (document.fonts?.load) {
      await Promise.all(
        DOCUMENT_FONTS.map((font) => document.fonts.load(font)),
      ).catch(() => {});
    }

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    // Wait for images, including the logo.
    const images = Array.from(documentElement.querySelectorAll("img"));

    await Promise.all(
      images.map((image) => {
        if (image.complete) {
          return Promise.resolve();
        }

        return new Promise((resolve) => {
          image.onload = resolve;
          image.onerror = resolve;
        });
      }),
    );

    // Only the invoice has a white logo on a dark banner.
    const whiteLogoUrl =
      documentType === "INVOICE"
        ? createWhiteLogoDataUrl(documentElement)
        : null;

    // Use the real rendered height so rounding never adds an extra pixel row.
    const contentHeightPx = Math.ceil(documentElement.scrollHeight);

    // Capture the rendered A4 sheet at a fixed width so it matches the preview.
    const canvas = await html2canvas(documentElement, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: A4_WIDTH_PX,
      height: contentHeightPx,
      windowWidth: A4_WIDTH_PX,
      windowHeight: contentHeightPx,
      scrollX: 0,
      scrollY: -window.scrollY,
      onclone: (clonedDocument) =>
        whitenLogosInClone(clonedDocument, whiteLogoUrl),
    });

    // Create A4 PDF.
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth(); // 210
    const pageHeight = pdf.internal.pageSize.getHeight(); // 297

    const fullHeightMm = (canvas.height * pageWidth) / canvas.width;
    const toleranceMm = SINGLE_PAGE_TOLERANCE_PX * (pageWidth / A4_WIDTH_PX);

    if (fullHeightMm <= pageHeight + toleranceMm) {
      // Fits on one page (or overflows only slightly): shrink to fit, never split.
      const pageCanvasWidth = canvas.width;
      const pageCanvasHeight = Math.round(
        pageCanvasWidth * (pageHeight / pageWidth),
      );
      const fit = Math.min(1, pageCanvasHeight / canvas.height);
      const drawWidth = Math.round(canvas.width * fit);
      const drawHeight = Math.round(canvas.height * fit);
      const offsetX = Math.floor((pageCanvasWidth - drawWidth) / 2);

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = pageCanvasWidth;
      pageCanvas.height = pageCanvasHeight;

      const ctx = pageCanvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, pageCanvasWidth, pageCanvasHeight);

      // Fill the side gaps with each row's own edge colour so dark
      // backgrounds and banners continue to the page edge.
      if (offsetX > 0) {
        ctx.drawImage(
          canvas,
          0,
          0,
          1,
          canvas.height,
          0,
          0,
          offsetX + 1,
          drawHeight,
        );
        ctx.drawImage(
          canvas,
          canvas.width - 1,
          0,
          1,
          canvas.height,
          offsetX + drawWidth - 1,
          0,
          pageCanvasWidth - (offsetX + drawWidth) + 1,
          drawHeight,
        );
      }

      ctx.drawImage(canvas, offsetX, 0, drawWidth, drawHeight);

      pdf.addImage(
        pageCanvas.toDataURL(PDF_IMAGE_MIME, PDF_IMAGE_QUALITY),
        PDF_IMAGE_FORMAT,
        0,
        0,
        pageWidth,
        pageHeight,
        undefined,
        "FAST",
      );
    } else {
      // Genuinely longer than one page: slice into A4 pages, skip blank slices.
      const sliceHeight = Math.floor(canvas.width * (pageHeight / pageWidth));
      const totalPages = Math.ceil(canvas.height / sliceHeight);
      let pagesAdded = 0;

      for (let page = 0; page < totalPages; page++) {
        const sourceY = page * sliceHeight;
        const currentHeight = Math.min(sliceHeight, canvas.height - sourceY);

        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight; // always a full A4 page

        const ctx = pageCanvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          sourceY,
          canvas.width,
          currentHeight,
          0,
          0,
          canvas.width,
          currentHeight,
        );

        if (isCanvasBlank(ctx, pageCanvas.width, pageCanvas.height)) continue;

        if (pagesAdded > 0) pdf.addPage();
        pagesAdded += 1;

        pdf.addImage(
          pageCanvas.toDataURL(PDF_IMAGE_MIME, PDF_IMAGE_QUALITY),
          PDF_IMAGE_FORMAT,
          0,
          0,
          pageWidth,
          pageHeight,
          undefined,
          "FAST",
        );
      }
    }

    const safeCustomerName = documentData.customerName
      .trim()
      .replace(/[^a-z0-9]/gi, "_");

    const label =
      DOCUMENT_TYPES.find((type) => type.value === documentType)?.label ||
      "Document";

    const fileName = `${documentType.toLowerCase()}_${
      safeCustomerName || "customer"
    }.pdf`;

    return { pdf, fileName, label };
  };

  // DOWNLOAD (admin only): builds the PDF and saves it to the admin's
  // computer. Nothing is uploaded and nothing is sent to the customer.
  const handleSave = async () => {
    if (!validateBeforePdf()) return;

    try {
      setGeneratingPDF(true);
      setError("");
      setSuccess("");

      // Keep the customer's saved quotation / agreement in step.
      await persistForDocumentType();

      const { pdf, fileName, label } = await buildPdf();

      pdf.save(fileName);

      setSuccess(`${label} PDF downloaded.`);
    } catch (err) {
      console.error("PDF generation error:", err);
      setError(err.message || "Unable to generate PDF. Please try again.");
    } finally {
      setGeneratingPDF(false);
    }
  };

  // A frozen copy of exactly what the admin sees in this preview right now
  // (customer details, payment, quotation, agreement). It is saved together
  // with the shared document, so the customer's copy stays the same until
  // the admin shares the document again.
  const buildShareSnapshot = () => {
    const record = customerRecordRef.current || {};
    const total = Number(documentData.projectAmount) || 0;
    const paid = Number(documentData.paidAmount) || 0;

    return snapshotCustomer({
      name: documentData.customerName.trim(),
      phone: record.phone || "",
      email: record.email || "",
      clientId: documentData.clientId || "",
      project: {
        name: documentData.projectName.trim(),
        type: documentData.projectType.trim(),
        eventDate: documentData.eventDate,
      },
      payment: { total, paid, balance: Math.max(total - paid, 0) },
      quotation: serializeQuotation(
        quotationData,
        documentData.packageName.trim(),
      ),
      agreement: agreementData,
    });
  };

  // SHARE: publishes the document to the customer's dashboard. The customer
  // sees a FROZEN COPY taken at this moment (the snapshot), so later changes
  // to payments or customer details do not change it until the admin shares
  // again. No PDF is created or uploaded. The customer views the document on
  // the page (read only) and can download a PDF themselves.
  const handleShare = async () => {
    if (!validateBeforePdf()) return;

    if (hasUnsavedDocumentEdits()) {
      setError(
        'The customer sees the saved record. Open Edit and press "Save to Customer" first, so the shared document matches this preview.',
      );
      return;
    }

    try {
      setSharingPDF(true);
      setError("");
      setSuccess("");

      // Save the quotation / agreement data on the customer first.
      await persistForDocumentType();

      const label =
        DOCUMENT_TYPES.find((type) => type.value === documentType)?.label ||
        "Document";
      const customerName = documentData.customerName.trim();

      await sendJson(
        `/admin/customers/${selectedCustomerId}/shared-documents`,
        "POST",
        {
          type: documentType,
          name: `${label} - ${customerName}`,
          snapshot: buildShareSnapshot(),
        },
      );

      showToast(`${label} shared with ${customerName || "the customer"}`);
    } catch (err) {
      console.error("Share error:", err);
      setError(
        err.message || "Unable to share the document. Please try again.",
      );
    } finally {
      setSharingPDF(false);
    }
  };

  // Fetches the customer's current record by itself, so the preview always
  // shows current details (for example a payment recorded elsewhere). It
  // refreshes every 15 seconds, when this tab regains focus and when the
  // document type changes. It never runs while the Edit window is open or
  // while "Use for Document Only" edits are unsaved.
  const refreshGuardRef = useRef({});

  useEffect(() => {
    refreshGuardRef.current = {
      customerId: selectedCustomerId,
      editOpen: showEditModal,
      hasUnsaved: hasUnsavedDocumentEdits,
      load: loadCustomerDetails,
    };
  });

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;

      const guard = refreshGuardRef.current;
      if (!guard.customerId || guard.editOpen || guard.hasUnsaved()) return;

      guard.load(guard.customerId, {}, { silent: true });
    };

    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const isPdfType = PDF_SUPPORTED_TYPES.includes(documentType);

  return (
    <div className="document-page">
      {/* SELECTION BAR */}
      <section className="document-card document-toolbar">
        <div className="document-field">
          <label htmlFor="document-customer">Customer</label>

          <select
            id="document-customer"
            value={selectedCustomerId}
            onChange={(event) => handleCustomerChange(event.target.value)}
            disabled={loadingCustomers}
          >
            <option value="">
              {loadingCustomers ? "Loading customers..." : "Select Customer"}
            </option>

            {customers.map((customer) => {
              const id = customer.id || customer._id;

              return (
                <option key={id} value={id}>
                  {customer.name} ({customer.clientId || "No Client ID"})
                </option>
              );
            })}
          </select>
        </div>

        <div className="document-field">
          <label htmlFor="document-type">Document type</label>

          <select
            id="document-type"
            value={documentType}
            onChange={(event) => {
              setDocumentType(event.target.value);
              setError("");
              setSuccess("");

              // Show the customer's current details for the new document.
              if (
                selectedCustomerId &&
                event.target.value &&
                !hasUnsavedDocumentEdits()
              ) {
                loadCustomerDetails(selectedCustomerId, {}, { silent: true });
              }
            }}
          >
            <option value="">Select Document Type</option>

            {DOCUMENT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="document-save-button"
          onClick={openCreateCustomer}
        >
          Create Customer
        </button>
      </section>

      {/* QUOTATION EDITOR BUTTON AND POPUP */}
      {documentType === "QUOTATION" && (
        <section className="document-card quotation-launcher-card">
          <QuotationEditor
            key={`${selectedCustomerId}-${loadingCustomer ? "loading" : "ready"}`}
            customerId={selectedCustomerId}
            value={quotationData}
            onChange={handleQuotationSaved}
          />
        </section>
      )}

      {/* AGREEMENT EDITOR BUTTON AND POPUP */}
      {documentType === "AGREEMENT" && (
        <section className="document-card quotation-launcher-card">
          <AgreementEditor
            key={`${selectedCustomerId}-${loadingCustomer ? "loading" : "ready"}`}
            value={agreementData}
            onChange={handleAgreementSaved}
            quotation={quotationData}
            customerName={documentData.customerName}
          />
        </section>
      )}

      {error && <div className="document-error">{error}</div>}
      {success && <div className="document-success">{success}</div>}

      {/* POP-UP SHOWN BRIEFLY AFTER A DOCUMENT IS SAVED OR SHARED */}
      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: 24,
            right: 24,
            zIndex: 3000,
            maxWidth: 360,
            padding: "14px 20px",
            borderRadius: 10,
            background: "#16a34a",
            color: "#ffffff",
            fontWeight: 600,
            boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* DOCUMENT OPENS DIRECTLY ONCE CUSTOMER AND TYPE ARE CHOSEN */}
      {selectedCustomerId && documentType && (
        <section className="document-card">
          {loadingCustomer ? (
            <p>Loading customer details...</p>
          ) : (
            <>
              {isPdfType && (
                <div
                  style={{
                    overflowX: "auto",
                    background: "#e5e7eb",
                    padding: "24px 12px",
                    borderRadius: "8px",
                  }}
                >
                  {/* A4 sheet (shadow lives outside the captured element) */}
                  <div
                    style={{
                      width: `${A4_WIDTH_PX}px`,
                      margin: "0 auto",
                      boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
                    }}
                  >
                    {/* This is the element captured for the PDF */}
                    <div
                      ref={documentPreviewRef}
                      style={{
                        width: `${A4_WIDTH_PX}px`,
                        minHeight: `${A4_HEIGHT_PX}px`,
                        background: "#ffffff",
                        boxSizing: "border-box",
                        overflow: "hidden",
                      }}
                    >
                      {documentType === "INVOICE" && (
                        <InvoiceTemplate
                          data={buildInvoiceData(
                            documentData,
                            serverPayment || {},
                          )}
                        />
                      )}

                      {documentType === "QUOTATION" && (
                        <QuotationTemplate
                          data={{
                            ...documentData,
                            ...quotationData,

                            // Only selected services appear in the PDF.
                            services: quotationData.services
                              .filter(
                                (item) => item.selected && item.text.trim(),
                              )
                              .map((item) => item.text.trim()),

                            // Only selected deliverables appear in the PDF.
                            deliverables: quotationData.deliverables
                              .filter(
                                (item) => item.selected && item.text.trim(),
                              )
                              .map((item) => item.text.trim()),

                            // Quotation price is separate from customer payment records.
                            projectAmount: quotationData.quotationAmount,
                          }}
                        />
                      )}

                      {documentType === "AGREEMENT" && (
                        <AgreementTemplate
                          data={{
                            ...documentData,
                            ...agreementData,
                          }}
                          agreement={agreementData}
                          quotation={quotationData}
                          customerName={documentData.customerName}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ACTIONS AT THE END */}
              <div className="document-actions">
                <button
                  type="button"
                  className="document-secondary-button"
                  onClick={() => setShowEditModal(true)}
                >
                  Edit
                </button>

                <button
                  type="button"
                  className="document-secondary-button"
                  onClick={handleShare}
                  disabled={generatingPDF || sharingPDF || !isPdfType}
                >
                  {sharingPDF ? "Sharing..." : "Share"}
                </button>

                <button
                  type="button"
                  className="document-save-button"
                  onClick={handleSave}
                  disabled={generatingPDF || sharingPDF || !isPdfType}
                >
                  {generatingPDF ? "Generating PDF..." : "Download PDF"}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* CREATE CUSTOMER MODAL */}
      {showCreateCustomer && (
        <Modal title="Create Customer" onClose={closeCreateCustomer}>
          <form onSubmit={handleCreateCustomer}>
            {createError && <div className="document-error">{createError}</div>}

            <h4 className="document-modal-section">Customer details</h4>

            <div className="document-fields-grid">
              <DocumentField
                label="Customer Name *"
                value={customerForm.name}
                onChange={(value) => handleCustomerFormChange("name", value)}
                placeholder="Enter customer name"
                autoFocus
              />

              <DocumentField
                label="Mobile Number"
                type="tel"
                value={customerForm.phone}
                onChange={(value) => handleCustomerFormChange("phone", value)}
                placeholder="Enter mobile number"
              />

              <DocumentField
                label="Email"
                type="email"
                value={customerForm.email}
                onChange={(value) => handleCustomerFormChange("email", value)}
                placeholder="Enter email address"
              />
            </div>

            <h4 className="document-modal-section">Login details</h4>

            <div className="document-fields-grid">
              <DocumentField
                label="Password *"
                type={showPassword ? "text" : "password"}
                value={customerForm.password}
                onChange={(value) =>
                  handleCustomerFormChange("password", value)
                }
                placeholder={`Min. ${MIN_PASSWORD_LENGTH} characters`}
                autoComplete="new-password"
              />

              <DocumentField
                label="Confirm Password *"
                type={showPassword ? "text" : "password"}
                value={customerForm.confirmPassword}
                onChange={(value) =>
                  handleCustomerFormChange("confirmPassword", value)
                }
                placeholder="Re-enter password"
                autoComplete="new-password"
              />
            </div>

            <label className="document-checkbox">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(event) => setShowPassword(event.target.checked)}
              />
              Show password
            </label>

            <h4 className="document-modal-section">Project details</h4>

            <div className="document-fields-grid">
              <DocumentField
                label="Project / Event Name"
                value={customerForm.projectName}
                onChange={(value) =>
                  handleCustomerFormChange("projectName", value)
                }
              />

              <DocumentField
                label="Event Type"
                value={customerForm.projectType}
                onChange={(value) =>
                  handleCustomerFormChange("projectType", value)
                }
                placeholder="e.g. Wedding"
              />

              <DocumentField
                label="Event Date"
                type="date"
                value={customerForm.eventDate}
                onChange={(value) =>
                  handleCustomerFormChange("eventDate", value)
                }
              />

              <DocumentField
                label="Package"
                value={customerForm.packageName}
                onChange={(value) =>
                  handleCustomerFormChange("packageName", value)
                }
                placeholder="Enter package name"
              />
            </div>

            <h4 className="document-modal-section">Payment details</h4>

            <div className="document-fields-grid">
              <DocumentField
                label="Project Amount (₹)"
                type="number"
                value={customerForm.projectAmount}
                onChange={(value) =>
                  handleCustomerFormChange("projectAmount", value)
                }
              />

              <DocumentField
                label="Paid Amount (₹)"
                type="number"
                value={customerForm.paidAmount}
                onChange={(value) =>
                  handleCustomerFormChange("paidAmount", value)
                }
              />

              <DocumentField
                label="Balance Amount (₹)"
                type="number"
                value={customerForm.balanceAmount}
                onChange={(value) =>
                  handleCustomerFormChange("balanceAmount", value)
                }
              />
            </div>

            <p className="document-note">
              Enter a mobile number or an email (either one is enough). The
              customer logs in to their dashboard with it and the password you
              set here, so share both with them.
            </p>

            <div className="document-modal-footer">
              <button
                type="button"
                className="document-secondary-button"
                onClick={closeCreateCustomer}
                disabled={creatingCustomer}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="document-save-button"
                disabled={creatingCustomer}
              >
                {creatingCustomer ? "Saving..." : "Save Customer"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT DETAILS MODAL */}
      {showEditModal && (
        <Modal title="Edit Details" onClose={closeEditModal}>
          <div className="document-fields-grid">
            <DocumentField
              label="Customer Name"
              value={documentData.customerName}
              onChange={(value) => handleFieldChange("customerName", value)}
            />

            <DocumentField
              label="Customer ID"
              value={documentData.clientId}
              onChange={(value) => handleFieldChange("clientId", value)}
            />

            <DocumentField
              label="Project / Event Name"
              value={documentData.projectName}
              onChange={(value) => handleFieldChange("projectName", value)}
            />

            <DocumentField
              label="Event Type"
              value={documentData.projectType}
              onChange={(value) => handleFieldChange("projectType", value)}
            />

            <DocumentField
              label="Event Date"
              type="date"
              value={documentData.eventDate}
              onChange={(value) => handleFieldChange("eventDate", value)}
            />

            <DocumentField
              label="Package"
              value={documentData.packageName}
              onChange={(value) => handleFieldChange("packageName", value)}
              placeholder="Enter package name"
            />

            <DocumentField
              label="Project Amount (₹)"
              type="number"
              value={documentData.projectAmount}
              onChange={(value) => handleFieldChange("projectAmount", value)}
            />

            <DocumentField
              label="Paid Amount (₹)"
              type="number"
              value={documentData.paidAmount}
              onChange={(value) => handleFieldChange("paidAmount", value)}
            />

            <DocumentField
              label="Balance Amount (₹)"
              type="number"
              value={documentData.balanceAmount}
              onChange={(value) => handleFieldChange("balanceAmount", value)}
            />
          </div>

          {editError && <div className="document-error">{editError}</div>}

          <p className="document-note">
            "Save to Customer" updates the customer's name, project, package and
            payment details, so the changes also show in the admin and customer
            dashboards and in the document you share. "Use for Document Only"
            changes this preview and the PDF you download, but is not shared.
            Customer ID is used only on the document. Balance is always amount
            minus paid.
          </p>

          <div className="document-modal-footer">
            <button
              type="button"
              className="document-secondary-button"
              onClick={closeEditModal}
              disabled={savingEdit}
            >
              Use for Document Only
            </button>

            <button
              type="button"
              className="document-save-button"
              onClick={handleSaveEdits}
              disabled={savingEdit}
            >
              {savingEdit ? "Saving..." : "Save to Customer"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }) {
  // Keep the latest onClose in a ref so the keydown listener is attached
  // once, instead of being removed and re-added on every render.
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Close on Escape.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onCloseRef.current();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="document-modal-overlay" onMouseDown={onClose}>
      <div
        className="document-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="document-modal-header">
          <h3>{title}</h3>

          <button
            type="button"
            className="document-modal-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

function DocumentField({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  autoFocus = false,
  autoComplete,
}) {
  return (
    <div className="document-field">
      <label>{label}</label>

      <input
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export default DocumentCreator;
