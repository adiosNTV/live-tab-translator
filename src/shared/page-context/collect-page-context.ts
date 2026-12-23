export interface PageContext {
  title: string;
  channel: string;
  siteName: string;
  description: string;
}

const MAX_LEN = 300;

function meta(doc: Document, selector: string): string {
  return doc.querySelector<HTMLMetaElement>(selector)?.content?.trim() ?? '';
}

function text(doc: Document, selector: string): string {
  return doc.querySelector(selector)?.textContent?.trim() ?? '';
}

function clip(value: string): string {
  const oneLine = value.replace(/\s+/g, ' ').trim();
  return oneLine.length > MAX_LEN ? `${oneLine.slice(0, MAX_LEN)}…` : oneLine;
}

/** Reads what the page says about itself, so the translator starts with some context. No user input needed. */
export function collectPageContext(doc: Document = document): PageContext {
  const channel =
    // YouTube watch page, generic schema.org markup, then the plain author meta tag.
    text(doc, 'ytd-watch-metadata ytd-channel-name a') ||
    text(doc, '#owner #channel-name a') ||
    text(doc, '[itemprop="author"] [itemprop="name"]') ||
    meta(doc, 'meta[itemprop="author"]') ||
    meta(doc, 'meta[name="author"]');

  return {
    title: clip(meta(doc, 'meta[property="og:title"]') || doc.title),
    channel: clip(channel),
    siteName: clip(meta(doc, 'meta[property="og:site_name"]') || location.hostname),
    description: clip(meta(doc, 'meta[property="og:description"]') || meta(doc, 'meta[name="description"]')),
  };
}
