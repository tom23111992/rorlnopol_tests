import { attachment } from 'allure-js-commons';

export const attachJson = async (name: string, value: unknown): Promise<void> => {
  await attachment(name, JSON.stringify(value, null, 2), 'application/json');
};

export const attachImage = async (name: string, png: Buffer): Promise<void> => {
  await attachment(name, png, 'image/png');
};
