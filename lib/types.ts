export type TransactionType = 'INCOME' | 'EXPENSE';

export interface Transaction {
  id: number;
  transaction_date: string;
  type: TransactionType;
  amount: number;
  category: string;
  bank_source: string;
  raw_message: string | null;
}

export interface TransactionSummary {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  totalCount: number;
}
