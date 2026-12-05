const SECRET_KEY = /password|token|authorization|cookie|cvv|cardnumber/i;

export const masked = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(masked);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SECRET_KEY.test(key) && typeof item === 'string' ? '***' : masked(item),
      ]),
    );
  }
  return value;
};

export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};
