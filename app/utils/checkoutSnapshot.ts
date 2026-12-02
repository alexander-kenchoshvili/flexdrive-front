// Only checkout form fields. Never include API tokens, bank/card details or arbitrary state.
const textLimits = {
  buyer_type: 64, company_name: 512, company_identification_code: 128,
  first_name: 512, last_name: 512, personal_number: 128, email: 512, phone: 128,
  city: 256, address_line: 1024, note: 2048, payment_method: 64, delivery_service_slug: 64,
  delivery_region_name: 256, delivery_city_name: 256,
} as const;
export type CheckoutSnapshot = {
  values: Record<string, string | number | boolean | null>;
  truncated_fields: string[];
};
export const checkoutSnapshot = (input: Record<string, unknown>): CheckoutSnapshot => {
  const values: CheckoutSnapshot["values"] = {}, truncated_fields: string[] = [];
  for (const [field, limit] of Object.entries(textLimits)) {
    const value = input[field];
    if (typeof value === "string") {
      // Count Unicode code points, matching Django's string length checks.
      const characters = Array.from(value);
      values[field] = characters.slice(0, limit).join("");
      if (characters.length > limit) truncated_fields.push(field);
    }
  }
  for (const field of ["delivery_region_id", "delivery_city_id"] as const) {
    const value = input[field];
    if (value === null || (typeof value === "number" && Number.isSafeInteger(value) && value > 0)) values[field] = value;
  }
  for (const field of ["company_is_vat_registered", "terms_accepted"] as const) {
    const value = input[field];
    if (typeof value === "boolean" || (field === "company_is_vat_registered" && value === null)) values[field] = value;
  }
  return { values, truncated_fields };
};
export const hasCheckoutSnapshotInput = ({ values }: CheckoutSnapshot) =>
  ["first_name", "last_name", "personal_number", "email", "phone", "city", "address_line", "note",
    "company_name", "company_identification_code"].some((field) => typeof values[field] === "string" && values[field] !== "")
  || values.delivery_region_id != null || values.delivery_city_id != null || values.terms_accepted === true
  || values.buyer_type === "legal_entity" || values.payment_method !== undefined && values.payment_method !== "card";
