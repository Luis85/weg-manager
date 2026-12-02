import { bankTransactionType, costPostingType } from "../../domain/finance";
import { defineModule } from "../module";
import type { UserMessage } from "../shell";
import type { InvalidInvoiceLedgerError } from "./error";
import type { FinanceCatalog } from "./i18n/catalog";
import { financeDe } from "./i18n/de";
import { financeEn } from "./i18n/en";
import { InvoiceBalanceRoute } from "./routes";
import { ledgerWritesLayer } from "./storage";

const describe = (error: InvalidInvoiceLedgerError, { errors }: FinanceCatalog): UserMessage => ({
  severity: "warning",
  ...errors[error.reason],
});
export const financeModule = defineModule({
  name: "finance",
  catalog: { de: financeDe, en: financeEn },
  errors: { tags: { InvalidInvoiceLedgerError: true }, describe },
  noteTypes: [costPostingType, bankTransactionType],
  routes: [InvoiceBalanceRoute],
  services: ledgerWritesLayer,
});
