// The Markdown subset announcements use: paragraphs, line breaks, **bold**
// and links. Nothing from the API is parsed as HTML: text is tokenized, each
// piece escaped, and only http(s) and mailto links survive.
import { escapeHtml } from "../util/dom.js";

const BASE_URL = "https://beste.schule";
const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
// Also `![](…)`: an embedded image has no text, and the app can't show it inline.
const ATTACHMENT_LINK = /!?\[([^\]\n]*)\]\(([^)\s]+)\)/g;
const UNNAMED_ATTACHMENT = "Datei";
// One pass over the inline syntax: [text](href) | **bold** | bare URL.
const INLINE = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+?)\*\*|(https?:\/\/[^\s<>"'()[\]]+)/g;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;
const ATTACHMENT_PATH = /^\/attachments\/(\d+)$/;
const SALUTATION = /^(liebe|lieber|sehr geehrte|hallo|guten tag)\b.*,$/i;
const PREVIEW_LENGTH = 160;
const SAFE_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);

/** Absolute http(s) or mailto URL (relative ones against beste.schule), else null. */
function safeUrl(href) {
  try {
    const url = new URL(href, BASE_URL);
    return SAFE_PROTOCOLS.has(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function linkHtml(url, textHtml) {
  // A mailto link opens the mail app; a new tab would stay blank.
  const target = url.protocol === "mailto:" ? "" : ' target="_blank" rel="noopener noreferrer"';
  return `<a href="${escapeHtml(url.href)}"${target}>${textHtml}</a>`;
}

function renderInline(text) {
  let html = "";
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, linkText, href, bold, bareUrl] = match;
    html += escapeHtml(text.slice(last, match.index));
    last = match.index + whole.length;

    if (linkText !== undefined) {
      const url = safeUrl(href);
      html += url ? linkHtml(url, renderInline(linkText)) : escapeHtml(whole);
    } else if (bold !== undefined) {
      html += `<strong>${renderInline(bold)}</strong>`;
    } else {
      // "…/info." — the sentence's full stop isn't part of the URL.
      const trailing = bareUrl.match(TRAILING_PUNCTUATION)?.[0] ?? "";
      const urlText = bareUrl.slice(0, bareUrl.length - trailing.length);
      const url = safeUrl(urlText);
      html += (url ? linkHtml(url, escapeHtml(urlText)) : escapeHtml(urlText)) + escapeHtml(trailing);
    }
  }
  return html + escapeHtml(text.slice(last));
}

function paragraphs(markdown) {
  return String(markdown ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Announcement Markdown → safe HTML: <p>, <br>, <strong> and vetted <a> only. */
export function renderMessage(markdown) {
  return paragraphs(markdown)
    .map((p) => `<p>${p.split(/[ \t]*\n/).map(renderInline).join("<br>")}</p>`)
    .join("");
}

/** Attachments are only /attachments/:id links in the body; pulled out as rows. */
export function splitAttachments(markdown) {
  const attachments = [];
  const body = String(markdown ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(ATTACHMENT_LINK, (whole, text, href) => {
      const url = safeUrl(href);
      const id = url?.origin === BASE_URL ? url.pathname.match(ATTACHMENT_PATH)?.[1] : null;
      if (!id) return whole;
      if (!attachments.some((a) => a.id === Number(id))) {
        attachments.push({ id: Number(id), name: text || UNNAMED_ATTACHMENT, url: `${BASE_URL}/attachments/${id}` });
      }
      return "";
    })
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { body, attachments };
}

/** One line for list rows, skipping the "Liebe Eltern," every letter opens with. */
export function messagePreview(markdown) {
  const parts = paragraphs(markdown).map((p) =>
    p.replace(LINK, "$1").replace(/\*\*([^*\n]+?)\*\*/g, "$1").replace(/\s+/g, " ").trim()
  );
  if (parts.length > 1 && SALUTATION.test(parts[0])) parts.shift();
  const text = parts.join(" ");
  return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…` : text;
}
