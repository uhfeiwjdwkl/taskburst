/** Three-way merge: only locally changed fields/items override the latest cloud copy. */
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const object = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
const identified = (v: any) => Array.isArray(v) && v.every(i => object(i) && typeof i.id === 'string');
export function mergeSyncValue(base: any, local: any, remote: any): any {
  if (equal(local, base)) return remote;
  if (equal(remote, base)) return local;
  if (identified(local) && identified(remote) && (base === undefined || identified(base))) {
    const baseline = new Map((base || []).map((i: any) => [i.id, i]));
    const cloud = new Map(remote.map((i: any) => [i.id, i]));
    const device = new Map(local.map((i: any) => [i.id, i]));
    const result: any[] = [];
    for (const item of local) {
      const previous = baseline.get(item.id);
      if (!cloud.has(item.id)) {
        // Remote deletion wins for an unchanged item; local edits/new items survive.
        if (!baseline.has(item.id) || !equal(item, previous)) result.push(item);
      } else result.push(mergeSyncValue(previous, item, cloud.get(item.id)));
    }
    for (const item of remote) {
      // Absence only means deletion when the item was in the known baseline.
      if (!device.has(item.id) && !baseline.has(item.id)) result.push(item);
    }
    return result;
  }
  if (object(local) && object(remote) && (base === undefined || object(base))) {
    const result = { ...remote };
    for (const key of new Set([...Object.keys(base || {}), ...Object.keys(local)])) {
      if (equal(local[key], base?.[key])) continue;
      if (!(key in local)) delete result[key];
      else result[key] = mergeSyncValue(base?.[key], local[key], remote[key]);
    }
    return result;
  }
  return local;
}
export function mergeQueuedCollection(base: string | null | undefined, local: string | null, remote: any): string | null {
  try {
    const device = local === null ? null : JSON.parse(local);
    const cloud = typeof remote === 'string' ? JSON.parse(remote) : remote;
    const baseline = base == null ? undefined : JSON.parse(base);
    if (!identified(device) || !identified(cloud)) return null;
    return JSON.stringify(mergeSyncValue(baseline, device, cloud));
  } catch { return null; }
}
