import guide from "../../../docs/contracts-guide.md?raw";

const contracts = import.meta.glob<string>("../../../docs/contracts/DV-*.md", {
  eager: true,
  import: "default",
  query: "?raw",
});

const encoder = new TextEncoder();

export const fileContractEntries = [
  { path: "Dateivertraege.md", bytes: encoder.encode(guide) },
  ...Object.entries(contracts).map(([source, contents]) => ({
    path: `contracts/${source.slice(source.lastIndexOf("/") + 1)}`,
    bytes: encoder.encode(contents),
  })),
];
