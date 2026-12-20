import { NextResponse } from "next/server";
import { z } from "zod";
import { canManageUsers } from "@/lib/auth/admin";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { isPasswordLoginEnabled } from "@/lib/auth/password-policy";
import { trustedResetOrigin } from "@/lib/auth/password-reset-utils";
import { getOidcConfig } from "@/lib/auth/oidc/config";
import { createSetupLinks, listUsersWithoutSso, sendSetupEmails } from "@/lib/auth/oidc/setup";
import { getServerTranslator } from "@/lib/i18n/server";
import { requireTeamAdmin } from "@/app/api/accounts/utils";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
	userIds: z.array(z.string().min(1).max(100)).min(1).max(200),
	mode: z.enum(["email", "link"]),
});

async function adminAccess(request: Request) {
	const access = await requireTeamAdmin(request);
	if (access.error) return { env: null, error: access.error };
	if (!canManageUsers(access.user!)) return { env: null, error: NextResponse.json({ error: "You do not have permission to manage users" }, { status: 403 }) };
	return { env: access.env, error: null };
}

/** Accounts with no single sign-on link yet, for the admin to follow up. */
export async function GET(request: Request) {
	const access = await adminAccess(request);
	if (access.error) return access.error;
	const env = access.env!;
	const config = getOidcConfig(env);
	if (!config) return NextResponse.json({ enabled: false, passwordLoginEnabled: isPasswordLoginEnabled(env), label: null, users: [] }, { headers: { "Cache-Control": "no-store" } });
	return NextResponse.json(
		{ enabled: true, passwordLoginEnabled: isPasswordLoginEnabled(env), label: config.label, users: await listUsersWithoutSso(env, config.issuer) },
		{ headers: { "Cache-Control": "no-store" } },
	);
}

/** Emails setup links to the chosen accounts' recovery addresses, or creates the links for the admin to copy. */
export async function POST(request: Request) {
	const access = await adminAccess(request);
	if (access.error) return access.error;
	const env = access.env!;
	if (!hasValidSessionMutationOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
	const config = getOidcConfig(env);
	if (!config) return NextResponse.json({ error: "Single sign-on is not turned on" }, { status: 409 });
	const parsed = bodySchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: "Choose at least one account" }, { status: 400 });
	// The link is a credential, so its address never comes from a header the requester controls.
	const origin = trustedResetOrigin(env, request.url);
	if (!origin) return NextResponse.json({ error: "Set APP_URL to this install's public address before creating setup links", code: "app_url_required" }, { status: 409 });
	if (parsed.data.mode === "link") {
		return NextResponse.json({ links: await createSetupLinks(env, { userIds: parsed.data.userIds, origin }) }, { headers: { "Cache-Control": "no-store" } });
	}
	const results = await sendSetupEmails(env, { userIds: parsed.data.userIds, origin, label: config.label, t: await getServerTranslator() });
	return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
