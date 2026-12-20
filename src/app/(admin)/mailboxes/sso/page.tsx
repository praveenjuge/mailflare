"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { Cloud, Mail } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { SettingsPage, settingsTableClass } from "@/components/settings/settings-page";
import { useSettingsModal } from "@/components/settings/settings-modal-context";
import { Alert, Button, Checkbox, EmptyState, Panel, SkeletonRows, Table } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { getMailboxesBase } from "../utils";
import { countResults, linksAsText, type SetupEmailResult, type SetupLinkRow, type SsoUsersResponse } from "./utils";

async function readError(res: Response): Promise<string> {
	const data = (await res.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
	return typeof data.error === "string" ? data.error : "";
}

/** Accounts with no single sign-on link yet: the admin mails them a setup link or creates the links to hand over. */
export default function SsoUsersPage() {
	const { t } = useLanguage();
	const router = useRouter();
	const qc = useQueryClient();
	const settingsModal = useSettingsModal();
	const routeBase = getMailboxesBase(usePathname());
	const base = settingsModal?.mailboxesBase ?? routeBase;
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [links, setLinks] = useState<SetupLinkRow[]>([]);

	const list = useQuery({
		queryKey: ["admin", "sso-setup"],
		queryFn: async () => {
			const res = await authFetch("/api/admin/sso-setup");
			if (!res.ok) throw new Error(await readError(res));
			return (await res.json()) as SsoUsersResponse;
		},
	});
	const users = list.data?.users ?? [];
	const label = list.data?.label ?? "SSO";
	const allSelected = users.length > 0 && users.every((user) => selected.has(user.id));
	const chosen = users.filter((user) => selected.has(user.id));

	function toggleAll() {
		setSelected(allSelected ? new Set() : new Set(users.map((user) => user.id)));
	}
	function toggle(id: string) {
		setSelected((current) => {
			const next = new Set(current);
			if (!next.delete(id)) next.add(id);
			return next;
		});
	}

	const send = useMutation({
		mutationFn: async (mode: "email" | "link") => {
			const res = await authFetch("/api/admin/sso-setup", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ userIds: chosen.map((user) => user.id), mode }),
			});
			if (!res.ok) throw new Error((await readError(res)) || t("oidc.admin.failed"));
			return { mode, data: (await res.json()) as { results?: SetupEmailResult[]; links?: SetupLinkRow[] } };
		},
		onSuccess: ({ mode, data }) => {
			if (mode === "link") {
				setLinks(data.links ?? []);
				return;
			}
			const counts = countResults(data.results ?? []);
			if (counts.sent) toast.success(t("oidc.admin.sent", { count: counts.sent }));
			if (counts.no_recovery_email) toast.error(t("oidc.admin.noRecoveryEmail", { count: counts.no_recovery_email }));
			if (counts.no_sender) toast.error(t("oidc.admin.noSender"));
			if (counts.failed) toast.error(t("oidc.admin.failedCount", { count: counts.failed }));
			void qc.invalidateQueries({ queryKey: ["admin", "sso-setup"] });
		},
	});

	async function copy(text: string) {
		const ok = await navigator.clipboard.writeText(text).then(() => true, () => false);
		toast[ok ? "success" : "error"](t(ok ? "oidc.admin.copied" : "oidc.admin.copyFailed"));
	}

	return (
		<SettingsPage bare crumbs={[{ label: t("mailboxes.title"), onClick: () => router.push(base) }, { label: t("oidc.admin.title", { label }) }]}>
			<p className="text-sm text-fg-muted">{t("oidc.admin.description", { label })}</p>
			{list.isLoading && <SkeletonRows />}
			{list.isError && <Alert tone="danger" role="alert">{(list.error as Error).message || t("oidc.admin.failed")}</Alert>}
			{list.data && !list.data.enabled && <Alert tone="warning" role="status">{t("oidc.admin.off")}</Alert>}
			{list.data?.enabled && users.length === 0 && <EmptyState>{t("oidc.admin.none", { label })}</EmptyState>}
			{users.length > 0 && (
				<>
					<div className="flex flex-wrap items-center gap-2">
						<span className="mr-auto text-sm text-fg-muted">{t("oidc.admin.selected", { count: chosen.length, total: users.length })}</span>
						<Button variant="outline" disabled={chosen.length === 0 || send.isPending} onClick={() => send.mutate("email")}>
							<Mail className="h-4 w-4" />
							{t("oidc.admin.sendEmail")}
						</Button>
						<Button variant="outline" disabled={chosen.length === 0 || send.isPending} onClick={() => send.mutate("link")}>
							<Cloud className="h-4 w-4" />
							{t("oidc.admin.createLink")}
						</Button>
					</div>
					{send.isError && <Alert tone="danger" role="alert">{(send.error as Error).message}</Alert>}
					<Table className={settingsTableClass}>
						<thead>
							<tr>
								<th className="w-10"><Checkbox checked={allSelected} onChange={toggleAll} aria-label={t("oidc.admin.selectAll")} /></th>
								<th>{t("common.name")}</th>
								<th className="hidden md:table-cell">{t("oidc.admin.personalEmail")}</th>
							</tr>
						</thead>
						<tbody>
							{users.map((user) => (
								<tr key={user.id}>
									<td><Checkbox checked={selected.has(user.id)} onChange={() => toggle(user.id)} aria-label={user.email} /></td>
									<td>
										<span className="block truncate font-medium text-fg">{user.name}</span>
										<span className="block truncate text-fg-muted">{user.email}</span>
									</td>
									<td className="hidden text-fg-muted md:table-cell">{user.resetEmail ?? t("oidc.admin.noPersonalEmail")}</td>
								</tr>
							))}
						</tbody>
					</Table>
				</>
			)}
			{links.length > 0 && (
				<Panel padding="lg" className="space-y-3">
					<div className="flex items-center gap-2">
						<h2 className="mr-auto text-sm font-medium text-fg">{t("oidc.admin.linksTitle")}</h2>
						<Button size="sm" variant="outline" onClick={() => void copy(linksAsText(links))}>{t("oidc.admin.copyAll")}</Button>
					</div>
					<p className="text-xs text-fg-muted">{t("oidc.admin.linksNote", { days: 7, label })}</p>
					<ul className="space-y-2">
						{links.map((row) => (
							<li key={row.userId} className="flex items-center gap-2 text-sm">
								<span className="min-w-0 flex-1 truncate">{row.email}</span>
								<Button size="sm" variant="ghost" onClick={() => void copy(row.link)}>{t("oidc.admin.copy")}</Button>
							</li>
						))}
					</ul>
				</Panel>
			)}
		</SettingsPage>
	);
}
