export type FinanceRowsResult<T> =
  | { ok: true; rows: T[] }
  | { ok: false; error: string };

type FinanceRowsOptions = {
  pageSize?: number;
  maxPages?: number;
};

/**
 * Read every row from a workspace-scoped PostgREST query.
 * Callers must include a deterministic order (with a unique tie-breaker).
 * A failed page never becomes an apparently complete, partial register.
 */
export async function fetchAllFinanceRows<T>(
  url: string,
  headers: Record<string, string>,
  label: string,
  options: FinanceRowsOptions = {},
): Promise<FinanceRowsResult<T>> {
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? 500));
  const maxPages = Math.max(1, Math.floor(options.maxPages ?? 100));
  let source: URL;

  try {
    source = new URL(url);
  } catch {
    return { ok: false, error: `Unable to load ${label}: invalid data request.` };
  }

  const baseParams = new URLSearchParams(source.search);
  baseParams.delete("limit");
  baseParams.delete("offset");
  const rows: T[] = [];

  for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
    const params = new URLSearchParams(baseParams);
    params.set("limit", String(pageSize));
    params.set("offset", String(pageIndex * pageSize));

    const pageUrl = new URL(source.toString());
    pageUrl.search = params.toString();

    let response: Response;
    try {
      response = await fetch(pageUrl.toString(), { headers, cache: "no-store" });
    } catch {
      return { ok: false, error: `Unable to load ${label}. Please retry.` };
    }

    if (!response.ok) {
      console.error(`Finance register request failed (${label}) with status ${response.status}.`);
      return { ok: false, error: `Unable to load ${label}.` };
    }

    let page: unknown;
    try {
      page = await response.json();
    } catch {
      return { ok: false, error: `The ${label} register returned an invalid response.` };
    }

    if (!Array.isArray(page)) {
      return { ok: false, error: `The ${label} register returned an invalid response.` };
    }

    rows.push(...(page as T[]));
    if (page.length < pageSize) {
      return { ok: true, rows };
    }
  }

  return {
    ok: false,
    error: `The ${label} register exceeds the safe retrieval limit. No partial list was returned.`,
  };
}

/**
 * Fetch rows for a set of known UUIDs without building oversized PostgREST URLs.
 * The caller must keep the base query workspace-scoped and select stable IDs.
 * Any failed chunk fails the whole lookup so linked names are never silently omitted.
 */
export async function fetchFinanceRowsByIds<T>(
  url: string,
  headers: Record<string, string>,
  ids: string[],
  label: string,
  options: { chunkSize?: number; idColumn?: string } = {},
): Promise<FinanceRowsResult<T>> {
  const uniqueIds = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return { ok: true, rows: [] };

  const chunkSize = Math.max(1, Math.min(200, Math.floor(options.chunkSize ?? 150)));
  const idColumn = options.idColumn ?? "id";
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(idColumn)) {
    return { ok: false, error: `Unable to load ${label}: invalid identifier column.` };
  }

  let source: URL;
  try {
    source = new URL(url);
  } catch {
    return { ok: false, error: `Unable to load ${label}: invalid data request.` };
  }

  const rows: T[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += chunkSize) {
    const chunk = uniqueIds.slice(offset, offset + chunkSize);
    const pageUrl = new URL(source.toString());
    const params = pageUrl.searchParams;
    params.set(idColumn, `in.(${chunk.join(",")})`);
    pageUrl.search = params.toString();

    let response: Response;
    try {
      response = await fetch(pageUrl.toString(), { headers, cache: "no-store" });
    } catch {
      return { ok: false, error: `Unable to load linked ${label}. Please retry.` };
    }

    if (!response.ok) {
      console.error(`Finance linked lookup failed (${label}) with status ${response.status}.`);
      return { ok: false, error: `Unable to load linked ${label}.` };
    }

    let page: unknown;
    try {
      page = await response.json();
    } catch {
      return { ok: false, error: `The linked ${label} lookup returned an invalid response.` };
    }

    if (!Array.isArray(page)) {
      return { ok: false, error: `The linked ${label} lookup returned an invalid response.` };
    }

    rows.push(...(page as T[]));
  }

  return { ok: true, rows };
}
