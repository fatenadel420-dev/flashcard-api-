import type { CollectionDto } from "../shared/types.js";
import {
  ApiClientError,
  apiRequest,
  hideAlert,
  renderNavbar,
  requireCurrentUser,
  requireElement,
  showAlert,
} from "./api.js";

const createForm = requireElement<HTMLFormElement>("create-collection-form");
const titleInput = requireElement<HTMLInputElement>("collection-title");
const errorBox = requireElement<HTMLDivElement>("dashboard-error");
const listEl = requireElement<HTMLDivElement>("collections-list");
const emptyEl = requireElement<HTMLDivElement>("collections-empty");
const summaryEl = document.getElementById("collections-summary");

const renameModal = requireElement<HTMLDialogElement>("rename-modal");
const renameForm = requireElement<HTMLFormElement>("rename-form");
const renameInput = requireElement<HTMLInputElement>("rename-title");
let renamingId: number | null = null;

function createCollectionCard(collection: CollectionDto): HTMLElement {
  const card = document.createElement("article");
  card.className = "primer-card primer-card-interactive overflow-hidden flex flex-col justify-between min-h-44";

  const strip = document.createElement("div");
  strip.className = `deck-strip deck-strip-${collection.id % 4}`;

  const body = document.createElement("div");
  body.className = "p-5 flex-1 flex flex-col gap-3";

  const titleRow = document.createElement("div");
  titleRow.className = "flex items-start justify-between gap-3";

  const title = document.createElement("h2");
  title.className = "font-display text-lg font-semibold leading-snug break-words text-base-content";
  title.textContent = collection.title;

  const badge = document.createElement("span");
  badge.className = "font-mono-tabular text-xs font-medium bg-secondary text-base-content/75 px-2.5 py-1 rounded-sm shrink-0";
  badge.textContent = `${collection.cardCount} card${collection.cardCount === 1 ? "" : "s"}`;

  titleRow.append(title, badge);
  body.appendChild(titleRow);

  const footer = document.createElement("div");
  footer.className = "px-5 py-3 border-t border-base-300/70 bg-[#fcfbf9] flex items-center justify-between gap-2 flex-wrap";

  const primaryGroup = document.createElement("div");
  primaryGroup.className = "flex items-center gap-2";

  const testLink = document.createElement("a");
  testLink.href = `/test.html?id=${collection.id}`;
  testLink.className = "btn btn-sm btn-primary font-semibold";
  testLink.textContent = "Take Test";
  if (collection.cardCount === 0) {
    testLink.classList.add("btn-disabled");
    testLink.setAttribute("aria-disabled", "true");
    testLink.tabIndex = -1;
  }

  const manageLink = document.createElement("a");
  manageLink.href = `/collection.html?id=${collection.id}`;
  manageLink.className = "btn btn-sm bg-base-100 border-base-300 hover:bg-secondary font-medium";
  manageLink.textContent = "Cards";

  primaryGroup.append(testLink, manageLink);

  const secondaryGroup = document.createElement("div");
  secondaryGroup.className = "flex items-center gap-1";

  const renameBtn = document.createElement("button");
  renameBtn.type = "button";
  renameBtn.className = "btn btn-xs btn-ghost text-base-content/65 hover:text-base-content font-medium";
  renameBtn.textContent = "Rename";
  renameBtn.addEventListener("click", () => {
    renamingId = collection.id;
    renameInput.value = collection.title;
    renameModal.showModal();
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-xs btn-ghost text-error/80 hover:text-error font-medium";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", async () => {
    if (!window.confirm(`Delete "${collection.title}" and all its flashcards?`)) return;
    await apiRequest<{ ok: boolean }>(`/api/collections/${collection.id}`, {
      method: "DELETE",
    });
    await loadCollections();
  });

  secondaryGroup.append(renameBtn, deleteBtn);
  footer.append(primaryGroup, secondaryGroup);
  card.append(strip, body, footer);
  return card;
}

async function loadCollections(): Promise<void> {
  hideAlert(errorBox);
  try {
    const data = await apiRequest<{ collections: CollectionDto[] }>("/api/collections");
    listEl.innerHTML = "";

    const totalCards = data.collections.reduce((sum, c) => sum + c.cardCount, 0);
    if (summaryEl) {
      summaryEl.textContent =
        data.collections.length === 0
          ? "Create your first deck to start studying"
          : `${data.collections.length} deck${data.collections.length === 1 ? "" : "s"} · ${totalCards} card${totalCards === 1 ? "" : "s"} ready for recall`;
    }

    if (data.collections.length === 0) {
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    for (const collection of data.collections) {
      listEl.appendChild(createCollectionCard(collection));
    }
  } catch (err) {
    showAlert(errorBox, err instanceof ApiClientError ? err.message : "Failed to load collections");
  }
}

createForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(errorBox);
  const title = titleInput.value.trim();
  if (!title) return;

  try {
    await apiRequest<{ collection: CollectionDto }>("/api/collections", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    titleInput.value = "";
    await loadCollections();
  } catch (err) {
    showAlert(errorBox, err instanceof ApiClientError ? err.message : "Failed to create collection");
  }
});

renameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (renamingId === null) return;
  const title = renameInput.value.trim();
  if (!title) return;

  try {
    await apiRequest<{ collection: CollectionDto }>(`/api/collections/${renamingId}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    });
    renameModal.close();
    renamingId = null;
    await loadCollections();
  } catch (err) {
    showAlert(errorBox, err instanceof ApiClientError ? err.message : "Failed to rename collection");
  }
});

async function init(): Promise<void> {
  const user = await requireCurrentUser();
  if (!user) return;
  renderNavbar(user);
  await loadCollections();
}

void init();
