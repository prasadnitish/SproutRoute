import { useEffect, useState } from "react";
import { getAccountClient, listAccountTrips } from "../services/account.js";
import { Icon } from "./Icon.jsx";

const SHOWN = 3;

// The signed-in home lists the account's saved trips. Guest trips stay with the guest view on this
// device, so a shared device never shows one person's guest trips inside another person's account.
export default function SavedTripsShelf({ accountId }) {
  const [trips, setTrips] = useState([]);

  useEffect(() => {
    let current = true;
    getAccountClient()
      .then((client) => (client ? listAccountTrips(client, accountId) : []))
      .then((rows) => current && setTrips((rows || []).slice(0, SHOWN)))
      .catch(() => current && setTrips([]));
    return () => {
      current = false;
    };
  }, [accountId]);

  if (!trips.length) return null;
  return (
    <section aria-labelledby="saved-trips-heading">
      <p id="saved-trips-heading" className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#5C6E63] mb-2 px-1 flex items-center gap-1.5">
        <Icon name="pin" size={12} /> Saved trips
      </p>
      <div className="flex flex-wrap gap-2">
        {trips.map((trip) => (
          <a
            key={trip.id}
            href={"/account?trip=" + encodeURIComponent(trip.id)}
            className="inline-flex items-center gap-2 bg-white border border-[#E1E8E2] hover:border-[#19A95E] rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#3E5247] hover:text-[#0F6B40] transition"
          >
            {trip.destination || "Saved trip"}
          </a>
        ))}
      </div>
    </section>
  );
}
