import { CareRoom } from '@/components/care/CareRoom';

/**
 * The Companion tab is the CARE ROOM: the equipped companion lives here, the
 * player feeds it, plays with it and tucks it in. The collection (Owned /
 * Locked, sort/filter, detail modal) opens from the room's Collection button.
 * All room logic lives in `src/components/care/*` and `src/features/care/*`.
 */
export default function CompanionsScreen() {
  return <CareRoom />;
}
