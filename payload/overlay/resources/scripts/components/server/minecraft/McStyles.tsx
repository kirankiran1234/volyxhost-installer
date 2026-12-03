import React from 'react';

const css = `
.vxm { color: #e6ebf3; }
.vxm-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.vxm-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vxm-dirty { display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; color: #8ea0b8; font-size: 12px; }
.vxm-dirty:before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #f5b942; }
.vxm-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 36px; padding: 0 14px;
  border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; background: #151b2b; color: #e6ebf3; font-size: 13px; font-weight: 600;
  cursor: pointer; text-decoration: none !important; white-space: nowrap; transition: background .12s ease, border-color .12s ease; }
.vxm-btn:hover:not(:disabled) { background: #1b2336; border-color: rgba(255,255,255,0.14); color: #fff; }
.vxm-btn:disabled { opacity: .45; cursor: not-allowed; }
.vxm-btn .bi { font-size: 14px; }
.vxm-btn.is-primary { background: #6d5ef7; border-color: transparent; color: #fff; }
.vxm-btn.is-primary:hover:not(:disabled) { background: #7c6cf6; }
.vxm-btn.is-danger:hover:not(:disabled) { border-color: rgba(240,113,120,0.5); color: #f07178; }

.vxm-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 16px; margin-top: 16px; align-items: start; }
.vxm-stack { display: grid; gap: 16px; align-content: start; }
.vxm-card { background: #101522; border: 1px solid rgba(255,255,255,0.05); border-radius: 14px; padding: 18px; }
.vxm-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 28px; margin-bottom: 14px; }
.vxm-title { margin: 0; color: #8ea0b8; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.vxm-meta { color: #8ea0b8; font-size: 12px; font-variant-numeric: tabular-nums; }
.vxm-meta b { color: #e6ebf3; font-weight: 600; }

/* Server list preview */
.vxm-mc-wrap { display: flex; justify-content: center; padding: 22px 16px; border-radius: 10px;
  background: linear-gradient(180deg, #0b0f19 0%, #0d121d 100%); border: 1px solid rgba(255,255,255,0.04); }
.vxm-mc-row { display: flex; gap: 10px; align-items: flex-start; width: 100%; max-width: 620px; padding: 5px;
  border: 1px solid #8b8b8b; background: #000; }
.vxm-mc-icon { flex: 0 0 auto; width: 64px; height: 64px; background: #1c1c1c; display: flex; align-items: center; justify-content: center; }
.vxm-mc-icon img { width: 64px; height: 64px; image-rendering: pixelated; display: block; }
.vxm-mc-icon .bi { font-size: 26px; color: #4a4a4a; }
.vxm-mc-body { flex: 1 1 auto; min-width: 0; font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  font-size: 15px; line-height: 20px; }
.vxm-mc-top { display: flex; justify-content: space-between; gap: 10px; }
.vxm-mc-name { color: #fff; text-shadow: 2px 2px 0 #3f3f3f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vxm-mc-players { color: #aaa; text-shadow: 2px 2px 0 #2a2a2a; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.vxm-mc-ping { display: inline-flex; align-items: flex-end; gap: 1px; height: 14px; }
.vxm-mc-ping i { display: block; width: 2px; background: #3ee05b; }
.vxm-mc-line { white-space: pre; overflow: hidden; min-height: 20px; }

/* Toolbar */
.vxm-toolbar { display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding: 10px; border-radius: 10px;
  background: #0c1220; border: 1px solid rgba(255,255,255,0.05); }
.vxm-toolbar .vxm-sep { width: auto; height: 1px; align-self: stretch; }
.vxm-swatches { display: flex; flex-wrap: wrap; gap: 4px; }
.vxm-swatch { width: 24px; height: 24px; padding: 0; border-radius: 6px; border: 1px solid rgba(255,255,255,0.14); cursor: pointer;
  transition: transform .08s ease, box-shadow .08s ease; }
.vxm-swatch:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 0 0 2px rgba(255,255,255,0.25); }
.vxm-sep { width: 1px; align-self: stretch; background: rgba(255,255,255,0.08); }
.vxm-tools { display: flex; gap: 4px; }
.vxm-icon-btn { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; padding: 0;
  border: 1px solid transparent; border-radius: 8px; background: transparent; color: #b6c2d4; font-size: 15px; cursor: pointer; }
.vxm-icon-btn:hover:not(:disabled) { background: #1b2336; color: #fff; }
.vxm-icon-btn:disabled { opacity: .35; cursor: not-allowed; }
.vxm-icon-btn.is-active { background: #6d5ef7; color: #fff; }

/* Line inputs */
.vxm-lines { display: grid; gap: 12px; margin-top: 14px; }
.vxm-field { display: flex; align-items: center; height: 44px; border: 1px solid rgba(255,255,255,0.06); border-radius: 10px;
  background: #0c1220; transition: border-color .12s ease, box-shadow .12s ease; }
.vxm-field:focus-within { border-color: rgba(124,108,246,0.6); box-shadow: 0 0 0 3px rgba(124,108,246,0.12); }
.vxm-field.is-over { border-color: rgba(240,113,120,0.5); }
.vxm-field-no { width: 34px; flex: 0 0 auto; text-align: center; color: #5d6b82; font-size: 12px; font-weight: 700;
  border-right: 1px solid rgba(255,255,255,0.06); align-self: stretch; display: flex; align-items: center; justify-content: center; }
.vxm-field input { flex: 1 1 auto; min-width: 0; height: 100%; padding: 0 12px; border: 0; background: transparent; color: #fff;
  font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; font-size: 13px; outline: none; box-shadow: none; }
.vxm-field-count { flex: 0 0 auto; padding: 0 6px; color: #5d6b82; font-size: 11px; font-variant-numeric: tabular-nums; }
.vxm-field.is-over .vxm-field-count { color: #f07178; }
.vxm-field .vxm-icon-btn { width: 30px; height: 30px; margin-right: 4px; font-size: 14px; }

/* Lists */
.vxm-list { display: grid; gap: 6px; }
.vxm-item { display: block; width: 100%; text-align: left; padding: 9px 11px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.05);
  background: #0c1220; color: #fff; cursor: pointer; transition: border-color .12s ease; }
.vxm-item:hover:not(:disabled) { border-color: rgba(124,108,246,0.45); }
.vxm-item .vxm-mc-line { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; line-height: 17px; min-height: 0; }
.vxm-code { display: block; width: 100%; min-height: 64px; padding: 10px 12px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.05);
  background: #0c1220; color: #b6c2d4; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.6;
  resize: none; white-space: pre; overflow-x: auto; }

/* Icon editor */
.vxm-drop { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 320px;
  border: 1px dashed rgba(255,255,255,0.14); border-radius: 12px; background: #0c1220; text-align: center; padding: 24px; cursor: pointer;
  transition: border-color .12s ease, background .12s ease; }
.vxm-drop:hover, .vxm-drop.is-over { border-color: rgba(124,108,246,0.7); background: #0f1628; }
.vxm-drop .bi { font-size: 30px; color: #6d7a90; margin-bottom: 6px; }
.vxm-drop strong { color: #e6ebf3; font-size: 14px; font-weight: 600; }
.vxm-drop strong u { color: #9d92ff; text-decoration: none; }
.vxm-drop span { color: #6d7a90; font-size: 12px; }
.vxm-filebar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.vxm-tag { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 6px; font-size: 11px; font-weight: 700;
  background: #171e30; color: #b6c2d4; border: 1px solid rgba(255,255,255,0.06); font-variant-numeric: tabular-nums; }
.vxm-tag.is-ok { background: rgba(62,224,161,0.10); color: #3ee0a1; border-color: rgba(62,224,161,0.2); }
.vxm-checker { background-color: #0c1220; background-image:
    linear-gradient(45deg, #161e2f 25%, transparent 25%), linear-gradient(-45deg, #161e2f 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #161e2f 75%), linear-gradient(-45deg, transparent 75%, #161e2f 75%);
  background-size: 16px 16px; background-position: 0 0, 0 8px, 8px -8px, -8px 0; }
.vxm-stage { position: relative; width: 100%; max-width: 380px; aspect-ratio: 1 / 1; margin: 0 auto; border-radius: 8px; overflow: hidden;
  touch-action: none; cursor: grab; user-select: none; }
.vxm-stage:active { cursor: grabbing; }
.vxm-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.vxm-stage-frame { position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.35);
  background-image: linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px);
  background-size: 33.333% 33.333%; background-position: -1px -1px; }
.vxm-still { display: flex; align-items: center; justify-content: center; min-height: 320px; border-radius: 12px; }
.vxm-still img { width: 192px; height: 192px; image-rendering: pixelated; }
.vxm-zoom { display: flex; align-items: center; gap: 10px; margin-top: 14px; color: #6d7a90; }
.vxm-zoom input { flex: 1 1 auto; accent-color: #7c6cf6; }
.vxm-zoom-val { width: 44px; text-align: right; font-size: 12px; color: #8ea0b8; font-variant-numeric: tabular-nums; }
.vxm-options { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
.vxm-seg { display: inline-flex; padding: 2px; border-radius: 9px; background: #0c1220; border: 1px solid rgba(255,255,255,0.06); }
.vxm-seg button { height: 28px; padding: 0 11px; border: 0; border-radius: 7px; background: transparent; color: #8ea0b8; font-size: 12px;
  font-weight: 600; cursor: pointer; }
.vxm-seg button.is-active { background: #1f2840; color: #fff; }
.vxm-color { width: 28px; height: 28px; padding: 0; border: 1px solid rgba(255,255,255,0.14); border-radius: 7px; background: none; cursor: pointer; }
.vxm-out { display: flex; align-items: flex-end; gap: 16px; }
.vxm-out figure { margin: 0; }
.vxm-out figure > div { border-radius: 6px; overflow: hidden; line-height: 0; border: 1px solid rgba(255,255,255,0.06); }
.vxm-out img { image-rendering: pixelated; display: block; }
.vxm-out figcaption { margin-top: 6px; color: #6d7a90; font-size: 11px; font-variant-numeric: tabular-nums; }
.vxm-empty { color: #6d7a90; font-size: 13px; }

/* Performance */
.vxm-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.vxm-tile { background: #101522; border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; padding: 14px 16px; }
.vxm-tile-label { color: #6d7a90; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.vxm-tile-value { margin-top: 6px; color: #fff; font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
.vxm-tile-sub { margin-top: 2px; color: #6d7a90; font-size: 12px; }
.vxm-tile-value.is-good { color: #3ee0a1; }
.vxm-table { width: 100%; border-collapse: collapse; }
.vxm-table th { padding: 0 10px 8px; color: #6d7a90; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; text-align: left; }
.vxm-table td { padding: 10px; border-top: 1px solid rgba(255,255,255,0.04); color: #d6deea; font-size: 13px; vertical-align: middle; }
.vxm-table tr.is-group td { padding: 14px 10px 6px; border-top: 0; color: #8ea0b8; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 11px; }
.vxm-table tr.is-row { cursor: pointer; }
.vxm-table tr.is-row:hover td { background: rgba(255,255,255,0.015); }
.vxm-table tr.is-off td { color: #6d7a90; }
.vxm-table .is-check { width: 34px; padding-right: 0; }
.vxm-table .is-num { text-align: right; white-space: nowrap; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; }
.vxm-from { color: #6d7a90; }
.vxm-to { color: #fff; }
.vxm-arrow { margin: 0 6px; color: #4b566a; }
.vxm-check { width: 16px; height: 16px; accent-color: #6d5ef7; cursor: pointer; vertical-align: middle; }
.vxm-tag.is-warn { background: rgba(245,185,66,0.10); color: #f5b942; border-color: rgba(245,185,66,0.22); }
.vxm-tag.is-cat { background: transparent; color: #8ea0b8; }
.vxm-tags { display: inline-flex; gap: 6px; flex-wrap: wrap; }
.vxm-foot-note { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 12px; padding-top: 12px;
  border-top: 1px solid rgba(255,255,255,0.04); color: #6d7a90; font-size: 12px; }
.vxm-progress { height: 6px; border-radius: 99px; background: #1b2336; overflow: hidden; margin: 12px 0 8px; }
.vxm-progress > span { display: block; height: 100%; background: #6d5ef7; border-radius: 99px; transition: width 1s linear; }
.vxm-kv { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; font-size: 13px; }
.vxm-kv dt { color: #6d7a90; }
.vxm-kv dd { margin: 0; color: #e6ebf3; font-variant-numeric: tabular-nums; }
.vxm-link { color: #9d92ff !important; text-decoration: none !important; word-break: break-all; }
.vxm-link:hover { text-decoration: underline !important; }
.vxm-notice { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 10px; background: #0c1220;
  border: 1px solid rgba(255,255,255,0.05); color: #b6c2d4; font-size: 13px; }
.vxm-notice .bi { color: #8ea0b8; margin-top: 1px; }

@media (max-width: 1100px) { .vxm-grid { grid-template-columns: 1fr; } .vxm-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 700px) { .vxm-table .is-cat-col { display: none; } }
@media (max-width: 560px) {
  .vxm-mc-body { font-size: 13px; }
  .vxm-mc-icon, .vxm-mc-icon img { width: 48px; height: 48px; }
  .vxm-sep { display: none; }
}
`;

export default () => <style>{css}</style>;
