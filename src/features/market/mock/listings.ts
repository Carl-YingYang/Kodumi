// PROTOTYPE DATA, replace with backend later.
//
// Companion Market listings. Shop entries are restocked by the shop; other
// sellers use neutral labels ("Seller 1", ...) - no fake usernames.
import { getMarketCompanion, type Rarity } from './companions';

export type SellerKind = 'shop' | 'seller';

export interface MarketListing {
  /** Stable listing id (mock). */
  id: string;
  companionId: string;
  price: number;
  sellerKind: SellerKind;
  /** Neutral seller label: "Shop" or "Seller 1"/"Seller 2"/... */
  sellerLabel: string;
}

export const MARKET_LISTINGS: MarketListing[] = [
  { id: 'shop-speck', companionId: 'speck', price: 40, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'shop-nibble', companionId: 'nibble', price: 55, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller1-puddle', companionId: 'puddle', price: 60, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'shop-quill', companionId: 'quill', price: 120, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller2-mossling', companionId: 'mossling', price: 150, sellerKind: 'seller', sellerLabel: 'Seller 2' },
  { id: 'seller1-splat', companionId: 'splat', price: 180, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'shop-inkling', companionId: 'inkling', price: 350, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller2-emberling', companionId: 'emberling', price: 480, sellerKind: 'seller', sellerLabel: 'Seller 2' },
  { id: 'seller1-nebby', companionId: 'nebby', price: 1100, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'seller3-squiddly', companionId: 'squiddly', price: 1400, sellerKind: 'seller', sellerLabel: 'Seller 3' },
  { id: 'shop-squidbert', companionId: 'squidbert', price: 3200, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller2-nocturne', companionId: 'nocturne', price: 4500, sellerKind: 'seller', sellerLabel: 'Seller 2' },
];

export function listingRarity(companionId: string): Rarity | null {
  return getMarketCompanion(companionId)?.rarity ?? null;
}
