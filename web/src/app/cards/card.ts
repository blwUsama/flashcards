export interface Card {
  id: number;
  question: string;
  answer: string;
  /** Question image URL, e.g. "/api/images/abc.png". */
  imagePath: string | null;
  /** Author/license of the image, if it needs attribution. */
  imageCredit?: string | null;
  /** Extra question images after imagePath. */
  moreImagePaths?: string[];
  /** Optional "More info" link shown with the answer. */
  infoUrl?: string | null;
  /** Extra notes shown with the answer. */
  notes?: string[];
  categoryId: number | null;
  /** Tag names in order; the first is the card's main tag. */
  tags: string[];
  createdAt: string;
  // Spaced repetition state (managed by the API)
  repetitions: number;
  interval: number;
  ease: number;
  dueDate: string;
}

export interface CardInput {
  question: string;
  answer: string;
  imagePath: string | null;
  categoryId: number | null;
  tags: string[];
  infoUrl: string | null;
  notes: string[];
  moreImagePaths: string[];
}
