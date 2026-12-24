package usecase

import (
	"context"
	"log"
	"time"
	"vodda/backend/internal/domain"
)

// AnnounceSessionStart lets either party ring the counterpart when they are
// ready (already waiting in the room or about to start). The counterpart
// receives an actionable notification; the call alert bar classifies its
// title («آمادهٔ جلسه: …») and deep-links back to the session detail.
func (uc *SessionUsecase) AnnounceSessionStart(ctx context.Context, callerID uint, callerRole domain.Role, sessionID uint) (*domain.Session, error) {
	s, role, err := uc.LiveAccess(ctx, callerID, callerRole, sessionID)
	if err != nil {
		return nil, err
	}
	if s.Status == domain.SessionCanceled {
		return nil, domain.ErrConflict
	}
	if role == domain.RoleLearner {
		if teacher, terr := uc.teachers.ByID(ctx, s.TeacherID); terr == nil && teacher != nil {
			uc.notify(ctx, teacher.UserID, "آمادهٔ جلسه: "+s.Title,
				"قرآن‌آموز آمادهٔ شروع جلسه است؛ از جزئیات جلسه وارد تماس شوید.")
		}
	} else {
		uc.notify(ctx, s.LearnerID, "آمادهٔ جلسه: "+s.Title,
			"استاد آمادهٔ شروع جلسه است؛ از جزئیات جلسه وارد تماس شوید.")
	}
	return s, nil
}

// TeacherUnseenSessionCount powers the red counter on the teacher sessions tab.
func (uc *SessionUsecase) TeacherUnseenSessionCount(ctx context.Context, userID uint) (int64, error) {
	teacher, err := uc.teacherProfileForUser(ctx, userID)
	if err != nil {
		return 0, err
	}
	return uc.sessions.CountTeacherUnseen(ctx, teacher.ID)
}

// MarkTeacherSessionsSeenAll stamps all unseen active sessions of the calling
// teacher; returns how many rows were marked.
func (uc *SessionUsecase) MarkTeacherSessionsSeenAll(ctx context.Context, userID uint) (int64, error) {
	teacher, err := uc.teacherProfileForUser(ctx, userID)
	if err != nil {
		return 0, err
	}
	return uc.sessions.MarkAllTeacherSessionsSeen(ctx, teacher.ID)
}

// ExpireSweep cancels instant sessions that were never accepted within their
// own window (start..start+duration) and refunds the learner. Runs on the
// one-minute background ticker.
func (uc *SessionUsecase) ExpireSweep(ctx context.Context) error {
	uc.expireStaleInstantPending(ctx)
	return nil
}

func (uc *SessionUsecase) expireStaleInstantPending(ctx context.Context) {
	stale, err := uc.sessions.StaleInstantPendings(ctx, time.Now())
	if err != nil {
		log.Printf("session: stale instant sweep: %v", err)
		return
	}
	for _, s := range stale {
		if uc.financial != nil {
			if err := uc.financial.CancelAndRefundSession(ctx, &s, []domain.SessionStatus{domain.SessionPending}, "انقضای جلسهٔ فوری"); err != nil {
				log.Printf("session: refund stale instant #%d: %v", s.ID, err)
				continue
			}
		} else {
			s.Status = domain.SessionCanceled
			if err := uc.sessions.Update(ctx, &s); err != nil {
				continue
			}
			_ = uc.refund(ctx, &s)
		}
		uc.notify(ctx, s.LearnerID, "جلسهٔ فوری تأیید نشد", "استاد در بازهٔ جلسهٔ فوری پاسخ نداد و مبلغ به کیف پول شما بازگشت.")
		if teacher, terr := uc.teachers.ByID(ctx, s.TeacherID); terr == nil {
			uc.notify(ctx, teacher.UserID, "جلسهٔ فوری منقضی شد", "به درخواست جلسهٔ فوری پاسخ ندادید؛ مبلغ به قرآن‌آموز بازگشت.")
		}
	}
}
