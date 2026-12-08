// PROTOTYPE DATA, replace with backend later.
//
// Companion Market listings built from the shared 20-companion catalog (no
// duplicate roster here). Shop entries are restocked by the shop; other
// sellers use neutral labels ("Seller 1", ...) - no fake usernames. The
// account-bound Mythic is never listed.
import { getCatalogCompanion, type Rarity } from '@/features/companions/catalog';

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
  { id: 'shop-bytecat', companionId: 'bytecat', price: 40, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'shop-nibble', companionId: 'nibble', price: 55, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller1-pip', companionId: 'pip', price: 65, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'shop-syntax-fox', companionId: 'syntax-fox', price: 120, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller2-stack-turtle', companionId: 'stack-turtle', price: 150, sellerKind: 'seller', sellerLabel: 'Seller 2' },
  { id: 'seller1-boolean-bat', companionId: 'boolean-bat', price: 180, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'shop-cache-hedgehog', companionId: 'cache-hedgehog', price: 210, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'shop-debug-panda', companionId: 'debug-panda', price: 350, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller2-cloud-whale', companionId: 'cloud-whale', price: 480, sellerKind: 'seller', sellerLabel: 'Seller 2' },
  { id: 'seller1-recursion-owl', companionId: 'recursion-owl', price: 520, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'shop-regex-raccoon', companionId: 'regex-raccoon', price: 640, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller1-compile-dragon', companionId: 'compile-dragon', price: 1100, sellerKind: 'seller', sellerLabel: 'Seller 1' },
  { id: 'seller3-kernel-kitsune', companionId: 'kernel-kitsune', price: 1400, sellerKind: 'seller', sellerLabel: 'Seller 3' },
  { id: 'shop-commit-phoenix', companionId: 'commit-phoenix', price: 3200, sellerKind: 'shop', sellerLabel: 'Shop' },
  { id: 'seller2-root-stag', companionId: 'root-stag', price: 4500, sellerKind: 'seller', sellerLabel: 'Seller 2' },
];

export function listingRarity(companionId: string): Rarity | null {
  return getCatalogCompanion(companionId)?.rarity ?? null;
}
