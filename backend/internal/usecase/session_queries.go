package usecase

import (
	"context"
	"errors"
	"time"
	"vodda/backend/internal/domain"
)

// LearnerSessions lists a learner's sessions ("upcoming" | "past" | "").
func (uc *SessionUsecase) LearnerSessions(ctx context.Context, learnerID uint, when string) ([]domain.Session, error) {
	return uc.sessions.ForLearner(ctx, learnerID, when)
}

// TeacherSessions lists a teacher's sessions by status set.
func (uc *SessionUsecase) TeacherSessions(ctx context.Context, userID uint, statuses []domain.SessionStatus) ([]domain.Session, error) {
	teacher, err := uc.teacherProfileForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	return uc.sessions.ForTeacher(ctx, teacher.ID, statuses)
}

func (uc *SessionUsecase) ownTeacherSession(ctx context.Context, userID, sessionID uint) (*domain.Session, *domain.Teacher, error) {
	teacher, err := uc.teacherProfileForUser(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil {
		return nil, nil, err
	}
	if s.TeacherID != teacher.ID {
		return nil, nil, domain.ErrForbidden
	}
	return s, teacher, nil
}

func (uc *SessionUsecase) teacherProfileForUser(ctx context.Context, userID uint) (*domain.Teacher, error) {
	teacher, err := uc.teachers.ByUserID(ctx, userID)
	if errors.Is(err, domain.ErrNotFound) {
		return nil, domain.ErrTeacherProfileRequired
	}
	return teacher, err
}

// LiveAccess resolves a session for online-classroom participation. The
// learner, the session's teacher, and admins may join; everyone else is
// rejected. The returned role reflects the caller's position in this session.
func (uc *SessionUsecase) LiveAccess(ctx context.Context, userID uint, role domain.Role, sessionID uint) (*domain.Session, domain.Role, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil {
		return nil, "", err
	}
	if s.LearnerID == userID {
		return s, domain.RoleLearner, nil
	}
	if role == domain.RoleAdmin {
		return s, domain.RoleAdmin, nil
	}
	if teacher, terr := uc.teachers.ByUserID(ctx, userID); terr == nil && teacher != nil && teacher.ID == s.TeacherID {
		return s, domain.RoleTeacher, nil
	}
	return nil, "", domain.ErrForbidden
}

func (uc *SessionUsecase) ensureWithinWorkTime(ctx context.Context, teacherID uint, scheduledAt time.Time, duration int) error {
	location, err := time.LoadLocation(uc.cfg.AppTimezone)
	if err != nil {
		return err
	}
	local := scheduledAt.In(location)
	weekday := (int(local.Weekday()) + 1) % 7 // Go Sunday=0; Vodda Saturday=0.
	startMinute := local.Hour()*60 + local.Minute()
	endMinute := startMinute + duration

	workTimes, err := uc.teachers.WorkTimes(ctx, teacherID)
	if err != nil {
		return err
	}
	for _, slot := range workTimes {
		if !slot.Active || slot.Weekday != weekday {
			continue
		}
		from, okFrom := parseClock(slot.FromTime)
		to, okTo := parseClock(slot.ToTime)
		if okFrom && okTo && startMinute >= from && endMinute <= to {
			return nil
		}
	}
	return domain.ErrValidation
}

func (uc *SessionUsecase) ensureNoOverlap(ctx context.Context, learnerID, teacherID uint, start time.Time, duration int) error {
	end := start.Add(time.Duration(duration) * time.Minute)
	statuses := []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed, domain.SessionAwaitingPayment}
	teacherSessions, err := uc.sessions.ForTeacher(ctx, teacherID, statuses)
	if err != nil {
		return err
	}
	for _, existing := range teacherSessions {
		if overlaps(start, end, existing.ScheduledAt, existing.ScheduledAt.Add(time.Duration(existing.Duration)*time.Minute)) {
			return domain.ErrConflict
		}
	}

	learnerSessions, err := uc.sessions.ForLearner(ctx, learnerID, "upcoming")
	if err != nil {
		return err
	}
	for _, existing := range learnerSessions {
		if existing.Status != domain.SessionPending && existing.Status != domain.SessionConfirmed && existing.Status != domain.SessionAwaitingPayment {
			continue
		}
		if overlaps(start, end, existing.ScheduledAt, existing.ScheduledAt.Add(time.Duration(existing.Duration)*time.Minute)) {
			return domain.ErrConflict
		}
	}
	return nil
}

func parseClock(value string) (int, bool) {
	parsed, err := time.Parse("15:04", value)
	if err != nil {
		return 0, false
	}
	return parsed.Hour()*60 + parsed.Minute(), true
}

func overlaps(aStart, aEnd, bStart, bEnd time.Time) bool {
	return aStart.Before(bEnd) && aEnd.After(bStart)
}
