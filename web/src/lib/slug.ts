// Shared slugify. Must mirror api/src/vault/loader.py:slugify so that
// frontend wikilink resolution and backend slugs agree on the same form.
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
