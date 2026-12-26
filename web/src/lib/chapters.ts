import { getCollection, type CollectionEntry } from 'astro:content';

export type Chapter = CollectionEntry<'chapters'>;

const KANJI_DIGITS: Record<string, number> = {
  〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

function parseChapterNumber(idOrTitle: string): number {
  // 第01話, 第1話, 第十話, 第二話 などに対応
  const arabic = idOrTitle.match(/第\s*(\d+)\s*話/);
  if (arabic) return parseInt(arabic[1], 10);
  const kanji = idOrTitle.match(/第\s*([〇一二三四五六七八九十]+)\s*話/);
  if (kanji) {
    const k = kanji[1];
    if (k.length === 1) return KANJI_DIGITS[k] ?? 0;
    if (k === '十') return 10;
    if (k.startsWith('十')) return 10 + (KANJI_DIGITS[k[1]] ?? 0);
    if (k.endsWith('十')) return (KANJI_DIGITS[k[0]] ?? 1) * 10;
    if (k.includes('十')) {
      const [a, b] = k.split('十');
      return (KANJI_DIGITS[a] ?? 1) * 10 + (KANJI_DIGITS[b] ?? 0);
    }
  }
  return 0;
}

export interface ChapterMeta {
  entry: Chapter;
  number: number;
  slug: string;
  titleLine: string;
  subtitleLine: string;
}

export async function getChapters(): Promise<ChapterMeta[]> {
  const all = await getCollection('chapters');
  const metas = all.map((entry) => {
    const number = parseChapterNumber(entry.id) || parseChapterNumber(entry.body ?? '');
    const slug = String(number).padStart(2, '0');
    // first non-empty line as title
    const lines = (entry.body ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const titleLine = entry.data.title ?? lines[0] ?? entry.id;
    const subtitleLine = entry.data.subtitle ?? '';
    return { entry, number, slug, titleLine, subtitleLine };
  });
  return metas.sort((a, b) => a.number - b.number);
}

const KANJI_NUMERALS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 1〜999 を漢数字にする（判子表記用） */
export function toKanji(n: number): string {
  if (n <= 0 || n > 999) return String(n);
  if (n >= 100) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    return (hundreds === 1 ? '' : KANJI_NUMERALS[hundreds]) + '百' + (rest ? toKanji(rest) : '');
  }
  if (n <= 9) return KANJI_NUMERALS[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return (tens === 1 ? '' : KANJI_NUMERALS[tens]) + '十' + (ones ? KANJI_NUMERALS[ones] : '');
}

/** 「第◯話　タイトル」からタイトル部分だけを取り出す */
export function stripChapterPrefix(titleLine: string): string {
  return titleLine.replace(/^第[\s〇一二三四五六七八九十0-9]+話\s*/, '');
}

/** 章（アーク）の定義。章題を直すときは、この配列の title のみを編集すればよい。 */
export interface Arc {
  no: string;
  title: string;
  from: number;
  to: number;
}

export const ARCS: Arc[] = [
  { no: '一', title: '遊び人、目覚める', from: 1, to: 3 },
  { no: '二', title: '書類と、日銭と', from: 4, to: 8 },
  { no: '三', title: '勇者だらけの街', from: 9, to: 12 },
  { no: '四', title: '峠越え', from: 13, to: 20 },
  { no: '五', title: '第2巻　効かせる女', from: 21, to: 26 },
  { no: '六', title: '第2巻　宵市と、その先へ', from: 27, to: 34 },
  { no: '七', title: '第3巻　知らない道の歩き方', from: 35, to: 44 },
  { no: '八', title: '第4巻　帰ってきた勇者', from: 45, to: 54 },
  { no: '九', title: '第5巻　拍手の値段', from: 55, to: 62 },
  { no: '十', title: '第6巻　行き先の読めない依頼書', from: 63, to: 72 },
  { no: '十一', title: '第7巻　迷宮の客引き', from: 73, to: 82 },
  { no: '十二', title: '第8巻　魔王の倒しかた', from: 83, to: 92 },
  { no: '十三', title: '第9巻　竜の勘定書き', from: 93, to: 100 },
  { no: '十四', title: '第10巻　職業欄を書き換える', from: 101, to: 110 },
  { no: '十五', title: '第11巻　賢者のなりかた', from: 111, to: 120 },
  { no: '十六', title: '第12巻　最後の客', from: 121, to: 130 },
];

/**
 * 章ごとに話をまとめる。各章は from<=number<=to の話を集める。
 * どの章にも入らない話は最後の章に寄せる。続巻を追加するときはARCSも更新する。
 * 空の章は出力しない。話の順序は入力（number昇順）を維持する。
 */
export function groupByArc(chapters: ChapterMeta[]): { arc: Arc; items: ChapterMeta[] }[] {
  const groups = ARCS.map((arc) => ({ arc, items: [] as ChapterMeta[] }));
  const lastGroup = groups[groups.length - 1];
  for (const c of chapters) {
    const target = groups.find(({ arc }) => c.number >= arc.from && c.number <= arc.to) ?? lastGroup;
    target?.items.push(c);
  }
  return groups.filter((g) => g.items.length > 0);
}

export function neighbors(chapters: ChapterMeta[], current: ChapterMeta) {
  const idx = chapters.findIndex((c) => c.slug === current.slug);
  return {
    prev: idx > 0 ? chapters[idx - 1] : null,
    next: idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : null,
  };
}
