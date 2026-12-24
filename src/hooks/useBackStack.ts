import { useEffect, useId, useRef } from "react";

type BackLayer = {
  id: string;
  active: boolean;
  close: () => boolean | void;
};

type RegisteredLayer = BackLayer & { token: string; cleanup?: number };

const stack: RegisteredLayer[] = [];
const ignoredPops = new Set<string>();
const staleTokens = new Set<string>();
let tokenId = 0;
let listening = false;

function ensurePopstateListener() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("popstate", () => {
    if (ignoredPops.size > 0) {
      const token = ignoredPops.values().next().value as string;
      ignoredPops.delete(token);
      staleTokens.delete(token);
      return;
    }

    const poppedToken = window.history.state?.__daduBackToken;
    if (staleTokens.has(poppedToken)) {
      staleTokens.delete(poppedToken);
      const stale = stack.find((layer) => layer.token === poppedToken);
      if (stale) stack.splice(stack.indexOf(stale), 1);
      window.history.back();
      return;
    }

    while (stack.length > 0 && !stack[stack.length - 1].active) stack.pop();
    const top = stack.pop();
    if (top) {
      top.active = false;
      if (top.close()) pushLayer(top);
    }
  });
}

function pushLayer(layer: RegisteredLayer) {
  if (layer.cleanup) window.clearTimeout(layer.cleanup);
  layer.cleanup = undefined;
  if (stack.includes(layer)) {
    layer.active = true;
    return;
  }
  layer.active = true;
  layer.token = `dadu-back-${++tokenId}`;
  stack.push(layer);
  window.history.pushState(
    { ...(window.history.state || {}), __daduBackToken: layer.token },
    "",
  );
}

function closeLayer(layer: RegisteredLayer) {
  if (!layer.active) return;
  layer.active = false;
  staleTokens.add(layer.token);
  if (
    stack[stack.length - 1] === layer &&
    window.history.state?.__daduBackToken === layer.token
  ) {
    ignoredPops.add(layer.token);
    window.history.back();
  }
}

function scheduleRemoval(layer: RegisteredLayer) {
  layer.cleanup = window.setTimeout(() => {
    closeLayer(layer);
    const index = stack.indexOf(layer);
    if (index >= 0) stack.splice(index, 1);
    layer.cleanup = undefined;
  }, 0);
}

export function useBackStackLayers(entries: BackLayer[]) {
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const signature = entries.filter((entry) => entry.active).map((entry) => entry.id).join("\u0000");

  useEffect(() => {
    ensurePopstateListener();
    const open = new Map<string, BackLayer>();
    for (const entry of entriesRef.current) {
      if (entry.active) open.set(entry.id, entry);
    }
    for (const layer of [...stack]) {
      const current = open.get(layer.id);
      if (!current) {
        scheduleRemoval(layer);
      } else {
        if (layer.cleanup) window.clearTimeout(layer.cleanup);
        layer.cleanup = undefined;
        layer.close = current.close;
        open.delete(layer.id);
      }
    }
    for (const entry of open.values()) {
      pushLayer({ ...entry, token: "" });
    }
    // Layer identity changes only on open/close; callback updates do not add history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  for (const layer of stack) {
    const current = entries.find((entry) => entry.id === layer.id && entry.active);
    if (current) layer.close = current.close;
  }
}

export function useBackStackLayer(active: boolean, id: string, close: () => boolean | void) {
  const uniqueId = `${id}:${useId()}`;
  const closeRef = useRef(close);
  closeRef.current = close;
  const layerRef = useRef<RegisteredLayer | null>(null);
  const signature = active ? uniqueId : "";

  useEffect(() => {
    if (!active) return;
    ensurePopstateListener();
    let layer = layerRef.current;
    if (!layer) {
      layer = {
        id: uniqueId,
        active: false,
        close: () => closeRef.current(),
        token: "",
      };
      layerRef.current = layer;
    }
    layer.close = () => closeRef.current();
    pushLayer(layer);
    return () => scheduleRemoval(layer!);
  // The callback uses a ref and does not change the history identity.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
}

export function goBackThroughLayers() {
  if (!stack.some((layer) => layer.active)) return false;
  window.history.back();
  return true;
}
