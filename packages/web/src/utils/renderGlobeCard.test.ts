// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderGlobeCard } from './renderGlobeCard';

describe('globe card rendering', () => {
  it('preserves escaped radio messages, card layout and SVG icons', () => {
    const target = document.createElement('div');
    renderGlobeCard(target, '<div data-direction="iHeard" style="display:flex;background:rgba(0,0,0,0.5)"><span>CQ &lt;K1ABC&gt; &amp; DX</span><svg viewBox="0 0 16 16"><path d="M0 0 L1 1"/></svg></div>');
    expect(target.textContent).toBe('CQ <K1ABC> & DX');
    expect(target.querySelector('div')?.style.display).toBe('flex');
    expect(target.querySelector('svg')?.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(target.querySelector('path')?.getAttribute('d')).toBe('M0 0 L1 1');
  });

  it('rejects executable markup, event handlers and external resource styles', () => {
    const target = document.createElement('div');
    renderGlobeCard(target, '<div onclick="alert(1)" style="background:url(https://example.invalid/a);color:red"><script>alert(1)</script><img src="https://example.invalid/a"/><span>safe</span><svg><path d="M0 0" fill="url(#bad)"/><foreignObject><span>hidden</span></foreignObject></svg></div>');
    expect(target.textContent).toBe('safe');
    expect(target.querySelector('script,img,foreignObject,[onclick]')).toBeNull();
    expect(target.querySelector('div')?.style.background).toBe('');
    expect(target.querySelector('div')?.style.color).toBe('red');
    expect(target.querySelector('path')?.hasAttribute('fill')).toBe(false);
  });
});
