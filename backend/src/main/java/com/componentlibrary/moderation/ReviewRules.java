package com.componentlibrary.moderation;

import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.exception.ForbiddenException;

/** Who may act on a submission, beyond holding the MODERATOR or ADMIN role. Checked while the row is locked. */
final class ReviewRules {

    private ReviewRules() {
    }

    /**
     * A moderator cannot review work submitted from their own account (a second person must decide). Administrators
     * are exempt so that a single-administrator installation can still run the whole workflow; every action is
     * written to the audit log either way.
     */
    static void forbidSelfReview(ComponentSubmission s, Actor actor) {
        if (!actor.admin() && s.getOwner() != null && s.getOwner().getId().equals(actor.userId())) {
            throw new ForbiddenException("You cannot review your own submission. Another moderator has to do it.");
        }
    }

    /**
     * Once a moderator has claimed a submission, only that moderator (or an administrator) may decide it, so two
     * moderators cannot work against each other. Reviews claimed before accounts existed have no holder.
     */
    static void requireHolder(ComponentSubmission s, Actor actor) {
        Long holder = s.getClaimedByUserId();
        if (holder != null && !holder.equals(actor.userId()) && !actor.admin()) {
            throw new ForbiddenException("This submission is being reviewed by " + s.getClaimedBy() + ".");
        }
    }
}
