export const exampleIds = ["teacher", "physio", "recipes", "gym", "invoices", "assistant"] as const;
export type ExampleId = (typeof exampleIds)[number];
