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
