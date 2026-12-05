let client;
let pendingClient;
let webProviders = [];

// OAuth providers whose web sign-in is set up; empty until the client loads.
export function accountProviders() {
  return webProviders;
}

export async function getAccountClient() {
  if (client) return client;
  pendingClient ??= (async () => {
    const response = await fetch("/api/v1/social-save/config", {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Sign-in is temporarily unavailable.");
    const { url, key, providers } = await response.json();
    webProviders = Array.isArray(providers) ? providers : [];
    const { createClient } = await import("@supabase/supabase-js");
    client = createClient(url, key, { auth: { flowType: "pkce" } });
    return client;
  })().finally(() => {
    pendingClient = null;
  });
  return pendingClient;
}

export function checked(result) {
  if (result.error) throw result.error;
  return result.data;
}

export async function listAccountTrips(client, userId, offset = 0) {
  return checked(
    await client
      .from("account_trips")
      .select("id,destination,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(offset, offset + 24),
  );
}

export async function accountRequest(path, session, options = {}) {
  const response = await fetch(path, {
    ...options,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.message || data.error || "Account request failed.");
  return data;
}

// Compare the version on each mutation. Undo can only reverse this device's save.
export async function saveAccountTrip(client, userId, draft) {
  const trips = client.from("account_trips");
  const previous = checked(await trips.select("destination,snapshot,updated_at")
    .eq("user_id", userId).eq("id", draft.id).maybeSingle());
  const updatedAt = new Date(Math.max(Date.now(), (Date.parse(previous?.updated_at) || 0) + 1)).toISOString();
  const changes = { destination: draft.destination, snapshot: draft.snapshot, updated_at: updatedAt };
  if (previous) {
    const updated = checked(await trips.update(changes).eq("user_id", userId)
      .eq("id", draft.id).eq("updated_at", previous.updated_at).select("id").maybeSingle());
    if (!updated) throw new Error("This trip changed. Try saving again.");
  } else {
    checked(await trips.insert({ ...changes, id: draft.id, user_id: userId }));
  }
  return { previous, updatedAt, draft, userId };
}

export async function undoAccountTripSave(client, userId, saved) {
  if (saved.userId !== userId) throw new Error("This save belongs to another account.");
  const trips = client.from("account_trips");
  const mutation = saved.previous ? trips.update(saved.previous) : trips.delete();
  const row = checked(await mutation.eq("user_id", userId).eq("id", saved.draft.id)
    .eq("updated_at", saved.updatedAt).select("id").maybeSingle());
  if (!row) throw new Error("This trip has changed since you saved it. Undo is unavailable.");
}
