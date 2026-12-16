/** Langue du parcours : français (par défaut) ou darija (parcours complet optionnel, écrit en lettres latines). */
export type Track = 'fr' | 'darija';

export type Block =
  | { type: 'text'; text: string }
  | { type: 'callout'; title: string; text: string }
  | { type: 'diagram'; title: string; items: string[] }
  | { type: 'keypoints'; items: string[] }
  | { type: 'source'; text: string };

export interface LessonContent {
  title: string;
  blocks: Block[];
}

export interface Lesson {
  id: string;
  moduleId: string;
  position: number;
  durationMin: number;
  /** URL de la vidéo (HLS ou MP4), une par langue. Vide = pas de vidéo. */
  video?: Partial<Record<Track, string>>;
  content: Record<Track, LessonContent>;
}

export interface QuizQuestion {
  id: string;
  question: Record<Track, string>;
  options: Record<Track, string[]>;
  correctIndex: number;
  explanation: Record<Track, string>;
}

export interface Module {
  id: string;
  position: number;
  isFree: boolean;
  title: Record<Track, string>;
  summary: Record<Track, string>;
  /** Contenu à faire valider par un expert avant publication (fiscalité, charia). */
  needsExpertReview?: boolean;
  lessons: Lesson[];
  quiz: QuizQuestion[];
}

export interface GlossaryTerm {
  id: string;
  term: string;
  category: 'Produits' | 'Acteurs' | 'Ordres' | 'Analyse' | 'Fiscalité';
  definition: string;
  moduleId?: string;
}

export interface FictionalSecurity {
  ticker: string;
  name: string;
  sector: 'Banques' | 'Télécoms' | 'BTP' | 'Assurances' | 'Distribution' | 'Énergie';
  basePrice: number;
  /** Volatilité journalière simulée (écart-type, en fraction). */
  volatility: number;
}
