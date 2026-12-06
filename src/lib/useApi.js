import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Small data-fetching helper for the dashboard views.
 *
 * The loader is kept in a ref so inline closures do not retrigger the effect;
 * pass only values that should force a refetch through `deps`.
 */
export default function useApi(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let active = true;
    setState({ data: null, loading: true, error: null });
    Promise.resolve()
      .then(() => loaderRef.current())
      .then((data) => {
        if (active) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (active) setState({ data: null, loading: false, error });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const retry = useCallback(() => setNonce((current) => current + 1), []);
  return { ...state, retry };
}
