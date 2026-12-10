const HTML_TAGS = new Set(['div', 'span']);
const SVG_TAGS = new Set(['svg', 'path', 'circle']);
const SVG_ATTRIBUTES = new Set(['width', 'height', 'viewBox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'd', 'cx', 'cy', 'r', 'aria-hidden']);
const STYLE_PROPERTIES = new Set([
  'min-width', 'width', 'height', 'padding', 'border-radius', 'background', 'border',
  'border-left', 'box-shadow', 'font', 'font-size', 'font-family', 'font-weight',
  'color', 'display', 'align-items', 'gap', 'margin-bottom', 'margin-left',
  'margin-top', 'letter-spacing', 'flex', 'transform', 'line-height', 'box-sizing',
]);
const SVG_NS = 'http://www.w3.org/2000/svg';

function copyCardStyles(source: string, target: HTMLElement): void {
  for (const declaration of source.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (!STYLE_PROPERTIES.has(property) || !/^[a-z0-9\s.,#%()_/-]+$/i.test(value)) continue;
    if (/\b(?:url|image|image-set|var|attr|expression)\s*\(/i.test(value)) continue;
    // All card backgrounds are colors; never assign arbitrary image-bearing CSS.
    target.style.setProperty(property === 'background' ? 'background-color' : property, value);
  }
}

function copyCardNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.textContent ?? '');
  if (!(node instanceof Element)) return null;
  const tag = node.localName;
  if (!HTML_TAGS.has(tag) && !SVG_TAGS.has(tag)) return null;
  const element = SVG_TAGS.has(tag) ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
  for (const attr of Array.from(node.attributes)) {
    if (SVG_TAGS.has(tag) && SVG_ATTRIBUTES.has(attr.name)
      && /^[a-z0-9\s.,#%()+/-]+$/i.test(attr.value) && !/url\s*\(/i.test(attr.value)) {
      element.setAttribute(attr.name, attr.value);
    } else if (element instanceof HTMLElement && attr.name === 'style') {
      copyCardStyles(attr.value, element);
    } else if (attr.name === 'data-direction' && /^(heardMe|iHeard)$/.test(attr.value)) {
      element.setAttribute(attr.name, attr.value);
    }
  }
  for (const child of Array.from(node.childNodes)) {
    const safe = copyCardNode(child, doc);
    if (safe) element.appendChild(safe);
  }
  return element;
}

// Card templates contain only text, div/span, and inline SVG icons. Parse
// inert XML and reconstruct that limited vocabulary; never insert raw markup.
export function renderGlobeCard(target: HTMLElement, markup: string): void {
  const doc = target.ownerDocument;
  const parsed = new DOMParser().parseFromString('<card>' + markup + '</card>', 'application/xml');
  const fragment = doc.createDocumentFragment();
  if (parsed.documentElement.localName === 'card') {
    for (const child of Array.from(parsed.documentElement.childNodes)) {
      const safe = copyCardNode(child, doc);
      if (safe) fragment.appendChild(safe);
    }
  }
  target.replaceChildren(fragment);
}
