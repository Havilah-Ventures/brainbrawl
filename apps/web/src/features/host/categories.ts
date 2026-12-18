import { CATEGORY_IDS, type CategoryId } from '@brainbrawl/contracts';
import {
  Clapperboard,
  Earth,
  FlaskConical,
  Landmark,
  Lightbulb,
  Music,
  Sparkles,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import type { CopyKey } from '@/copy';

/** Display order, copy key and icon for each category (design guide §13.4). */
export const CATEGORIES: readonly { id: CategoryId; label: CopyKey; icon: LucideIcon }[] = [
  { id: 'general', label: 'category.general', icon: Lightbulb },
  { id: 'sports', label: 'category.sports', icon: Trophy },
  { id: 'music', label: 'category.music', icon: Music },
  { id: 'movies-tv', label: 'category.moviesTv', icon: Clapperboard },
  { id: 'science', label: 'category.science', icon: FlaskConical },
  { id: 'geography', label: 'category.geography', icon: Earth },
  { id: 'history', label: 'category.history', icon: Landmark },
  { id: 'fun-weird', label: 'category.funWeird', icon: Sparkles },
];

/**
 * Tapping a category chip. The last selected one stays on: the result is null, and the screen
 * says why ("Pick at least one category").
 */
export function toggleCategory(
  selected: readonly CategoryId[],
  id: CategoryId,
): CategoryId[] | null {
  if (!selected.includes(id)) return CATEGORY_IDS.filter((c) => c === id || selected.includes(c));
  if (selected.length === 1) return null;
  return selected.filter((c) => c !== id);
}
