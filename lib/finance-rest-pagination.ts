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