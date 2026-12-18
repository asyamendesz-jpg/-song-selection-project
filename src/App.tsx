import { useEffect, useMemo, useState } from "react";
import { MUSIC_LIBRARY } from "./data/musicLibrary";
import { NOTE_OPTIONS, noteToMidi } from "./data/notes";
import {
  COPY,
  EXPERIENCE_OPTIONS,
  FOCUS_OPTIONS,
  GENRE_OPTIONS,
  LANGUAGE_OPTIONS,
  MOOD_OPTIONS,
  PURPOSE_OPTIONS,
  RANGE_MODE_OPTIONS,
  SHEET_FILTER_OPTIONS,
  SKILL_OPTIONS,
  TESSITURA_OPTIONS,
  VOICE_CHANGE_OPTIONS,
} from "./data/questions";
import { buildPlaylistDocx, playlistDocxFilename } from "./logic/exportDocx";
import {
  applyExtraMaterialFilters,
  EVENT_TAG_LABEL,
  EXTRA_MATERIAL_AND_NOTE,
  EXTRA_MATERIAL_EMPTY_NOTE,
  EXTRA_MATERIAL_OPTIONS,
  MATERIAL_ACCESS_LABEL,
  PERFORMANCE_FORMAT_LABEL,
} from "./logic/materials";
import {
  extraSongs,
  formatPlaylist,
  matchSongs,
  primarySongs,
  remainingSongCount,
  songsForScreen,
} from "./logic/matching";
import {
  GENRE_EXCLUSIVE,
  INITIAL_ANSWERS,
  LANGUAGE_EXCLUSIVE,
  parseAgeInput,
  SKILL_EXCLUSIVE,
  stepsFor,
} from "./logic/quizFlow";
import { toggleCapped, toggleExclusive } from "./logic/selection";
import { SHEET_MISSING, sheetCaption, sheetLinkLabel } from "./logic/sheetMusic";
import type { Answers, ExtraMaterialFilter, MaterialLink, RankedSong, StepId } from "./types";

type Screen = "start" | "quiz" | "result" | "library";

function MaterialLinks({ title, links }: { title: string; links: MaterialLink[] | undefined }) {
  if (!links || links.length === 0) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul className="sheet-list">
        {links.map((link) => (
          <li key={link.url}>
            <a className="sheet-link" href={link.url} target="_blank" rel="noreferrer">
              {link.label}
            </a>
            {" — "}
            <span className={`material-access material-access-${link.access}`}>{MATERIAL_ACCESS_LABEL[link.access]}</span>
            {link.note ? `. ${link.note}` : ""}
          </li>
        ))}
      </ul>
    </>
  );
}

function SongCard({ item }: { item: RankedSong }) {
  const song = item.song;
  const formats = song.performanceFormat ?? [];
  const events = song.eventTags ?? [];
  return (
    <article className="song-card">
      <h3>
        {song.title} — {song.artist}
      </h3>
      <p>{song.version}</p>
      {song.composer ? (
        <p>
          <strong>Композитор:</strong> {song.composer}
        </p>
      ) : null}
      {song.lyricist ? (
        <p>
          <strong>Автор текста:</strong> {song.lyricist}
        </p>
      ) : null}
      {song.performer ? (
        <p>
          <strong>Исполнитель:</strong> {song.performer}
        </p>
      ) : null}
      {formats.length ? (
        <p>
          <strong>Формат исполнения:</strong> {formats.map((id) => PERFORMANCE_FORMAT_LABEL[id]).join(", ")}
        </p>
      ) : null}
      {events.length ? (
        <p>
          <strong>Рекомендуемые мероприятия:</strong> {events.map((id) => EVENT_TAG_LABEL[id]).join(", ")}
        </p>
      ) : null}
      <span className="status">{item.statusLabel}</span>
      <p className="muted">{item.audienceNote}</p>
      {song.editorialAge.lyricReview === "needsCheck" ? <p>Текст требует проверки.</p> : null}
      <SheetLinks item={item} />
      <MaterialLinks title="Минусовка" links={song.materials?.backing} />
      <MaterialLinks title="Текст песни" links={song.materials?.lyrics} />
      <MaterialLinks title="Запись исполнения" links={song.materials?.recording} />
      <h4>Почему в подборке</h4>
      <ul className="reason-list">
        {item.reasons.map((reason) => (
          <li key={reason.text}>{reason.text}</li>
        ))}
      </ul>
      {item.practice.length > 0 ? (
        <>
          <h4>Идея для занятия</h4>
          <ul className="reason-list">
            {item.practice.map((idea) => (
              <li key={idea}>{idea}</li>
            ))}
          </ul>
          <p className="muted">Эту идею нужно обсудить с педагогом. Это не проверенная учебная задача версии.</p>
        </>
      ) : null}
    </article>
  );
}

function SheetLinks({ item }: { item: RankedSong }) {
  if (item.sheets.length === 0 && item.instrumentalSheets.length === 0) {
    return <p>{SHEET_MISSING}</p>;
  }
  return (
    <ul className="sheet-list">
      {item.sheets.length === 0 ? <li>{SHEET_MISSING}</li> : null}
      {item.sheets.map((source) => (
        <li key={source.url}>
          <a className="sheet-link" href={source.url} target="_blank" rel="noreferrer">
            {sheetLinkLabel(source)}
          </a>
          {" — "}
          <span className={`material-access material-access-${source.access}`}>{sheetCaption(source)}</span>
        </li>
      ))}
      {item.instrumentalSheets.map((source) => (
        <li key={source.url}>
          <a className="sheet-link" href={source.url} target="_blank" rel="noreferrer">
            {sheetLinkLabel(source)}
          </a>
          {" — "}
          {sheetCaption(source)}. Не вокальные ноты для пения.
        </li>
      ))}
    </ul>
  );
}

function stepMeta(step: StepId): { title: string; hint: string } {
  switch (step) {
    case "age":
      return { title: "Сколько вам лет?", hint: "Один ответ. Возраст нужен как общий контекст, а не как оценка голоса." };
    case "voiceChange":
      return { title: "Замечаете ли вы сейчас изменения голоса?", hint: "Один ответ. По возрасту мутацию мы не определяем." };
    case "experience":
      return { title: "Как бы вы описали свой опыт?", hint: "Один вариант." };
    case "skills":
      return { title: "Что уже получается достаточно уверенно?", hint: "Несколько вариантов. «Пока затрудняюсь ответить» снимает остальные." };
    case "rangeMode":
      return { title: "Какие ноты вам удобно петь?", hint: "Один вариант." };
    case "notes":
      return {
        title: "Укажите удобные нижнюю и верхнюю ноты",
        hint: "Укажите ноты, которые получаются спокойно, без усилия. Не нужно проверять крайние ноты прямо сейчас.",
      };
    case "tessitura":
      return { title: "Какое звучание обычно удобнее?", hint: "Один вариант. Это предварительный ориентир, а не измерение диапазона." };
    case "genres":
      return { title: "Какие направления вам нравятся?", hint: "До трёх вариантов. «Хочу попробовать разное» исключает остальные." };
    case "languages":
      return {
        title: "На каком языке хотите петь?",
        hint: "Несколько вариантов. «Язык не принципиален» исключает остальные. Для «Другого» укажите язык целиком: французский, немецкий, корейский или румынский — короткие обрывки и неизвестные языки не подменяются.",
      };
    case "moods":
      return { title: "Какое настроение ищете?", hint: "До двух вариантов." };
    case "purpose":
      return { title: "Для чего подбираем песни?", hint: "Один вариант." };
    case "focuses":
      return { title: "Над чем хочется поработать?", hint: "До двух вариантов." };
    case "sheetFilter":
      return {
        title: "Какой нотный материал нужен?",
        hint: "Один вариант, по умолчанию — с вокальными нотами. Фортепианное соло без вокальной строки не считается нотами для пения. Режим без запроса не меняется.",
      };
  }
}

function canProceed(step: StepId, answers: Answers): { ok: boolean; message: string } {
  switch (step) {
    case "age":
      return parseAgeInput(answers.age);
    case "voiceChange":
      return answers.voiceChange ? { ok: true, message: "" } : { ok: false, message: "Выберите один вариант." };
    case "experience":
      return answers.experience ? { ok: true, message: "" } : { ok: false, message: "Выберите один вариант." };
    case "skills":
      return answers.skills.length ? { ok: true, message: "" } : { ok: false, message: "Выберите хотя бы один вариант." };
    case "rangeMode":
      return answers.rangeMode ? { ok: true, message: "" } : { ok: false, message: "Выберите один вариант." };
    case "notes": {
      const low = noteToMidi(answers.lowNote);
      const high = noteToMidi(answers.highNote);
      if (low === null || high === null) return { ok: false, message: "Выберите обе ноты." };
      if (low > high) return { ok: false, message: "Нижняя нота не должна быть выше верхней." };
      return { ok: true, message: "" };
    }
    case "tessitura":
      return answers.tessituraHint ? { ok: true, message: "" } : { ok: false, message: "Выберите один вариант." };
    case "genres":
      if (!answers.genres.length) return { ok: false, message: "Выберите до трёх направлений." };
      if (answers.genres.includes("other") && !answers.otherGenre.trim()) {
        return { ok: false, message: "Кратко напишите, что входит в «Другое»." };
      }
      return { ok: true, message: "" };
    case "languages":
      if (!answers.languages.length) return { ok: false, message: "Выберите хотя бы один вариант." };
      if (answers.languages.includes("other") && !answers.otherLanguage.trim()) {
        return { ok: false, message: "Укажите язык в текстовом поле." };
      }
      return { ok: true, message: "" };
    case "moods":
      return answers.moods.length ? { ok: true, message: "" } : { ok: false, message: "Выберите до двух вариантов." };
    case "purpose":
      return answers.purpose ? { ok: true, message: "" } : { ok: false, message: "Выберите один вариант." };
    case "focuses":
      return answers.focuses.length ? { ok: true, message: "" } : { ok: false, message: "Выберите до двух вариантов." };
    case "sheetFilter":
      return answers.sheetFilter ? { ok: true, message: "" } : { ok: false, message: "Выберите один вариант." };
  }
}

function OptionList<T extends string>({
  options,
  selected,
  onToggle,
}: {
  options: { id: T; label: string }[];
  selected: T[];
  onToggle: (id: T) => void;
  multiple?: boolean;
}) {
  return (
    <div className="options" role="group">
      {options.map((option) => {
        const pressed = selected.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            className={pressed ? "option is-selected" : "option"}
            aria-pressed={pressed}
            onClick={() => onToggle(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("start");
  const [answers, setAnswers] = useState<Answers>(INITIAL_ANSWERS);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [downloadedName, setDownloadedName] = useState("");
  const [expandedResults, setExpandedResults] = useState(false);
  const [extraMaterials, setExtraMaterials] = useState<ExtraMaterialFilter[]>([]);

  const steps = useMemo(() => stepsFor(answers), [answers]);
  useEffect(() => {
    if (index > steps.length - 1) setIndex(Math.max(0, steps.length - 1));
  }, [index, steps.length]);
  const step = steps[Math.min(index, steps.length - 1)];
  const result = useMemo(() => {
    if (screen !== "result") return null;
    const matched = matchSongs(answers);
    if (extraMaterials.length === 0) return matched;
    const songs = applyExtraMaterialFilters(matched.songs, extraMaterials);
    return {
      ...matched,
      songs,
      primaryCount: songs.length,
      matchedTotal: songs.length,
      emptyReasons: songs.length ? [] : [EXTRA_MATERIAL_EMPTY_NOTE],
    };
  }, [screen, answers, extraMaterials]);

  const patch = (partial: Partial<Answers>) => {
    setAnswers((prev) => ({ ...prev, ...partial }));
    setError("");
  };

  const startQuiz = () => {
    setScreen("quiz");
    setIndex(0);
    setError("");
    setCopied(false);
    setDownloaded(false);
    setDownloadedName("");
    setExpandedResults(false);
    setExtraMaterials([]);
  };

  const restart = () => {
    setAnswers(INITIAL_ANSWERS);
    setIndex(0);
    setScreen("start");
    setError("");
    setCopied(false);
    setDownloaded(false);
    setDownloadedName("");
    setExpandedResults(false);
    setExtraMaterials([]);
  };

  const goNext = () => {
    const check = canProceed(step, answers);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    if (index >= steps.length - 1) {
      setExpandedResults(false);
      setExtraMaterials([]);
      setScreen("result");
      return;
    }
    setIndex((value) => value + 1);
    setError("");
  };

  const goBack = () => {
    setError("");
    if (index === 0) {
      setScreen("start");
      return;
    }
    setIndex((value) => value - 1);
  };

  const editAnswers = () => {
    setScreen("quiz");
    setIndex(0);
    setCopied(false);
    setDownloaded(false);
    setDownloadedName("");
    setExpandedResults(false);
    setExtraMaterials([]);
  };

  const downloadPlaylist = async () => {
    if (!result) return;
    try {
      const blob = await buildPlaylistDocx(result);
      const filename = playlistDocxFilename();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setDownloaded(true);
      setDownloadedName(filename);
      setError("");
    } catch {
      setError("Не удалось подготовить файл Word.");
    }
  };

  if (screen === "start") {
    return (
      <main className="app">
        <section className="card">
          <p className="eyebrow">Вокальный репертуар</p>
          <h1>{COPY.title}</h1>
          <p className="lead">{COPY.lead}</p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={startQuiz} id="start-quiz">
              {COPY.start}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setScreen("library")}>
              Музыкальная библиотека
            </button>
            <p className="muted">{COPY.hint}</p>
          </div>
        </section>
      </main>
    );
  }

  if (screen === "library") {
    return (
      <main className="app">
        <section className="card">
          <p className="eyebrow">Справочник</p>
          <h2>Музыкальная библиотека</h2>
          <p className="lead">
            Это компактный указатель внешних ресурсов, которые можно открыть самостоятельно. Это не список официальных
            партнёров проекта и не рекомендация площадки «ВебЛандия».
          </p>
          <p className="muted">
            Проект не копирует чужие ноты, тексты и фонограммы. Бесплатная доступность материала на сайте-источнике не
            означает разрешения копировать его в этот подборщик.
          </p>
          <div className="song-list">
            {MUSIC_LIBRARY.map((resource) => (
              <article className="song-card" key={resource.id}>
                <h3>{resource.title}</h3>
                <p>{resource.description}</p>
                <p>
                  <strong>Тематика:</strong> {resource.focus}
                </p>
                <p>
                  <strong>Аудитория:</strong> {resource.audience}
                </p>
                <p>
                  <strong>Материалы:</strong> {resource.materials}
                </p>
                <p>
                  <strong>Условия доступа:</strong> {resource.access}
                </p>
                <p>
                  <a className="sheet-link" href={resource.url} target="_blank" rel="noreferrer">
                    Открыть оригинальный ресурс
                  </a>
                </p>
                <p className="muted">Дата последней проверки: {resource.checkedAt}</p>
              </article>
            ))}
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-ghost" onClick={() => setScreen("start")}>
              На главную
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (screen === "result" && result) {
    const extraCount = remainingSongCount(result);
    return (
      <main className="app">
        <section className="card">
          <p className="eyebrow">Результат</p>
          <h2>{COPY.resultTitle}</h2>
          <p className="lead">{result.intro}</p>
          <p className="banner">{result.warning}</p>
          <ul className="summary">
            {result.answers.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {result.rangeNote ? <p className="banner">{result.rangeNote}</p> : null}
          <div className="material-filter">
            <h3>Дополнительные материалы</h3>
            <p className="choice-hint">
              Необязательно. Без выбора список совпадает с обычным результатом. {EXTRA_MATERIAL_AND_NOTE}
            </p>
            <div className="options" role="group" aria-label="Фильтр музыкальных материалов">
              {EXTRA_MATERIAL_OPTIONS.map((option) => {
                const pressed = extraMaterials.includes(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={pressed ? "option is-selected" : "option"}
                    aria-pressed={pressed}
                    onClick={() => {
                      setExpandedResults(false);
                      setExtraMaterials((prev) =>
                        prev.includes(option.id) ? prev.filter((id) => id !== option.id) : [...prev, option.id],
                      );
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
          {result.songs.length === 0 ? (
            <div className="empty">
              <h3>Совпадений не нашлось</h3>
              {result.emptyReasons.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {result.coverageNotes.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ) : (
            <div className="song-list">
              {result.primaryCount > 5 && extraSongs(result).length === 0 && !expandedResults ? (
                <p className="banner">Показаны 5 из {result.matchedTotal} подходящих песен.</p>
              ) : null}
              {expandedResults && result.primaryCount > 0 ? <h3>Основная подборка</h3> : null}
              {(expandedResults ? primarySongs(result) : songsForScreen(result, false)).map((item) => (
                <SongCard key={item.song.id} item={item} />
              ))}
              {expandedResults && extraSongs(result).length > 0 ? (
                <>
                  <h3>Дополнительная подборка</h3>
                  <p className="muted">
                    Эти песни не входят в первые по итоговому баллу. Другая возрастная пометка сама по себе сюда не отправляет.
                  </p>
                  {extraSongs(result).map((item) => (
                    <SongCard key={item.song.id} item={item} />
                  ))}
                </>
              ) : null}
              {extraCount > 0 && !expandedResults ? (
                <button type="button" className="btn btn-ghost" onClick={() => setExpandedResults(true)}>
                  Показать остальные ({extraCount})
                </button>
              ) : null}
            </div>
          )}
          {result.songs.length > 0 && result.coverageNotes.length > 0 ? (
            <ul className="summary">
              {result.coverageNotes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          <div className="btn-row">
            <button type="button" className="btn btn-ghost" onClick={editAnswers}>
              Изменить ответы
            </button>
            <button type="button" className="btn btn-ghost" onClick={restart}>
              Пройти заново
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                const text = formatPlaylist(result);
                try {
                  await navigator.clipboard.writeText(text);
                  setCopied(true);
                } catch {
                  setError("Не удалось скопировать автоматически. Выделите текст подборки вручную.");
                }
              }}
            >
              Скопировать подборку
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void downloadPlaylist()}>
              Скачать всю подборку в Word
            </button>
          </div>
          {copied ? <p className="copy-ok">Подборка скопирована.</p> : null}
          {downloaded ? <p className="copy-ok">Файл сохранён: {downloadedName}</p> : null}
          {error ? <p className="error">{error}</p> : null}
        </section>
      </main>
    );
  }

  const meta = stepMeta(step);
  const progress = ((index + 1) / steps.length) * 100;

  return (
    <main className="app">
      <section className="card">
        <div className="progress" role="status">
          <div className="progress-top">
            <span>
              Шаг {index + 1} из {steps.length}
            </span>
            <span>{COPY.title}</span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={index + 1}
            aria-label="Прогресс квиза"
          >
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <h2>{meta.title}</h2>
        <p className="choice-hint">{meta.hint}</p>

        {step === "age" ? (
          <div className="field">
            <label htmlFor="age">Возраст</label>
            <input
              id="age"
              inputMode="numeric"
              autoComplete="off"
              value={answers.age}
              onChange={(event) => patch({ age: event.target.value, voiceChange: null })}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  goNext();
                }
              }}
            />
          </div>
        ) : null}

        {step === "voiceChange" ? (
          <OptionList
            options={VOICE_CHANGE_OPTIONS}
            selected={answers.voiceChange ? [answers.voiceChange] : []}
            multiple={false}
            onToggle={(id) => patch({ voiceChange: id })}
          />
        ) : null}

        {step === "experience" ? (
          <OptionList
            options={EXPERIENCE_OPTIONS}
            selected={answers.experience ? [answers.experience] : []}
            multiple={false}
            onToggle={(id) => patch({ experience: id })}
          />
        ) : null}

        {step === "skills" ? (
          <OptionList
            options={SKILL_OPTIONS}
            selected={answers.skills}
            multiple
            onToggle={(id) => patch({ skills: toggleExclusive(answers.skills, id, SKILL_EXCLUSIVE, 8) })}
          />
        ) : null}

        {step === "rangeMode" ? (
          <OptionList
            options={RANGE_MODE_OPTIONS}
            selected={answers.rangeMode ? [answers.rangeMode] : []}
            multiple={false}
            onToggle={(id) => patch({ rangeMode: id })}
          />
        ) : null}

        {step === "notes" ? (
          <div className="note-grid">
            <div className="field">
              <label htmlFor="lowNote">Нижняя удобная нота</label>
              <select
                id="lowNote"
                value={answers.lowNote}
                onChange={(event) => {
                  const lowNote = event.target.value;
                  const low = noteToMidi(lowNote);
                  const high = noteToMidi(answers.highNote);
                  const highNote = low !== null && high !== null && high < low ? lowNote : answers.highNote;
                  patch({ lowNote, highNote });
                }}
              >
                {NOTE_OPTIONS.map((note) => (
                  <option key={note.id} value={note.id}>
                    {note.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="highNote">Верхняя удобная нота</label>
              <select id="highNote" value={answers.highNote} onChange={(event) => patch({ highNote: event.target.value })}>
                {NOTE_OPTIONS.filter((note) => {
                  const low = noteToMidi(answers.lowNote);
                  return low === null || note.midi >= low;
                }).map((note) => (
                  <option key={note.id} value={note.id}>
                    {note.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        {step === "tessitura" ? (
          <OptionList
            options={TESSITURA_OPTIONS}
            selected={answers.tessituraHint ? [answers.tessituraHint] : []}
            multiple={false}
            onToggle={(id) => patch({ tessituraHint: id })}
          />
        ) : null}

        {step === "genres" ? (
          <>
            <OptionList
              options={GENRE_OPTIONS}
              selected={answers.genres}
              multiple
              onToggle={(id) => patch({ genres: toggleExclusive(answers.genres, id, GENRE_EXCLUSIVE, 3) })}
            />
            {answers.genres.includes("other") ? (
              <div className="field">
                <label htmlFor="otherGenre">Какое направление добавить</label>
                <input
                  id="otherGenre"
                  value={answers.otherGenre}
                  onChange={(event) => patch({ otherGenre: event.target.value })}
                />
              </div>
            ) : null}
          </>
        ) : null}

        {step === "languages" ? (
          <>
            <OptionList
              options={LANGUAGE_OPTIONS}
              selected={answers.languages}
              multiple
              onToggle={(id) =>
                patch({ languages: toggleExclusive(answers.languages, id, LANGUAGE_EXCLUSIVE, 3) })
              }
            />
            {answers.languages.includes("other") ? (
              <div className="field">
                <label htmlFor="otherLanguage">Язык</label>
                <input
                  id="otherLanguage"
                  value={answers.otherLanguage}
                  onChange={(event) => patch({ otherLanguage: event.target.value })}
                />
              </div>
            ) : null}
          </>
        ) : null}

        {step === "moods" ? (
          <OptionList
            options={MOOD_OPTIONS}
            selected={answers.moods}
            multiple
            onToggle={(id) => patch({ moods: toggleCapped(answers.moods, id, 2) })}
          />
        ) : null}

        {step === "purpose" ? (
          <OptionList
            options={PURPOSE_OPTIONS}
            selected={answers.purpose ? [answers.purpose] : []}
            multiple={false}
            onToggle={(id) => patch({ purpose: id })}
          />
        ) : null}

        {step === "focuses" ? (
          <OptionList
            options={FOCUS_OPTIONS}
            selected={answers.focuses}
            multiple
            onToggle={(id) => patch({ focuses: toggleCapped(answers.focuses, id, 2) })}
          />
        ) : null}

        {step === "sheetFilter" ? (
          <OptionList
            options={SHEET_FILTER_OPTIONS}
            selected={answers.sheetFilter ? [answers.sheetFilter] : []}
            multiple={false}
            onToggle={(id) => patch({ sheetFilter: id })}
          />
        ) : null}

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="btn-row">
          <button type="button" className="btn btn-ghost" onClick={goBack}>
            Назад
          </button>
          <button type="button" className="btn btn-primary" onClick={goNext}>
            {index >= steps.length - 1 ? "Показать песни" : "Далее"}
          </button>
        </div>
      </section>
    </main>
  );
}
