// Keep the displayed number, dial link and organization metadata in sync.
function phone(value?: string) {
  const digits = value?.replace(/[\s()-]/g, '');
  return digits && /^\+?\d+$/.test(digits) ? digits : undefined;
}

export const business = phone(import.meta.env.PUBLIC_BUSINESS_PHONE) ?? '15508556731';
export const support = phone(import.meta.env.PUBLIC_SUPPORT_PHONE) ?? business;
