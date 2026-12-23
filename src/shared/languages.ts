export interface Language {
  /** BCP-47 code understood by Gemini. */
  code: string;
  /** English name, used in prompts. */
  name: string;
  /** Endonym, shown in the UI. */
  label: string;
}

export const LANGUAGES: readonly Language[] = [
  { code: 'vi', name: 'Vietnamese', label: 'Tiếng Việt' },
  { code: 'en', name: 'English', label: 'English' },
  { code: 'zh', name: 'Chinese (Simplified)', label: '中文 (简体)' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', label: '中文 (繁體)' },
  { code: 'ja', name: 'Japanese', label: '日本語' },
  { code: 'ko', name: 'Korean', label: '한국어' },
  { code: 'th', name: 'Thai', label: 'ไทย' },
  { code: 'id', name: 'Indonesian', label: 'Bahasa Indonesia' },
  { code: 'fr', name: 'French', label: 'Français' },
  { code: 'de', name: 'German', label: 'Deutsch' },
  { code: 'es', name: 'Spanish', label: 'Español' },
  { code: 'pt', name: 'Portuguese', label: 'Português' },
  { code: 'ru', name: 'Russian', label: 'Русский' },
  { code: 'hi', name: 'Hindi', label: 'हिन्दी' },
];

export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}
