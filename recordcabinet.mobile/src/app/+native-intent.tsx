/** Discogs sends its one-time code back in a link. The open Discogs screen picks it up, so don't navigate. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.includes('oauth_verifier=')) return path;
  return initial ? '/discogs' : null;
}
