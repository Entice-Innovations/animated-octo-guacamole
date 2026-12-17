import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

import { createInitialAgreement } from "./agreementUtils";

// Save as: src/features/document/utils/liveDocumentUtils.js
// Helpers used by LiveDocument.jsx (and the admin customer details page).

export const A4_W = 794;
export const A4_H = 1123;

const localISODate = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};

// Takes a frozen copy of everything the documents need. Call this when the
// admin shares a document and save the result with the shared document.
// LiveDocument then shows this copy, so later changes to the customer do not
// touch the document until the admin shares it again.
export const snapshotCustomer = (customer) =>
  JSON.parse(
    JSON.stringify({
      name: customer.name ?? "",
      phone: customer.phone ?? "",
      email: customer.email ?? "",
      clientId: customer.clientId ?? "",
      project: customer.project ?? {},
      payment: customer.payment ?? {},
      quotation: customer.quotation ?? {},
      agreement: customer.agreement ?? {},
    }),
  );

// The invoice shows the total, the amount paid so far and the balance. Its
// payment mode and reference come from the latest recorded payment (for
// example "Razorpay").
export const buildInvoiceData = (data, payment = {}) => {
  const history = Array.isArray(payment.history) ? payment.history : [];
  const latest = [...history].sort(
    (a, b) => new Date(b.date || 0) - new Date(a.date || 0),
  )[0];

  return {
    ...data,
    paymentMode: data.paymentMode || latest?.method || "",
    upiTransactionId: data.upiTransactionId || latest?.reference || "",
  };
};

// The shared snapshot keeps what the admin wrote (quotation items, agreement
// terms) exactly as shared, but the customer's own details and payments are
// always taken from the current record.
export const withCurrentDetails = (snapshot, customer) => ({
  ...snapshot,
  name: customer.name || snapshot.name,
  phone: customer.phone || snapshot.phone,
  email: customer.email || snapshot.email,
  clientId: customer.clientId || snapshot.clientId,
  project: customer.project || snapshot.project,
  payment: customer.payment || snapshot.payment,
});

// Turns the customer's saved records into what the templates expect.
export const buildDocProps = (customer, sharedAt) => {
  const project = customer.project || {};
  const payment = customer.payment || {};
  const quotation = customer.quotation || {};
  const issued = sharedAt ? localISODate(sharedAt) : "";
  const total = Number(payment.total) || 0;
  const paid = Number(payment.paid) || 0;
  const eventDate = project.eventDate
    ? String(project.eventDate).slice(0, 10)
    : "";

  const asItems = (list = []) =>
    list.map((text, i) => ({ id: `q-${i}`, text, selected: true }));

  const agreement = { ...createInitialAgreement() };

  // 1. Saved agreement values go in first (terms, extra contacts, etc.).
  Object.entries(customer.agreement || {}).forEach(([k, v]) => {
    if (v !== "" && v != null) agreement[k] = v;
  });

  // 2. The customer's current details are applied last, so the agreement
  //    always shows their current name, phone, email, event type and date.
  const fromCustomer = {
    clientName: customer.name || "",
    clientPhone: customer.phone || "",
    clientEmail: customer.email || "",
    eventType: project.type || "",
    eventDate,
  };
  Object.entries(fromCustomer).forEach(([k, v]) => {
    if (v) agreement[k] = v;
  });

  const quotationAmount = quotation.quotationAmount ?? total;

  return {
    data: {
      customerName: customer.name || "",
      clientId: customer.clientId || "",
      projectName: project.name || "",
      projectType: project.type || "",
      eventDate,
      packageName: quotation.packageName || "",
      projectAmount: total,
      paidAmount: paid,
      balanceAmount: Math.max(total - paid, 0),
      invoiceDate: issued,
    },
    quotationData: {
      description: quotation.description || "",
      quotationAmount,
      quotationDate: issued,
      services: quotation.services || [],
      deliverables: quotation.deliverables || [],
    },
    agreement,
    quotationItems: {
      description: quotation.description || "",
      services: asItems(quotation.services),
      deliverables: asItems(quotation.deliverables),
      quotationAmount,
    },
  };
};

// Renders an A4 element to a jsPDF document.
export const makePdf = async (root) => {
  if (!root) throw new Error("Document not found.");
  if (document.fonts?.ready) await document.fonts.ready;

  await Promise.all(
    Array.from(root.querySelectorAll("img")).map((img) =>
      img.complete
        ? null
        : new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
          }),
    ),
  );

  // html2canvas ignores CSS filters, so build the white invoice logo by hand.
  let whiteLogo = null;
  try {
    const img = root.querySelector(".invoice-logo");
    if (img?.naturalWidth) {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0);
      x.globalCompositeOperation = "source-in";
      x.fillStyle = "#ffffff";
      x.fillRect(0, 0, c.width, c.height);
      whiteLogo = c.toDataURL("image/png");
    }
  } catch {
    /* keep the logo as it is */
  }

  const onclone = (clonedDoc) => {
    // The page is scaled down on phones for viewing; capture at full A4 size.
    clonedDoc.querySelectorAll("[data-pdf-fix]").forEach((el) => {
      el.style.transform = "none";
      el.style.overflow = "visible";
      el.style.width = `${A4_W}px`;
      el.style.height = "auto";
    });
    if (whiteLogo) {
      clonedDoc.querySelectorAll(".invoice-logo").forEach((img) => {
        img.src = whiteLogo;
        img.style.filter = "none";
      });
    }
  };

  const capture = (el) => {
    const h = Math.ceil(el.scrollHeight);
    return html2canvas(el, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: A4_W,
      height: h,
      windowWidth: A4_W,
      windowHeight: h,
      scrollX: 0,
      scrollY: -window.scrollY,
      onclone,
    });
  };

  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210;
  const H = 297;
  let first = true;

  const put = (canvas) => {
    if (!first) pdf.addPage();
    first = false;
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.92),
      "JPEG",
      0,
      0,
      W,
      H,
      undefined,
      "FAST",
    );
  };

  // Shrinks a canvas to fit one A4 page, centred on white.
  const fitOnePage = (canvas) => {
    const pw = canvas.width;
    const ph = Math.round(pw * (H / W));
    const fit = Math.min(1, ph / canvas.height);
    const dw = Math.round(canvas.width * fit);
    const dh = Math.round(canvas.height * fit);
    const ox = Math.floor((pw - dw) / 2);

    const page = document.createElement("canvas");
    page.width = pw;
    page.height = ph;
    const ctx = page.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, pw, ph);

    if (ox > 0) {
      ctx.drawImage(canvas, 0, 0, 1, canvas.height, 0, 0, ox + 1, dh);
      ctx.drawImage(
        canvas,
        canvas.width - 1,
        0,
        1,
        canvas.height,
        ox + dw - 1,
        0,
        pw - (ox + dw) + 1,
        dh,
      );
    }

    ctx.drawImage(canvas, ox, 0, dw, dh);
    return page;
  };

  // The agreement is made of fixed pages: one PDF page for each.
  const fixedPages = Array.from(root.querySelectorAll(".ag-page"));
  if (fixedPages.length) {
    for (const el of fixedPages) {
      put(fitOnePage(await capture(el)));
    }
    return pdf;
  }

  const canvas = await capture(root);
  const heightMm = (canvas.height * W) / canvas.width;

  if (heightMm <= H + 200 * (W / A4_W)) {
    put(fitOnePage(canvas));
  } else {
    const slice = Math.floor(canvas.width * (H / W));
    const pages = Math.ceil(canvas.height / slice);

    for (let p = 0; p < pages; p++) {
      const sy = p * slice;
      const ch = Math.min(slice, canvas.height - sy);
      if (ch < 8) continue;

      const page = document.createElement("canvas");
      page.width = canvas.width;
      page.height = slice;
      const ctx = page.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, page.width, page.height);
      ctx.drawImage(canvas, 0, sy, canvas.width, ch, 0, 0, canvas.width, ch);
      put(page);
    }
  }

  return pdf;
};
