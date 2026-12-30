/**
 * Safe, chainable no-op Supabase client used only when Supabase env vars are
 * absent or when running in isolated Sandbox mode. Never makes network or
 * WebSocket calls.
 */
function createNoopQueryBuilder(defaultData: unknown = []) {
  const result = { data: defaultData, error: null, count: 0, status: 200, statusText: "OK" };
  const builder: any = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
        }
        if (prop === "catch") {
          return (reject: (e: unknown) => void) => Promise.resolve(result).catch(reject);
        }
        if (prop === "finally") {
          return (cb: () => void) => Promise.resolve(result).finally(cb);
        }
        if (prop === "single" || prop === "maybeSingle") {
          return () => Promise.resolve({ data: null, error: null, count: 0, status: 200, statusText: "OK" });
        }
        return () => builder;
      },
    }
  );
  return builder;
}

function createNoopChannel() {
  const ch: any = {
    on: () => ch,
    subscribe: () => ch,
    unsubscribe: async () => "ok",
    send: async () => "ok",
    track: async () => "ok",
    untrack: async () => "ok",
  };
  return ch;
}

export function createNoopSupabaseClient(): any {
  return {
    from: () => createNoopQueryBuilder([]),
    rpc: async () => ({ data: null, error: null }),
    channel: () => createNoopChannel(),
    removeChannel: async () => "ok",
    removeAllChannels: async () => [],
    getChannels: () => [],
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: null }),
        download: async () => ({ data: null, error: null }),
        list: async () => ({ data: [], error: null }),
        remove: async () => ({ data: [], error: null }),
        getPublicUrl: () => ({ data: { publicUrl: "" } }),
        createSignedUrl: async () => ({ data: { signedUrl: "" }, error: null }),
      }),
    },
  };
}
