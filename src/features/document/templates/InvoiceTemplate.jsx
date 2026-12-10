import { LOGO_WHITE, TAGLINE, WATERMARK } from "../assets/invoiceAssets";
import "../../../styles/pages/document/templates/InvoiceTemplate.css";

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

const formatCurrency = (value) => {
  const amount = Number(value || 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
};

// Output looks like the reference: "06 JAN 2026"
const formatDate = (value) => {
  if (!value) return "—";

  if (typeof value === "string") {
    // yyyy-mm-dd (no timezone shifting)
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
      const [year, month, day] = value.slice(0, 10).split("-");
      return `${day} ${MONTHS[Number(month) - 1] || month} ${year}`;
    }

    // dd/mm/yyyy (do NOT let new Date() read it as mm/dd/yyyy)
    const dmy = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmy) {
      return `${dmy[1]} ${MONTHS[Number(dmy[2]) - 1] || dmy[2]} ${dmy[3]}`;
    }
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  const day = String(date.getDate()).padStart(2, "0");
  return `${day} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

const todayISO = () => {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};

function InvoiceTemplate({ data = {} }) {
  const customerName = data.customerName || "Customer Name";
  const clientId = data.clientId || "—";

  const invoiceNumber = data.invoiceNumber || clientId;
  const invoiceDate = formatDate(data.invoiceDate || todayISO());

  const projectName =
    data.projectName || data.projectType || "Photography Services";

  const paymentMode = data.paymentMode || "—";
  const upiTransactionId = data.upiTransactionId || data.transactionId || "";

  const projectAmount = Math.max(0, Number(data.projectAmount) || 0);

  // The big figure bottom-right. Pass `totalAmount` to override;
  // by default it equals the amount in the table row (like the reference).
  const totalAmount =
    data.totalAmount !== undefined && data.totalAmount !== ""
      ? Math.max(0, Number(data.totalAmount) || 0)
      : projectAmount;

  const accountName = data.accountName || "";
  const accountNumber = data.accountNumber || "";
  const ifscCode = data.ifscCode || "";
  const branchName = data.branchName || data.branch || "";

  const hasAccountDetails =
    accountName || accountNumber || ifscCode || branchName;

  return (
    <div className="invoice-template">
      {/* HEADER: logo + "/ Capture & Create", both cut from the reference */}
      <header className="invoice-header">
        <img
          src={LOGO_WHITE}
          alt="Infinity Pixel Studios Logo"
          className="invoice-logo"
        />
        <img
          src={TAGLINE}
          alt="Capture & Create"
          className="invoice-tagline-img"
        />
      </header>

      {/* WATERMARK (direct child of the page so it centres on the page) */}
      <div className="invoice-watermark" aria-hidden="true">
        <img src={WATERMARK} alt="" />
      </div>

      {/* MAIN CONTENT */}
      <main className="invoice-content">
        {/* CUSTOMER DETAILS */}
        <section className="invoice-top-details">
          <div>
            <h1>{customerName}</h1>
            <p className="invoice-date">{invoiceDate}</p>
            <p className="invoice-number">Invoice No. {invoiceNumber}</p>
          </div>

          <h2 className="invoice-studio-name">Infinity Pixel Studios</h2>
        </section>

        {/* PAYMENT TABLE */}
        <section className="invoice-payment-section">
          <div className="invoice-table-header">
            <span>DESCRIPTION</span>
            <span>Payment mode</span>
            <span>Amount (inr)</span>
          </div>

          <div className="invoice-table-row">
            <span className="invoice-description">{projectName}</span>

            <div className="invoice-payment-mode">
              <span className="invoice-payment-mode-name">{paymentMode}</span>
              {upiTransactionId && (
                <small className="invoice-upi">
                  UPI transaction ID: {upiTransactionId}
                </small>
              )}
            </div>

            <span className="invoice-payment-amount">
              {formatCurrency(projectAmount)}
            </span>
          </div>
        </section>

        {/* ACCOUNT DETAILS */}
        <section className="invoice-account-section">
          <div className="invoice-account-heading">
            <span>ACCOUNT DETAILS</span>
            <span className="invoice-total-label">TOTAL</span>
          </div>

          <div className="invoice-account-content">
            <div className="invoice-account-details">
              {accountName && <p>Name: {accountName}</p>}
              {accountNumber && <p>Acc no. {accountNumber}</p>}
              {ifscCode && <p>Ifsc. {ifscCode}</p>}
              {branchName && <p>Branch. {branchName}</p>}

              {!hasAccountDetails && (
                <p>Please contact the studio for payment details.</p>
              )}
            </div>

            <strong className="invoice-total">
              {formatCurrency(totalAmount)}
            </strong>
          </div>
        </section>
      </main>
    </div>
  );
}

export default InvoiceTemplate;
