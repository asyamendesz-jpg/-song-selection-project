import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADDED_SONG_IDS, CATALOG, STAGE1_NEW_SONG_IDS, STAGE1B_NEW_SONG_IDS } from "./data/catalog";
import { applyExtraMaterialFilters } from "./logic/materials";
import { resolveOtherLanguageCode } from "./data/languages";
import {
  AUDIENCE_PRIMARY_NOTE,
  AUDIENCE_UNKNOWN_NOTE,
  extraSongs,
  isPreschoolRepertoire,
  matchSongs,
  primarySongs,
  remainingSongCount,
  songsForScreen,
} from "./logic/matching";
import { sheetCaption, sheetLinkLabel } from "./logic/sheetMusic";
import { INITIAL_ANSWERS, needsVoiceChange, parseAgeInput, stepsFor } from "./logic/quizFlow";
import { toggleCapped, toggleExclusive } from "./logic/selection";
import type { Answers, AudienceHint } from "./types";

function base(partial: Partial<Answers>): Answers {
  return {
    ...INITIAL_ANSWERS,
    age: "28",
    experience: "practicing",
    skills: ["melody", "rhythm"],
    rangeMode: "unknown",
    tessituraHint: "mid",
    genres: ["pop"],
    languages: ["ru"],
    moods: ["tender"],
    purpose: "lessons",
    focuses: ["comfort"],
    ...partial,
  };
}

describe("exclusive choices", () => {
  it("clears other skills when the user is unsure", () => {
    expect(toggleExclusive(["melody", "rhythm"], "unsure", "unsure", 8)).toEqual(["unsure"]);
    expect(toggleExclusive(["unsure"], "melody", "unsure", 8)).toEqual(["melody"]);
  });

  it("does not exceed the mood limit", () => {
    expect(toggleCapped(["tender", "calm"], "joyful", 2)).toEqual(["tender", "calm"]);
  });

  it("rejects an empty or impossible age", () => {
    expect(parseAgeInput("").ok).toBe(false);
    expect(parseAgeInput("abc").ok).toBe(false);
    expect(parseAgeInput("15").ok).toBe(true);
  });
});

describe("quiz flow", () => {
  it("preselects vocal sheets as the default material mode", () => {
    expect(INITIAL_ANSWERS.sheetFilter).toBe("vocal");
    expect(stepsFor(base({ age: "28" }))).toContain("sheetFilter");
  });

  it("asks about voice change only for ages 10-22", () => {
    expect(needsVoiceChange(base({ age: "16" }))).toBe(true);
    expect(needsVoiceChange(base({ age: "28" }))).toBe(false);
    expect(stepsFor(base({ age: "16" }))).toContain("voiceChange");
    expect(stepsFor(base({ age: "28", rangeMode: "known" }))).toContain("notes");
    expect(stepsFor(base({ age: "28", rangeMode: "unknown" }))).toContain("tessitura");
    expect(stepsFor(base({ age: "28" }))).toContain("sheetFilter");
    expect(stepsFor(base({ age: "28" })).at(-1)).toBe("sheetFilter");
  });
});

describe("catalog honesty", () => {
  it("contains 68 real songs, Adele, and no fictional studio acts", () => {
    expect(CATALOG).toHaveLength(82 + ADDED_SONG_IDS.length);
    const original = CATALOG.filter((song) => !(ADDED_SONG_IDS as readonly string[]).includes(song.id));
    expect(original).toHaveLength(82);
    expect(CATALOG.some((song) => song.id === "adele-someone")).toBe(true);
    expect(CATALOG.every((song) => song.artist !== "Учебная студия Подборщика")).toBe(true);
    expect(CATALOG.every((song) => song.artist !== "Song Picker Studio")).toBe(true);
    expect(CATALOG.every((song) => song.rangeLow === null && song.rangeHigh === null)).toBe(true);
    expect(CATALOG.every((song) => song.key === null && song.tessitura === null)).toBe(true);
    expect(CATALOG.every((song) => song.difficulty === null)).toBe(true);
    expect(CATALOG.every((song) => song.verification.status === "unverified")).toBe(true);
    expect(CATALOG.every((song) => Array.isArray(song.sheetMusic))).toBe(true);
    expect(CATALOG.every((song) => song.infoSource.urls.length > 0)).toBe(true);
    expect(CATALOG.every((song) => song.editorialAge.note.includes("редакторская"))).toBe(true);
    expect(CATALOG.every((song) => song.editorialAge.lyricReview === "preliminary" || song.editorialAge.lyricReview === "needsCheck")).toBe(
      true,
    );
  });

  it("adds Nargiz cover without treating MuseScore piano solo as vocal sheets", () => {
    const song = CATALOG.find((item) => item.id === "nargiz-nas-byut");
    expect(song).toBeDefined();
    expect(CATALOG.filter((item) => item.title === "Нас бьют, мы летаем")).toHaveLength(1);
    expect(song?.artist).toBe("Наргиз");
    expect(song?.version).toMatch(/Шум сердца/);
    expect(song?.version).toMatch(/Ктитарева/);
    expect(song?.version).toMatch(/Поллыевой/);
    expect(song?.version).toMatch(/Не запись Пугачёвой/);
    expect(song?.editorialAge.lyricAge).toBe("12plus");
    expect(song?.editorialAge.lyricReview).toBe("preliminary");
    expect(song?.audienceHint).toEqual(["adult"]);
    expect(song?.verification.status).toBe("unverified");
    expect(song?.rangeLow).toBeNull();
    expect(song?.difficulty).toBeNull();
    const musescore = song?.sheetMusic.find((source) => source.url.includes("musescore.com"));
    expect(musescore?.kind).toBe("instrumental");
    expect(musescore?.access).toBe("unchecked");
    expect(musescore?.registrationRequired).toBe(false);
    expect(musescore?.visualCheck).toBeUndefined();
    expect(sheetLinkLabel(musescore!)).toContain("доступ не проверен");
    expect(sheetCaption(musescore!)).toContain("доступ не проверен");
    const noteStore = song?.sheetMusic.find((source) => source.url.includes("note-store.ru"));
    expect(noteStore?.kind).toBe("vocal");
    expect(noteStore?.access).toBe("paid");
    expect(noteStore?.visualCheck).toBeUndefined();
    expect(sheetLinkLabel(noteStore!)).toBe("Купить ноты");
    expect(sheetCaption(noteStore!)).toContain("платно");
    expect(sheetCaption(noteStore!)).toContain("страницы партитуры не просматривались");
    const eleven = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(eleven.songs.every((item) => item.song.id !== "nargiz-nas-byut")).toBe(true);
    const fiftyAny = matchSongs(
      base({
        age: "50",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(fiftyAny.songs.some((item) => item.song.id === "nargiz-nas-byut")).toBe(true);
  });

  it("does not treat lyricAge=all as the children's category", () => {
    const yellow = CATALOG.find((song) => song.id === "beatles-yellow-submarine");
    expect(yellow?.editorialAge.lyricAge).toBe("all");
    expect(yellow?.genres.includes("children")).toBe(false);
    expect(CATALOG.some((song) => song.genres.includes("children") && song.id === "shainsky-antoshka")).toBe(true);
  });

  it("credits Timofeevsky for Пусть бегут неуклюже", () => {
    const song = CATALOG.find((item) => item.id === "shainsky-neuklyuzhe");
    expect(song?.version).toMatch(/Тимофеевского/);
    expect(song?.version).not.toMatch(/Успенского/);
    expect(song?.infoSource.summary).toMatch(/Тимофеевского/);
  });

  it("records a source for ocean eyes", () => {
    const ocean = CATALOG.find((song) => song.id === "billie-ocean");
    expect(ocean?.infoSource.urls.some((url) => url.includes("Ocean_Eyes"))).toBe(true);
  });

  it("adds twelve sourced indie recordings without Molchat Doma or invented vocals", () => {
    const addedIds = [
      "national-fake-empire",
      "sufjan-mystery-of-love",
      "ironwine-naked",
      "gonzalez-heartbeats",
      "fleetfoxes-white-winter",
      "arcadefire-rebellion",
      "vampireweekend-oxford-comma",
      "bridgers-motion-sickness",
      "oqjav-kitay-gorod",
      "oqjav-cherdak",
      "sbpch-idealnoe-mesto",
      "sbpch-kolybelnaya",
    ];
    const ids = CATALOG.map((song) => song.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of addedIds) {
      const song = CATALOG.find((item) => item.id === id);
      expect(song).toBeDefined();
      expect(song?.genres).toContain("indie");
      expect(song?.editorialAge.lyricReview).toBe("needsCheck");
      expect(song?.difficulty).toBeNull();
      expect(song?.rangeLow).toBeNull();
      expect(song?.rangeHigh).toBeNull();
      expect(song?.key).toBeNull();
      expect(song?.tessitura).toBeNull();
      expect(song?.verification.status).toBe("unverified");
    }
    expect(CATALOG.every((song) => !/молчат дома/i.test(song.artist))).toBe(true);
    expect(CATALOG.find((song) => song.id === "gonzalez-heartbeats")?.version).toMatch(/Veneer/);
    expect(CATALOG.find((song) => song.id === "gonzalez-heartbeats")?.version).toMatch(/не электронный оригинал/);
    expect(CATALOG.find((song) => song.id === "sufjan-mystery-of-love")?.version).toMatch(/Sufjan Stevens/);
  });

  it("stores verified sheet-music links separately from vocal verification", () => {
    const kids = ["shainsky-oblaka", "mamontenok", "krylatov-daleko", "shainsky-ulybka", "gladkov-solnyshke"];
    for (const id of kids) {
      const song = CATALOG.find((item) => item.id === id);
      expect(song?.sheetMusic.length).toBeGreaterThan(0);
      expect(song?.sheetMusic.every((item) => item.url.startsWith("https://"))).toBe(true);
      expect(song?.sheetMusic.every((item) => item.checkedAt === "2026-10-31")).toBe(true);
      expect(song?.verification.status).toBe("unverified");
      expect(song?.difficulty).toBeNull();
      expect(song?.key).toBeNull();
    }
    expect(CATALOG.find((song) => song.id === "krylatov-daleko")?.sheetMusic).toHaveLength(2);
    expect(CATALOG.find((song) => song.id === "shainsky-oblaka")?.sheetMusic).toHaveLength(2);
    expect(CATALOG.some((song) => song.sheetMusic.length === 0)).toBe(true);
    const schubertSheets = CATALOG.find((song) => song.id === "schubert-ave-maria")?.sheetMusic ?? [];
    expect(schubertSheets.every((source) => source.access === "free" && source.kind === "vocal")).toBe(true);
    expect(schubertSheets.some((source) => source.url.includes("mutopiaproject.org") && source.url.endsWith(".pdf"))).toBe(
      true,
    );
    expect(CATALOG.every((song) => song.sheetMusic.every((item) => !/google\.[^/]+\/search/i.test(item.url)))).toBe(
      true,
    );
    expect(CATALOG.every((song) => song.sheetMusic.every((item) => item.kind === "vocal" || item.kind === "instrumental"))).toBe(
      true,
    );
    const oblaka = CATALOG.find((song) => song.id === "shainsky-oblaka");
    expect(oblaka?.sheetMusic.some((item) => item.kind === "vocal")).toBe(true);
    expect(oblaka?.sheetMusic.some((item) => item.kind === "instrumental" && /piano-solo/.test(item.url))).toBe(true);
    expect(CATALOG.find((song) => song.id === "gladkov-solnyshke")?.sheetMusic[0]?.format).toBe("collection");
    expect(
      CATALOG.every((song) =>
        song.sheetMusic.every((item) => item.registrationRequired === (item.access === "registration")),
      ),
    ).toBe(true);
    const alyabyev = CATALOG.find((song) => song.id === "alyabyev-solovey");
    expect(alyabyev?.verification.status).toBe("unverified");
    expect(alyabyev?.rangeLow).toBeNull();
    expect(alyabyev?.sheetMusic).toHaveLength(1);
    expect(alyabyev?.sheetMusic[0]?.access).toBe("free");
    expect(alyabyev?.sheetMusic[0]?.kind).toBe("vocal");
    expect(alyabyev?.sheetMusic[0]?.format).toBe("single");
    expect(alyabyev?.sheetMusic[0]?.url).toBe("https://pbc.biaman.pl/Content/10241/PDF/s%C5%82owik.pdf");
    expect(alyabyev?.sheetMusic[0]?.visualCheck).toBe("pages-readable");
    expect(sheetLinkLabel(alyabyev!.sheetMusic[0]!)).toBe("Открыть бесплатные ноты");
    const bereza = CATALOG.find((song) => song.id === "prach-vo-pole-bereza");
    expect(bereza?.editorialAge.lyricAge).toBe("12plus");
    expect(bereza?.genres).not.toContain("children");
    expect(bereza?.sheetMusic).toEqual([]);
    expect(bereza?.version).not.toMatch(/MDZ|digitale-sammlungen/i);
    expect(bereza?.infoSource.urls.some((url) => url.includes("digitale-sammlungen.de"))).toBe(false);
    const freeVocal = CATALOG.filter((song) =>
      song.sheetMusic.some((item) => item.access === "free" && item.kind === "vocal"),
    );
    const petryashevaFree = STAGE1B_NEW_SONG_IDS.filter((id) => id.startsWith("petryasheva-"));
    expect(freeVocal.map((song) => song.id).sort()).toEqual(
      ["alyabyev-solovey", "schubert-ave-maria", ...petryashevaFree].sort(),
    );
    const beautiful = CATALOG.find((song) => song.id === "onedirection-beautiful");
    expect(beautiful?.sheetMusic[0]?.url).toContain("note-store.ru/notes/one-direction/what-makes-you-beautiful/piano-vocal");
    expect(beautiful?.editorialAge.lyricAge).toBe("12plus");
    expect(beautiful?.audienceHint).toEqual(["preteen", "teen"]);
    expect(CATALOG.filter((song) => song.id === "onedirection-beautiful")).toHaveLength(1);
    const preteenPilot = [
      "hametova-chiki-briki",
      "betsy-sigma-boy",
      "swift-shake-it-off",
      "perry-roar",
      "jepsen-call-me-maybe",
      "isaeva-da-ri-da",
      "lazareva-drive",
      "kondratieva-bosikom",
    ];
    for (const id of preteenPilot) {
      const song = CATALOG.find((item) => item.id === id);
      expect(song?.verification.status).toBe("unverified");
      expect(song?.rangeLow).toBeNull();
      expect(song?.genres).not.toContain("children");
      expect(song?.audienceHint?.includes("preteen")).toBe(true);
      expect(song?.sheetMusic.every((item) => item.visualCheck !== "pages-readable")).toBe(true);
    }
    expect(CATALOG.find((song) => song.id === "hametova-chiki-briki")?.editorialAge.lyricAge).toBe("all");
    expect(CATALOG.find((song) => song.id === "betsy-sigma-boy")?.editorialAge.lyricAge).toBe("12plus");
    expect(CATALOG.find((song) => song.id === "isaeva-da-ri-da")?.sheetMusic).toEqual([]);
    const schoolBatch = [
      "shainsky-druzya",
      "minkov-dorogoyu-dobra",
      "blanter-katyusha",
      "dunaevsky-veter-peremen",
      "pakhmutova-darite-radost",
    ];
    for (const id of schoolBatch) {
      const song = CATALOG.find((item) => item.id === id);
      expect(song).toBeDefined();
      expect(CATALOG.filter((item) => item.id === id)).toHaveLength(1);
      expect(song?.verification.status).toBe("unverified");
      expect(song?.rangeLow).toBeNull();
      expect(song?.key).toBeNull();
      expect(song?.tessitura).toBeNull();
      expect(song?.difficulty).toBeNull();
      expect(song?.sheetMusic.every((item) => !/igraj-poj|rusneb/i.test(item.url))).toBe(true);
      expect(song?.sheetMusic.every((item) => item.visualCheck !== "pages-readable")).toBe(true);
    }
    expect(CATALOG.find((song) => song.id === "shainsky-druzya")?.title).toBe("Когда мои друзья со мной");
    expect(CATALOG.find((song) => song.id === "minkov-dorogoyu-dobra")?.title).toBe("Дорогою добра");
    expect(CATALOG.find((song) => song.id === "blanter-katyusha")?.editorialAge.lyricAge).toBe("12plus");
    expect(CATALOG.find((song) => song.id === "blanter-katyusha")?.genres).not.toContain("children");
    expect(CATALOG.find((song) => song.id === "pakhmutova-darite-radost")?.sheetMusic).toEqual([]);
    expect(CATALOG.find((song) => song.id === "dunaevsky-veter-peremen")?.sheetMusic[0]?.kind).toBe("vocal");
    expect(CATALOG.find((song) => song.id === "dunaevsky-veter-peremen")?.sheetMusic[0]?.access).toBe("paid");
    expect(CATALOG.find((song) => song.id === "shainsky-druzya")?.sheetMusic[0]?.url).toContain("piano-vocal");
  });
});

describe("matching", () => {
  it("does not claim a verified range or voice match when vocal data are unknown", () => {
    const result = matchSongs(
      base({
        rangeMode: "known",
        lowNote: "C4",
        highNote: "C5",
        tessituraHint: "mid",
        genres: ["pop"],
        moods: ["tender"],
      }),
    );
    expect(result.songs.length).toBeGreaterThan(0);
    expect(result.songs.every((item) => item.statusLabel === "Предварительный вариант")).toBe(true);
    expect(result.songs.every((item) => item.song.id !== "demo-rain")).toBe(true);
    expect(result.songs.every((item) => !item.reasons.some((reason) => /проверенный диапазон/i.test(reason.text)))).toBe(
      true,
    );
    expect(result.songs.every((item) => !item.reasons.some((reason) => /тесситур|удобнее низкое|удобнее среднее/i.test(reason.text)))).toBe(
      true,
    );
    expect(result.songs.every((item) => !item.reasons.some((reason) => /подходит для занятий|подходит вашему голосу|песня удобна/i.test(reason.text)))).toBe(
      true,
    );
    expect(result.warning).toMatch(/соответствие песен вашему голосу не проверено/i);
    expect(result.rangeNote).toMatch(/От до первой октавы до до второй октавы \(C4–C5\)/);
    expect(result.rangeNote).toMatch(/не использовались для отбора/);
    expect(result.answers.every((line) => !/свободнее выглядят|неравномерно/i.test(line))).toBe(true);
  });

  it("shows bard songs for Авторская песня and not as generic rock", () => {
    const withBard = matchSongs(
      base({
        genres: ["bard"],
        moods: ["dramatic"],
        languages: ["ru"],
        age: "28",
      }),
    );
    expect(withBard.songs.some((item) => item.song.id === "vysotsky-koni")).toBe(true);

    const withRock = matchSongs(
      base({
        genres: ["rock"],
        moods: ["dramatic"],
        languages: ["ru"],
        age: "28",
      }),
    );
    expect(withRock.songs.some((item) => item.song.id === "vysotsky-koni")).toBe(false);
  });

  it("does not invent songs for a free-text genre that the catalog does not tag", () => {
    const result = matchSongs(
      base({
        genres: ["other"],
        otherGenre: "шансон",
        moods: ["tender"],
      }),
    );
    expect(result.songs).toHaveLength(0);
    expect(result.emptyReasons.join(" ")).toMatch(/нет песен|каталоге/i);
  });

  it("does not invent a match for an unsupported language", () => {
    const result = matchSongs(
      base({
        languages: ["other"],
        otherLanguage: "японский",
        genres: ["explore"],
        moods: ["surprise"],
      }),
    );
    expect(result.songs).toHaveLength(0);
    expect(result.emptyReasons.join(" ")).toMatch(/язык/i);
    expect(result.emptyReasons.join(" ")).toMatch(/не распознан|не подставляет/i);
  });

  it("matches additional languages only by exact code after synonyms", () => {
    expect(resolveOtherLanguageCode("французский")).toBe("fr");
    expect(resolveOtherLanguageCode("French")).toBe("fr");
    expect(resolveOtherLanguageCode("японский")).toBeNull();
    expect(resolveOtherLanguageCode("")).toBeNull();
    expect(resolveOtherLanguageCode("фр")).toBeNull();

    const french = matchSongs(
      base({
        age: "30",
        languages: ["other"],
        otherLanguage: "французский",
        genres: ["pop"],
        moods: ["energetic"],
        sheetFilter: "any",
      }),
    );
    expect(french.songs.some((item) => item.song.id === "stromae-alors")).toBe(true);
    expect(french.songs.every((item) => item.song.otherLanguage === "fr")).toBe(true);

    const emptyOther = matchSongs(
      base({
        languages: ["other"],
        otherLanguage: "",
        genres: ["explore"],
        moods: ["surprise"],
      }),
    );
    expect(emptyOther.songs).toHaveLength(0);
  });

  it("filters lyrics by editorial age", () => {
    const child = matchSongs(
      base({
        age: "11",
        genres: ["explore"],
        moods: ["joyful"],
        languages: ["ru"],
      }),
    );
    expect(child.songs.some((item) => item.song.id === "leningrad-eksponat")).toBe(false);
    expect(child.songs.some((item) => item.song.id === "zemfira-hochesh")).toBe(false);
    expect(child.songs.some((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);

    const adult = matchSongs(
      base({
        age: "30",
        genres: ["rock", "pop"],
        moods: ["energetic", "joyful"],
        languages: ["ru"],
        purpose: "karaoke",
        sheetFilter: "any",
      }),
    );
    expect(adult.songs.some((item) => item.song.id === "leningrad-eksponat")).toBe(true);
  });

  it("still returns a caution when the voice feels unstable, without claiming verified difficulty", () => {
    const result = matchSongs(
      base({
        age: "14",
        voiceChange: "yes",
        experience: "beginner",
        genres: ["explore"],
        moods: ["tender", "calm"],
        rangeMode: "unknown",
        tessituraHint: "unsure",
      }),
    );
    expect(result.answers.some((line) => /голос сейчас меняется/i.test(line))).toBe(true);
    expect(result.songs.length).toBeGreaterThan(0);
    expect(result.songs.every((item) => item.song.difficulty === null)).toBe(true);
    expect(result.songs.every((item) => item.practice.length === 0)).toBe(true);
  });

  it("covers child, teen and adult paths without mixing age floors", () => {
    const child = matchSongs(
      base({
        age: "10",
        genres: ["children"],
        moods: ["joyful"],
        languages: ["ru"],
        purpose: "pleasure",
      }),
    );
    expect(child.songs.length).toBeGreaterThan(0);
    expect(child.songs.every((item) => item.song.genres.includes("children"))).toBe(true);
    expect(child.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(child.songs.every((item) => item.song.id !== "beatles-yellow-submarine")).toBe(true);
    expect(child.songs.every((item) => item.song.id !== "leningrad-eksponat")).toBe(true);

    const teen = matchSongs(
      base({
        age: "14",
        genres: ["pop"],
        moods: ["joyful"],
        languages: ["en"],
      }),
    );
    expect(teen.songs.length).toBeGreaterThan(0);
    expect(teen.songs.every((item) => item.song.editorialAge.lyricAge !== "16plus")).toBe(true);
    expect(teen.songs.every((item) => item.song.editorialAge.lyricAge !== "18plus")).toBe(true);

    const adult = matchSongs(
      base({
        age: "30",
        genres: ["rock", "pop"],
        moods: ["energetic", "joyful"],
        languages: ["ru"],
        purpose: "karaoke",
        sheetFilter: "any",
      }),
    );
    expect(adult.songs.some((item) => item.song.id === "leningrad-eksponat")).toBe(true);
  });

  it("explains the 11-year-old indie + musical + children query without claiming a voice fit", () => {
    const result = matchSongs(
      base({
        age: "11",
        rangeMode: "known",
        lowNote: "C4",
        highNote: "C5",
        genres: ["indie", "musical", "children"],
        languages: ["ru"],
        moods: ["tender", "calm"],
        purpose: "lessons",
        focuses: ["comfort"],
      }),
    );
    expect(result.songs.length).toBe(result.matchedTotal);
    expect(result.matchedTotal).toBeGreaterThan(5);
    expect(songsForScreen(result, false).length).toBeGreaterThan(0);
    expect(songsForScreen(result, false).length).toBeLessThanOrEqual(5);
    expect(songsForScreen(result, true)).toHaveLength(result.matchedTotal);
    expect(remainingSongCount(result)).toBe(result.matchedTotal - songsForScreen(result, false).length);
    expect(songsForScreen(result, false).every((item) => primarySongs(result).some((row) => row.song.id === item.song.id))).toBe(
      true,
    );
    expect(result.songs.every((item) => item.song.language === "ru")).toBe(true);
    expect(result.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(result.songs.every((item) => item.song.genres.some((g) => g === "indie" || g === "musical" || g === "children"))).toBe(
      true,
    );
    expect(result.coverageNotes.some((line) => /инди \/ акустика/.test(line) && /совпадений нет/.test(line))).toBe(true);
    expect(result.coverageNotes.every((line) => !/инди \/ акустика/.test(line) || !/не вошли в показанные пять/.test(line))).toBe(
      true,
    );
    expect(result.rangeNote).toBe(
      "Вы указали удобные ноты: От до первой октавы до до второй октавы (C4–C5). Они не использовались для отбора: в каталоге пока нет проверенных диапазонов.",
    );
    expect(result.intro).toMatch(/небольшой бонус/i);
    expect(result.intro).toMatch(/не педагогическое подтверждение/i);
    expect(result.intro).toMatch(/пока не влияет на баллы/i);
    expect(result.intro).toMatch(/не оценку вокальной пригодности/i);
    expect(result.warning).toMatch(/порядок не означает/i);
    expect(result.warning).toBe(
      "Это предварительная подборка по совпадению предпочтений и предварительных редакторских пометок. Соответствие песен вашему голосу не проверено: порядок не означает, что песня удобна или пригодна для вашего диапазона. Удобную тональность и аранжировку лучше подобрать с педагогом.",
    );
    expect(result.answers.some((line) => line === "Вы указали возраст: 11 лет.")).toBe(true);
    expect(result.songs.every((item) => item.reasons.length >= 2 && item.reasons.length <= 3)).toBe(true);
    expect(result.songs.every((item) => item.practice.length === 0)).toBe(true);
  });

  it("keeps age 50 from excluding 12plus indie lyrics and leaves the ru dramatic gap empty", () => {
    const moods = ["tender", "calm", "joyful", "energetic", "dramatic"] as const;
    const byLang: Record<"ru" | "en", Record<(typeof moods)[number], string[]>> = {
      ru: { tender: [], calm: [], joyful: [], energetic: [], dramatic: [] },
      en: { tender: [], calm: [], joyful: [], energetic: [], dramatic: [] },
    };
    for (const language of ["ru", "en"] as const) {
      for (const mood of moods) {
        const result = matchSongs(
          base({
            age: "50",
            genres: ["indie"],
            languages: [language],
            moods: [mood],
            purpose: "pleasure",
            sheetFilter: "any",
          }),
        );
        expect(result.songs.every((item) => item.song.language === language)).toBe(true);
        expect(result.songs.every((item) => item.song.genres.includes("indie"))).toBe(true);
        expect(result.songs.every((item) => item.song.moods.includes(mood))).toBe(true);
        expect(
          result.songs.every((item) =>
            ["all", "12plus", "16plus", "18plus"].includes(item.song.editorialAge.lyricAge),
          ),
        ).toBe(true);
        byLang[language][mood] = result.songs.map((item) => item.song.id);
      }
    }
    expect(byLang.ru.tender).toEqual(expect.arrayContaining(["sbpch-kolybelnaya", "oqjav-cherdak"]));
    expect(byLang.ru.calm).toEqual(expect.arrayContaining(["sbpch-kolybelnaya", "oqjav-cherdak"]));
    expect(byLang.ru.joyful).toContain("sbpch-idealnoe-mesto");
    expect(byLang.ru.energetic).toEqual(expect.arrayContaining(["mumiy-vladivostok", "oqjav-kitay-gorod"]));
    expect(byLang.ru.dramatic).toEqual([]);
    expect(byLang.en.tender.length).toBeGreaterThan(0);
    expect(byLang.en.calm.length).toBeGreaterThan(0);
    expect(byLang.en.joyful.length).toBeGreaterThan(0);
    expect(byLang.en.energetic.length).toBeGreaterThan(0);
    expect(byLang.en.dramatic.length).toBeGreaterThan(0);
    expect(byLang.en.energetic).toEqual(
      expect.arrayContaining(["arcadefire-rebellion", "vampireweekend-oxford-comma", "bridgers-motion-sickness"]),
    );
  });

  it("keeps all matches internally and previews only the first five", () => {
    const catalogSlice = (count: number) => CATALOG.filter((song) => !isPreschoolRepertoire(song)).slice(0, count);
    const openAnswers = base({
      age: "30",
      genres: ["explore"],
      moods: ["surprise"],
      languages: ["any"],
      sheetFilter: "any",
    });

    const none = matchSongs(openAnswers, []);
    expect(none.songs).toHaveLength(0);
    expect(none.matchedTotal).toBe(0);
    expect(songsForScreen(none, false)).toHaveLength(0);
    expect(remainingSongCount(none)).toBe(0);

    const one = matchSongs(openAnswers, catalogSlice(1));
    expect(one.songs).toHaveLength(1);
    expect(songsForScreen(one, false).length).toBe(one.primaryCount > 0 ? 1 : 0);
    expect(remainingSongCount(one)).toBe(one.songs.length - songsForScreen(one, false).length);

    const five = matchSongs(openAnswers, catalogSlice(5));
    expect(five.songs).toHaveLength(5);
    expect(songsForScreen(five, false).length).toBeLessThanOrEqual(5);
    expect(songsForScreen(five, false).length).toBe(Math.min(5, five.primaryCount));
    expect(remainingSongCount(five)).toBe(five.songs.length - songsForScreen(five, false).length);

    const six = matchSongs(openAnswers, catalogSlice(6));
    expect(six.songs).toHaveLength(6);
    expect(songsForScreen(six, false).length).toBe(Math.min(5, six.primaryCount));
    expect(songsForScreen(six, true).map((item) => item.song.id)).toEqual(six.songs.map((item) => item.song.id));
    expect(remainingSongCount(six)).toBe(six.songs.length - songsForScreen(six, false).length);

    const many = matchSongs(openAnswers);
    expect(many.matchedTotal).toBeGreaterThan(6);
    expect(songsForScreen(many, false)).toHaveLength(Math.min(5, many.primaryCount));
    expect(remainingSongCount(many)).toBe(many.matchedTotal - songsForScreen(many, false).length);
    expect(many.primaryCount).toBeGreaterThan(0);
    expect(many.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);
    expect(primarySongs(many).some((item) => !item.song.audienceHint)).toBe(true);
  });

  it("keeps any-sheet mode unchanged and does not treat piano solo as singing notes", () => {
    const anyMode = matchSongs(
      base({
        age: "11",
        genres: ["children"],
        languages: ["ru"],
        moods: ["tender", "calm"],
        sheetFilter: "any",
      }),
    );
    const oblaka = anyMode.songs.find((item) => item.song.id === "shainsky-oblaka");
    expect(oblaka).toBeDefined();
    expect(oblaka?.sheets.every((source) => source.kind === "vocal")).toBe(true);
    expect(oblaka?.instrumentalSheets.some((source) => /piano-solo/.test(source.url))).toBe(true);

    const vocalOnly = matchSongs(
      base({
        age: "11",
        genres: ["children"],
        languages: ["ru"],
        moods: ["tender", "calm"],
        sheetFilter: "vocal",
      }),
    );
    expect(vocalOnly.songs.length).toBeGreaterThan(0);
    expect(vocalOnly.songs.every((item) => item.sheets.some((source) => source.kind === "vocal"))).toBe(true);
    expect(vocalOnly.songs.every((item) => item.instrumentalSheets.length === 0)).toBe(true);
    expect(vocalOnly.songs.every((item) => item.song.verification.status === "unverified")).toBe(true);
    expect(vocalOnly.answers.some((line) => /бесплатными или платными/.test(line))).toBe(true);
    expect(INITIAL_ANSWERS.sheetFilter).toBe("vocal");
  });

  it("shows only songs with verified vocal sheets and explains an empty sheet result", () => {
    const defaultVocal = matchSongs(
      base({
        age: "30",
        genres: ["rap"],
        languages: ["ru"],
        moods: ["energetic"],
      }),
    );
    expect(defaultVocal.songs.some((item) => item.song.id === "korzh-zhit")).toBe(true);
    expect(defaultVocal.songs.every((item) => item.sheets.length > 0)).toBe(true);
    expect(defaultVocal.songs.some((item) => item.sheets.some((source) => source.url.includes("piano-vocal")))).toBe(
      true,
    );

    const vocalRap = matchSongs(
      base({
        age: "30",
        genres: ["bard"],
        languages: ["ru"],
        moods: ["calm"],
        sheetFilter: "vocal",
      }),
    );
    expect(vocalRap.songs).toHaveLength(0);
    expect(vocalRap.emptyReasons.join(" ")).toMatch(/не найдены песни с вокальными нотами/i);
    expect(vocalRap.emptyReasons.join(" ")).toMatch(/идеи репертуара/i);
    expect(vocalRap.emptyReasons.join(" ")).toMatch(/автоматически не меняется/i);

    const freeChildren = matchSongs(
      base({
        age: "11",
        genres: ["children"],
        languages: ["ru"],
        moods: ["joyful"],
        sheetFilter: "freeVocal",
      }),
    );
    expect(freeChildren.songs.length).toBeGreaterThan(0);
    expect(freeChildren.songs.every((item) => item.song.id.startsWith("petryasheva-"))).toBe(true);
    expect(freeChildren.songs.map((item) => item.song.id)).toContain("petryasheva-svobodnaya-ptica");

    const freeAny = matchSongs(
      base({
        age: "30",
        genres: ["explore"],
        languages: ["any"],
        moods: ["surprise"],
        sheetFilter: "freeVocal",
      }),
    );
    expect(freeAny.songs.map((item) => item.song.id)).toEqual(
      expect.arrayContaining(["alyabyev-solovey", "schubert-ave-maria", "petryasheva-svobodnaya-ptica"]),
    );
    expect(freeAny.songs.every((item) => item.sheets.every((source) => source.access === "free" && source.kind === "vocal"))).toBe(
      true,
    );
    const schubert = freeAny.songs.find((item) => item.song.id === "schubert-ave-maria");
    expect(schubert?.sheets[0]?.url).toContain("mutopiaproject.org");
    expect(sheetLinkLabel(schubert!.sheets[0]!)).toBe("Открыть бесплатные ноты");
    expect(freeAny.answers.some((line) => /бесплатными вокальными нотами/.test(line))).toBe(true);

    const germanRomance = matchSongs(
      base({
        age: "28",
        genres: ["classical"],
        languages: ["other"],
        otherLanguage: "немецкий",
        moods: ["tender"],
        sheetFilter: "freeVocal",
      }),
    );
    expect(germanRomance.songs.map((item) => item.song.id)).toEqual(["schubert-ave-maria"]);

    const ruRomanceFree = matchSongs(
      base({
        age: "28",
        genres: ["classical"],
        languages: ["ru"],
        moods: ["dramatic"],
        sheetFilter: "freeVocal",
      }),
    );
    expect(ruRomanceFree.songs).toHaveLength(0);

    const ruAdultFree = matchSongs(
      base({
        age: "35",
        genres: ["classical"],
        languages: ["ru"],
        moods: ["tender"],
        purpose: "lessons",
        sheetFilter: "freeVocal",
      }),
    );
    expect(ruAdultFree.songs.map((item) => item.song.id)).toEqual(["alyabyev-solovey"]);
    expect(sheetLinkLabel(ruAdultFree.songs[0]!.sheets[0]!)).toBe("Открыть бесплатные ноты");

    const ruFolkFree = matchSongs(
      base({
        age: "35",
        genres: ["classical"],
        languages: ["ru"],
        moods: ["joyful"],
        purpose: "lessons",
        sheetFilter: "freeVocal",
      }),
    );
    expect(ruFolkFree.songs.map((item) => item.song.id)).toEqual([]);
    expect(ruFolkFree.emptyReasons.join(" ")).toMatch(/бесплатн/i);

    const ruFolkVocal = matchSongs(
      base({
        age: "35",
        genres: ["classical"],
        languages: ["ru"],
        moods: ["joyful"],
        purpose: "lessons",
        sheetFilter: "vocal",
      }),
    );
    expect(ruFolkVocal.songs.map((item) => item.song.id)).not.toContain("prach-vo-pole-bereza");

    const ruFolkAny = matchSongs(
      base({
        age: "35",
        genres: ["classical"],
        languages: ["ru"],
        moods: ["joyful"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(ruFolkAny.songs.map((item) => item.song.id)).toContain("prach-vo-pole-bereza");
    expect(ruFolkAny.songs.find((item) => item.song.id === "prach-vo-pole-bereza")?.sheets).toEqual([]);
  });

  it("keeps 11-year-old pop ideas without opening the whole 12plus layer", () => {
    const anySheets = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    const ids = anySheets.songs.map((item) => item.song.id);
    expect(ids).toContain("hametova-chiki-briki");
    expect(ids).toContain("isaeva-da-ri-da");
    expect(ids).toContain("lazareva-drive");
    expect(ids).toContain("kondratieva-bosikom");
    expect(ids).not.toContain("shainsky-antoshka");
    expect(ids).toContain("shainsky-druzya");
    expect(ids).toContain("minkov-dorogoyu-dobra");
    expect(ids).toContain("dunaevsky-veter-peremen");
    expect(ids).toContain("pakhmutova-darite-radost");
    expect(ids).not.toContain("blanter-katyusha");
    expect(ids).not.toContain("betsy-sigma-boy");
    expect(ids).not.toContain("onedirection-beautiful");
    expect(ids).not.toContain("swift-shake-it-off");
    expect(ids).not.toContain("perry-roar");
    expect(ids).not.toContain("jepsen-call-me-maybe");
    expect(anySheets.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    const shownAny = songsForScreen(anySheets, false);
    expect(shownAny.length).toBeGreaterThan(0);
    expect(shownAny.length).toBeLessThanOrEqual(5);
    expect(shownAny.every((item) => item.song.audienceHint?.includes("preteen"))).toBe(true);
    expect(shownAny.map((item) => item.song.id)).not.toContain("shainsky-antoshka");
    expect(shownAny.map((item) => item.song.id)).not.toContain("shainsky-chunga");
    expect(primarySongs(anySheets).map((item) => item.song.id)).toEqual(
      expect.arrayContaining(["shainsky-druzya", "minkov-dorogoyu-dobra", "dunaevsky-veter-peremen", "hametova-chiki-briki"]),
    );
    expect(anySheets.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);
    expect(anySheets.primaryCount).toBe(anySheets.matchedTotal);
    expect(extraSongs(anySheets)).toHaveLength(0);

    const vocal = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "vocal",
      }),
    );
    expect(vocal.songs.map((item) => item.song.id)).not.toContain("hametova-chiki-briki");
    expect(vocal.songs.map((item) => item.song.id)).not.toContain("isaeva-da-ri-da");
    expect(vocal.songs.map((item) => item.song.id)).not.toContain("pakhmutova-darite-radost");
    expect(vocal.songs.map((item) => item.song.id)).toContain("shainsky-druzya");
    expect(vocal.songs.map((item) => item.song.id)).toContain("minkov-dorogoyu-dobra");
    expect(vocal.songs.map((item) => item.song.id)).toContain("dunaevsky-veter-peremen");
    expect(vocal.songs.map((item) => item.song.id)).not.toContain("blanter-katyusha");
    expect(vocal.songs.every((item) => item.sheets.length > 0)).toBe(true);
    expect(songsForScreen(vocal, false).every((item) => item.song.audienceHint?.includes("preteen"))).toBe(true);
    expect(songsForScreen(vocal, false).map((item) => item.song.id)).not.toContain("shainsky-antoshka");
    expect(vocal.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);

    const preschool = matchSongs(
      base({
        age: "6",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(songsForScreen(preschool, false).some((item) => item.song.id === "shainsky-antoshka")).toBe(true);
    expect(songsForScreen(preschool, false).every((item) => item.song.audienceHint?.includes("preschool"))).toBe(true);
    expect(songsForScreen(preschool, false).map((item) => item.song.id)).not.toContain("hametova-chiki-briki");
    expect(preschool.songs.map((item) => item.song.id)).toContain("hametova-chiki-briki");

    const adult = matchSongs(
      base({
        age: "35",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(primarySongs(adult).map((item) => item.song.id)).toContain("blanter-katyusha");
    expect(primarySongs(adult).map((item) => item.song.id)).toContain("pugacheva-pozovi");
    expect(primarySongs(adult).map((item) => item.song.id)).toContain("splin-orbit");
    expect(primarySongs(adult).map((item) => item.song.id)).toContain("frozen-otpusti");
    expect(primarySongs(adult).map((item) => item.song.id)).toContain("shainsky-vmeste");
    expect(adult.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);
    const adultOriginal = matchSongs(
      base({
        age: "35",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
      CATALOG.filter((song) => !(ADDED_SONG_IDS as readonly string[]).includes(song.id)),
    );
    expect(songsForScreen(adultOriginal, false).map((item) => item.song.id)).toEqual(
      expect.arrayContaining(["pugacheva-pozovi", "blanter-katyusha"]),
    );
    expect(extraSongs(adult)).toHaveLength(0);

    const kidsRequest = matchSongs(
      base({
        age: "11",
        genres: ["children"],
        languages: ["ru"],
        moods: ["joyful"],
        purpose: "pleasure",
        sheetFilter: "any",
      }),
    );
    expect(primarySongs(kidsRequest)[0]?.song.audienceHint?.includes("preteen")).toBe(true);
    expect(primarySongs(kidsRequest).some((item) => item.song.id === "shainsky-antoshka")).toBe(true);

    const free = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "freeVocal",
      }),
    );
    expect(free.songs.length).toBeGreaterThan(0);
    expect(free.songs.every((item) => item.song.id.startsWith("petryasheva-"))).toBe(true);
    expect(free.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(free.songs.map((item) => item.song.id)).not.toContain("blanter-katyusha");

    const twelve = matchSongs(
      base({
        age: "12",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        sheetFilter: "vocal",
      }),
    );
    expect(twelve.songs.map((item) => item.song.id)).toContain("betsy-sigma-boy");

    const fifteen = matchSongs(
      base({
        age: "15",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(primarySongs(fifteen).map((item) => item.song.id)).toContain("blanter-katyusha");
    expect(primarySongs(fifteen).map((item) => item.song.id)).toContain("splin-orbit");
    expect(primarySongs(fifteen).map((item) => item.song.id)).toContain("pugacheva-pozovi");
    expect(primarySongs(fifteen).map((item) => item.song.id)).toContain("shainsky-vmeste");
    expect(primarySongs(fifteen).map((item) => item.song.id)).toContain("betsy-sigma-boy");
    expect(fifteen.songs.every((item) => item.song.id !== "leningrad-eksponat")).toBe(true);
    expect(fifteen.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);
    expect(extraSongs(fifteen)).toHaveLength(0);
    expect(primarySongs(fifteen).find((item) => item.song.id === "splin-orbit")?.audienceNote).toBe(AUDIENCE_UNKNOWN_NOTE);
    expect(primarySongs(fifteen).find((item) => item.song.id === "pugacheva-pozovi")?.audienceNote).toBe(
      AUDIENCE_UNKNOWN_NOTE,
    );

    expect(primarySongs(adult).find((item) => item.song.id === "splin-orbit")?.audienceNote).toBe(AUDIENCE_UNKNOWN_NOTE);
    expect(primarySongs(adult).find((item) => item.song.id === "pugacheva-pozovi")?.audienceNote).toBe(
      AUDIENCE_PRIMARY_NOTE,
    );
    expect(adult.songs.some((item) => item.song.id === "pugacheva-pozovi" || item.song.id === "splin-orbit")).toBe(true);
    expect(CATALOG.find((song) => song.id === "okudzhava-udacha")?.version).toMatch(/Исаака Шварца/);
    expect(CATALOG.find((song) => song.id === "okudzhava-udacha")?.version).toMatch(/не авторская песня Окуджавы/i);

    const lateTeenAll = {
      ...CATALOG.find((song) => song.id === "pakhmutova-darite-radost")!,
      id: "probe-late-teen-all",
      audienceHint: ["lateTeen"] as AudienceHint[],
    };
    const lateTeenAdultLyrics = {
      ...lateTeenAll,
      id: "probe-late-teen-18",
      editorialAge: { ...lateTeenAll.editorialAge, lyricAge: "18plus" as const },
    };
    const lateProbe = matchSongs(
      base({
        age: "15",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
      [lateTeenAll, lateTeenAdultLyrics, CATALOG.find((song) => song.id === "blanter-katyusha")!],
    );
    expect(lateProbe.songs.map((item) => item.song.id)).not.toContain("probe-late-teen-18");
    expect(primarySongs(lateProbe).map((item) => item.song.id)).toContain("probe-late-teen-all");
    expect(lateProbe.songs.find((item) => item.song.id === "probe-late-teen-all")?.audienceNote).toBe(
      AUDIENCE_UNKNOWN_NOTE,
    );

    const taggedAdult = {
      ...CATALOG.find((song) => song.id === "pugacheva-pozovi")!,
      id: "probe-tagged-adult-pop",
      genres: ["pop"] as typeof CATALOG[0]["genres"],
      moods: ["tender"] as typeof CATALOG[0]["moods"],
      audienceHint: ["adult"] as AudienceHint[],
    };
    const untaggedDoubleGenre = {
      ...CATALOG.find((song) => song.id === "splin-orbit")!,
      id: "probe-untagged-pop-indie",
      genres: ["pop", "indie"] as typeof CATALOG[0]["genres"],
      moods: ["tender"] as typeof CATALOG[0]["moods"],
      audienceHint: undefined,
    };
    const bonusVsGenre = matchSongs(
      base({
        age: "50",
        genres: ["pop", "indie"],
        languages: ["ru"],
        moods: ["tender"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
      [taggedAdult, untaggedDoubleGenre],
    );
    expect(bonusVsGenre.songs.map((item) => item.song.id)).toEqual([
      "probe-untagged-pop-indie",
      "probe-tagged-adult-pop",
    ]);

    const withTasks = matchSongs(
      base({
        age: "50",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        focuses: ["expression", "diction"],
        sheetFilter: "any",
      }),
    );
    const withoutTasks = matchSongs(
      base({
        age: "50",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        focuses: ["comfort"],
        sheetFilter: "any",
      }),
    );
    expect(withTasks.songs.map((item) => item.song.id)).toEqual(withoutTasks.songs.map((item) => item.song.id));
    expect(withTasks.answers.some((line) => /пока это не влияет на подбор/i.test(line))).toBe(true);

    const titleFirst = {
      ...CATALOG.find((song) => song.id === "splin-orbit")!,
      id: "probe-title-a",
      title: "Аааа",
      genres: ["pop"] as typeof CATALOG[0]["genres"],
      moods: ["tender"] as typeof CATALOG[0]["moods"],
      audienceHint: undefined,
    };
    const titleSecond = {
      ...titleFirst,
      id: "probe-title-b",
      title: "Яяяя",
    };
    const titleOrder = matchSongs(
      base({
        age: "50",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
      [titleSecond, titleFirst],
    );
    expect(titleOrder.songs.map((item) => item.song.id)).toEqual(["probe-title-a", "probe-title-b"]);

    expect(CATALOG.find((song) => song.id === "pugacheva-pozovi")?.sheetMusic.every((item) => item.visualCheck !== "pages-readable")).toBe(
      true,
    );
    expect(CATALOG.find((song) => song.id === "yunona-zabudu")?.sheetMusic[0]?.url).toMatch(/karachentsov/i);
    expect(CATALOG.find((song) => song.id === "okudzhava-udacha")?.sheetMusic[0]?.url).toMatch(/isaak-shvarts/i);
    expect(CATALOG.find((song) => song.id === "pugacheva-million")?.sheetMusic.every((item) => !/egor-krid/i.test(item.url))).toBe(
      true,
    );

    const elevenTenderVocal = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["tender"],
        purpose: "lessons",
        sheetFilter: "vocal",
      }),
    );
    expect(elevenTenderVocal.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(elevenTenderVocal.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);
    expect(elevenTenderVocal.songs.every((item) => item.sheets.length > 0)).toBe(true);

    const fiftyCalmVocal = matchSongs(
      base({
        age: "50",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["calm"],
        purpose: "lessons",
        sheetFilter: "vocal",
      }),
    );
    expect(fiftyCalmVocal.songs.every((item) => item.song.id !== "shainsky-antoshka")).toBe(true);
    expect(fiftyCalmVocal.songs.every((item) => item.sheets.length > 0)).toBe(true);

    const dumpLine = (item: (typeof elevenTenderVocal.songs)[number], index: number) =>
      `${index + 1}. ${item.song.title} — ${item.song.artist} | ${item.reasons.join("; ")} | ${item.audienceNote} | ноты: ${item.sheets
        .map((source) => `${source.access}${source.visualCheck ? `/${source.visualCheck}` : ""}`)
        .join(", ") || "нет"}`;
    mkdirSync("tmp", { recursive: true });
    writeFileSync(
      "tmp/mood-questionnaires.txt",
      [
        `11 tender vocal: ${elevenTenderVocal.songs.length}`,
        ...elevenTenderVocal.songs.map(dumpLine),
        "",
        `50 calm vocal: ${fiftyCalmVocal.songs.length}`,
        ...fiftyCalmVocal.songs.map(dumpLine),
      ].join("\n"),
      "utf8",
    );

    for (const id of ["pugacheva-pozovi", "pugacheva-million", "yunona-zabudu", "okudzhava-udacha"] as const) {
      const shopSong = CATALOG.find((song) => song.id === id);
      expect(shopSong?.sheetMusic.every((item) => item.visualCheck !== "pages-readable")).toBe(true);
      expect(shopSong?.sheetMusic.filter((item) => item.access === "paid").every((item) => sheetCaption(item).includes("платно"))).toBe(
        true,
      );
      expect(shopSong?.sheetMusic.filter((item) => item.access === "paid").every((item) => sheetLinkLabel(item).startsWith("Купить"))).toBe(
        true,
      );
    }
  });

  it("keeps original ranking on the previous 82 songs and adds verified stage-1 cards", () => {
    const original = CATALOG.filter((song) => !(ADDED_SONG_IDS as readonly string[]).includes(song.id));
    const originalIds = new Set(original.map((song) => song.id));
    expect(originalIds.has("nargiz-nas-byut")).toBe(true);
    expect(originalIds.has("pakhmutova-kak-molody")).toBe(false);
    expect(new Set(STAGE1_NEW_SONG_IDS).size).toBe(STAGE1_NEW_SONG_IDS.length);
    expect(new Set(STAGE1B_NEW_SONG_IDS).size).toBe(STAGE1B_NEW_SONG_IDS.length);
    expect(CATALOG.filter((song) => (STAGE1_NEW_SONG_IDS as readonly string[]).includes(song.id))).toHaveLength(
      STAGE1_NEW_SONG_IDS.length,
    );
    expect(CATALOG.filter((song) => (STAGE1B_NEW_SONG_IDS as readonly string[]).includes(song.id))).toHaveLength(
      STAGE1B_NEW_SONG_IDS.length,
    );

    const answers = base({
      age: "35",
      genres: ["pop"],
      languages: ["ru"],
      moods: ["surprise"],
      purpose: "lessons",
      sheetFilter: "any",
    });
    const onOriginal = matchSongs(answers, original);
    const onFull = matchSongs(answers);
    expect(onOriginal.songs.map((item) => item.song.id)).toEqual(
      matchSongs(answers, original).songs.map((item) => item.song.id),
    );
    expect(onFull.songs.some((item) => item.song.id === "pakhmutova-kak-molody")).toBe(true);
    expect(onFull.songs.some((item) => item.song.id === "tukhmanov-den-pobedy")).toBe(true);

    const eleven = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        purpose: "lessons",
        sheetFilter: "any",
      }),
    );
    expect(eleven.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(eleven.songs.every((item) => item.song.id !== "kino-gruppa-krovi")).toBe(true);
    expect(eleven.songs.every((item) => item.song.id !== "kino-peremen")).toBe(true);

    const molody = CATALOG.find((song) => song.id === "pakhmutova-kak-molody");
    expect(molody?.composer).toBe("Александра Пахмутова");
    expect(molody?.lyricist).toBe("Николай Добронравов");
    expect(molody?.performer).toBe("Александр Градский");
    expect(molody?.artist).toBe("А. Пахмутова / Н. Добронравов");
    expect(molody?.materials?.lyrics?.[0]?.access).toBe("free");

    const chunga = CATALOG.find((song) => song.id === "shainsky-chunga");
    expect(chunga?.composer).toBeUndefined();
    expect(chunga?.performer).toBeUndefined();

    const lyricsOnly = applyExtraMaterialFilters(onFull.songs, ["lyrics"]);
    expect(lyricsOnly.length).toBeGreaterThan(0);
    expect(lyricsOnly.every((item) => item.song.materials?.lyrics && item.song.materials.lyrics.length > 0)).toBe(true);
    const notesAndLyrics = applyExtraMaterialFilters(onFull.songs, ["notes", "lyrics"]);
    expect(notesAndLyrics.every((item) => item.sheets.length > 0 || (item.song.materials?.sheets?.length ?? 0) > 0)).toBe(
      true,
    );
    expect(notesAndLyrics.every((item) => (item.song.materials?.lyrics?.length ?? 0) > 0)).toBe(true);
    const unchanged = applyExtraMaterialFilters(onFull.songs, []);
    expect(unchanged.map((item) => item.song.id)).toEqual(onFull.songs.map((item) => item.song.id));
  });

  it("clears needsCheck on verified Petryasheva lyrics and keeps 29 added cards", () => {
    const checked = [
      "petryasheva-bulochka",
      "petryasheva-brat-sestra",
      "petryasheva-lunnyy-lev",
      "petryasheva-esli-za-ruki",
      "petryasheva-idu-vperyod",
      "petryasheva-vmeste",
      "petryasheva-naydu-put",
    ];
    for (const id of checked) {
      const song = CATALOG.find((item) => item.id === id);
      expect(song?.editorialAge.lyricReview).toBe("preliminary");
      expect(song?.editorialAge.lyricAge).toBe("all");
      expect(song?.sheetMusic[0]?.url).toContain("petryasheva.ru/media/note/");
      expect(song?.materials?.backing?.[0]?.access).toBe("paid");
      expect(song?.materials?.backing?.[0]?.label).toMatch(/Заказать минусовку/);
      expect(song?.materials?.backing?.[0]?.url).toBe("https://petryasheva.ru/order_songs");
    }
    expect(CATALOG.find((song) => song.id === "petryasheva-naydu-put")?.lyricist).toBe(
      "И. Филимонова и Анна Петряшева",
    );
    expect(ADDED_SONG_IDS).toHaveLength(29);
    expect(CATALOG).toHaveLength(111);
  });

  it("matches age bands without claiming a verified vocal fit", () => {
    const preschool = matchSongs(
      base({
        age: "6",
        genres: ["children"],
        languages: ["ru"],
        moods: ["joyful"],
        sheetFilter: "any",
      }),
    );
    expect(preschool.songs.length).toBeGreaterThan(0);
    expect(preschool.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(songsForScreen(preschool, false).every((item) => item.song.audienceHint?.includes("preschool"))).toBe(true);
    expect(preschool.songs.every((item) => item.statusLabel === "Предварительный вариант")).toBe(true);
    expect(preschool.warning).toMatch(/не проверено/i);

    const primary = matchSongs(
      base({
        age: "8",
        genres: ["children"],
        languages: ["ru"],
        moods: ["joyful"],
        sheetFilter: "vocal",
      }),
    );
    expect(primary.songs.map((item) => item.song.id)).toContain("petryasheva-svobodnaya-ptica");
    expect(primary.songs.every((item) => item.sheets.length > 0)).toBe(true);

    const elevenVocal = matchSongs(
      base({
        age: "11",
        genres: ["children"],
        languages: ["ru"],
        moods: ["joyful"],
        sheetFilter: "vocal",
      }),
    );
    expect(elevenVocal.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(elevenVocal.songs.map((item) => item.song.id)).toContain("petryasheva-brat-sestra");
    expect(elevenVocal.songs.map((item) => item.song.id)).not.toContain("kino-peremen");

    const elevenAny = matchSongs(
      base({
        age: "11",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        sheetFilter: "any",
      }),
    );
    expect(elevenAny.songs.every((item) => item.song.editorialAge.lyricAge === "all")).toBe(true);
    expect(elevenAny.songs.map((item) => item.song.id)).not.toContain("pakhmutova-kak-molody");

    const teen = matchSongs(
      base({
        age: "16",
        genres: ["rock"],
        languages: ["ru"],
        moods: ["energetic"],
        sheetFilter: "any",
      }),
    );
    expect(teen.songs.map((item) => item.song.id)).toContain("kino-peremen");
    expect(teen.songs.map((item) => item.song.id)).toContain("kino-gruppa-krovi");
    expect(teen.songs.every((item) => item.song.editorialAge.lyricAge !== "18plus")).toBe(true);

    const adultKnownRange = matchSongs(
      base({
        age: "35",
        genres: ["pop"],
        languages: ["ru"],
        moods: ["surprise"],
        rangeMode: "known",
        lowNote: "C4",
        highNote: "C5",
        sheetFilter: "any",
      }),
    );
    expect(adultKnownRange.rangeNote).toMatch(/не использовались для отбора/);
    expect(adultKnownRange.songs.some((item) => (STAGE1_NEW_SONG_IDS as readonly string[]).includes(item.song.id))).toBe(
      true,
    );
    expect(adultKnownRange.songs.every((item) => item.practice.length === 0)).toBe(true);
  });
});
