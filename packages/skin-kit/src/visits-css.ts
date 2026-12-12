// SPDX-License-Identifier: MIT
/**
 * The look of visit counting (`./visits-drawn.tsx`), adopted with its chunk:
 * one constructed sheet (a `<style>` where the browser has none), so an app
 * mounts the banner with one line and no stylesheet to import.
 *
 * On the shared tokens only, so a skin's colours, corners, shadows and faces
 * reach it; logical properties, so it lays out right to left too. In
 * `@layer kit-visits`: the app's own rules win over any of these.
 *
 * The band: title 14.5/800, text 13/1.55, three buttons the same size (130
 * wide at least, 44 high, a 1.5px outline); where the band is 640px wide or
 * less the text sits above the buttons, which share the width. The Choose sheet comes up from the
 * bottom; the panel is a card of at most 420px.
 */
export const VISITS_CSS = `@layer kit-visits {
.kit-vc-band {
  position: sticky;
  inset-block-end: 0;
  z-index: 20;
  container-type: inline-size;
  background: var(--surface);
  color: var(--fg);
  font-family: var(--font-text, inherit);
  border-block-start: 1px solid var(--border-strong);
  box-shadow: 0 -10px 30px rgba(10, 10, 20, 0.14);
}
.kit-vc-band-in {
  box-sizing: border-box;
  max-inline-size: 1088px;
  margin-inline: auto;
  padding: 18px 24px;
  display: flex;
  gap: 16px 28px;
  align-items: center;
}
.kit-vc-grow {
  flex: 1;
  min-inline-size: 0;
}
.kit-vc-title {
  margin: 0;
  font-family: var(--font-heading, inherit);
  font-size: 14.5px;
  font-weight: 800;
  line-height: normal;
  color: var(--fg);
}
.kit-vc-text {
  margin: 3px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--fg-muted);
  text-wrap: pretty;
}
.kit-vc-buttons {
  display: flex;
  gap: 10px;
  flex: none;
}
.kit-vc-button {
  min-inline-size: 130px;
  min-block-size: 44px;
  padding: 0 16px;
  border-radius: var(--radius-control, 10px);
  border: 1.5px solid var(--border-strong);
  background: var(--surface);
  color: var(--fg);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.kit-vc-button:hover {
  border-color: var(--fg-subtle);
}
.kit-vc-button[aria-pressed='true'] {
  border-color: var(--fg);
  background: var(--surface-2);
}
.kit-vc-button[aria-disabled='true'] {
  cursor: wait;
}
.kit-vc-button:focus-visible,
.kit-vc-link:focus-visible,
.kit-vc-close:focus-visible,
.kit-vc-switch:focus-visible,
.kit-vc-title:focus-visible {
  outline: 2px solid var(--focus-ring, var(--accent));
  outline-offset: 2px;
}
/* By the band's own width, so an app drawn in a narrow frame lays it out as a phone does. */
@container (max-width: 640px) {
  .kit-vc-band-in {
    padding: 16px;
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }
  .kit-vc-buttons {
    inline-size: 100%;
  }
  .kit-vc-buttons .kit-vc-button {
    flex: 1;
    min-inline-size: 0;
    padding: 0 8px;
  }
}
.kit-vc-link {
  display: inline-flex;
  align-items: center;
  min-block-size: 24px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.kit-vc-foot {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 18px;
}
.kit-vc-foot[data-own] {
  display: flex;
  justify-content: center;
  padding: 10px 16px 18px;
  font-family: var(--font-text, inherit);
  font-size: 12.5px;
  color: var(--fg-muted);
}
.kit-vc-foot[data-own] .kit-vc-link {
  font-weight: 700;
}
/* "Say no" where a measure only tells: a full-size target. */
.kit-vc-say {
  min-block-size: 44px;
}
.kit-vc-said,
.kit-vc-failed {
  display: block;
  margin: 0;
  padding: 0 16px 12px;
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
  color: var(--fg-muted);
}
.kit-vc-failed {
  color: var(--danger);
}
.kit-vc-hidden {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.kit-vc-scrim {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: rgba(10, 10, 20, 0.45);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  font-family: var(--font-text, inherit);
}
.kit-vc-sheet {
  inline-size: 100%;
  max-inline-size: 560px;
  max-block-size: 90vh;
  overflow-y: auto;
  background: var(--surface);
  color: var(--fg);
  border-radius: var(--radius-card, 20px) var(--radius-card, 20px) 0 0;
  box-shadow: 0 -16px 40px rgba(0, 0, 0, 0.3);
}
.kit-vc-sheet .kit-vc-title {
  font-size: 17px;
  letter-spacing: -0.01em;
}
.kit-vc-panel .kit-vc-title {
  font-size: 16px;
}
.kit-vc-sheet-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 18px 16px 14px;
  border-block-end: 1px solid var(--border);
}
.kit-vc-close {
  min-block-size: 32px;
  padding: 0 10px;
  border-radius: var(--radius-control, 8px);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--fg);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.kit-vc-group {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px 16px;
  border-block-end: 1px solid var(--border);
}
.kit-vc-group-name {
  margin: 0;
  font-size: 14.5px;
  font-weight: 800;
  color: var(--fg);
}
.kit-vc-switch {
  flex: none;
  margin-block-start: 2px;
  inline-size: 44px;
  block-size: 26px;
  border-radius: 99px;
  border: 1.5px solid var(--border-strong);
  background: var(--surface-3, var(--border));
  position: relative;
  cursor: pointer;
}
.kit-vc-switch::after {
  content: '';
  position: absolute;
  inset-block-start: 2px;
  inset-inline-start: 2px;
  inline-size: 19px;
  block-size: 19px;
  border-radius: 50%;
  background: var(--surface);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: inset-inline-start 0.15s ease;
}
.kit-vc-switch[aria-checked='true'] {
  background: var(--accent);
  border-color: var(--accent);
}
.kit-vc-switch[aria-checked='true']::after {
  inset-inline-start: 20px;
  background: var(--accent-fg, var(--surface));
}
.kit-vc-sheet-foot {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 18px;
  background: var(--surface-2);
}
.kit-vc-panel {
  inline-size: calc(100% - 32px);
  max-inline-size: 420px;
  margin-block-end: 66px;
  background: var(--surface);
  color: var(--fg);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-card, 16px);
  box-shadow: 0 24px 60px -12px rgba(10, 10, 20, 0.4);
  padding-block-end: 16px;
}
.kit-vc-panel > .kit-vc-text,
.kit-vc-rows,
.kit-vc-panel-buttons,
.kit-vc-panel-foot {
  margin-inline: 16px;
}
.kit-vc-rows {
  margin-block: 6px 12px;
}
.kit-vc-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-block-end: 1px solid var(--border);
  font-size: 13px;
}
.kit-vc-row:last-child {
  border-block-end: 0;
}
.kit-vc-row dt {
  font-weight: 700;
}
.kit-vc-row dd {
  margin: 0;
  color: var(--fg-muted);
  font-weight: 600;
}
.kit-vc-row dd[data-yes] {
  color: var(--fg);
  font-weight: 700;
}
.kit-vc-panel-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.kit-vc-panel-buttons .kit-vc-button {
  min-inline-size: 0;
}
.kit-vc-panel-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-block-start: 10px;
  font-size: 13px;
}
.kit-vc-panel-foot .kit-vc-link {
  font-weight: 700;
}
@media (prefers-reduced-motion: reduce) {
  .kit-vc-switch::after {
    transition: none;
  }
}
}
`;
