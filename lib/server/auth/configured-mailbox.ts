/** Read one bare mailbox from operator configuration. */
export function configuredMailbox(value: string | undefined): string | null {
  const address = value?.trim();
  return address && address.length <= 254 &&
    /^[a-z\d_+~-]+(?:\.[a-z\d_+~-]+)*@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(address)
    ? address
    : null;
}
