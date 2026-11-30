
import type { UserDto } from "../shared/types.js";

import {
  ApiClientError,
  apiRequest,
  hideAlert,
  requireElement,
  showAlert,
  saveAuthToken,
  getAuthToken,
  clearAuthToken,
} from "./api.js";

const form = requireElement<HTMLFormElement>("auth-form");
const emailInput = requireElement<HTMLInputElement>("email");
const passwordInput = requireElement<HTMLInputElement>("password");
const errorBox = requireElement<HTMLDivElement>("auth-error");
const submitBtn = requireElement<HTMLButtonElement>("auth-submit");

const mode =
  form.dataset.authMode === "register" ? "register" : "login";

async function redirectIfLoggedIn(): Promise<void> {
  if (!getAuthToken()) return;

  try {
    await apiRequest<{ user: UserDto }>("/api/auth/me");

    window.location.href = "/index.html";
  } catch {
    clearAuthToken();
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  hideAlert(errorBox);

  submitBtn.disabled = true;

  try {
    const data = await apiRequest<{
      user: UserDto;
      token: string;
    }>(`/api/auth/${mode}`, {
      method: "POST",

      body: JSON.stringify({
        email: emailInput.value.trim(),
        password: passwordInput.value,
      }),
    });

    saveAuthToken(data.token);

    window.location.href = "/index.html";
  } catch (err) {
    const message =
      err instanceof ApiClientError
        ? err.message
        : "Authentication failed";

    showAlert(errorBox, message);
  } finally {
    submitBtn.disabled = false;
  }
});

void redirectIfLoggedIn();
