interface IAccountsReport {
    /** The account's nature type: ASSET, LIABILITY, INCOME or EXPENSE. */
    accountType?: string;
    accountId: number;
    accountCode: string;
    accountName: string;
    totalDebit: number;
    totalCredit: number;
    /** Debits less credits: positive is a debit balance, negative a credit one. */
    balance: number;
}

export default IAccountsReport;
