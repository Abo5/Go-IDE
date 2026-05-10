import {useEffect, useState} from 'react';
import {useCloudClients} from './CloudClientsContext';

export type ServiceHealth = 'unknown' | 'ok' | 'down' | 'disabled';

export interface CloudHealth {
  resolver: ServiceHealth;
  build: ServiceHealth;
  lsp: ServiceHealth;
  /** Aggregate: ok if every configured service is ok; down if any is down. */
  overall: ServiceHealth;
  /** Last successful check timestamp (ms). 0 if never. */
  checkedAt: number;
}

const INITIAL: CloudHealth = {
  resolver: 'unknown',
  build: 'unknown',
  lsp: 'unknown',
  overall: 'unknown',
  checkedAt: 0,
};

function aggregate(parts: ServiceHealth[]): ServiceHealth {
  const considered = parts.filter(p => p !== 'disabled');
  if (considered.length === 0) {return 'disabled';}
  if (considered.includes('down')) {return 'down';}
  if (considered.every(p => p === 'ok')) {return 'ok';}
  return 'unknown';
}

/**
 * Polls each configured cloud service's `/healthz` on an interval and
 * returns the aggregate state. Polling is paused when no client is
 * configured (Settings → Cloud is empty) so the hook is free in dev.
 */
export function useCloudHealth(intervalMs: number = 30_000): CloudHealth {
  const {moduleResolver, build, lsp} = useCloudClients();
  const [state, setState] = useState<CloudHealth>(INITIAL);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      const checks = await Promise.all([
        moduleResolver
          ? moduleResolver.health().then(ok => (ok ? 'ok' : 'down')).catch(() => 'down')
          : Promise.resolve<ServiceHealth>('disabled'),
        build
          ? build.health().then(ok => (ok ? 'ok' : 'down')).catch(() => 'down')
          : Promise.resolve<ServiceHealth>('disabled'),
        // LSP doesn't expose health() — but the server does have /healthz at
        // the same origin. We piggy-back on a fetch to <ws-url with http>/healthz.
        // Skip for now; mark "disabled" if LSP not configured, else "unknown".
        Promise.resolve<ServiceHealth>(lsp ? 'unknown' : 'disabled'),
      ]);
      const [resolverH, buildH, lspH] = checks as ServiceHealth[];
      if (cancelled) {return;}
      setState({
        resolver: resolverH,
        build: buildH,
        lsp: lspH,
        overall: aggregate([resolverH, buildH, lspH]),
        checkedAt: Date.now(),
      });
    };
    void tick();
    const t = setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [moduleResolver, build, lsp, intervalMs]);

  return state;
}

/** Exposed for testing. */
export {aggregate};
