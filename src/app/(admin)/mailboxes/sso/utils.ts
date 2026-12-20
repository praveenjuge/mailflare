export type SsoUser = { id: string; name: string; email: string; resetEmail: string | null; role: "admin" | "user" };
export type SsoUsersResponse = { enabled: boolean; passwordLoginEnabled: boolean; label: string | null; users: SsoUser[] };
export type SetupLinkRow = { userId: string; email: string; link: string };
export type SetupEmailResult = { userId: string; email: string; status: "sent" | "no_recovery_email" | "no_sender" | "failed" };

/** One line per account, for pasting into a message. */
export function linksAsText(rows: SetupLinkRow[]): string {
	return rows.map((row) => `${row.email}: ${row.link}`).join("\n");
}

/** How many accounts got each outcome. */
export function countResults(results: SetupEmailResult[]): Record<SetupEmailResult["status"], number> {
	const counts = { sent: 0, no_recovery_email: 0, no_sender: 0, failed: 0 };
	for (const result of results) counts[result.status] += 1;
	return counts;
}
