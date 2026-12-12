/** The key a rule's condition is matched by: trimmed, Turkish lower case. */
const conditionKey = (condition: string): string =>
  condition.trim().toLocaleLowerCase("tr-TR");

export default conditionKey;
