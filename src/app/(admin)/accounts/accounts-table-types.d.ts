import type { Account } from "./types";
import type { SsoInfo } from "./sso-setup-utils";

export type AccountsTableProps = {
	accounts: Account[];
	currentUserId?: string;
	isPrimaryAdmin: boolean;
	loading: boolean;
	selected: Set<string>;
	onSelectedChange: (selected: Set<string>) => void;
	onDeleteSelected: () => void;
	onRestore: (account: Account) => void;
	restoringId: string | null;
	/** Set when single sign-on is on: adds the SSO column and the two setup actions. */
	sso?: SsoInfo | null;
	onSsoEmail?: () => void;
	onSsoLinks?: () => void;
};

export type DeleteAccountsDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	accounts: Account[];
	candidates: Account[];
	onDeleted: () => void;
};
