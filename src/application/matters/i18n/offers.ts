import type { OfferFieldIssue, OfferInput } from "../../../domain/matters";

type Message = { readonly title: string; readonly detail: string };

export type OffersCatalog = {
  readonly open: string;
  readonly title: string;
  readonly loading: string;
  readonly reload: string;
  readonly empty: string;
  readonly add: string;
  readonly revise: string;
  readonly revisionOf: (version: string) => string;
  readonly save: string;
  readonly cancel: string;
  readonly chooseSupplier: string;
  readonly chooseSource: string;
  readonly missingChoices: string;
  readonly unavailable: string;
  readonly unknown: string;
  readonly scopeDifference: string;
  readonly currentVersions: string;
  readonly previousVersions: string;
  readonly previous: string;
  readonly preference: string;
  readonly prefer: string;
  readonly reviewPreference: (version: string) => string;
  readonly reason: string;
  readonly invalidReason: string;
  readonly preferredOlder: string;
  readonly preferredStale: string;
  readonly fields: Readonly<Record<keyof OfferInput, string>>;
  readonly priceBases: Readonly<Record<"net" | "gross" | "unknown", string>>;
  readonly formatAmount: (amount: number) => string;
  readonly issues: Readonly<Record<OfferFieldIssue["code"], string>>;
  readonly errors: Readonly<Record<"field" | "scope" | "stale" | "revision" | "reason", Message>>;
};

const euros = (locale: string) => {
  const formatter = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });
  return (amount: number) => formatter.format(amount);
};

export const offersDe: OffersCatalog = {
  open: "Angebote vergleichen",
  title: "Angebote vergleichen",
  loading: "Angebote werden geladen …",
  reload: "Angebote neu laden",
  empty: "Für diesen Vorgang sind noch keine Angebote erfasst.",
  add: "Angebot erfassen",
  revise: "Neue Fassung erfassen",
  revisionOf: (version) => `Neue Fassung zu ${version}`,
  save: "Angebotsfassung speichern",
  cancel: "Abbrechen",
  chooseSupplier: "Anbieter auswählen",
  chooseSource: "Quelle auswählen",
  missingChoices:
    "Verknüpfe eine Quelle mit diesem Vorgang und lege einen Anbieter mit der Rolle „Dritte“ in der Gemeinschaft an.",
  unavailable: "Anbieter oder Quelle sind für diese Fassung nicht verfügbar.",
  unknown: "Unbekannt",
  scopeDifference: "Die Angebote beziehen sich auf unterschiedliche Leistungsstände.",
  currentVersions: "Aktuelle Fassungen",
  previousVersions: "Frühere Fassungen",
  previous: "Frühere Fassung",
  preference: "Bevorzugte Fassung",
  prefer: "Präferenz festhalten",
  reviewPreference: (version) => `Präferenz für ${version} prüfen`,
  reason: "Begründung",
  invalidReason: "Gib eine Begründung mit höchstens 2000 Zeichen ein.",
  preferredOlder:
    "Die Präferenz bleibt bei dieser Fassung. Prüfe die neue Fassung, bevor du sie bevorzugst.",
  preferredStale:
    "Die Grundlage der gespeicherten Präferenz hat sich geändert. Prüfe die Fassung erneut.",
  fields: {
    community_id: "Gemeinschaft",
    matter_id: "Vorgang",
    supplier_id: "Anbieter",
    source_id: "Quelle",
    version: "Angebotsfassung",
    scope_version: "Leistungsstand",
    amount_eur: "Betrag in EUR",
    price_basis: "Preisgrundlage",
    execution_on: "Ausführungstermin",
    valid_until: "Angebotsbindung bis",
    exclusions: "Ausschlüsse",
    supersedes_id: "Vorgängerfassung",
  },
  priceBases: { net: "Netto", gross: "Brutto", unknown: "Ungeklärt" },
  formatAmount: euros("de-DE"),
  issues: {
    "field.missing": "Ergänze diese Angabe.",
    "field.reference": "Wähle einen verfügbaren Eintrag.",
    "field.date": "Gib ein gültiges Datum ein.",
    "offer.version": "Gib die Angebotsfassung in einer kurzen Zeile ein.",
    "offer.scope-version": "Gib den Leistungsstand in einer kurzen Zeile ein.",
    "offer.amount": "Gib einen Betrag ab null mit bis zu zwei Nachkommastellen ein.",
    "offer.price-basis": "Wähle eine Preisgrundlage.",
    "offer.exclusions": "Kürze die Ausschlüsse.",
  },
  errors: {
    field: {
      title: "Angebotsfassung prüfen",
      detail: "Korrigiere die Angaben und speichere erneut.",
    },
    scope: {
      title: "Zuordnung ist nicht verfügbar",
      detail: "Prüfe Vorgang, Anbieter und Quelle in der Gemeinschaft.",
    },
    stale: {
      title: "Der Vergleich hat sich geändert",
      detail: "Lade den Vergleich neu und prüfe die aktuelle Fassung.",
    },
    revision: {
      title: "Vorgängerfassung prüfen",
      detail: "Wähle die aktuelle Fassung, um eine neue anzulegen.",
    },
    reason: {
      title: "Begründung fehlt oder ist zu lang",
      detail: "Ergänze eine kurze Begründung für die Präferenz.",
    },
  },
};

export const offersEn: OffersCatalog = {
  open: "Compare offers",
  title: "Compare offers",
  loading: "Loading offers …",
  reload: "Reload offers",
  empty: "No offers have been recorded for this matter yet.",
  add: "Record offer",
  revise: "Record new revision",
  revisionOf: (version) => `New revision of ${version}`,
  save: "Save offer revision",
  cancel: "Cancel",
  chooseSupplier: "Select a supplier",
  chooseSource: "Select a source",
  missingChoices: "Link a source to this matter and add a third-party supplier to the community.",
  unavailable: "The supplier or source is unavailable for this revision.",
  unknown: "Unknown",
  scopeDifference: "The offers cover different scope versions.",
  currentVersions: "Current revisions",
  previousVersions: "Earlier revisions",
  previous: "Earlier revision",
  preference: "Preferred revision",
  prefer: "Record preference",
  reviewPreference: (version) => `Review preference for ${version}`,
  reason: "Reason",
  invalidReason: "Enter a reason of up to 2,000 characters.",
  preferredOlder:
    "The preference remains with this revision. Review the new revision before choosing it.",
  preferredStale: "The evidence for the saved preference has changed. Review the revision again.",
  fields: {
    community_id: "Community",
    matter_id: "Matter",
    supplier_id: "Supplier",
    source_id: "Source",
    version: "Offer revision",
    scope_version: "Scope version",
    amount_eur: "Amount in EUR",
    price_basis: "Price basis",
    execution_on: "Execution date",
    valid_until: "Offer valid until",
    exclusions: "Exclusions",
    supersedes_id: "Previous revision",
  },
  priceBases: { net: "Net", gross: "Gross", unknown: "Unconfirmed" },
  formatAmount: euros("en-GB"),
  issues: {
    "field.missing": "Provide this information.",
    "field.reference": "Select an available record.",
    "field.date": "Enter a valid date.",
    "offer.version": "Enter the offer revision on one short line.",
    "offer.scope-version": "Enter the scope version on one short line.",
    "offer.amount": "Enter a non-negative amount with up to two decimal places.",
    "offer.price-basis": "Select a price basis.",
    "offer.exclusions": "Shorten the exclusions.",
  },
  errors: {
    field: {
      title: "Review the offer revision",
      detail: "Correct the information and save again.",
    },
    scope: {
      title: "The association is unavailable",
      detail: "Check the matter, supplier and source in this community.",
    },
    stale: {
      title: "The comparison has changed",
      detail: "Reload the comparison and review the current revision.",
    },
    revision: {
      title: "Review the previous revision",
      detail: "Select the current revision before recording a new one.",
    },
    reason: {
      title: "The reason is missing or too long",
      detail: "Enter a short reason for the preference.",
    },
  },
};
