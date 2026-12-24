/** A namespace's dictionaries: Hebrew must have exactly the English keys. Plurals: key_one, key_two, key_other. */
export type Dict<E extends Record<string, string>> = { en: E; he: { [K in keyof E]: string } }
export const dict = <E extends Record<string, string>>(d: Dict<E>) => d
