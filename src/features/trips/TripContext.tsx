import { createContext, use, type ReactNode } from "react";
import type { Rows } from "../../core/rows";
import { useRows, useSession, useStore } from "../session";

type TripContextValue = {
  trip: Rows["trips"];
  isOwner: boolean;
  myPersonId: string | null;
};

const TripContext = createContext<TripContextValue | null>(null);

export function TripContextProvider({
  trip,
  children,
}: {
  trip: Rows["trips"];
  children: ReactNode;
}) {
  const store = useStore();
  const { mode, userId } = useSession();
  const people = useRows("people", trip.id);

  const isOwner = mode === "user" ? trip.owner_id === userId : true;
  const myPersonId =
    mode === "user"
      ? (people.find((p) => p.user_id === userId)?.id ?? null)
      : store.getMeta(`me:${trip.id}`);

  return (
    <TripContext value={{ trip, isOwner, myPersonId }}>{children}</TripContext>
  );
}

export function useTripContext(): TripContextValue {
  const ctx = use(TripContext);
  if (!ctx) throw new Error("useTripContext must be used inside TripContextProvider");
  return ctx;
}
