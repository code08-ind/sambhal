/** The web preview sends codes only on the test server, which doesn't ask */
export const captchaToken = (): Promise<string | undefined> => Promise.resolve(undefined);
export const CaptchaHost = () => null;
