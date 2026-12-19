"use client";
import { useEffect, useState } from "react";
import { api, type CustomerRating as Rating } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

// Customer screen: your average rating from suppliers, shown once there are enough ratings.
export default function CustomerRating() {
  const { sb } = useAccount();
  const [rating, setRating] = useState<Rating | null>(null);

  useEffect(() => {
    api.myRating(sb).then((r) => { if (r.ok) setRating(r.data); });
  }, [sb]);

  if (!rating) return null;

  return (
    <section className="wg-panel">
      <strong>Your rating</strong>
      {rating.avg !== null ? (
        <p className="wg-muted">★ {rating.avg.toFixed(1)} from {rating.count} suppliers</p>
      ) : (
        <p className="wg-muted">Shown after {rating.minimum} ratings ({rating.count} so far).</p>
      )}
    </section>
  );
}
