import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import type { MatchResult, MaterialLink, RankedSong } from "../types";
import { EXTRA_SECTION_NOTE } from "./matching";
import {
  EVENT_TAG_LABEL,
  MATERIAL_ACCESS_LABEL,
  PERFORMANCE_FORMAT_LABEL,
} from "./materials";
import { SHEET_MISSING, sheetCaption, sheetLinkLabel } from "./sheetMusic";

const FONT = "Times New Roman";

export function playlistDocxFilename(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `Подборка_песен_${year}-${month}-${day}.docx`;
}

function run(text: string, options: { bold?: boolean; italics?: boolean; size?: number } = {}): TextRun {
  return new TextRun({
    text,
    font: FONT,
    size: options.size ?? 24,
    bold: options.bold,
    italics: options.italics,
  });
}

function body(text: string, extras: { spacingAfter?: number; italics?: boolean } = {}): Paragraph {
  return new Paragraph({
    spacing: { after: extras.spacingAfter ?? 160, line: 276 },
    children: [run(text, { italics: extras.italics })],
  });
}

function heading(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel], keepNext = false): Paragraph {
  const size = level === HeadingLevel.HEADING_1 ? 36 : level === HeadingLevel.HEADING_2 ? 28 : 26;
  return new Paragraph({
    heading: level,
    keepNext,
    spacing: { before: level === HeadingLevel.HEADING_1 ? 0 : 240, after: 120 },
    children: [run(text, { bold: true, size })],
  });
}

function bullet(text: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "answers", level: 0 },
    spacing: { after: 80, line: 276 },
    children: [run(text)],
  });
}

function materialParagraphs(title: string, links: MaterialLink[] | undefined): Paragraph[] {
  if (!links || links.length === 0) return [];
  const blocks: Paragraph[] = [
    new Paragraph({
      spacing: { after: 60, line: 276 },
      children: [run(title, { bold: true })],
    }),
  ];
  for (const link of links) {
    const note = link.note ? ` ${link.note}` : "";
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [
          new ExternalHyperlink({
            link: link.url,
            children: [run(link.label, { bold: true })],
          }),
          run(` — ${MATERIAL_ACCESS_LABEL[link.access]}.${note}`),
        ],
      }),
    );
  }
  return blocks;
}

function songBlocks(item: RankedSong, index: number): Paragraph[] {
  const song = item.song;
  const title = `${index + 1}. ${song.title} — ${song.artist}`;
  const blocks: Paragraph[] = [
    heading(title, HeadingLevel.HEADING_3, true),
    new Paragraph({
      keepLines: true,
      spacing: { after: 80, line: 276 },
      children: [run("Версия: ", { bold: true }), run(song.version)],
    }),
  ];
  if (song.composer) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [run("Композитор: ", { bold: true }), run(song.composer)],
      }),
    );
  }
  if (song.lyricist) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [run("Автор текста: ", { bold: true }), run(song.lyricist)],
      }),
    );
  }
  if (song.performer) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [run("Исполнитель: ", { bold: true }), run(song.performer)],
      }),
    );
  }
  if (song.performanceFormat?.length) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [
          run("Формат исполнения: ", { bold: true }),
          run(song.performanceFormat.map((id) => PERFORMANCE_FORMAT_LABEL[id]).join(", ")),
        ],
      }),
    );
  }
  if (song.eventTags?.length) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [
          run("Рекомендуемые мероприятия: ", { bold: true }),
          run(song.eventTags.map((id) => EVENT_TAG_LABEL[id]).join(", ")),
        ],
      }),
    );
  }
  blocks.push(
    new Paragraph({
      spacing: { after: 80, line: 276 },
      children: [run("Статус: ", { bold: true }), run(item.statusLabel)],
    }),
    body(item.audienceNote, { italics: true, spacingAfter: 80 }),
  );
  if (item.song.editorialAge.lyricReview === "needsCheck") {
    blocks.push(body("Текст требует проверки.", { italics: true, spacingAfter: 80 }));
  }
  if (!item.sheets.length) {
    blocks.push(body(SHEET_MISSING, { spacingAfter: 80 }));
  }
  for (const source of item.sheets) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [
          new ExternalHyperlink({
            link: source.url,
            children: [run(sheetLinkLabel(source), { bold: true })],
          }),
          run(` — ${sheetCaption(source)}. ${source.versionNote}`),
        ],
      }),
    );
  }
  for (const source of item.instrumentalSheets) {
    blocks.push(
      new Paragraph({
        spacing: { after: 80, line: 276 },
        children: [
          new ExternalHyperlink({
            link: source.url,
            children: [run(sheetLinkLabel(source), { bold: true })],
          }),
          run(` — ${sheetCaption(source)}. Не вокальные ноты для пения. ${source.versionNote}`),
        ],
      }),
    );
  }
  blocks.push(...materialParagraphs("Минусовка", song.materials?.backing));
  blocks.push(...materialParagraphs("Текст песни", song.materials?.lyrics));
  blocks.push(...materialParagraphs("Запись исполнения", song.materials?.recording));
  blocks.push(
    new Paragraph({
      spacing: { after: 60, line: 276 },
      children: [run("Почему в подборке", { bold: true })],
    }),
  );
  for (const reason of item.reasons) {
    blocks.push(
      new Paragraph({
        numbering: { reference: "reasons", level: 0 },
        spacing: { after: 60, line: 276 },
        children: [run(reason.text)],
      }),
    );
  }
  blocks.push(new Paragraph({ spacing: { after: 200 }, children: [] }));
  return blocks;
}

export function buildPlaylistDocument(result: MatchResult, now = new Date()): Document {
  const dateLabel = now.toLocaleDateString("ru-RU");
  const children: Paragraph[] = [
    heading("Ваша подборка песен", HeadingLevel.HEADING_1),
    new Paragraph({
      spacing: { after: 200, line: 276 },
      children: [run(`Дата: ${dateLabel}`, { italics: true })],
    }),
    body(result.intro, { spacingAfter: 160 }),
    body(result.warning, { italics: true, spacingAfter: 280 }),
    heading("Ваши ответы", HeadingLevel.HEADING_2),
  ];

  for (const line of result.answers) {
    children.push(bullet(line));
  }

  if (result.rangeNote) {
    children.push(body(result.rangeNote, { spacingAfter: 240 }));
  }

  if (result.songs.length === 0) {
    children.push(heading("Совпадений не нашлось", HeadingLevel.HEADING_2));
    for (const line of result.emptyReasons) {
      children.push(body(line));
    }
  } else {
    const primary = result.songs.slice(0, result.primaryCount);
    const extra = result.songs.slice(result.primaryCount);
    if (primary.length) {
      children.push(heading("Основная подборка", HeadingLevel.HEADING_2));
      primary.forEach((item, index) => {
        children.push(...songBlocks(item, index));
      });
    }
    if (extra.length) {
      children.push(heading("Дополнительная подборка", HeadingLevel.HEADING_2));
      children.push(
        body(
          EXTRA_SECTION_NOTE,
        ),
      );
      extra.forEach((item, index) => {
        children.push(...songBlocks(item, result.primaryCount + index));
      });
    }
  }

  children.push(heading("Итог", HeadingLevel.HEADING_2));
  children.push(
    body(`В документ включено песен: ${result.songs.length}.`),
  );
  for (const line of result.coverageNotes) {
    if (line.startsWith("Показаны ")) continue;
    children.push(body(line));
  }

  return new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT,
            size: 24,
          },
          paragraph: {
            spacing: { line: 276 },
          },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: "answers",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 360, hanging: 180 } } },
            },
          ],
        },
        {
          reference: "reasons",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "–",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 420, hanging: 180 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 850, bottom: 850, left: 850, right: 850 },
          },
        },
        children,
      },
    ],
  });
}

export async function buildPlaylistDocx(result: MatchResult, now = new Date()): Promise<Blob> {
  const document = buildPlaylistDocument(result, now);
  return Packer.toBlob(document);
}

export async function buildPlaylistDocxBuffer(result: MatchResult, now = new Date()): Promise<Uint8Array> {
  const document = buildPlaylistDocument(result, now);
  return Packer.toBuffer(document);
}
