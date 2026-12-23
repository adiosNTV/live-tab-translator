import { beforeEach, describe, expect, it } from 'vitest';
import { collectPageContext } from './collect-page-context';

describe('collectPageContext', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.title = '';
  });

  it('prefers Open Graph tags and finds the YouTube channel', () => {
    document.title = 'fallback title';
    document.head.innerHTML = `
      <meta property="og:title" content="Tập 5 - Phim hay">
      <meta property="og:site_name" content="YouTube">
      <meta property="og:description" content="  Mô tả\n  nhiều   dòng ">`;
    document.body.innerHTML = '<div id="owner"><div id="channel-name"><a> VTV Giải Trí </a></div></div>';
    expect(collectPageContext()).toEqual({
      title: 'Tập 5 - Phim hay',
      channel: 'VTV Giải Trí',
      siteName: 'YouTube',
      description: 'Mô tả nhiều dòng',
    });
  });

  it('falls back to document title, author meta and hostname, and clips long values', () => {
    document.head.innerHTML = `<title>${'x'.repeat(400)}</title><meta name="author" content="Jane">`;
    const ctx = collectPageContext();
    expect(ctx.title).toHaveLength(301);
    expect(ctx.channel).toBe('Jane');
    expect(ctx.siteName).toBe(location.hostname);
    expect(ctx.description).toBe('');
  });
});
