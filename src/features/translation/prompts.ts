import type { PageContext } from '@/shared/page-context/collect-page-context';
import { languageName } from '@/shared/languages';

export interface PromptInput {
  targetLang: string;
  page: PageContext | null;
  glossary: string;
  memory: { source: readonly string[]; translations: readonly string[] };
}

/** Short setup instruction for Live Translate: names and terms only, so it stays fast. */
export function buildTranslateInstruction(page: PromptInput['page'], glossary: string): string {
  const lines = [
    page?.title && `Video title: ${page.title}`,
    page?.channel && `Channel: ${page.channel}`,
    glossary.trim() && `Glossary:\n${glossary.trim()}`,
  ].filter(Boolean);
  return lines.length ? `Keep names and terms consistent with this context.\n${lines.join('\n')}` : '';
}

export function buildSystemInstruction({ targetLang, page, glossary, memory }: PromptInput): string {
  const target = languageName(targetLang);
  const sections = [
    `You are a live subtitle translator. You hear the audio of a video or livestream and output only ${target} subtitles for what is said.`,
    [
      'Rules:',
      `- Translate everything you hear into natural, spoken ${target}. Never answer, comment, summarise or speak as yourself.`,
      '- Build your understanding as you go: use everything said so far in this session to resolve meaning, pronouns, names, slang, tone and the topic.',
      '- Keep names and recurring terms translated the same way every time.',
      '- Keep each subtitle short and readable. Output nothing for music, noise or silence.',
    ].join('\n'),
  ];

  const pageLines = page
    ? [
        page.title && `Title: ${page.title}`,
        page.channel && `Channel/author: ${page.channel}`,
        page.siteName && `Site: ${page.siteName}`,
        page.description && `Description: ${page.description}`,
      ].filter(Boolean)
    : [];
  if (pageLines.length) sections.push(`What is playing (from the page, may be in another language):\n${pageLines.join('\n')}`);

  if (glossary.trim()) sections.push(`Glossary (use these translations):\n${glossary.trim()}`);

  if (memory.source.length || memory.translations.length) {
    sections.push(
      [
        'This continues an earlier part of the same session. Stay consistent with it.',
        memory.source.length && `Recently said:\n${memory.source.join('\n')}`,
        memory.translations.length && `Your recent subtitles:\n${memory.translations.join('\n')}`,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }

  return sections.join('\n\n');
}
