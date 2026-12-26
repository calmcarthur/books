const PIN_KEY = "books_edit_pin";
const CHANGE_EVENT = "books-pin-change";

export function getStoredPin(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(PIN_KEY);
}

export function storePin(pin: string) {
  localStorage.setItem(PIN_KEY, pin);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function clearStoredPin() {
  localStorage.removeItem(PIN_KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribePin(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
