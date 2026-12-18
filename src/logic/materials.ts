import { vocalSheets } from "./sheetMusic";
import type { ExtraMaterialFilter, MaterialAccess, RankedSong, Song } from "../types";

export const EXTRA_MATERIAL_OPTIONS: { id: ExtraMaterialFilter; label: string }[] = [
  { id: "notes", label: "Ноты" },
  { id: "backing", label: "Минусовка или заказ у автора" },
  { id: "lyrics", label: "Текст" },
  { id: "recording", label: "Запись исполнения" },
];

export const MATERIAL_ACCESS_LABEL: Record<MaterialAccess, string> = {
  free: "бесплатный доступ",
  paid: "платный доступ",
  unchecked: "условия доступа не проверены",
};

export const PERFORMANCE_FORMAT_LABEL: Record<NonNullable<Song["performanceFormat"]>[number], string> = {
  solo: "соло",
  duet: "дуэт",
  ensemble: "ансамбль",
  choir: "хор",
};

export const EVENT_TAG_LABEL: Record<NonNullable<Song["eventTags"]>[number], string> = {
  vocalContest: "вокальный конкурс",
  schoolConcert: "школьный концерт",
  matinee: "утренник",
  graduation: "выпускной",
  family: "семейный праздник",
  themedEvent: "тематическое мероприятие",
};

export const EXTRA_MATERIAL_AND_NOTE =
  "Если выбрано несколько материалов, в списке остаются только произведения, у которых есть проверенная ссылка на каждый выбранный вид. Это логика «и», а не «или». Ссылка может вести на бесплатный файл автора или на платную страницу заказа. Возрастные и остальные ограничения анкеты не снимаются.";

export const EXTRA_MATERIAL_EMPTY_NOTE =
  "С дополнительными фильтрами материалов совпадений нет. Снимите один или несколько дополнительных фильтров самостоятельно. Основные критерии подбора автоматически не ослабляются.";

export function songHasExtraMaterial(song: Song, kind: ExtraMaterialFilter): boolean {
  if (kind === "notes") {
    if (vocalSheets(song).length > 0) return true;
    return Boolean(song.materials?.sheets && song.materials.sheets.length > 0);
  }
  if (kind === "backing") return Boolean(song.materials?.backing && song.materials.backing.length > 0);
  if (kind === "lyrics") return Boolean(song.materials?.lyrics && song.materials.lyrics.length > 0);
  return Boolean(song.materials?.recording && song.materials.recording.length > 0);
}

export function applyExtraMaterialFilters(
  songs: RankedSong[],
  filters: ExtraMaterialFilter[],
): RankedSong[] {
  if (filters.length === 0) return songs;
  return songs.filter((item) => filters.every((kind) => songHasExtraMaterial(item.song, kind)));
}
