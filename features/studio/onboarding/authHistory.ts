// The router also stores the initial URL inside its navigation metadata.
// Clean that copy before replacing the URL, or Back can retain a private
// fragment even when the address bar no longer shows it.
export function replacePrivateEntry(destination: "/" | "/?entry=register") {
  if (history.state) {
    const clean = JSON.stringify(history.state, (_, value) =>
      typeof value === "string" && /[#?&](?:token|invite)=/.test(value)
        ? destination
        : value,
    );
    history.replaceState(JSON.parse(clean), "");
  }
  history.replaceState(null, "", destination);
}
