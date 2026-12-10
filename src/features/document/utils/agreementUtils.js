export const STUDIO = {
  name: "INFINITY PIXEL STUDIOS",
  address: "Muthamizh Nagar, Pallavaram, Chennai",
};

export const todayISO = () => {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};

export const createInitialAgreement = () => ({
  agreementDate: todayISO(),
  clientName: "",
  clientAddress: "",
  eventType: "Wedding",
  eventDate: "",
  startTime: "",
  startLocation: "",
  ceremony: "",
  eventDuration: "",
  endTime: "",
  clientPhone: "",
  clientEmail: "",
  contact1Name: "",
  contact1Phone: "",
  contact2Name: "",
  contact2Phone: "",
  depositAmount: "",
  albumPayment: "",
  studioAddress: STUDIO.address,
});

// 2026-10-29  ->  29-10-2026
export const formatDate = (value) => {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : String(value);
};

// 09:00  ->  09:00AM
export const formatTime = (value) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value || "");
  if (!match) return value || "";
  let hours = Number(match[1]);
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, "0")}:${match[2]}${suffix}`;
};

export const formatINR = (value) =>
  `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
    Number(value) || 0,
  )}`;

// ₹25,000/- Only
export const formatAmountOnly = (value) => `${formatINR(value)}/- Only`;

export const selectedTexts = (items = []) =>
  items
    .filter((item) => item.selected && String(item.text || "").trim())
    .map((item) => item.text.trim());

/* Fee comes from the quotation; the admin only chooses the deposit. */
export const getPayment = (quotation = {}, agreement = {}) => {
  const total = Math.max(0, Number(quotation.quotationAmount) || 0);
  const rawDeposit = Math.max(0, Number(agreement.depositAmount) || 0);
  const deposit = total ? Math.min(rawDeposit, total) : rawDeposit;
  const balance = Math.max(0, total - deposit);
  const depositPercent = total ? Math.round((deposit / total) * 100) : 0;

  return {
    total,
    deposit,
    balance,
    depositPercent,
    balancePercent: total ? 100 - depositPercent : 0,
    depositTooHigh: total > 0 && rawDeposit > total,
  };
};
