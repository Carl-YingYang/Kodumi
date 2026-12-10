/**
 * Cozy UI Kit asset registry (Part B of the revamp spec).
 *
 * All art is authored at 1x (see assets/UI_Kit/ui_kit.json) and exported at
 * 3x under assets/UI_Kit/3x/. We render the 3x exports so each art pixel is
 * represented by 3 texels, and each texel maps to an INTEGER number of
 * physical screen pixels (see pixelKit.ts) — the same "baked-set, integer
 * multiple" philosophy the character pipeline uses, so sprites stay crisp and
 * never bilinear-blur.
 *
 * Paths use static require() calls so Metro bundles and resolves every file.
 */

// --- Buttons (32x16 @1x, nine-slice 4/4/4/5) -------------------------------
export const buttonWoodNormal = require('../../../../assets/UI_Kit/3x/buttons/button_wood_normal.png');
export const buttonWoodPressed = require('../../../../assets/UI_Kit/3x/buttons/button_wood_pressed.png');
export const buttonWoodHover = require('../../../../assets/UI_Kit/3x/buttons/button_wood_hover.png');
export const buttonWoodDisabled = require('../../../../assets/UI_Kit/3x/buttons/button_wood_disabled.png');

// --- Bars (frame 32x10 @1x, fills 8x5 @1x) ---------------------------------
export const barFrameWood = require('../../../../assets/UI_Kit/3x/bars/bar_frame_wood.png');
export const barFillHealth = require('../../../../assets/UI_Kit/3x/bars/bar_fill_health.png');
export const barFillMana = require('../../../../assets/UI_Kit/3x/bars/bar_fill_mana.png');

// --- Slots (18x18 @1x) ------------------------------------------------------
export const slotNormal = require('../../../../assets/UI_Kit/3x/slots/slot_normal.png');
export const slotSelected = require('../../../../assets/UI_Kit/3x/slots/slot_selected.png');

// --- Tabs (24x12 @1x) -------------------------------------------------------
export const tabWoodActive = require('../../../../assets/UI_Kit/3x/tabs/tab_wood_active.png');
export const tabWoodInactive = require('../../../../assets/UI_Kit/3x/tabs/tab_wood_inactive.png');

// --- Dialogs ----------------------------------------------------------------
export const dialogParchment = require('../../../../assets/UI_Kit/3x/dialogs/dialog_parchment.png');

// --- Toggles (10x10 @1x) ----------------------------------------------------
export const checkboxOn = require('../../../../assets/UI_Kit/3x/toggles/checkbox_on.png');
export const checkboxOff = require('../../../../assets/UI_Kit/3x/toggles/checkbox_off.png');

// --- Icons (16x16 @1x) ------------------------------------------------------
export const iconArrowRight = require('../../../../assets/UI_Kit/3x/icons/icon_arrow_right.png');
export const iconCheck = require('../../../../assets/UI_Kit/3x/icons/icon_check.png');
export const iconClose = require('../../../../assets/UI_Kit/3x/icons/icon_close.png');
export const iconCoin = require('../../../../assets/UI_Kit/3x/icons/icon_coin.png');
export const iconGear = require('../../../../assets/UI_Kit/3x/icons/icon_gear.png');
export const iconHeartEmpty = require('../../../../assets/UI_Kit/3x/icons/icon_heart_empty.png');
export const iconHeartFull = require('../../../../assets/UI_Kit/3x/icons/icon_heart_full.png');
export const iconStar = require('../../../../assets/UI_Kit/3x/icons/icon_star.png');

export type PixelIconName =
  | 'arrow-right'
  | 'check'
  | 'close'
  | 'coin'
  | 'gear'
  | 'heart-empty'
  | 'heart-full'
  | 'star';

export const PIXEL_ICONS: Record<PixelIconName, number> = {
  'arrow-right': iconArrowRight,
  check: iconCheck,
  close: iconClose,
  coin: iconCoin,
  gear: iconGear,
  'heart-empty': iconHeartEmpty,
  'heart-full': iconHeartFull,
  star: iconStar,
};

// --- Panel wood tiles (16 modular tiles for 9-slice composition) ------------
export const tilePanelCenter = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_center.png');
export const tilePanelCornerBl = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_corner_bl.png');
export const tilePanelCornerBr = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_corner_br.png');
export const tilePanelCornerTl = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_corner_tl.png');
export const tilePanelCornerTr = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_corner_tr.png');
export const tilePanelDividerCross = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_cross.png');
export const tilePanelDividerHLeft = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_h_left.png');
export const tilePanelDividerHMid = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_h_mid.png');
export const tilePanelDividerHRight = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_h_right.png');
export const tilePanelDividerVBottom = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_v_bottom.png');
export const tilePanelDividerVMid = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_v_mid.png');
export const tilePanelDividerVTop = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_divider_v_top.png');
export const tilePanelEdgeBottom = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_edge_bottom.png');
export const tilePanelEdgeLeft = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_edge_left.png');
export const tilePanelEdgeRight = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_edge_right.png');
export const tilePanelEdgeTop = require('../../../../assets/UI_Kit/3x/tiles/panel_wood/tile_panel_wood_edge_top.png');
