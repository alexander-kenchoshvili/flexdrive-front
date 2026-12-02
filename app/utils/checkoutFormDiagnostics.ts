// Diagnostics contain only fixed field names/codes, never entered values or raw messages.
export const checkoutDiagnosticFields = [
  "buyer_type", "company_name", "company_identification_code", "company_is_vat_registered",
  "first_name", "last_name", "personal_number", "email", "phone", "delivery_region_id",
  "delivery_city_id", "delivery_service_slug", "city", "address_line", "terms_accepted",
  "payment_method", "note",
] as const;
type DiagnosticField = typeof checkoutDiagnosticFields[number];
type IssueCode = "required" | "selection_required" | "acceptance_required" | "invalid_format"
  | "too_long" | "unavailable" | "invalid";
export type CheckoutFormDiagnostics = {
  origin: "browser" | "server";
  payment_method: "card" | "cash_on_delivery" | "credo_installment" | "credo_dayavi" | "unknown";
  fields: Array<{ field: DiagnosticField; code: IssueCode }>;
  http_status?: number;
};

const requiredMessages = new Set([
  "შეიყვანე სახელი.", "შეიყვანე გვარი.", "შეიყვანე ტელეფონის ნომერი.",
  "შეიყვანე მისამართი.", "შეიყვანე კომპანიის დასახელება.", "შეიყვანე საიდენტიფიკაციო კოდი.",
  "This field is required.", "This field may not be blank.", "This field may not be null.",
]);
const selectionMessages = new Set([
  "აირჩიე რეგიონი.", "აირჩიე ქალაქი ან სოფელი.",
  "აირჩიე, არის თუ არა კომპანია დღგ-ის გადამხდელი.",
]);
const formatMessages = new Set([
  "შეიყვანე 11-ნიშნა პირადი ნომერი.", "შეიყვანე 9-ნიშნა საიდენტიფიკაციო კოდი.",
  "შეიყვანე ქართული მობილურის ნომერი, მაგალითად: 555 12 34 56.",
  "ელფოსტის ფორმატი არასწორია.", "Enter a valid email address.", "A valid integer is required.",
]);
const unavailableMessages = new Set([
  "ნაღდი ანგარიშსწორებით გადახდა ამჟამად მიუწვდომელია.",
  "კრედოს დაფინანსება ამჟამად მიუწვდომელია.", "Card payments are temporarily unavailable.",
]);
const issueCode = (message: string): IssueCode => {
  if (requiredMessages.has(message)) return "required";
  if (selectionMessages.has(message)) return "selection_required";
  if (message === "შეკვეთის დასადასტურებლად დაეთანხმეთ წესებსა და პირობებს.") return "acceptance_required";
  if (formatMessages.has(message)) return "invalid_format";
  if (/^Ensure this field has no more than (?:11|32|50|120|150|254|255) characters\.$/.test(message)) return "too_long";
  if (unavailableMessages.has(message)) return "unavailable";
  return "invalid";
};

export const checkoutFormDiagnostics = (
  errors: Record<string, unknown>, origin: CheckoutFormDiagnostics["origin"],
  paymentMethod: unknown, httpStatus?: number | null,
): CheckoutFormDiagnostics | null => {
  const fields: CheckoutFormDiagnostics["fields"] = [];
  for (const field of checkoutDiagnosticFields) {
    const message = errors[field];
    if (typeof message === "string" && message.trim()) fields.push({ field, code: issueCode(message.trim()) });
  }
  if (!fields.length) return null;
  const method = typeof paymentMethod === "string"
    && ["card", "cash_on_delivery", "credo_installment", "credo_dayavi"].includes(paymentMethod)
    ? paymentMethod as CheckoutFormDiagnostics["payment_method"] : "unknown";
  return {
    origin, payment_method: method, fields,
    ...(origin === "server" && typeof httpStatus === "number" && Number.isInteger(httpStatus)
      && httpStatus >= 400 && httpStatus <= 599 ? { http_status: httpStatus } : {}),
  };
};
