import "../../../styles/pages/document/templates/QuotationTemplate.css";

const formatCurrency = (value) => {
  const amount = Number(value || 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const formatDate = (value) => {
  if (!value) return "—";

  const dateString = String(value);

  // Avoid timezone changes for date-only values.
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [year, month, day] = dateString.split("-");
    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return dateString;

  return date.toLocaleDateString("en-GB");
};

function QuotationTemplate({ data = {} }) {
  const customerName = data.customerName || "Customer Name";
  const eventDate = formatDate(data.eventDate);
  const quotationDate = new Date().toLocaleDateString("en-GB");

  const description =
    data.description ||
    data.projectName ||
    data.projectType ||
    "Photography Services";

  const packageName = data.packageName || "Custom";
  const quantity = Math.max(1, Number(data.quantity) || 1);

  const quotationAmount = Math.max(
    0,
    Number(data.quotationAmount ?? data.projectAmount) || 0,
  );

  // Display only the items selected by the admin.
  const services = Array.isArray(data.services) ? data.services : [];
  const deliverables = Array.isArray(data.deliverables)
    ? data.deliverables
    : [];

  return (
    <div className="quotation-template">
      {/* DECORATIVE BACKGROUND */}
      <div className="quotation-decoration quotation-top-shape" />
      <div className="quotation-decoration quotation-left-lines" />
      <div className="quotation-decoration quotation-right-lines" />
      <div className="quotation-decoration quotation-bottom-line" />
      <div className="quotation-decoration quotation-diamond" />
      <div className="quotation-decoration quotation-leaf quotation-leaf-left" />
      <div className="quotation-decoration quotation-leaf quotation-leaf-right" />

      {/* HEADER */}
      <header className="quotation-header">
        <img
          src={`${import.meta.env.BASE_URL}infinity-pixel-logo.png`}
          alt="Infinity Pixel Studios"
          className="quotation-logo"
        />

        <h1>QUOTATION</h1>
      </header>

      {/* CUSTOMER INFORMATION */}
      <div className="quotation-customer-info">
        <span>
          Name: <strong>{customerName}</strong>
        </span>

        <span className="quotation-separator">|</span>

        <span>
          Event Date: <strong>{eventDate}</strong>
        </span>

        <span className="quotation-separator">|</span>

        <span>
          Quotation Date: <strong>{quotationDate}</strong>
        </span>
      </div>

      {/* PRICING TABLE */}
      <section className="quotation-table-section">
        <div className="quotation-table-header">
          <span>Description</span>
          <span>Package</span>
          <span>QTY</span>
          <span>Price</span>
        </div>

        <div className="quotation-table-row">
          <span>{description}</span>
          <span>{packageName}</span>
          <span>{quantity}</span>
          <span>{formatCurrency(quotationAmount)}</span>
        </div>
      </section>

      {/* TOTAL */}
      <div className="quotation-total">
        <span>Total</span>
        <strong>{formatCurrency(quotationAmount)}</strong>
      </div>

      {/* SELECTED SERVICES AND DELIVERABLES */}
      <section className="quotation-details">
        <div className="quotation-services">
          <h3>Services</h3>

          {services.map((service, index) => (
            <p key={`${service}-${index}`}>- {service}</p>
          ))}
        </div>

        <div className="quotation-deliverables">
          <h3>Deliverables</h3>

          {deliverables.map((item, index) => (
            <p key={`${item}-${index}`}>{item}</p>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="quotation-footer">
        <h3>INFINITY PIXEL STUDIOS©</h3>
        <p>www.infinitypixelphotography.com</p>
      </footer>

      <p className="quotation-terms">(Terms &amp; Conditions apply)</p>
    </div>
  );
}

export default QuotationTemplate;
