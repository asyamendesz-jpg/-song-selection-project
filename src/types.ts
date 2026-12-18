export type Experience =
  | "beginner"
  | "practicing"
  | "confident"
  | "performing";

export type Skill =
  | "melody"
  | "rhythm"
  | "breath"
  | "registers"
  | "diction"
  | "expression"
  | "stage"
  | "unsure";

export type DevelopmentTrack =
  | "voiceBreath"
  | "intonationRegisters"
  | "dictionTone"
  | "musicality"
  | "stagecraft";

export type RangeMode = "known" | "unknown";

export type TessituraHint = "low" | "mid" | "high" | "unsure";

export type Genre =
  | "pop"
  | "rock"
  | "indie"
  | "rnb"
  | "jazz"
  | "classical"
  | "musical"
  | "rap"
  | "children"
  | "bard"
  | "other"
  | "explore";

export type LanguageChoice = "ru" | "en" | "other" | "any";

export type Mood =
  | "tender"
  | "calm"
  | "joyful"
  | "energetic"
  | "dramatic"
  | "surprise";

export type Purpose =
  | "pleasure"
  | "lessons"
  | "karaoke"
  | "recording"
  | "performance";

export type Focus =
  | "intonation"
  | "breath"
  | "diction"
  | "expression"
  | "stage"
  | "comfort";

export type VoiceChange = "yes" | "no" | "unsure";

export type LyricAge = "all" | "12plus" | "16plus" | "18plus";

export type LyricReview = "preliminary" | "needsCheck";

/** Предполагаемая аудитория репертуара, не фильтр текста и не педагогическая оценка. */
export type AudienceHint = "preschool" | "primary" | "preteen" | "teen" | "lateTeen" | "adult";

export type OtherLanguageCode = "de" | "fr" | "ko" | "ro";

export type VerificationStatus = "unverified" | "rangeChecked";

export type SongLanguage = "ru" | "en" | "other";

export interface Difficulty {
  intonation: number;
  rhythm: number;
  breath: number;
  diction: number;
  vocalTechniques: number;
}

export interface SongInfoSource {
  summary: string;
  urls: string[];
}

export type SheetAccess = "free" | "paid" | "registration" | "unchecked";

export type SheetKind = "vocal" | "instrumental";

export type SheetFormat = "single" | "collection";

export type SheetFilter = "any" | "vocal" | "freeVocal";

/** Дополнительный фильтр на экране результатов; не шаг анкеты. */
export type ExtraMaterialFilter = "notes" | "backing" | "lyrics" | "recording";

export type MaterialAccess = "free" | "paid" | "unchecked";

export interface MaterialLink {
  url: string;
  label: string;
  access: MaterialAccess;
  checkedAt: string;
  note?: string;
}

export interface SongMaterials {
  sheets?: MaterialLink[];
  backing?: MaterialLink[];
  lyrics?: MaterialLink[];
  recording?: MaterialLink[];
}

export type PerformanceFormat = "solo" | "duet" | "ensemble" | "choir";

export type EventTag =
  | "vocalContest"
  | "schoolConcert"
  | "matinee"
  | "graduation"
  | "family"
  | "themedEvent";

export interface SheetMusicSource {
  url: string;
  publisher: string;
  versionNote: string;
  scoring: string;
  key: string | null;
  access: SheetAccess;
  kind: SheetKind;
  format: SheetFormat;
  registrationRequired: boolean;
  checkedAt: string;
  sameAsRecommended: boolean;
  /** Номер страницы в PDF или в цифровом просмотрщике сборника, только если проверен по файлу. */
  collectionPdfPage?: number;
  /** Печатный номер страницы, если он есть в издании и отличается от номера PDF. */
  collectionPrintPage?: number | string;
  /**
   * Только если страницы этого издания реально просмотрены и ноты читаются.
   * Не ставить по факту открытия PDF или по каталожной карточке.
   */
  visualCheck?: "pages-readable";
}

export interface EditorialAge {
  lyricAge: LyricAge;
  note: string;
  lyricReview: LyricReview;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  language: SongLanguage;
  otherLanguage?: OtherLanguageCode;
  genres: Exclude<Genre, "other" | "explore">[];
  moods: Exclude<Mood, "surprise">[];
  version: string;
  difficulty: Difficulty | null;
  rangeLow: string | null;
  rangeHigh: string | null;
  key: string | null;
  tessitura: "low" | "mid" | "high" | null;
  learningTasks: string[];
  infoSource: SongInfoSource;
  sheetMusic: SheetMusicSource[];
  editorialAge: EditorialAge;
  /** Мягкий ориентир «кому обычно интересно», не допуск по тексту. */
  audienceHint?: AudienceHint[];
  verification: {
    status: VerificationStatus;
    source: string;
  };
  purposes: Purpose[];
  notes?: string;
  /** Не выводится из поля artist. */
  composer?: string;
  lyricist?: string;
  performer?: string;
  materials?: SongMaterials;
  performanceFormat?: PerformanceFormat[];
  eventTags?: EventTag[];
}

export interface Answers {
  age: string;
  voiceChange: VoiceChange | null;
  experience: Experience | null;
  skills: Skill[];
  rangeMode: RangeMode | null;
  lowNote: string;
  highNote: string;
  tessituraHint: TessituraHint | null;
  genres: Genre[];
  otherGenre: string;
  languages: LanguageChoice[];
  otherLanguage: string;
  moods: Mood[];
  purpose: Purpose | null;
  focuses: Focus[];
  sheetFilter: SheetFilter | null;
}

export interface MatchReason {
  text: string;
}

export interface RankedSong {
  song: Song;
  reasons: MatchReason[];
  practice: string[];
  statusLabel: "Предварительный вариант";
  /** Редакторская пометка аудитории или явно «не указана»; не педагогический вердикт. */
  audienceNote: string;
  sheets: SheetMusicSource[];
  instrumentalSheets: SheetMusicSource[];
}

export interface MatchResult {
  songs: RankedSong[];
  /** Все прошедшие фильтр песни; при раскрытии «остальные» отсекаются только сверх первых пяти. */
  primaryCount: number;
  intro: string;
  warning: string;
  answers: string[];
  rangeNote: string | null;
  coverageNotes: string[];
  emptyReasons: string[];
  matchedTotal: number;
}

export type StepId =
  | "age"
  | "voiceChange"
  | "experience"
  | "skills"
  | "rangeMode"
  | "notes"
  | "tessitura"
  | "genres"
  | "languages"
  | "moods"
  | "purpose"
  | "focuses"
  | "sheetFilter";
