"use client";

const MAX_MEM_ENTRIES = 40;
const memCache = new Map<string, { data: unknown; ts: number }>();

const TOPIC_CACHE_PREFIXES: Record<string, string[]> = {
  members: ["members_page", "rooms_page", "dashboard_page", "attendance_page", "fees_page", "reports_page", "command_index", "alerts"],
  rooms: ["rooms_page", "members_page", "dashboard_page", "utilities_page", "fees_page", "command_index"],
  buildings: ["rooms_page", "members_page", "dashboard_page", "announcements_page", "command_index"],
  payments: ["fees_page", "dashboard_page", "reports_page", "alerts"],
  attendance_logs: ["attendance_page", "dashboard_page", "reports_page", "alerts"],
  violations: ["violations_page", "dashboard_page", "reports_page", "alerts"],
  announcements: ["announcements_page", "dashboard_page", "alerts"],
  utility_readings: ["utilities_page", "fees_page"],
  maintenance_requests: ["maintenance_page", "dashboard_page"],
  dorm_events: ["calendar_page", "dashboard_page"],
  profiles: ["users_page"],
};

function invalidateForTopic(table?: string): void {
  if (!table || table === "all") {
    invalidateCache();
    return;
  }
  const prefixes = TOPIC_CACHE_PREFIXES[table];
  if (!prefixes) {
    invalidateCache();
    return;
  }
  for (const prefix of prefixes) {
    invalidateCache(prefix);
  }
}

export function getCached<T>(key: string, maxAgeMs = 300_000): T | null {
  const mem = memCache.get(key);
  if (mem && Date.now() - mem.ts < maxAgeMs) {
    return mem.data as T;
  }
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(`dorm_cache_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { data: T; ts: number };
        if (Date.now() - parsed.ts < maxAgeMs) {
          memCache.set(key, parsed);
          return parsed.data;
        }
        window.sessionStorage.removeItem(`dorm_cache_${key}`);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

export function isCacheFresh(key: string, freshMs = 15_000): boolean {
  const mem = memCache.get(key);
  if (mem && Date.now() - mem.ts < freshMs) {
    return true;
  }
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(`dorm_cache_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts: number };
        return Date.now() - parsed.ts < freshMs;
      }
    } catch {
      // Ignore
    }
  }
  return false;
}

export function setCached<T>(key: string, data: T): void {
  const entry = { data, ts: Date.now() };
  if (memCache.has(key)) memCache.delete(key);
  memCache.set(key, entry);
  if (memCache.size > MAX_MEM_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(entry);
      // Skip persisting gigantic payloads (> 1.5 MB) to keep sessionStorage snappy
      if (serialized.length < 1_500_000) {
        window.sessionStorage.setItem(`dorm_cache_${key}`, serialized);
      }
    } catch {
      // Ignore quota errors
    }
  }
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    memCache.clear();
    if (typeof window !== "undefined") {
      try {
        Object.keys(window.sessionStorage)
          .filter((k) => k.startsWith("dorm_cache_"))
          .forEach((k) => window.sessionStorage.removeItem(k));
      } catch {
        // Ignore
      }
    }
    return;
  }
  Array.from(memCache.keys())
    .filter((k) => k.startsWith(prefix))
    .forEach((k) => memCache.delete(k));
  if (typeof window !== "undefined") {
    try {
      Object.keys(window.sessionStorage)
        .filter((k) => k.startsWith(`dorm_cache_${prefix}`))
        .forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // Ignore
    }
  }
}

export function emitAlertsRefresh(): void {
  invalidateCache("alerts");
  invalidateCache("command_index");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("dorm:refresh-alerts"));
    try {
      const ch = new BroadcastChannel("dorm_sync_channel");
      ch.postMessage({ table: "alerts", ts: Date.now() });
      ch.close();
    } catch {
      // BroadcastChannel unavailable
    }
  }
}

export function emitDormSync(table?: string): void {
  invalidateForTopic(table);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("dorm:sync", { detail: { table: table ?? "all" } })
    );
    try {
      const ch = new BroadcastChannel("dorm_sync_channel");
      ch.postMessage({ table: table ?? "all", ts: Date.now() });
      ch.close();
    } catch {
      // BroadcastChannel unavailable
    }
  }
}

export function subscribeDormSync(
  handler: (table?: string) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (ev: Event) => {
    const custom = ev as CustomEvent<{ table?: string }>;
    handler(custom.detail?.table);
  };
  window.addEventListener("dorm:sync", onEvent);

  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel("dorm_sync_channel");
    channel.onmessage = (msg) => {
      const topic = (msg.data as { table?: string } | undefined)?.table;
      invalidateForTopic(topic);
      handler(topic);
    };
  } catch {
    channel = null;
  }

  return () => {
    window.removeEventListener("dorm:sync", onEvent);
    channel?.close();
  };
}
