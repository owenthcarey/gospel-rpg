import { describe, expect, it } from 'vitest';
import postcss from 'postcss';
import { hoverWhereItCanHover, hoversOutright, pressed } from '../../tools/site/hover-capable';

/** Compared without regard to spacing, which the plugin leaves to the minifier. */
const flat = (css: string) => css.replace(/\s+/g, '');
const built = (css: string) =>
  flat(postcss([hoverWhereItCanHover()]).process(css, { from: undefined }).css);

describe('hover styles hold only where something can hover', () => {
  it('tells a plain :hover from one that says what is not hovered', () => {
    expect(hoversOutright('.tab:hover')).toBe(true);
    expect(hoversOutright('.tab:hover .icon')).toBe(true);
    expect(hoversOutright('.tab:hover:not(:disabled)')).toBe(true);
    expect(hoversOutright('.tab:focus-visible:not(:hover)')).toBe(false);
    expect(hoversOutright('.tab:is(:hover, :focus-visible)')).toBe(false);
    expect(hoversOutright('.tab[title=":hover"]')).toBe(false);
    expect(hoversOutright('.tab:hovering')).toBe(false);
    expect(hoversOutright('.tab')).toBe(false);
  });
  it('writes the same selector for a control under a press', () => {
    expect(pressed('.tab:hover')).toBe('.tab:active');
    expect(pressed('.tab:hover:not(:disabled) .icon')).toBe('.tab:active:not(:disabled) .icon');
    expect(pressed('.bar:hover .tab:hover')).toBe('.bar:active .tab:active');
    expect(pressed('.tab:focus-visible:not(:hover)')).toBe('.tab:focus-visible:not(:hover)');
  });
  it('moves a hover rule under the media query, in place, with its press beside it', () => {
    expect(built('.a { color: red } .a:hover { color: blue } .b { color: green }')).toBe(
      flat(
        `.a { color: red }
         @media (any-hover: hover) { .a:hover { color: blue } }
         @media (any-hover: none) { .a:active { color: blue } }
         .b { color: green }`,
      ),
    );
  });
  it('splits a rule shared with the keyboard’s ring, which stays for everyone', () => {
    expect(built('.a:hover, .a:focus-visible { color: blue }')).toBe(
      flat(
        `.a:focus-visible { color: blue }
         @media (any-hover: hover) { .a:hover { color: blue } }
         @media (any-hover: none) { .a:active { color: blue } }`,
      ),
    );
  });
  it('nests under a media query that says nothing of hover', () => {
    expect(built('@media (min-width: 700px) { .a:hover { color: blue } }')).toBe(
      flat(
        `@media (min-width: 700px) {
           @media (any-hover: hover) { .a:hover { color: blue } }
           @media (any-hover: none) { .a:active { color: blue } }
         }`,
      ),
    );
  });
  it('keeps a press look written by hand after the one it writes', () => {
    expect(built('.a:hover { color: blue; top: 0 } .a:active { top: 1px }')).toBe(
      flat(
        `@media (any-hover: hover) { .a:hover { color: blue; top: 0 } }
         @media (any-hover: none) { .a:active { color: blue; top: 0 } }
         .a:active { top: 1px }`,
      ),
    );
  });
  it('leaves alone what its author already set by hover, and what is not a hover', () => {
    for (const css of [
      '@media (hover: none) { .a:hover:not(:focus-visible) { color: black } }',
      '@media (min-width: 1001px) and (hover: hover) { .a:hover { color: blue } }',
      '.a:focus-visible:not(:hover) { color: red }',
      '.a:is(:hover, :focus-visible) { color: blue }',
      '@keyframes glow { from { opacity: 0 } to { opacity: 1 } }',
    ])
      expect(built(css)).toBe(flat(css));
  });
});
