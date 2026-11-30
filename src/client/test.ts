import type { CollectionDto, FlashcardDto } from "../shared/types.js";
import {
  ApiClientError,
  apiRequest,
  emitStudyFinish,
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

const titleEl = requireElement<HTMLHeadingElement>("test-title");
const progressEl = requireElement<HTMLSpanElement>("test-progress");
const liveDoneEl = requireElement<HTMLSpanElement>("live-done");
const liveSkippedEl = requireElement<HTMLSpanElement>("live-skipped");
const errorBox = requireElement<HTMLDivElement>("test-error");

const stageEl = requireElement<HTMLDivElement>("test-stage");
const flipCardEl = requireElement<HTMLDivElement>("flip-card");
const frontTextEl = requireElement<HTMLParagraphElement>("card-front-text");
const frontImgEl = requireElement<HTMLImageElement>("card-front-img");
const backTextEl = requireElement<HTMLParagraphElement>("card-back-text");
const backImgEl = requireElement<HTMLImageElement>("card-back-img");

const preFlipControls = requireElement<HTMLDivElement>("pre-flip-controls");
const postFlipControls = requireElement<HTMLDivElement>("post-flip-controls");
const skipBtn = requireElement<HTMLButtonElement>("skip-btn");
const revealBtn = requireElement<HTMLButtonElement>("reveal-btn");
const flipToggleBtn = document.getElementById(
  "flip-toggle-btn",
) as HTMLButtonElement | null;
const missedBtn = requireElement<HTMLButtonElement>("missed-btn");
const gotItBtn = requireElement<HTMLButtonElement>("got-it-btn");

const summaryEl = requireElement<HTMLDivElement>("test-summary");
const statTotalEl = requireElement<HTMLDivElement>("stat-total");
const statDoneEl = requireElement<HTMLDivElement>("stat-done");
const statSkippedEl = requireElement<HTMLDivElement>("stat-skipped");
const statAccuracyEl = requireElement<HTMLDivElement>("stat-accuracy");
const retakeBtn = requireElement<HTMLButtonElement>("retake-btn");
const backColBtn = requireElement<HTMLAnchorElement>("back-collection-btn");
const progressBarEl = document.getElementById(
  "test-progress-bar",
) as HTMLProgressElement | null;

let deckTitle = "a deck";

let sourceCards: FlashcardDto[] = [];
let deck: FlashcardDto[] = [];
let currentIndex = 0;
let gotItCount = 0;
let missedCount = 0;
let skippedCount = 0;
let hasRevealed = false;

function shuffleCards(cards: readonly FlashcardDto[]): FlashcardDto[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = copy[i];
    const swapWith = copy[j];
    if (current && swapWith) {
      copy[i] = swapWith;
      copy[j] = current;
    }
  }
  return copy;
}

function setCardImage(img: HTMLImageElement, url: string | null): void {
  if (url) {
    img.src = url;
    img.classList.remove("hidden");
  } else {
    img.removeAttribute("src");
    img.classList.add("hidden");
  }
}

function renderCurrentCard(): void {
  const card = deck[currentIndex];
  if (!card) {
    showSummary();
    return;
  }

  hasRevealed = false;
  flipCardEl.classList.remove("is-flipped");
  preFlipControls.classList.remove("hidden");
  postFlipControls.classList.add("hidden");

  progressEl.textContent = `Card ${currentIndex + 1} of ${deck.length}`;
  liveDoneEl.textContent = `Done: ${gotItCount + missedCount}`;
  liveSkippedEl.textContent = `Skipped: ${skippedCount}`;
  if (progressBarEl) {
    progressBarEl.max = Math.max(deck.length, 1);
    progressBarEl.value = currentIndex;
  }

  frontTextEl.textContent = card.frontText;
  setCardImage(frontImgEl, card.frontImageUrl);
  backTextEl.textContent = card.backText;
  setCardImage(backImgEl, card.backImageUrl);
}

function showSummary(): void {
  stageEl.classList.add("hidden");
  summaryEl.classList.remove("hidden");

  const doneCount = gotItCount + missedCount;
  const accuracy =
    doneCount > 0 ? Math.round((gotItCount / doneCount) * 100) : 0;

  statTotalEl.textContent = String(deck.length);
  statDoneEl.textContent = String(doneCount);
  statSkippedEl.textContent = String(skippedCount);
  statAccuracyEl.textContent = `${accuracy}%`;
  progressEl.textContent = "Complete";
  liveDoneEl.textContent = `Done: ${doneCount}`;
  liveSkippedEl.textContent = `Skipped: ${skippedCount}`;
  if (progressBarEl) {
    progressBarEl.max = Math.max(deck.length, 1);
    progressBarEl.value = deck.length;
  }

  emitStudyFinish(accuracy, deckTitle);
}

function startSession(): void {
  deck = shuffleCards(sourceCards);
  currentIndex = 0;
  gotItCount = 0;
  missedCount = 0;
  skippedCount = 0;

  summaryEl.classList.add("hidden");
  stageEl.classList.remove("hidden");
  renderCurrentCard();
}

function handleCardFlip(): void {
  if (!hasRevealed) {
    hasRevealed = true;
    flipCardEl.classList.add("is-flipped");
    preFlipControls.classList.add("hidden");
    postFlipControls.classList.remove("hidden");
    return;
  }

  flipCardEl.classList.toggle("is-flipped");
}

revealBtn.addEventListener("click", handleCardFlip);
flipCardEl.addEventListener("click", handleCardFlip);
flipToggleBtn?.addEventListener("click", handleCardFlip);

document.addEventListener("keydown", (e) => {
  if (stageEl.classList.contains("hidden")) return;
  if (
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement
  )
    return;

  if (e.code === "Space" || e.code === "Enter") {
    e.preventDefault();
    handleCardFlip();
  } else if (!hasRevealed && (e.key === "s" || e.key === "S")) {
    e.preventDefault();
    skipBtn.click();
  } else if (hasRevealed && e.key === "1") {
    e.preventDefault();
    missedBtn.click();
  } else if (hasRevealed && e.key === "2") {
    e.preventDefault();
    gotItBtn.click();
  }
});

skipBtn.addEventListener("click", () => {
  skippedCount++;
  currentIndex++;
  renderCurrentCard();
});

gotItBtn.addEventListener("click", () => {
  gotItCount++;
  currentIndex++;
  renderCurrentCard();
});

missedBtn.addEventListener("click", () => {
  missedCount++;
  currentIndex++;
  renderCurrentCard();
});

retakeBtn.addEventListener("click", startSession);

async function init(): Promise<void> {
  const user = await requireCurrentUser();
  if (!user) return;
  renderNavbar(user, `/collection.html?id=${collectionId}`, "Collection");
  backColBtn.href = `/collection.html?id=${collectionId}`;

  try {
    const [colRes, cardsRes] = await Promise.all([
      apiRequest<{ collection: CollectionDto }>(
        `/api/collections/${collectionId}`,
      ),
      apiRequest<{ cards: FlashcardDto[] }>(
        `/api/collections/${collectionId}/cards`,
      ),
    ]);

    deckTitle = colRes.collection.title;
    titleEl.textContent = `Test: ${deckTitle}`;
    sourceCards = cardsRes.cards;

    if (sourceCards.length === 0) {
      showAlert(
        errorBox,
        "This collection has no flashcards yet. Add some cards first.",
      );
      return;
    }

    startSession();
  } catch (err) {
    showAlert(
      errorBox,
      err instanceof ApiClientError ? err.message : "Failed to load test",
    );
  }
}

void init();
