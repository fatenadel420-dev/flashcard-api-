import type { CollectionDto, FlashcardDto } from "../shared/types.js";
import {
  ApiClientError,
  apiRequest,
  hideAlert,
  renderNavbar,
  requireCurrentUser,
  requireElement,
  showAlert,
} from "./api.js";

const params = new URLSearchParams(window.location.search);
const collectionId = Number(params.get("id"));
if (!Number.isInteger(collectionId) || collectionId <= 0) {
  window.location.href = "/index.html";
}

const titleEl = requireElement<HTMLHeadingElement>("collection-title");
const testBtn = requireElement<HTMLAnchorElement>("take-test-btn");
const addBtn = requireElement<HTMLButtonElement>("add-card-btn");
const errorBox = requireElement<HTMLDivElement>("collection-error");
const cardsGrid = requireElement<HTMLDivElement>("cards-grid");
const emptyEl = requireElement<HTMLDivElement>("cards-empty");

const cardModal = requireElement<HTMLDialogElement>("card-modal");
const modalTitle = requireElement<HTMLHeadingElement>("card-modal-title");
const cardForm = requireElement<HTMLFormElement>("card-form");
const modalError = requireElement<HTMLDivElement>("card-modal-error");
const frontTextInput = requireElement<HTMLTextAreaElement>("front-text");
const backTextInput = requireElement<HTMLTextAreaElement>("back-text");
const frontImageInput = requireElement<HTMLInputElement>("front-image");
const backImageInput = requireElement<HTMLInputElement>("back-image");
const removeFrontRow = requireElement<HTMLLabelElement>("remove-front-row");
const removeBackRow = requireElement<HTMLLabelElement>("remove-back-row");
const removeFrontCheck = requireElement<HTMLInputElement>("remove-front-image");
const removeBackCheck = requireElement<HTMLInputElement>("remove-back-image");
const saveCardBtn = requireElement<HTMLButtonElement>("save-card-btn");

let editingCardId: number | null = null;

function createSidePreview(label: string, text: string, imageUrl: string | null, isAnswer = false): HTMLElement {
  const box = document.createElement("div");
  box.className = isAnswer
    ? "bg-[#f7f5f0] border border-base-300/80 rounded-md p-4 space-y-2.5"
    : "bg-base-100 border border-base-300/80 rounded-md p-4 space-y-2.5";

  const tag = document.createElement("div");
  tag.className = "font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-base-content/55";
  tag.textContent = label;

  const p = document.createElement("p");
  p.className = "whitespace-pre-wrap break-words text-sm leading-relaxed text-base-content";
  p.textContent = text;

  box.append(tag, p);

  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = `${label} image`;
    img.className = "max-h-40 rounded-sm border border-base-300 object-contain bg-base-100";
    box.appendChild(img);
  }

  return box;
}

function createFlashcardItem(card: FlashcardDto): HTMLElement {
  const el = document.createElement("article");
  el.className = "primer-card overflow-hidden";

  const body = document.createElement("div");
  body.className = "p-4 sm:p-5 space-y-4";

  const sides = document.createElement("div");
  sides.className = "grid grid-cols-1 md:grid-cols-2 gap-3";
  sides.append(
    createSidePreview("Front · Question", card.frontText, card.frontImageUrl, false),
    createSidePreview("Back · Answer", card.backText, card.backImageUrl, true),
  );

  const actions = document.createElement("div");
  actions.className = "flex items-center justify-end gap-2 pt-1";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "btn btn-sm bg-base-100 border-base-300 hover:bg-secondary font-medium";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", () => openEditModal(card));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-sm btn-ghost text-error/85 hover:text-error font-medium";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", async () => {
    if (!window.confirm("Delete this flashcard?")) return;
    await apiRequest<{ ok: boolean }>(`/api/collections/${collectionId}/cards/${card.id}`, {
      method: "DELETE",
    });
    await loadCards();
  });

  actions.append(editBtn, deleteBtn);
  body.append(sides, actions);
  el.appendChild(body);
  return el;
}

function openCreateModal(): void {
  editingCardId = null;
  modalTitle.textContent = "New Flashcard";
  cardForm.reset();
  hideAlert(modalError);
  removeFrontRow.classList.add("hidden");
  removeBackRow.classList.add("hidden");
  cardModal.showModal();
}

function openEditModal(card: FlashcardDto): void {
  editingCardId = card.id;
  modalTitle.textContent = "Edit Flashcard";
  cardForm.reset();
  hideAlert(modalError);
  frontTextInput.value = card.frontText;
  backTextInput.value = card.backText;
  removeFrontCheck.checked = false;
  removeBackCheck.checked = false;
  removeFrontRow.classList.toggle("hidden", !card.frontImageUrl);
  removeBackRow.classList.toggle("hidden", !card.backImageUrl);
  cardModal.showModal();
}

async function loadCards(): Promise<void> {
  hideAlert(errorBox);
  try {
    const [colRes, cardsRes] = await Promise.all([
      apiRequest<{ collection: CollectionDto }>(`/api/collections/${collectionId}`),
      apiRequest<{ cards: FlashcardDto[] }>(`/api/collections/${collectionId}/cards`),
    ]);

    titleEl.textContent = colRes.collection.title;
    const countEl = document.getElementById("cards-count");
    if (countEl) {
      countEl.textContent = `${cardsRes.cards.length} card${cardsRes.cards.length === 1 ? "" : "s"}`;
    }
    testBtn.href = `/test.html?id=${collectionId}`;
    testBtn.classList.toggle("btn-disabled", cardsRes.cards.length === 0);

    cardsGrid.innerHTML = "";
    if (cardsRes.cards.length === 0) {
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    for (const card of cardsRes.cards) {
      cardsGrid.appendChild(createFlashcardItem(card));
    }
  } catch (err) {
    showAlert(errorBox, err instanceof ApiClientError ? err.message : "Failed to load collection");
  }
}

addBtn.addEventListener("click", openCreateModal);

cardForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(modalError);
  saveCardBtn.disabled = true;

  try {
    const formData = new FormData();
    formData.append("frontText", frontTextInput.value.trim());
    formData.append("backText", backTextInput.value.trim());

    const frontFile = frontImageInput.files?.[0];
    if (frontFile) formData.append("frontImage", frontFile);

    const backFile = backImageInput.files?.[0];
    if (backFile) formData.append("backImage", backFile);

    if (editingCardId !== null) {
      if (removeFrontCheck.checked) formData.append("removeFrontImage", "true");
      if (removeBackCheck.checked) formData.append("removeBackImage", "true");

      await apiRequest<{ card: FlashcardDto }>(
        `/api/collections/${collectionId}/cards/${editingCardId}`,
        { method: "PATCH", body: formData },
      );
    } else {
      await apiRequest<{ card: FlashcardDto }>(`/api/collections/${collectionId}/cards`, {
        method: "POST",
        body: formData,
      });
    }

    cardModal.close();
    await loadCards();
  } catch (err) {
    showAlert(modalError, err instanceof ApiClientError ? err.message : "Failed to save flashcard");
  } finally {
    saveCardBtn.disabled = false;
  }
});

async function init(): Promise<void> {
  const user = await requireCurrentUser();
  if (!user) return;
  renderNavbar(user, "/index.html", "Collections");
  await loadCards();
}

void init();
