export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export interface Transaction {
  id: number;
  transaction_date: string;
  type: TransactionType;
  amount: number;
  category: string;
  bank_source: string;
  raw_message: string | null;
  owner_name?: string | null;
}

export interface OwnerSummaryItem {
  owner: string;
  income: number;
  expense: number;
  transfer: number;
  balance: number;
  count: number;
}

export interface TransactionSummary {
  totalIncome: number;
  totalExpense: number;
  totalTransfer: number;
  netBalance: number;
  incomeCount: number;
  expenseCount: number;
  transferCount: number;
  totalCount: number;
}

export interface MonthlyTrendPoint {
  monthKey: string; // YYYY-MM
  label: string;    // e.g. 'พ.ย. 69'
  income: number;
  expense: number;
}

export interface AccountBalanceItem {
  source: string;
  income: number;
  expense: number;
  balance: number;
  count: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
}

export interface BudgetItem {
  id?: number;
  category: string;
  monthly_limit: number;
  updated_at?: string;
}

export interface CustomCategory {
  id?: number;
  name: string;
  emoji: string;
  type: 'INCOME' | 'EXPENSE' | 'BOTH';
  color: string;
  isDefault?: boolean;
}
