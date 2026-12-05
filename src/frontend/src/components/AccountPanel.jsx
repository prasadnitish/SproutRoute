import { clearAccountPlannerData, hasAuthStorage } from "../utils/plannerStorage.js";
import { useEffect, useRef, useState } from "react";
import {
  accountRequest,
  checked,
  getAccountClient,
  listAccountTrips,
  saveAccountTrip,
  undoAccountTripSave,
  accountProviders,
} from "../services/account.js";
import {
  accountTripDraft,
  clearTripDraft,
  readTripDraft,
  stageTripDraft,
  markAccountDeleted,
  takeAccountDeleted,
  saveLabels,
} from "../utils/accountTrip.js";
import { familyFromTrip, withFamily } from "../utils/familyProfile.js";
import AccountDeletion, {
  getAppleRevocationProof,
} from "./AccountDeletion.jsx";
import ProviderButton from "./ProviderButton.jsx";

// Read once per page load: the confirmation after deleting an account.
const deletedOnLoad = takeAccountDeleted();

const button =
  "min-h-11 min-w-11 rounded-xl border border-line-strong bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-ink hover:bg-tonal disabled:opacity-50 whitespace-nowrap transition active:scale-[0.97]";
const primaryButton =
  "min-h-11 min-w-11 rounded-xl border border-botanical bg-botanical px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-botanical-pressed disabled:opacity-50 whitespace-nowrap transition active:scale-[0.97]";
const input =
  "block w-full rounded-xl border border-line-strong bg-white p-2.5 text-ink focus:outline-2 focus:outline-botanical";
const title = "text-lg font-display font-bold text-ink";
const providerName = (provider) =>
  provider[0].toUpperCase() + provider.slice(1);

function signInFeedback(code) {
  if (
    ["identity_already_exists", "email_exists", "user_already_exists"].includes(
      code,
    )
  ) {
    return "This sign-in already belongs to another account. Sign in to the account you want to keep and choose Merge an existing account.";
  }
  return code ? "Sign-in did not finish. Try again, or use an email code." : "";
}

export default function AccountPanel({
  tripData,
  tripId,
  onOpenTrip,
  profile,
  onProfile,
  onOwnerChange,
  onOwnerExit,
  initiallyOpen = false,
}) {
  const [pendingProfile, setPendingProfile] = useState(null);
  const [accountError, setAccountError] = useState(false);
  const [storedAuth, setStoredAuth] = useState(hasAuthStorage);
  const deleted = deletedOnLoad;
  const [open, setOpen] = useState(initiallyOpen || Boolean(deleted));
  const [client, setClient] = useState(null);
  const [session, setSession] = useState(null);
  // False until the sign-in client reports the stored session, so a signed-in visitor never sees "Sign in" flash.
  const [authChecked, setAuthChecked] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(() => {
    if (deleted)
      return "Your account is deleted. Its saved trips, family profiles and Social Save library are gone." +
        (deleted.stillShared
          ? ` ${deleted.stillShared} share ${deleted.stillShared === 1 ? "link" : "links"} made on this device could not be stopped. Open ${deleted.stillShared === 1 ? "it" : "each one"} on this device and choose Stop sharing.`
          : "");
    if (window.location.pathname !== "/account") return "";
    const callback = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    return signInFeedback(
      callback.get("error_code") ||
        query.get("error_code") ||
        callback.get("error") ||
        query.get("error"),
    );
  });
  const [draft, setDraft] = useState(() => readTripDraft());
  const [lastSave, setLastSave] = useState(null);
  const [savedIds, setSavedIds] = useState(() => new Set());
  const markSaved = (id) => setSavedIds((ids) => new Set(ids).add(id));
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState(false);
  const [merge, setMerge] = useState(false);
  const [generation, setGeneration] = useState(0);
  const dialog = useRef(null);
  const newId = useRef(null);
  const providers = client ? accountProviders() : [];
  const user = session?.user;
  const accountId = user?.is_anonymous ? null : user?.id;
  const signedIn = Boolean(accountId) || (storedAuth && !authChecked && !accountError);
  const redirectTo =
    window.location.pathname === "/oauth/consent"
      ? window.location.origin +
        window.location.pathname +
        window.location.search
      : window.location.origin + "/account";
  const previousAccount = useRef(null);

  useEffect(() => {
    const changed = event => {
      if (event.key === null || /^sb-.+-auth-token$/.test(event.key)) setStoredAuth(hasAuthStorage());
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);

  useEffect(() => {
    if (!open && !storedAuth) return;
    setAccountError(false);
    const element = dialog.current;
    element?.showModal();
    let active = true;
    getAccountClient()
      .then((sdk) => {
        if (active) setClient(sdk);
      })
      .catch((err) => {
        if (active) { setAccountError(true); setStatus(err.message); }
      });
    return () => {
      active = false;
      element?.close();
    };
  }, [open, storedAuth]);

  useEffect(() => {
    if (!client) return;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => {
      const nextId = next?.user?.is_anonymous ? null : next?.user?.id;
      if (previousAccount.current && nextId !== previousAccount.current) {
        // Drop all in-memory private views when this or another tab changes accounts.
        const departingOwner = previousAccount.current;
        previousAccount.current = nextId || null;
        onOwnerExit?.();
        setSession(null);
        setRows([]);
        setPendingProfile(null);
        setLastSave(null);
        clearAccountPlannerData(departingOwner);
        try { clearTripDraft(); } catch { /* session storage unavailable */ }
        window.location.replace("/");
        return;
      }
      previousAccount.current = nextId || null;
      setSession(next);
      setAuthChecked(true);
      onOwnerChange?.(nextId || null);
    });
    return () => subscription.unsubscribe();
  }, [client, onOwnerChange, onOwnerExit]);

  useEffect(() => {
    let current = true;
    setRows([]);
    setMore(false);
    setMerge(false);
    if (open && accountId && client)
      listAccountTrips(client, accountId)
        .then((page) => {
          if (current && previousAccount.current === accountId) {
            setRows(page);
            setMore(page.length === 25);
          }
        })
        .catch((err) => {
          if (current) setStatus(err.message);
        });
    return () => {
      current = false;
    };
  }, [client, accountId, open, generation]);

  useEffect(() => {
    if (
      !client ||
      !accountId ||
      !onOpenTrip ||
      location.pathname !== "/account"
    )
      return;
    const id = new URLSearchParams(location.search).get("trip");
    if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return;
    let active = true;
    client
      .from("account_trips")
      .select("id,snapshot")
      .eq("user_id", accountId)
      .eq("id", id)
      .single()
      .then((result) => {
        if (!active || previousAccount.current !== accountId) return;
        const row = checked(result);
        history.replaceState({}, "", "/account");
        markSaved(row.id);
        onOpenTrip(row);
        close();
      })
      .catch((err) => {
        if (active) setStatus(err.message);
      });
    return () => {
      active = false;
    };
  }, [client, accountId, onOpenTrip]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      await action();
    } catch (err) {
      setStatus(signInFeedback(err.code) || err.message || "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function show() {
    setLastSave(null);
    try {
      if (tripData) {
        newId.current ??= crypto.randomUUID();
        const next = accountTripDraft(tripData, tripId || newId.current);
        stageTripDraft(next);
        setDraft(next);
      } else setDraft(readTripDraft());
      setStatus("");
    } catch (err) {
      setStatus(err.message);
    }
    setOpen(true);
  }
  function close() {
    dialog.current?.close();
    setPendingProfile(null);
    setOpen(false);
  }
  function clearPending() {
    clearTripDraft();
    setDraft(null);
  }
  async function save() {
    const saved = await saveAccountTrip(client, accountId, draft);
    if (previousAccount.current !== accountId) return;
    setLastSave(saved);
    markSaved(draft.id);
    clearPending();
    setGeneration((x) => x + 1);
    setStatus("Trip saved to your account.");
  }
  async function undoSave() {
    await undoAccountTripSave(client, accountId, lastSave);
    if (previousAccount.current !== accountId) return;
    const next = lastSave.draft;
    // Undoing an update leaves the earlier version in the account; only an undone first save unmarks it.
    if (!lastSave.previous)
      setSavedIds((ids) => { const rest = new Set(ids); rest.delete(next.id); return rest; });
    setLastSave(null);
    setDraft(next);
    setGeneration(value => value + 1);
    setStatus("Save undone.");
    stageTripDraft(next);
  }
  async function providerSignIn(provider) {
    const options = { provider, options: { redirectTo } };
    checked(
      await (accountId
        ? client.auth.linkIdentity(options)
        : client.auth.signInWithOAuth(options)),
    );
  }
  async function openSaved(id) {
    const row = checked(
      await client
        .from("account_trips")
        .select("id,snapshot")
        .eq("user_id", accountId)
        .eq("id", id)
        .single(),
    );
    if (previousAccount.current !== accountId) return;
    if (!row?.snapshot?.tripData)
      throw new Error("This saved itinerary is unavailable.");
    if (onOpenTrip) {
      markSaved(row.id);
      onOpenTrip(row);
      close();
    } else window.location.assign("/account?trip=" + encodeURIComponent(id));
  }

  return (
    <>
      <button
        type="button"
        className={tripData ? primaryButton : button}
        onClick={show}
        // Start loading the sign-in client before the click, so the dialog opens ready.
        onPointerEnter={() => getAccountClient().catch(() => {})}
        onFocus={() => getAccountClient().catch(() => {})}
      >
        {tripData ? saveLabels(savedIds, tripId || newId.current).header : signedIn ? "My account" : "Sign in"}
      </button>
      {open && (
        <dialog
          role="dialog"
          aria-modal="true"
          ref={dialog}
          onCancel={(event) => { if (event.target === event.currentTarget) close(); }}
          aria-label="SproutRoute account"
          className="sr-dialog ph-no-capture max-h-[90dvh] w-[min(94vw,32rem)] overflow-auto rounded-2xl p-5"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className={title}>
              {accountId ? "My account" : "Sign in to SproutRoute"}
            </h2>
            <button type="button" className={button} onClick={close}>
              Close
            </button>
          </div>
          {status && (
            <p className="mt-3 text-sm" role="status">
              {status}
            </p>
          )}
          {lastSave && lastSave.userId === accountId && (
            <div className="flex items-center gap-3 mt-3">
              <span className="sr-stamp sr-stamp-slam" aria-hidden="true">Saved</span>
              <button type="button" disabled={busy} className={button + " min-h-11"} onClick={() => run(undoSave)}>Undo</button>
            </div>
          )}
          {draft && (
            <div className="my-3 rounded-xl bg-botanical-soft p-3">
              <p className="font-semibold">{draft.destination}</p>
              {accountId ? (
                <button
                  className={button}
                  disabled={busy}
                  onClick={() => run(save)}
                >
                  {saveLabels(savedIds, draft.id).action}
                </button>
              ) : (
                <p className="text-sm">
                  Sign in to keep this itinerary. Your trip is ready to save
                  after sign-in.
                </p>
              )}
              <button
                type="button"
                className="ml-2 text-sm underline"
                onClick={clearPending}
              >
                Dismiss
              </button>
            </div>
          )}
          {!client ? (
            !accountError && <p role="status">Connecting to your account…</p>
          ) : !accountId ? (
            <div className="mt-4 space-y-3">
              {providers.map((p) => (
                <ProviderButton
                  key={p}
                  provider={p}
                  disabled={busy}
                  onClick={() => run(() => providerSignIn(p))}
                />
              ))}
              {providers.length > 0 && (
                <p className="flex items-center gap-3 text-sm text-ink-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
                  or use your email
                </p>
              )}
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    if (sent) {
                      checked(
                        await client.auth.verifyOtp({
                          email,
                          token: code,
                          type: "email",
                        }),
                      );
                      setSent(false);
                      setCode("");
                    } else {
                      checked(
                        await client.auth.signInWithOtp({
                          email,
                          options: { emailRedirectTo: redirectTo },
                        }),
                      );
                      setSent(true);
                      setStatus("Check your email for a six-digit code.");
                    }
                  });
                }}
              >
                <label className="block">
                  Email address
                  <input
                    className={input}
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    readOnly={sent}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                {sent && (
                  <label className="block">
                    Verification code
                    <input
                      className={input}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </label>
                )}
                <button type="submit" disabled={busy} className={button}>
                  {sent ? "Verify code" : "Email me a code"}
                </button>
                {sent && (
                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      setSent(false);
                      setCode("");
                    }}
                  >
                    Change email or resend
                  </button>
                )}
              </form>
            </div>
          ) : (
            <div key={accountId} className="mt-3 space-y-5">
              <p>{user.email}</p>
              <section>
                <h3 className={title}>Saved trips</h3>
                {!rows.length && <p className="text-sm">No trips loaded.</p>}
                <ul>
                  {rows.map((row) => (
                    <li key={row.id}>
                      <button
                        className="py-2 text-botanical underline"
                        onClick={() => run(() => openSaved(row.id))}
                      >
                        {row.destination}
                      </button>
                    </li>
                  ))}
                </ul>
                {more && (
                  <button
                    className={button}
                    onClick={() =>
                      run(async () => {
                        const page = await listAccountTrips(
                          client,
                          accountId,
                          rows.length,
                        );
                        if (previousAccount.current !== accountId) return;
                        setRows([...rows, ...page]);
                        setMore(page.length === 25);
                      })
                    }
                  >
                    Load more trips
                  </button>
                )}
              </section>
              {onProfile && (
                <section>
                  <h3 className={title}>Family profile</h3>
                  <button
                    className={button}
                    onClick={() =>
                      run(async () => {
                        const data = await accountRequest(
                          "/api/v1/profile/me",
                          session,
                        );
                        if (previousAccount.current !== accountId) return;
                        if (data.profile) {
                          setPendingProfile({ owner: accountId, profile: data.profile });
                          setStatus("");
                        } else setStatus("No family profile saved.");
                      })
                    }
                  >
                    Load account profile
                  </button>
                  {familyFromTrip(tripData) && (
                    <button
                      className={button}
                      onClick={() =>
                        run(async () => {
                          const family = familyFromTrip(tripData);
                          const current = await accountRequest("/api/v1/profile/me", session);
                          if (previousAccount.current !== accountId) return;
                          await accountRequest("/api/v1/profile/me", session, {
                            method: "PUT",
                            body: JSON.stringify({ profile: withFamily(current.profile, family), summary: current.summary, source: "user_edit", changeSummary: "Family saved from a trip" }),
                          });
                          setStatus("This trip's family is saved to your account profile.");
                        })
                      }
                    >
                      Save this trip's family
                    </button>
                  )}
                  {pendingProfile?.owner === accountId && <div className="my-2 rounded-xl border border-line bg-tonal p-3">
                    <p className="mb-2 text-sm">Keep your family profile on this device for future trips with this account?</p>
                    <button type="button" className={primaryButton} onClick={() => run(() => {
                      onProfile(pendingProfile.profile, accountId);
                      setPendingProfile(null);
                      setStatus("Family profile saved on this device.");
                    })}>Keep profile on this device</button>
                    <button type="button" className={button} onClick={() => setPendingProfile(null)}>Cancel</button>
                  </div>}
                  {profile && (
                    <button
                      className={button}
                      onClick={() =>
                        run(async () => {
                          await accountRequest("/api/v1/profile/me", session, {
                            method: "PUT",
                            body: JSON.stringify({ profile }),
                          });
                          setStatus("Family profile saved.");
                        })
                      }
                    >
                      Save current profile
                    </button>
                  )}
                </section>
              )}
              <section>
                <h3 className={title}>Connected accounts</h3>
                <p>
                  {(user.identities || [])
                    .map((i) => providerName(i.provider))
                    .join(", ") || "Signed in"}
                </p>
                {providers.some((p) => !user.identities?.some((i) => i.provider === p)) && (
                  <div className="mt-2 space-y-2">
                    <p className="text-sm text-ink-secondary">Add another way to sign in to this account:</p>
                    {providers
                      .filter(
                        (p) => !user.identities?.some((i) => i.provider === p),
                      )
                      .map((p) => (
                        <ProviderButton
                          key={p}
                          provider={p}
                          disabled={busy}
                          onClick={() => run(() => providerSignIn(p))}
                        />
                      ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                <button className={button} onClick={() => setMerge(!merge)}>
                  Merge an existing account
                </button>
                </div>
                {merge && (
                  <MergeAccount
                    session={session}
                    onMerged={() => {
                      setGeneration((x) => x + 1);
                      setStatus("Accounts merged.");
                    }}
                  />
                )}
              </section>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E1E8E2]">
              <button
                className={button}
                onClick={() =>
                  run(async () => {
                    checked(await client.auth.signOut({ scope: "local" }));
                    clearPending();
                    setEmail("");
                    setCode("");
                    setStatus("Signed out.");
                  })
                }
              >
                Sign out
              </button>
              <AccountDeletion
                client={client}
                user={user}
                onDeleted={(stillShared) => {
                  markAccountDeleted(stillShared);
                  clearPending();
                  setSession(null);
                  setRows([]);
                }}
              />
              </div>
            </div>
          )}
        </dialog>
      )}
    </>
  );
}

function MergeAccount({ session, onMerged }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [source, setSource] = useState(null);
  const [verified, setVerified] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (!source) {
        const config = await fetch("/api/v1/social-save/config").then((r) =>
          r.json(),
        );
        const { createClient } = await import("@supabase/supabase-js");
        const other = createClient(config.url, config.key, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: "sprout-merge-source",
          },
        });
        checked(
          await other.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false },
          }),
        );
        setSource(other);
      } else if (!verified) {
        const { session: proof } = checked(
          await source.auth.verifyOtp({ email, token: code, type: "email" }),
        );
        if (proof.user.id === session.user.id)
          throw new Error("Choose the other account.");
        setVerified(proof);
      } else {
        const appleProof = await getAppleRevocationProof(verified.user);
        await accountRequest("/api/v1/social-save/account/merge", session, {
          method: "POST",
          body: JSON.stringify({
            sourceAccessToken: verified.access_token,
            confirm: true,
            ...appleProof,
          }),
        });
        onMerged();
      }
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="mt-3 space-y-2" onSubmit={submit}>
      <p>
        Move saved data into {session.user.email} and delete the other account.
        Sign in to this account again if your session is older than five
        minutes.
      </p>
      <label className="block">
        Other account email
        <input
          className={input}
          type="email"
          autoComplete="email"
          required
          readOnly={!!source}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {source && !verified && (
        <label className="block">
          Other account code
          <input
            className={input}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            pattern="[0-9]{6}"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      <button className={button} disabled={busy}>
        {verified
          ? "Confirm merge and delete other account"
          : source
            ? "Verify other account"
            : "Send verification code"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
