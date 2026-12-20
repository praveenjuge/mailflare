/** Password sign-in stays on unless COWORKINC_PASSWORD_LOGIN is exactly "off" (case and surrounding space ignored). */
export function isPasswordLoginEnabled(env: Pick<CloudflareEnv, "COWORKINC_PASSWORD_LOGIN">): boolean {
	return env.COWORKINC_PASSWORD_LOGIN?.trim().toLowerCase() !== "off";
}
