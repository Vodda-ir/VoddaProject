package usecase

import (
	"context"
	"log"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

// SessionDetail is the role-aware single-session payload of the detail screen.
type SessionDetail struct {
	SessionDisplay
	ViewerRole string `json:"viewer_role"`
}

// SessionDetailFor returns one session with full display fields when the
// caller is its learner, its teacher, or an admin. A teacher view stamps
// teacher_seen_at so the unseen counter clears once opened.
func (uc *SessionUsecase) SessionDetailFor(ctx context.Context, callerID uint, callerRole domain.Role, sessionID uint) (*SessionDetail, error) {
	s, role, err := uc.LiveAccess(ctx, callerID, callerRole, sessionID)
	if err != nil {
		return nil, err
	}
	if role == domain.RoleTeacher && s.TeacherSeenAt == nil &&
		(s.Status == domain.SessionPending || s.Status == domain.SessionConfirmed) {
		if err := uc.sessions.MarkSessionsSeen(ctx, []uint{s.ID}); err != nil {
			log.Printf("session: mark seen: %v", err)
		}
		now := time.Now().UTC()
		s.TeacherSeenAt = &now
	}
	location, err := uc.displayLocation()
	if err != nil {
		return nil, err
	}
	return &SessionDetail{SessionDisplay: uc.sessionDisplay(*s, location), ViewerRole: string(role)}, nil
}

// SessionMessages lists the persisted coordination chat of a session.
func (uc *SessionUsecase) SessionMessages(ctx context.Context, callerID uint, callerRole domain.Role, sessionID uint, limit int) ([]domain.SessionMessage, error) {
	if _, _, err := uc.LiveAccess(ctx, callerID, callerRole, sessionID); err != nil {
		return nil, err
	}
	return uc.sessions.SessionMessages(ctx, sessionID, limit)
}

// SendSessionMessage appends a coordination/chat message and notifies the
// counterpart (best effort) so neither side misses it. Kind selects text
// (plain body), audio (voice note; MediaURL + DurationMS) or image (MediaURL).
// Media URLs are always served from /uploads/session-media/ — uploaded by the
// handler before reaching this usecase.
func (uc *SessionUsecase) SendSessionMessage(ctx context.Context, callerID uint, callerRole domain.Role, sessionID uint, body string, kind string, mediaURL string, durationMS int) (*domain.SessionMessage, error) {
	kind = strings.ToLower(strings.TrimSpace(kind))
	if kind == "" {
		kind = "text"
	}
	if kind != "text" && kind != "audio" && kind != "image" {
		return nil, domain.ErrValidation
	}
	body = strings.TrimSpace(body)
	if len(body) > 1000 {
		return nil, domain.ErrValidation
	}
	mediaURL = strings.TrimSpace(mediaURL)
	if durationMS < 0 || durationMS > 600_000 {
		return nil, domain.ErrValidation
	}
	switch kind {
	case "text":
		if len(body) == 0 || mediaURL != "" {
			return nil, domain.ErrValidation
		}
	case "audio", "image":
		if !strings.HasPrefix(mediaURL, "/uploads/session-media/") || strings.Contains(mediaURL, "..") || len(mediaURL) > 255 {
			return nil, domain.ErrValidation
		}
		if kind == "audio" && durationMS <= 0 {
			return nil, domain.ErrValidation
		}
	}
	s, role, err := uc.LiveAccess(ctx, callerID, callerRole, sessionID)
	if err != nil {
		return nil, err
	}
	if s.Status == domain.SessionCanceled {
		return nil, domain.ErrConflict
	}
	message := &domain.SessionMessage{
		SessionID:  s.ID,
		SenderID:   callerID,
		Body:       body,
		Kind:       kind,
		MediaURL:   mediaURL,
		DurationMS: durationMS,
	}
	if err := uc.sessions.CreateSessionMessage(ctx, message); err != nil {
		return nil, err
	}
	if role == domain.RoleLearner {
		if teacher, terr := uc.teachers.ByID(ctx, s.TeacherID); terr == nil {
			uc.notify(ctx, teacher.UserID, "پیام جدید در جلسه", "قرآن‌آموز برای جلسهٔ «"+s.Title+"» "+messagePreview(kind, body)+" فرستاد.")
		}
	} else if role == domain.RoleTeacher {
		uc.notify(ctx, s.LearnerID, "پیام جدید از استاد", "استاد برای جلسهٔ «"+s.Title+"» "+messagePreview(kind, body)+" فرستاد.")
	}
	return message, nil
}

// messagePreview describes a chat message for push notifications.
func messagePreview(kind, body string) string {
	switch kind {
	case "audio":
		return "یک پیام صوتی"
	case "image":
		return "یک تصویر"
	default:
		runes := []rune(body)
		if len(runes) > 40 {
			return "پیام «" + string(runes[:40]) + "…»"
		}
		return "پیام «" + body + "»"
	}
}
