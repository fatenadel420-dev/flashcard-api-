
import type {
  ApiErrorResponse,
  StudyActivityPayload,
  StudyFinishPayload,
  StudyPresencePayload,
  UserDto,
} from "../shared/types.js";

interface StudySocketClient {
  connected: boolean;
  on(
    event: "study:presence",
    cb: (payload: StudyPresencePayload) => void,
  ): void;
  on(
    event: "study:activity",
    cb: (payload: StudyActivityPayload) => void,
  ): void;
  on(event: "connect_error" | "disconnect", cb: () => void): void;
  emit(event: "study:finish", payload: StudyFinishPayload): void;
}

declare const io:
  | ((opts?: {
      reconnectionAttempts?: number;
      timeout?: number;
    }) => StudySocketClient)
  | undefined;

const TOKEN_KEY = "flashcards_token";

let studySocket: StudySocketClient | null = null;
let toastTimer: number | undefined;

// Save JWT token
export function saveAuthToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

// Get JWT token
export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

// Remove JWT token
export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// Emit study completion
export function emitStudyFinish(
  accuracy: number,
  collectionTitle: string,
): void {
  if (!studySocket?.connected) return;

  try {
    studySocket.emit("study:finish", {
      accuracy,
      collectionTitle,
    });
  } catch {
    // Ignore socket send failures.
  }
}

// Show study notification
function showStudyToast(text: string): void {
  let toast = document.getElementById("study-toast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "study-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.className = "toast toast-start toast-top top-16 z-50 hidden";
    document.body.appendChild(toast);
  }

  toast.innerHTML = "";

  const alertEl = document.createElement("div");
  alertEl.className = "alert alert-info shadow-md py-2.5 px-4 text-sm";
  alertEl.textContent = text;

  toast.appendChild(alertEl);
  toast.classList.remove("hidden");
  console.log("Toast classes:", toast.className);

  if (toastTimer !== undefined) {
    window.clearTimeout(toastTimer);
  }

  toastTimer = window.setTimeout(() => {
  console.log("Hiding toast now");
  toast?.classList.add("hidden");
 }, 15000);
}

// Initialize Socket.IO
function initStudySocket(badgeEl: HTMLSpanElement): void {
  if (typeof io !== "function" || studySocket) return;

  try {
    const socket = io({
      reconnectionAttempts: 3,
      timeout: 3000,
    });

    studySocket = socket;

    socket.on("study:presence", (payload) => {
      if (typeof payload?.count !== "number") return;

      badgeEl.textContent = `${payload.count} online`;
      badgeEl.classList.remove("hidden");
    });

    socket.on("study:activity", (payload) => {
      if (typeof payload?.text !== "string") return;

      showStudyToast(payload.text);
    });

    const hidePresence = (): void => {
      badgeEl.classList.add("hidden");
    };

    socket.on("connect_error", hidePresence);
    socket.on("disconnect", hidePresence);
  } catch {
    studySocket = null;
  }
}

// API Error
export class ApiClientError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Get HTML element
export function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);

  if (!el) {
    throw new Error(`Missing required DOM element: #${id}`);
  }

  return el as T;
}

// API Request
export async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);

  const token = getAuthToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "same-origin",
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;

    try {
      const errBody = (await response.json()) as ApiErrorResponse;

      if (errBody.error) {
        errorMessage = errBody.error;
      }
    } catch {
      // Ignore non-JSON error body.
    }

    throw new ApiClientError(errorMessage, response.status);
  }

  return (await response.json()) as T;
}

// Get current user
export async function requireCurrentUser(): Promise<UserDto | null> {
  try {
    const data = await apiRequest<{ user: UserDto }>("/api/auth/me");

    return data.user;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      clearAuthToken();
      window.location.href = "/login.html";

      return null;
    }

    throw err;
  }
}

// Render Navbar
export function renderNavbar(
  user: UserDto,
  backHref?: string,
  backLabel?: string,
): void {
  const nav = document.getElementById("app-navbar");

  if (!nav) return;

  nav.className =
    "navbar bg-base-200 border-b border-base-300 px-4 sm:px-8 min-h-16";

  nav.innerHTML = "";

  const inner = document.createElement("div");

  inner.className =
    "w-full max-w-6xl mx-auto flex items-center justify-between gap-4";

  const start = document.createElement("div");

  start.className = "flex items-center gap-3";

  const brand = document.createElement("a");

  brand.href = "/index.html";

  brand.className =
    "inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-base-content hover:opacity-85 transition-opacity";

  const mark = document.createElement("span");

  mark.className = "inline-block w-4 h-4 rounded-xs bg-primary shrink-0";

  mark.setAttribute("aria-hidden", "true");

  const brandText = document.createElement("span");

  brandText.textContent = "Flashcards";

  brand.append(mark, brandText);

  start.appendChild(brand);

  if (backHref && backLabel) {
    const sep = document.createElement("span");

    sep.className = "text-base-300 select-none";
    sep.textContent = "/";
    sep.setAttribute("aria-hidden", "true");

    const backBtn = document.createElement("a");

    backBtn.href = backHref;

    backBtn.className =
      "btn btn-ghost btn-sm gap-1.5 font-medium text-base-content/75 hover:text-base-content";

    backBtn.innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>`;

    const backSpan = document.createElement("span");

    backSpan.textContent = backLabel;

    backBtn.appendChild(backSpan);

    start.append(sep, backBtn);
  }

  const end = document.createElement("div");

  end.className = "flex items-center gap-3";

  const onlineBadge = document.createElement("span");

  onlineBadge.id = "study-online";

  onlineBadge.className =
    "badge badge-ghost badge-sm font-mono-tabular font-medium hidden";

  const emailSpan = document.createElement("span");

  emailSpan.className =
    "text-xs sm:text-sm text-base-content/65 hidden sm:inline font-medium";

  emailSpan.textContent = user.email;

  const logoutBtn = document.createElement("button");

  logoutBtn.type = "button";

  logoutBtn.className =
    "btn btn-sm bg-base-100 border-base-300 hover:bg-secondary hover:border-[#d4cfc5] font-medium";

  logoutBtn.textContent = "Logout";

  logoutBtn.addEventListener("click", async () => {
    try {
      await apiRequest("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      clearAuthToken();
      window.location.href = "/login.html";
    }
  });

  end.append(onlineBadge, emailSpan, logoutBtn);

  inner.append(start, end);

  nav.appendChild(inner);

  initStudySocket(onlineBadge);
}

// Show Alert
export function showAlert(
  container: HTMLElement,
  message: string,
): void {
  container.textContent = message;
  container.classList.remove("hidden");
}

// Hide Alert
export function hideAlert(container: HTMLElement): void {
  container.textContent = "";
  container.classList.add("hidden");
}
