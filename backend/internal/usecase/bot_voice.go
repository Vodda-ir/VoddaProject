package usecase

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

// MiniSession issues a short-lived scoped token for the Bale mini app of a
// linked chat.
func (uc *BotUsecase) MiniSession(ctx context.Context, chatID string) (*BotMiniSession, error) {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err != nil || link == nil {
		return nil, domain.ErrForbidden
	}
	user, err := uc.users.ByID(ctx, link.UserID)
	if err != nil || user == nil || !user.Active {
		return nil, domain.ErrForbidden
	}
	tkn, err := uc.tokens.GenerateScoped(scopeBotMini, fmt.Sprintf("%d", user.ID), 15*time.Minute)
	if err != nil {
		return nil, err
	}
	return &BotMiniSession{Token: tkn, Role: string(user.Role)}, nil
}

// MiniSessionForUser issues the same token for the app-initiated mini link.
func (uc *BotUsecase) MiniSessionForUser(ctx context.Context, userID uint) (*BotMiniSession, error) {
	user, err := uc.users.ByID(ctx, userID)
	if err != nil || user == nil || !user.Active {
		return nil, domain.ErrForbidden
	}
	tkn, err := uc.tokens.GenerateScoped(scopeBotMini, fmt.Sprintf("%d", user.ID), 15*time.Minute)
	if err != nil {
		return nil, err
	}
	return &BotMiniSession{Token: tkn, Role: string(user.Role)}, nil
}

// ResolveMiniToken verifies a botmini token and returns the user.
func (uc *BotUsecase) ResolveMiniToken(ctx context.Context, tokenStr string) (*domain.User, error) {
	ref, err := uc.tokens.VerifyScoped(scopeBotMini, tokenStr)
	if err != nil {
		return nil, domain.ErrUnauthorized
	}
	uid, err := strconv.ParseUint(ref, 10, 64)
	if err != nil {
		return nil, domain.ErrValidation
	}
	user, err := uc.users.ByID(ctx, uint(uid))
	if err != nil || user == nil || !user.Active {
		return nil, domain.ErrForbidden
	}
	return user, nil
}

// ── جلسهٔ فوری (واسطه‌گری تماس تصویری بله) ────────────────────────────────

// BotVCToken is the answer of POST /bot/vc-token (bot) and /bot/vc-link (app).
type BotVCToken struct {
	Token string `json:"token"`
}

// VCTokenForChat issues a vc token for the linked chat after verifying the
// linked user is a party of the session.
func (uc *BotUsecase) VCTokenForChat(ctx context.Context, chatID string, sessionID uint) (*BotVCToken, error) {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err != nil || link == nil {
		return nil, domain.ErrForbidden
	}
	return uc.vcTokenForUser(ctx, link.UserID, sessionID)
}

// VCTokenForUser issues a vc token for an authenticated app user.
func (uc *BotUsecase) VCTokenForUser(ctx context.Context, userID, sessionID uint) (*BotVCToken, error) {
	return uc.vcTokenForUser(ctx, userID, sessionID)
}

func (uc *BotUsecase) vcTokenForUser(ctx context.Context, userID, sessionID uint) (*BotVCToken, error) {
	s, err := uc.sessions.ByID(ctx, sessionID)
	if err != nil || s == nil {
		return nil, domain.ErrNotFound
	}
	if !uc.isSessionParty(ctx, s, userID) {
		return nil, domain.ErrForbidden
	}
	tkn, err := uc.tokens.GenerateScoped(scopeBotVC, fmt.Sprintf("%d:%d", sessionID, userID), 20*time.Minute)
	if err != nil {
		return nil, err
	}
	return &BotVCToken{Token: tkn}, nil
}

func (uc *BotUsecase) isSessionParty(ctx context.Context, s *domain.Session, userID uint) bool {
	if s.LearnerID == userID {
		return true
	}
	if uc.teachers != nil {
		if t, err := uc.teachers.ByID(ctx, s.TeacherID); err == nil && t != nil && t.UserID == userID {
			return true
		}
	}
	return false
}

// BotVCContext is the mediation payload resolved from a VC- deep link.
type BotVCContext struct {
	Session struct {
		ID          uint   `json:"id"`
		Title       string `json:"title"`
		ScheduledAt string `json:"scheduled_at"`
	} `json:"session"`
	Requester struct {
		Name  string `json:"name"`
		Phone string `json:"phone"`
		Role  string `json:"role"`
	} `json:"requester"`
	Other struct {
		Name  string `json:"name"`
		Phone string `json:"phone"`
		Role  string `json:"role"`
	} `json:"other"`
}

// VCContext resolves the mediation context and alerts the other party
// (if linked) so both sides know the video call is being handled in Bale.
func (uc *BotUsecase) VCContext(ctx context.Context, tokenStr string) (*BotVCContext, error) {
	ref, err := uc.tokens.VerifyScoped(scopeBotVC, tokenStr)
	if err != nil {
		return nil, domain.ErrUnauthorized
	}
	parts := strings.SplitN(ref, ":", 2)
	if len(parts) != 2 {
		return nil, domain.ErrValidation
	}
	sessionID, err1 := strconv.ParseUint(parts[0], 10, 64)
	requesterID, err2 := strconv.ParseUint(parts[1], 10, 64)
	if err1 != nil || err2 != nil {
		return nil, domain.ErrValidation
	}
	s, err := uc.sessions.ByID(ctx, uint(sessionID))
	if err != nil || s == nil {
		return nil, domain.ErrNotFound
	}
	if !uc.isSessionParty(ctx, s, uint(requesterID)) {
		return nil, domain.ErrForbidden
	}

	ctxOut := &BotVCContext{}
	ctxOut.Session.ID = s.ID
	ctxOut.Session.Title = s.Title
	ctxOut.Session.ScheduledAt = s.ScheduledAt.Format("2006-01-02T15:04Z")

	requester, err := uc.users.ByID(ctx, uint(requesterID))
	if err != nil || requester == nil {
		return nil, domain.ErrForbidden
	}
	teacher, err := uc.teachers.ByID(ctx, s.TeacherID)
	teacherUserID := uint(0)
	if err == nil && teacher != nil {
		teacherUserID = teacher.UserID
	}

	reqID := uint(requesterID)

	var learnerUser, teacherUser *domain.User
	if l, err := uc.users.ByID(ctx, s.LearnerID); err == nil && l != nil {
		learnerUser = l
	}
	if teacherUserID != 0 {
		if t, err := uc.users.ByID(ctx, teacherUserID); err == nil && t != nil {
			teacherUser = t
		}
	}
	var requesterUser, otherUser *domain.User
	if reqID == s.LearnerID {
		requesterUser, otherUser = learnerUser, teacherUser
	} else {
		requesterUser, otherUser = teacherUser, learnerUser
	}
	if requesterUser == nil {
		return nil, domain.ErrForbidden
	}
	ctxOut.Requester.Name = displayName(requesterUser)
	ctxOut.Requester.Phone = requesterUser.Mobile
	ctxOut.Requester.Role = "استاد"
	if requesterUser.ID == s.LearnerID {
		ctxOut.Requester.Role = "قرآن‌آموز"
	}
	if otherUser != nil {
		ctxOut.Other.Name = displayName(otherUser)
		ctxOut.Other.Phone = otherUser.Mobile
		ctxOut.Other.Role = "استاد"
		if otherUser.ID == s.LearnerID {
			ctxOut.Other.Role = "قرآن‌آموز"
		}
	}

	// اعلان به طرف مقابل (اگر متصل باشد): کارت جلسهٔ فوری با مخاطب درخواست‌دهنده
	if otherUser != nil && otherUser.ID != reqID && otherUser.ID != 0 {
		if link, err := uc.links.ActiveByUser(ctx, otherUser.ID, domain.BotProviderBale); err == nil && link != nil {
			d := &domain.BotCardData{
				Title: "درخواست جلسهٔ فوری",
				Icon:  "vc",
				Rows: [][]string{
					{"🎥 جلسه: ", s.Title},
					{"🕐 زمان: ", tehranFullTime(s.ScheduledAt)},
					{"👤 درخواست‌دهنده: ", displayName(requesterUser)},
					{fmt.Sprintf("%s گفتگو و تماس تصویری بله با «%s»:", iconForRole(ctxOut.Requester.Role), displayName(requesterUser)), ""},
					{"📱 ", toFaDigits(requesterUser.Mobile)},
					{"", "کارت مخاطب در پیام بعدی ارسال می‌شود؛ روی آن بزنید و تماس تصویری بگیرید."},
				},
				Footer: "اگر مشکل ادامه داشت، پشتیبانی وُدّا فوری پیگیری می‌کند.",
				Buttons: []domain.BotButton{
					{Label: "🎥 تلاش اتاق جلسه", URL: "https://app.vodda.ir/app/sessions"},
					{Label: "🆘 پشتیبانی", Section: "support"},
				},
			}
			uc.enqueueCard(ctx, link.ChatID, domain.BotKindVCFallback, fallbackTextOf(d), d.Marshal(), nil)
		}
	}
	return ctxOut, nil
}
