"use client";

import {
  createContext,
  FormEvent,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";
import { clearStoredPin, getStoredPin, storePin, subscribePin } from "@/lib/pin-client";

type EditModeValue = {
  editing: boolean;
  openUnlock: () => void;
  exit: () => void;
};

const EditModeContext = createContext<EditModeValue>({
  editing: false,
  openUnlock: () => {},
  exit: () => {},
});

export function useEditMode() {
  return useContext(EditModeContext);
}

export function EditModeProvider({ children }: { children: React.ReactNode }) {
  const editing = useSyncExternalStore(
    subscribePin,
    () => Boolean(getStoredPin()),
    () => false,
  );
  const [gateOpen, setGateOpen] = useState(false);

  const openUnlock = useCallback(() => setGateOpen(true), []);
  const exit = useCallback(() => clearStoredPin(), []);

  return (
    <EditModeContext.Provider value={{ editing, openUnlock, exit }}>
      {children}
      {gateOpen && <PinGate onClose={() => setGateOpen(false)} />}
    </EditModeContext.Provider>
  );
}

function PinGate({ onClose }: { onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Wrong password");
      storePin(pin);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wrong password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[var(--ink)]/30 p-4 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="paper-card w-full max-w-sm p-6"
      >
        <p className="smallcaps text-[var(--ink-faint)]">Ex libris</p>
        <h2 className="font-display mt-1 text-2xl">Unlock editing</h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Anyone can browse. Changing the library needs the password.
        </p>
        <input
          type="password"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Password"
          className="field mt-4"
        />
        {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="btn flex-1">
            Cancel
          </button>
          <button type="submit" disabled={loading || !pin} className="btn btn-primary flex-1">
            {loading ? "…" : "Unlock"}
          </button>
        </div>
      </form>
    </div>
  );
}
