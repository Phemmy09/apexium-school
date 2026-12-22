import type { SchoolContext } from '@/types/database';

export interface SchoolPortalRoutes {
  getResultCheckerPath(ctx: SchoolContext): string | null;
  getCbtPath(ctx: SchoolContext): string | null;
  getELearningPath(ctx: SchoolContext): string | null;
  getFeesPath(ctx: SchoolContext): string;
}

/**
 * Custom built-in portal route helper scoped per school slug.
 * All Result Checker, CBT, e-Learning, and Bursary flows run natively on this platform.
 */
export class BuiltInPortalProvider implements SchoolPortalRoutes {
  getResultCheckerPath(ctx: SchoolContext): string | null {
    if (!ctx.settings.feature_flags?.portal_enabled) return null;
    return `/s/${ctx.school.slug}/portal#results`;
  }

  getCbtPath(ctx: SchoolContext): string | null {
    if (!ctx.settings.feature_flags?.portal_enabled) return null;
    return `/s/${ctx.school.slug}/portal#cbt`;
  }

  getELearningPath(ctx: SchoolContext): string | null {
    if (!ctx.settings.feature_flags?.portal_enabled) return null;
    return `/s/${ctx.school.slug}/portal#elearning`;
  }

  getFeesPath(ctx: SchoolContext): string {
    return `/s/${ctx.school.slug}/portal#fees`;
  }
}

export const schoolPortalProvider: SchoolPortalRoutes = new BuiltInPortalProvider();
