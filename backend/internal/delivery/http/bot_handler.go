package http

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"vodda/backend/internal/config"
	"vodda/backend/internal/domain"
)

// Bot API — endpoints consumed ONLY by the messenger bot service
// (ops/bale-bot). Authenticated with a shared secret header; disabled
// entirely when BOT_API_SECRET is not configured.

const botSecretHeader = "X-Bot-Secret"

// BotSecretRequired guards /bot/* routes. An empty configured secret keeps
// the surface disabled (503) so dev defaults never leak a live surface.
func BotSecretRequired(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		secret := cfg.BotAPISecret
		if strings.TrimSpace(secret) == "" {
			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{
				"error": "bot api disabled: BOT_API_SECRET not configured",
			})
			return
		}
		if subtleConstantCompare(c.GetHeader(botSecretHeader), secret) {
			c.Next()
			return
		}
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid bot secret"})
	}
}

// subtleConstantCompare avoids leaking secret equality through timing.
func subtleConstantCompare(a, b string) bool {
	if len(a) != len(b) {
		return false
	}
	var diff byte
	for i := 0; i < len(a); i++ {
		diff |= a[i] ^ b[i]
	}
	return diff == 0
}

type botLinkRequest struct {
	ChatID string `json:"chat_id" binding:"required"`
	Phone  string `json:"phone" binding:"required"`
}

func (h *Handler) BotLink(c *gin.Context) {
	var req botLinkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Bot.Link(c.Request.Context(), domain.BotProviderBale, req.ChatID, req.Phone)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

type botUnlinkRequest struct {
	ChatID string `json:"chat_id" binding:"required"`
}

func (h *Handler) BotUnlink(c *gin.Context) {
	var req botUnlinkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	if err := h.Bot.Unlink(c.Request.Context(), domain.BotProviderBale, req.ChatID); err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "unlinked"})
}

func (h *Handler) BotLookup(c *gin.Context) {
	result, err := h.Bot.Lookup(c.Request.Context(), domain.BotProviderBale, c.Param("chatID"))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

func (h *Handler) BotEvents(c *gin.Context) {
	cursor, err := strconv.ParseUint(c.DefaultQuery("cursor", "0"), 10, 64)
	if err != nil || cursor > 0xFFFFFFFF {
		fail(c, domain.ErrValidation)
		return
	}
	limit, err := strconv.Atoi(c.DefaultQuery("limit", "50"))
	if err != nil || limit < 1 || limit > 200 {
		limit = 50
	}
	result, err := h.Bot.Events(c.Request.Context(), domain.BotProviderBale, uint(cursor), limit)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

type botAckRequest struct {
	IDs     []uint `json:"ids" binding:"required"`
	Success *bool  `json:"success"`
}

func (h *Handler) BotAck(c *gin.Context) {
	var req botAckRequest
	if err := c.ShouldBindJSON(&req); err != nil || len(req.IDs) == 0 {
		fail(c, domain.ErrValidation)
		return
	}
	success := true
	if req.Success != nil {
		success = *req.Success
	}
	if err := h.Bot.Ack(c.Request.Context(), req.IDs, success); err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

type botSessionRequest struct {
	ChatID string `json:"chat_id" binding:"required"`
}

func (h *Handler) BotSession(c *gin.Context) {
	var req botSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Bot.SessionToken(c.Request.Context(), domain.BotProviderBale, req.ChatID)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

func (h *Handler) BotDigest(c *gin.Context) {
	result, err := h.Bot.Digest(c.Request.Context(), domain.BotProviderBale, c.Param("chatID"))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// BotAdminSummary serves the per-section pending counters for the in-bot admin
// panel (red badges). Chat must be linked to an active admin account; the raw
// JSON shape matches the other bot-service endpoints (no app envelope).
func (h *Handler) BotAdminSummary(c *gin.Context) {
	result, err := h.Bot.AdminSummaryForChat(c.Request.Context(), domain.BotProviderBale, c.Param("chatID"))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// ── فاز گزارش‌محور — لینک عمق، تنظیمات، مینی‌اپ، جلسهٔ فوری ───────────────

type botLinkTokenRequest struct {
	Token  string `json:"token" binding:"required"`
	ChatID string `json:"chat_id" binding:"required"`
}

func (h *Handler) BotLinkToken(c *gin.Context) {
	var req botLinkTokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Bot.LinkByChatToken(c.Request.Context(), req.Token, req.ChatID)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

func (h *Handler) BotGetPrefs(c *gin.Context) {
	result, err := h.Bot.GetPrefs(c.Request.Context(), c.Param("chatID"))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

type botPrefsRequest struct {
	ChatID string          `json:"chat_id" binding:"required"`
	Prefs  map[string]bool `json:"prefs"`
}

func (h *Handler) BotSetPrefs(c *gin.Context) {
	var req botPrefsRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Prefs == nil {
		fail(c, domain.ErrValidation)
		return
	}
	if err := h.Bot.SetPrefs(c.Request.Context(), req.ChatID, req.Prefs); err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

type botMiniSessionRequest struct {
	ChatID string `json:"chat_id" binding:"required"`
}

func (h *Handler) BotMiniSession(c *gin.Context) {
	var req botMiniSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Bot.MiniSession(c.Request.Context(), req.ChatID)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

type botVCTokenRequest struct {
	ChatID    string `json:"chat_id" binding:"required"`
	SessionID uint   `json:"session_id" binding:"required"`
}

func (h *Handler) BotVCToken(c *gin.Context) {
	var req botVCTokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Bot.VCTokenForChat(c.Request.Context(), req.ChatID, req.SessionID)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

func (h *Handler) BotVCContext(c *gin.Context) {
	result, err := h.Bot.VCContext(c.Request.Context(), c.Param("token"))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// ── برگزاری جلسه در بله — نقاط ربات (با X-Bot-Secret، از دکمه‌های کارت) ────

type botBaleCallRequest struct {
	ChatID    string `json:"chat_id" binding:"required"`
	SessionID uint   `json:"session_id" binding:"required"`
	Kind      string `json:"kind"`
	Accept    bool   `json:"accept"`
}

// BotBaleCallPropose proposes holding a session in Bale from the bot card.
func (h *Handler) BotBaleCallPropose(c *gin.Context) {
	var req botBaleCallRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Kind == "" {
		fail(c, domain.ErrValidation)
		return
	}
	s, err := h.Bot.ProposeBaleCallByChat(c.Request.Context(), req.ChatID, req.SessionID, req.Kind)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": s.BaleCallStatus})
}

// BotBaleCallAnswer accepts/rejects the pending proposal from bot buttons.
func (h *Handler) BotBaleCallAnswer(c *gin.Context) {
	var req botBaleCallRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	s, err := h.Bot.RespondBaleCallByChat(c.Request.Context(), req.ChatID, req.SessionID, req.Accept)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": s.BaleCallStatus})
}

// BotBaleCallWithdraw takes a pending proposal back from the bot button.
func (h *Handler) BotBaleCallWithdraw(c *gin.Context) {
	var req botBaleCallRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	s, err := h.Bot.WithdrawBaleCallByChat(c.Request.Context(), req.ChatID, req.SessionID)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": s.BaleCallStatus})
}

// ── برگزاری جلسه در بله — نقاط اپ (کاربر با JWT) ──────────────────────────

// SessionBaleCallPropose lets either party propose the session in Bale.
func (h *Handler) SessionBaleCallPropose(c *gin.Context) {
	var req struct {
		Kind string `json:"kind" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	s, err := h.Bot.ProposeBaleCall(c.Request.Context(), userID(c), paramID(c), req.Kind)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, s)
}

// SessionBaleCallAnswer lets the other party accept/reject the proposal.
func (h *Handler) SessionBaleCallAnswer(c *gin.Context) {
	var req struct {
		Accept bool `json:"accept"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	s, err := h.Bot.RespondBaleCall(c.Request.Context(), userID(c), paramID(c), req.Accept)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, s)
}

// SessionBaleCallWithdraw lets the proposer take the pending proposal back.
func (h *Handler) SessionBaleCallWithdraw(c *gin.Context) {
	s, err := h.Bot.WithdrawBaleCall(c.Request.Context(), userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, s)
}

// SessionBaleCallStatus exposes the current proposal state for polling.
func (h *Handler) SessionBaleCallStatus(c *gin.Context) {
	view, err := h.Bot.BaleCallForUser(c.Request.Context(), userID(c), paramID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, view)
}

// ── نقاط احرازشدهٔ اپ (کاربر با JWT) برای قابلیت‌های ربات ─────────────────

// همهٔ نقاط احرازشدهٔ اپ با پاکت استاندارد ok() پاسخ می‌دهند — کلاینت اپ مقدار را
// از response.data می‌خواند؛ پاسخ خام باعث می‌شد کارت اتصال بله در پروفایل
// اساتید و کاربران همیشه «متصل نیست» نشان دهد.
func (h *Handler) BotMyLink(c *gin.Context) {
	result, err := h.Bot.MyLinkStatus(c.Request.Context(), userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, result)
}

func (h *Handler) BotDeepLink(c *gin.Context) {
	token, err := h.Bot.DeepLinkToken(c.Request.Context(), userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{
		"url":   "https://ble.ir/" + h.BotUsername + "?start=LNK-" + token,
		"token": token,
	})
}

type botVCLinkRequest struct {
	SessionID uint `json:"session_id" binding:"required"`
}

func (h *Handler) BotVCLink(c *gin.Context) {
	var req botVCLinkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Bot.VCTokenForUser(c.Request.Context(), userID(c), req.SessionID)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{
		"url":   "https://ble.ir/" + h.BotUsername + "?start=VC-" + result.Token,
		"token": result.Token,
	})
}

func (h *Handler) BotMiniLink(c *gin.Context) {
	result, err := h.Bot.MiniSessionForUser(c.Request.Context(), userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, result)
}

// BotMiniAuth exchanges a botmini token for a short-lived access token used
// by the mini app page. Scope checks keep a mini token from living long.
func (h *Handler) BotMiniAuth(c *gin.Context) {
	var req struct {
		Token string `json:"token" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	user, err := h.Bot.ResolveMiniToken(c.Request.Context(), req.Token)
	if err != nil {
		fail(c, err)
		return
	}
	tkn, err := h.Bot.SessionTokenForUser(c.Request.Context(), user)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"token": tkn, "name": h.Bot.UserName(user), "role": string(user.Role)})
}
