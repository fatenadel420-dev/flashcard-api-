export interface UserDto {
  id: number;
  email: string;
  createdAt: string;
}

export interface CollectionDto {
  id: number;
  userId: number;
  title: string;
  cardCount: number;
  createdAt: string;
}

export interface FlashcardDto {
  id: number;
  collectionId: number;
  frontText: string;
  frontImageUrl: string | null;
  backText: string;
  backImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiErrorResponse {
  error: string;
  details?: unknown;
}

export interface StudyPresencePayload {
  count: number;
}

export interface StudyActivityPayload {
  text: string;
}

export interface StudyFinishPayload {
  accuracy: number;
  collectionTitle: string;
}

export interface ServerToClientEvents {
  "study:presence": (payload: StudyPresencePayload) => void;
  "study:activity": (payload: StudyActivityPayload) => void;
}

export interface ClientToServerEvents {
  "study:finish": (payload: StudyFinishPayload) => void;
}
