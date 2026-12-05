const PLN_FORMAT = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatRol = (amount: number): string => `${PLN_FORMAT.format(amount)} ROL`;

export const parseRol = (text: string): number => {
  const match = /(-?[\d\s.,]+)\s*ROL/.exec(text);
  if (match?.[1] === undefined) {
    throw new Error(`No ROL amount in "${text}"`);
  }
  const digits = match[1].replace(/\s/g, '');
  return Number(digits.includes(',') ? digits.replace(/\./g, '').replace(',', '.') : digits);
};
