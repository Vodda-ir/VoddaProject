package usecase

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strconv"
	"strings"
	"time"
	"vodda/backend/internal/domain"
)

// DeepLinkToken issues a short one-time-ish token for the app → Bale linking
// deep link (ble.ir/<bot>?start=LNK-<token>).
func (uc *BotUsecase) DeepLinkToken(ctx context.Context, userID uint) (string, error) {
	user, err := uc.users.ByID(ctx, userID)
	if err != nil || user == nil || !user.Active {
		return "", domain.ErrForbidden
	}
	return uc.tokens.GenerateScoped(scopeBotLink, fmt.Sprintf("%d", userID), 15*time.Minute)
}

// LinkTokenResult mirrors BotLinkResult for the token-based link.
type LinkTokenResult struct {
	Status string `json:"status"`
	Name   string `json:"name,omitempty"`
	Role   string `json:"role,omitempty"`
}

// LinkByChatToken binds a chat using an LNK- deep link token.
func (uc *BotUsecase) LinkByChatToken(ctx context.Context, token, chatID string) (*LinkTokenResult, error) {
	if strings.TrimSpace(token) == "" || strings.TrimSpace(chatID) == "" {
		return nil, domain.ErrValidation
	}
	ref, err := uc.tokens.VerifyScoped(scopeBotLink, token)
	if err != nil {
		return nil, domain.ErrUnauthorized
	}
	uid, err := strconv.ParseUint(ref, 10, 64)
	if err != nil {
		return nil, domain.ErrValidation
	}
	user, err := uc.users.ByID(ctx, uint(uid))
	if err != nil || user == nil || !user.Active {
		return &LinkTokenResult{Status: "user_not_found"}, nil
	}
	link := &domain.BotLink{UserID: user.ID, Provider: domain.BotProviderBale, ChatID: chatID, Phone: user.Mobile}
	if err := uc.links.UpsertLink(ctx, link); err != nil {
		return nil, err
	}
	log.Printf("bot link-token: user=%d chat=%s", user.ID, chatID)
	return &LinkTokenResult{Status: "linked", Name: displayName(user), Role: string(user.Role)}, nil
}

// MyLinkStatus answers GET /bot/my-link for the app UI.
type MyLinkStatus struct {
	Linked bool `json:"linked"`
}

func (uc *BotUsecase) MyLinkStatus(ctx context.Context, userID uint) (*MyLinkStatus, error) {
	link, err := uc.links.ActiveByUser(ctx, userID, domain.BotProviderBale)
	if err != nil || link == nil {
		return &MyLinkStatus{Linked: false}, nil
	}
	return &MyLinkStatus{Linked: true}, nil
}

// AdminSummaryForChat answers GET /bot/admin-summary/:chatID — the chat must
// belong to an active linked admin; otherwise access is denied. It returns the
// per-section pending counters the bot renders as red badges.
func (uc *BotUsecase) AdminSummaryForChat(ctx context.Context, provider, chatID string) (*AdminSummary, error) {
	link, err := uc.links.ActiveByChat(ctx, provider, chatID)
	if err == domain.ErrNotFound {
		return nil, domain.ErrForbidden
	}
	if err != nil {
		return nil, err
	}
	user, err := uc.users.ByID(ctx, link.UserID)
	if err != nil || user == nil || !user.Active || user.Role != domain.RoleAdmin {
		return nil, domain.ErrForbidden
	}
	if uc.admin == nil {
		return nil, domain.ErrNotFound
	}
	return uc.admin.Summary(ctx)
}

// ── تنظیمات گزارش‌ها ──────────────────────────────────────────────────────

type BotPrefs struct {
	Prefs map[string]bool `json:"prefs"`
}

func (uc *BotUsecase) GetPrefs(ctx context.Context, chatID string) (*BotPrefs, error) {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err == domain.ErrNotFound {
		return &BotPrefs{Prefs: map[string]bool{}}, nil
	}
	if err != nil {
		return nil, err
	}
	return &BotPrefs{Prefs: normalizePrefs(parsePrefs(link.Prefs))}, nil
}

func normalizePrefs(m map[string]bool) map[string]bool {
	out := map[string]bool{
		"sessions": true, "financial": true, "dispatch": true, "support": true, "otp": true,
	}
	for k, v := range m {
		if _, ok := out[k]; ok {
			out[k] = v
		}
	}
	return out
}

func (uc *BotUsecase) SetPrefs(ctx context.Context, chatID string, prefs map[string]bool) error {
	link, err := uc.links.ActiveByChat(ctx, domain.BotProviderBale, chatID)
	if err != nil {
		if err == domain.ErrNotFound {
			return domain.ErrForbidden
		}
		return err
	}
	raw, err := json.Marshal(normalizePrefs(prefs))
	if err != nil {
		return domain.ErrInternal
	}
	return uc.links.UpdatePrefs(ctx, link.ID, string(raw))
}

// ── مینی‌اپ ───────────────────────────────────────────────────────────────

type BotMiniSession struct {
	Token string `json:"token"`
	Role  string `json:"role"`
}
